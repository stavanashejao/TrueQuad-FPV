import { fullScreen, highlights, motionStrength } from "./film-light.js";
import { groundContact, packedDepth } from "./occlusion.js";
import * as T from "three";
import probes from "./probes.json" with { type: "json" };

// Zero in a detail override follows the selected preset. Keep 0/1/2 from
// old saves and map the new Ultra tier onto existing near-forest buffers.
export function graphics(o) {
  const q = o.quality ?? 1;
  return {
    quality: q,
    autoTrees: !o.foliage,
    autoWater: (o.reflections ?? 1) === 1,
    shadow: o.shadows ? o.shadows - 1 : Math.min(2, q),
    vegetation: o.foliage ? o.foliage - 1 : Math.min(2, q),
    water:
      o.reflections === 0
        ? 0
        : o.reflections === 2
          ? 1
          : o.reflections === 3
            ? 2
            : Math.min(2, q),
    pixels: [540000, 1200000, 2100000, 3200000][q],
    dpr: [0.8, 1.25, 1.8, 2][q],
    effects: o.effects !== 0,
    bloom: q >= 2 && o.effects !== 0 && o.bloom !== 0,
    post: q >= 2 && o.effects !== 0,
    // Contact shading reads the lens depth. Wet-ground mirrors also follow
    // the reflection setting, so Sky or Low switches them off on their own.
    contact: q >= 2 && o.effects !== 0 && o.contact !== 0 ? (q === 3 ? 9 : 6) : 0,
    mirror:
      q >= 2 &&
      o.effects !== 0 &&
      (o.reflections === 3 || ((o.reflections ?? 1) === 1 && q === 3)),
  };
}

// Offline HDR illumination. Irradiance is evaluated from the first nine
// spherical harmonics instead of rebuilding a cube map for a moving sun.
export function skyProbe(scene, light) {
  const sh = probes.map((data) => new T.SphericalHarmonics3().fromArray(data));
  const probe = new T.HemisphereLight(0xffffff, 0xffffff, 0.3);
  const basis = new T.SphericalHarmonics3();
  const zenith = new T.Vector3(0, 1, 0),
    nadir = new T.Vector3(0, -1, 0),
    result = new T.Vector3();
  scene.add(probe);
  return (sky) => {
    if (!sky) {
      basis.copy(sh[light === 3 ? 2 : light]);
      probe.intensity = light === 3 ? 0.07 : 0.33;
    } else {
      const midday = Math.min(1, Math.max(0, sky.sun * 1.65));
      basis
        .copy(sh[sky.hour < 12 ? 0 : 1])
        .lerp(sh[2], Math.max(midday, sky.mist, sky.rain));
      probe.intensity = 0.05 + 0.29 * midday * (1 - 0.5 * sky.rain);
    }
    basis.getIrradianceAt(zenith, result);
    probe.color.setRGB(result.x, result.y, result.z);
    basis.getIrradianceAt(nadir, result);
    probe.groundColor.setRGB(
      Math.max(0, result.x),
      Math.max(0, result.y),
      Math.max(0, result.z),
    );
    return probe;
  };
}

// Bake static footprints into a small single-channel atlas. Sub-meter
// contacts on the quad and vehicles use a dynamic second layer.
export function contactMap(half, forest, boxes) {
  const side = 1024,
    values = new Uint8Array(side * side),
    scale = side / (2 * half);
  function stamp(x, z, w, d, power) {
    const cx = x * scale + side / 2 - 0.5,
      cz = z * scale + side / 2 - 0.5;
    const rx = 1.04 + w * scale,
      rz = 1.04 + d * scale;
    for (
      let i = Math.max(0, Math.floor(cz - rz));
      i <= Math.min(side - 1, cz + rz);
      i++
    )
      for (
        let j = Math.max(0, Math.floor(cx - rx));
        j <= Math.min(side - 1, cx + rx);
        j++
      ) {
        const fall = 1 - ((j - cx) / rx) ** 2 - ((i - cz) / rz) ** 2;
        if (fall > 0)
          values[side * i + j] = Math.max(
            values[side * i + j],
            power * fall * fall,
          );
      }
  }
  for (const [x, , z, h] of forest.items) stamp(x, z, h * 0.23, h * 0.23, 165);
  for (const [x, , z, r] of forest.stones)
    stamp(x, z, r, r, Math.min(170, 110 * r));
  for (const [x, y, z, w, h, d] of boxes)
    if (y - h < forest.ground(x, z) + 2) stamp(x, z, w, d, 230);
  const tex = new T.DataTexture(values, side, side, T.RedFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Grounded contact ellipse for the current pose. Keep off steep ramps.
export function contactDisc(scene, ground) {
  const disc = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { opacity: { value: 0 } },
      vertexShader:
        "varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader:
        "uniform float opacity; varying vec2 v; void main(){float a=1.-smoothstep(.04,.5,distance(v,vec2(.5))); gl_FragColor=vec4(.015,.025,.03,a*opacity); }",
    }),
  );
  disc.visible = false;
  disc.name = "Near contact";
  scene.add(disc);
  return (s) => {
    if (!s) return;
    const { x, z, y } = s.p,
      h = ground(x, z),
      agl = Math.max(0, y - h);
    disc.visible = h >= 0 && agl < 1.8;
    if (!disc.visible) return;
    disc.position.set(x, h + 0.012, z);
    disc.material.uniforms.opacity.value = 0.64 * Math.exp(-2.45 * agl);
    const radius = s.arm * 4.8 + agl * 0.55;
    disc.scale.set(radius, 1, radius * 0.82);
    disc.rotation.set(
      -Math.atan((ground(x, z + 0.1) - ground(x, z - 0.1)) * 5),
      0,
      Math.atan((ground(x + 0.1, z) - ground(x - 0.1, z)) * 5),
    );
  };
}

// A profiled park also gets a downsampled bloom pass. A depth texture
// enables aperture blur for stills only. No history or motion vectors.
export function finishPass(renderer, profile = null, mood = null) {
  let target, scene, cam, quad, glow, contact;
  const reduced = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  const velocity = new T.Vector3();
  const dimensions = new T.Vector2();
  function dispose() {
    if (!target) return;
    target.dispose();
    glow?.dispose();
    contact?.dispose();
    glow = contact = null;
    quad.material.dispose();
    quad.geometry.dispose();
    target = null;
  }
  function draw(world, eye, focus = 0, flight = null, tier = null) {
    if (!renderer.getDrawingBufferSize) return renderer.render(world, eye);
    renderer.getDrawingBufferSize(dimensions);
    const { x, y } = dimensions;
    const hdr =
      profile &&
      tier?.quality === 3 &&
      (renderer.extensions?.has?.("EXT_color_buffer_float") ||
        renderer.extensions?.has?.("EXT_color_buffer_half_float"));
    const emit = !!profile && tier?.bloom !== false;
    const taps = profile ? (tier?.contact ?? 0) : 0;
    if (
      target &&
      (!!hdr !== (target.texture.type === T.HalfFloatType) ||
        !!glow !== emit ||
        (contact?.material.defines.TAPS ?? 0) !== taps)
    )
      dispose();
    if (!target) {
      target = new T.WebGLRenderTarget(x, y, {
        type: hdr ? T.HalfFloatType : T.UnsignedByteType,
        depthTexture: new T.DepthTexture(x, y),
      });
      target.texture.colorSpace = hdr
        ? T.LinearSRGBColorSpace
        : T.SRGBColorSpace;
      if (emit) glow = highlights(target, hdr);
      if (taps) contact = groundContact(target, taps);
      scene = new T.Scene();
      cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quad = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          toneMapped: false,
          defines: profile
            ? { PARK_FILM: 1, EMISSIVE_GLOW: emit ? 1 : 0, CONTACT: taps ? 1 : 0 }
            : {},
          uniforms: {
            halation: { value: glow?.target.texture ?? null },
            balance: { value: profile },
            occlusion: { value: contact?.target.texture ?? null },
            puddles: { value: null },
            wetGround: { value: 0 },
            shadeTint: { value: mood?.shade ?? new T.Vector3(1, 1, 1) },
            glowTint: { value: mood?.glow ?? new T.Vector3(1, 1, 1) },
            contrast: { value: mood?.contrast ?? 1 },
            toneMappingExposure: { value: 1 },
            motion: { value: new T.Vector4() },
            skew: { value: new T.Vector2() },
            scan: { value: new T.Vector4() },
            photo: { value: target.texture },
            depthMap: { value: target.depthTexture },
            pixel: { value: new T.Vector2() },
            lens: { value: new T.Vector3() },
          },
          vertexShader: fullScreen,
          fragmentShader: `
          #ifdef PARK_FILM
          #include <tonemapping_pars_fragment>
          uniform sampler2D halation;
          uniform vec4 balance,motion;
          uniform sampler2D occlusion,puddles;
          uniform vec3 shadeTint,glowTint;
          uniform float contrast,wetGround;
          ${packedDepth}
          #endif
          varying vec2 v;uniform sampler2D photo,depthMap; uniform vec2 pixel; uniform vec3 lens; uniform vec4 scan; uniform vec2 skew;
          float luma(vec3 x){return dot(x,vec3(.2126,.7152,.0722));}
          void main(){
            vec2 uv=v;
            if(scan.x!=0.||scan.y!=0.||skew.x!=0.||skew.y!=0.){
              float row=v.y-.5;
              uv=clamp(v+row*(vec2(scan.x,skew.x)+skew.y*vec2(-row,v.x-.5))+vec2(scan.y*sin(31.*v.y+scan.z),0.),0.,1.);
            }
            vec4 src=texture2D(photo,uv);
            float r=1.;
            if(lens.z!=0.){
              float depth=texture2D(depthMap,v).x;
              float d=lens.x*lens.y/(lens.y-depth*(lens.y-lens.x));
              if(lens.z<0.) r+=2.1*smoothstep(.13,1.4,mix(lens.x,lens.y,depth)+lens.z);
              else r+=3.5*smoothstep(.05,.61,d/lens.z-1.);
            }
            vec2 u=pixel*r;
            vec4 e=texture2D(photo,uv+vec2(u.x,0.)),w=texture2D(photo,uv-vec2(u.x,0.));
            vec4 n=texture2D(photo,uv+vec2(0.,u.y)),s=texture2D(photo,uv-vec2(0.,u.y));
            vec4 mean=(e+w+n+s)*.25;
            vec2 edge=abs(vec2(luma(e.rgb-w.rgb),luma(n.rgb-s.rgb)));
            vec4 pair=edge.x>edge.y?(n+s)*.5:(e+w)*.5;
            vec4 c=mix(src,pair,.28*smoothstep(.07,.4,max(edge.x,edge.y)));
            c=mix(c,mean,.76*smoothstep(1.,2.,r));
            #ifdef PARK_FILM
            #if CONTACT
            {
              // Average the four spiral phases, rejecting any that belong to
              // another surface. Bright sunlit pixels keep more of their light.
              float own=texture2D(depthMap,uv).r;
              own=logDepth(lens.x*lens.y/(lens.y-own*(lens.y-lens.x)));
              vec2 cell=2.*pixel,base=(floor(uv/cell-.5)+.5)*cell;
              vec2 f=clamp((uv-base)/cell,0.,1.);
              float shade=0.,total=0.;
              for(int i=0;i<4;i++){
                vec2 o=vec2(float(i&1),float(i>>1));
                vec3 t=textureLod(occlusion,base+o*cell,0.).rgb;
                vec2 b=mix(1.-f,f,o)*.5+.25;
                float w=b.x*b.y/(.0012+abs(t.g+t.b/255.-own));
                shade+=t.r*w;total+=w;
              }
              shade/=total;
              c.rgb*=mix(shade,1.,.3*smoothstep(.25,1.1,luma(c.rgb)));
            }
            if(wetGround>0.){
              // Wet tarmac smears a reflection slightly, mostly up and down.
              vec4 wet=vec4(0.);
              for(int i=0;i<4;i++){
                vec4 s=textureLod(puddles,uv+(vec2(float(i&1),2.*float(i>>1))-vec2(.5,1.))*1.7*pixel,0.);
                wet+=vec4(4.*s.rgb*s.rgb*s.a,s.a);
              }
              c.rgb=c.rgb*(1.-.25*wet.a)+.25*wet.rgb;
            }
            #endif
            if(motion.w>0. && dot(v-.5,v-.5)>.0256){
              // Four taps along the optic flow. The centre of the view and the
              // horizon line ahead stay sharp at any speed.
              vec2 p=2.*uv-1.;
              vec2 direction=motion.xy+p*motion.z;
              float smear=smoothstep(.32,1.08,length(2.*v-1.))*motion.w;
              vec2 trail=direction*pixel*smear*max(1.,.0022/pixel.y);
              vec3 streak=textureLod(photo,uv-trail,0.).rgb+textureLod(photo,uv+trail,0.).rgb
                +textureLod(photo,uv-.5*trail,0.).rgb+textureLod(photo,uv+.5*trail,0.).rgb;
              c.rgb=mix(c.rgb,.25*streak,.62*smoothstep(0.,.6,smear));
            }
            #if EMISSIVE_GLOW
            c.rgb+=.22*textureLod(halation,uv,0.).rgb+.13*textureLod(halation,uv,1.9).rgb;
            #endif
            vec3 printColor=max(vec3(0.),c.rgb*balance.rgb);
            float luminance=luma(printColor);
            printColor=max(vec3(0.),mix(vec3(luminance),printColor,balance.w));
            c.rgb=CustomToneMapping(printColor);
            luminance=luma(c.rgb);
            c.rgb*=mix(shadeTint,glowTint,smoothstep(.015,.42,luminance));
            c.rgb*=pow(max(luminance,.0004)/.18,contrast-1.);
            #else
            c.rgb+=max(vec3(0.),mean.rgb-.66)*.105;
            c.rgb*=1.015/(1.+.037*c.rgb);
            #endif
            if(scan.w>0.)c.rgb=mix(c.rgb,texture2D(photo,uv-vec2(.017,0.)).rgb,scan.w);
            if(src.a<.08)c.a=src.a;
            gl_FragColor=c;
            #include <colorspace_fragment>
          }`,
          depthWrite: false,
          depthTest: false,
        }),
      );
      scene.add(quad);
    }
    target.setSize(x, y);
    quad.material.uniforms.pixel.value.set(1 / x, 1 / y);
    quad.material.uniforms.lens.value.set(eye.near, eye.far, focus);
    quad.material.uniforms.wetGround.value = 0;
    const scan = quad.material.uniforms.scan.value;
    const skew = quad.material.uniforms.skew.value.set(0, 0);
    if (flight) {
      const camera = flight.hw?.p.camera;
      const analog = !camera || camera.type === "Analog";
      const readout = analog ? 0.004 : 0.002;
      skew
        .set(-flight.w.x * readout, flight.w.z * readout)
        .clampScalar(-0.035, 0.035);
      const shake = Math.min(
        0.004,
        Math.abs(flight.vibration) * 0.009 * flight.o.cameraVib * 0.01,
      );
      scan.set(
        Math.max(-0.022, Math.min(0.022, flight.w.y * readout)),
        shake,
        flight.phase,
        analog ? 0.29 * Math.max(0, 1 - (flight.videoPct ?? 100) / 70) : 0,
      );
    } else scan.set(0, 0, 0, 0);
    const destination = renderer.getRenderTarget?.() ?? null;
    const finish = quad.material;
    try {
      renderer.setRenderTarget(target);
      renderer.render(world, eye);
      if (profile) {
        const motion = finish.uniforms.motion.value.set(0, 0, 0, 0);
        if (flight?.v && !focus && !reduced?.matches) {
          const radius = motionStrength(flight.v.length(), flight.o.blur);
          if (radius > 0) {
            velocity.copy(flight.v).transformDirection(eye.matrixWorldInverse);
            motion.set(-velocity.x, -velocity.y, -velocity.z, radius);
          }
        }
      }
      if (glow) {
        glow.update(eye, world, x, y, tier?.quality === 3);
        quad.material = glow.material;
        renderer.setRenderTarget(glow.target);
        renderer.render(scene, cam);
      }
      if (contact) {
        contact.update(eye, x, y, target.depthTexture);
        quad.material = contact.material;
        renderer.setRenderTarget(contact.target);
        renderer.render(scene, cam);
        const mirror = tier.mirror
          ? contact.wet(eye, x, y, world.userData.gloss)
          : null;
        if (mirror) {
          quad.material = mirror;
          renderer.setRenderTarget(contact.image);
          renderer.render(scene, cam);
          finish.uniforms.puddles.value = contact.image.texture;
          finish.uniforms.wetGround.value = 1;
        }
      }
    } finally {
      quad.material = finish;
      renderer.setRenderTarget(destination);
    }
    renderer.render(scene, cam);
  }
  return { dispose, draw };
}

// Keep the selected preset intact. Restore optional passes only after the
// resolution controller has recovered to avoid thrashing on a marginal GPU.
export function adaptiveDetail(tier) {
  const economical = {
    ...tier,
    quality: Math.min(1, tier.quality),
    water: tier.autoWater ? 0 : tier.water,
    vegetation: tier.autoTrees ? 0 : tier.vegetation,
    bloom: false,
    post: false,
    contact: 0,
    mirror: false,
  };
  let reduced = false;
  return (scale, still = false) => {
    if (scale <= 0.75) reduced = true;
    else if (scale >= 0.9) reduced = false;
    return reduced && !still ? economical : tier;
  };
}
