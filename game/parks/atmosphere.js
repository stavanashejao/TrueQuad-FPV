import * as T from "three";
import {surfacePlume} from "./interaction.js";
import { parks } from "./catalog.js";
import { washAirGLSL } from "./wash.js";
import { looseLeaves } from "./leaves.js";

// One pool of point sprites centred on a ground cell. Reconstruct motion
// from time, phase and wind, keeping the pool independent of map area.
export function airDetails(scene, id, ground, shared, park=parks[id], floor, launches=[], wash=null) {
  const kind=park.n===19?"snow":floor==="sand"||floor==="soil"?floor:floor&&floor!=="grass"?"sealed":id===1?"soil":"grass";
  const plume=surfacePlume(scene,shared,kind);
  const leaves=wash&&kind==="grass"?looseLeaves(scene,ground,wash,park):null;
  const waveSample={};
  const geometry = new T.BufferGeometry();
  let state = park.seed;
  const seed = new Float32Array(480 * 3);
  for (let i = 0; i < seed.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    seed[i] = state / 4294967296;
  }
  geometry.setAttribute("position", new T.BufferAttribute(seed, 3));
  const u = {
    ...shared,
    baseY: { value: 0 },
    kind: { value: 0 },
    strength: { value: 1 },
  };
  const pool = new T.Points(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: `
    uniform float clock,kind,baseY,strength;
    uniform vec2 breeze;
    uniform vec4 rotorFlow;
    ${washAirGLSL}
    varying float alpha;
    varying vec3 tint;
    void main(){
      vec3 q=position;
      float fly=clock*(.3+q.x*.5);
      float phase=6.283*q.z;
      vec2 center=cameraPosition.xz;
      vec2 drift=clock*breeze*.34;
      vec2 xz=mod(q.xy*34.+drift-center+17.,34.)-17.;
      float h=mod(q.z*10.-fly,10.);
      float px=19.;
      tint=vec3(.83,.53,.18);
      if(kind<.5){
        xz+=.7*vec2(sin(phase+fly),cos(phase+fly));
        tint=mix(vec3(.63,.45,.17),vec3(.47,.59,.09),q.y);
        if(q.z>.58){
          h=.4+1.9*q.y+.39*sin(fly*2.+phase);
          tint=vec3(1.,.89,.51);px=7.;
        }
      }else if(kind<1.5){
        h*=.24;
        tint=vec3(.96,.68,.41);px=24.;
      }else if(kind<2.5){
        float k=fract(fly*1.32+q.z);
        xz=rotorFlow.xz-center+(q.xy-.5)*6.+breeze*k*.16;
        h=k*(1.-k)*5.;
        tint=vec3(.81,.98,1.);px=14.;
      }else{
        h=mod(q.z*15.-clock*1.9,15.);
        tint=vec3(.91,.97,1.);px=11.;
      }
      vec3 wake=washAir(vec3(center.x+xz.x,baseY+h,center.y+xz.y));
      xz+=wake.xz*.16;h=max(.02,h+wake.y*.12+length(wake.xz)*.05*q.y);
      vec4 eye=viewMatrix*vec4(center.x+xz.x,baseY+h,center.y+xz.y,1.);
      alpha=strength*(1.-smoothstep(9.,16.,length(xz)))*smoothstep(.4,2.,-eye.z)*smoothstep(.03,.25,h);
      gl_Position=projectionMatrix*eye;
      gl_PointSize=clamp(px/max(1.,-eye.z),1.,12.);
    }`,
      fragmentShader: `varying float alpha; varying vec3 tint;
    void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.12,.5,r)));}`,
    }),
  );
  pool.name = "Wind particles";
  pool.frustumCulled = false;
  pool.visible = false;
  scene.add(pool);
  const cascades = [];
  for (const p of park.districts.filter((s) => s.style === "falls")) {
    const mist = new T.Mesh(
      new T.PlaneGeometry(23, 68, 56, 35),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        forceSinglePass:true,
        transparent: true,
        depthWrite: false,
        uniforms: shared,
        vertexShader: `uniform float clock;uniform vec2 breeze;varying vec2 v;
        void main(){
          v=uv;
          vec3 p=position;
          float f=1.-v.y;
          float edge=sin(v.x*25.)+sin(v.x*47.);
          p.x+=.19*breeze.x*f*f+sin(v.y*8.+v.x*12.+clock)*f*.44;
          p.x*=.81+.26*f;
          p.z+=f*f*8.+edge*.62+sin(v.y*12.+clock*3.+v.x*15.)*.31;
          p.y+=edge*.4;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `uniform float clock,linearTarget;uniform vec3 skyTint;
        uniform sampler2D rockSurface;varying vec2 v;
        void main(){
          float f=1.-v.y;
          vec2 drift=vec2(v.x*1.31+.045*sin(13.*v.y+clock*1.15)*f,sqrt(.04+f)-clock*.31);
          float fibers=texture2D(rockSurface,drift*vec2(.58,.22)).g;
          float mist=texture2D(rockSurface,drift*vec2(.39,1.53)).b;
          float falls=sin(v.x*31.+2.*fibers)*.22+sin(v.x*21.)*.1;
          float spray=1.-smoothstep(.0,.18,v.y);
          float edge=smoothstep(.02,.18,min(v.x,1.-v.x)+.13*(fibers-.5));
          float foam=clamp(.75*fibers+.62*mist+spray+falls,0.,1.);
          vec3 color=mix(vec3(.105,.36,.46),vec3(.96,1.,1.),foam)*skyTint;
          if(linearTarget>.5)color=pow(color,vec3(2.2));
          gl_FragColor=vec4(color,edge*(.28+.65*foam));
        }`,
      }),
    );
    mist.position.set(p.x + 27, p.y + 34, p.z - 25.5);
    // Seed the plume once. Particle travel uses simulation time and wind.
    const seed = new Float32Array(216 * 3);
    for (let j = 0; j < seed.length; j++)
      seed[j] = (j * 0.618034 + Math.sin(j * 111.3) * 0.28 + 1) % 1;
    const attrs = new T.BufferGeometry();
    attrs.setAttribute("position", new T.BufferAttribute(seed, 3));
    const spray = new T.Points(
      attrs,
      new T.ShaderMaterial({
        uniforms: shared,
        transparent: true,
        depthWrite: false,
        vertexShader: `uniform float clock;uniform vec2 breeze;varying float a;
      void main(){
        float k=fract(clock*(.28+position.y*.17)+position.x);
        vec3 p=vec3((position.y-.5)*23.,-33.7+9.*k*(1.-k)+position.z*2.7*k,7.+position.z*6.);
        p.xz+=k*breeze*.59;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        gl_PointSize=clamp((540.+780.*k)/max(1.,-eye.z),1.,60.);
        a=.24*(1.-k);
      }`,
        fragmentShader: `uniform vec3 skyTint;varying float a;
      void main(){gl_FragColor=vec4(skyTint,a*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));}`,
      }),
    );
    spray.frustumCulled = false;
    mist.add(spray);
    mist.name = "Cascade";
    scene.add(mist);
    cascades.push(mist);
  }
  return (s, tier) => {
    for (const m of cascades) {
      const near = s ? m.position.distanceToSquared(s.p) : Infinity;
      m.visible = near < 1250 ** 2;
      m.children[0].visible =
        tier.effects && tier.quality > 0 && near < 180 ** 2;
    }
    pool.visible = false;
    plume(null,tier);
    leaves?.(s,tier);
    if (!tier.effects || !s || tier.quality === 0) return;
    const { x, y, z } = s.p,
      base = ground(x, z),
      wave = base < 0 && s.water && y<6 ? waveSample : null,
      level = wave ? s.water.height(x,z,shared.clock.value,base,wave) : Math.max(0,base),
      h = y - level;
    const onPad = launches.some(({p}) => Math.max(Math.abs(x-p.x), Math.abs(z-p.z)) < (park.small ? 0.7 : 2));
    // Dust and spray rise where the air lands, not under the aircraft.
    const foot=wash?.state.hit?wash.state:null, bed=foot?ground(foot.x,foot.z):base;
    if (!onPad) plume(s,tier,bed,foot&&bed>=0?bed:level);
    const wind = Math.hypot(s.wind.x, s.wind.z);
    const breaking = (wave?.breaker??0) > .25;
    const splash = breaking ||
      (base < 0 && h < 2 && (s.v.length() > 4 || s.motor > 0.25)) ||
      (h < 6 &&
        cascades.some(
          (m) =>
            Math.abs(x - m.position.x) < 12 &&
            Math.abs(z - m.position.z - 6) < 5,
        ));
    const snow = id === 0 && (base > 310 || park.n===19) && s.director?.rain > 0.04;
    if (!splash && !snow && (h > 11 || base < 0)) return;
    u.baseY.value = level;
    u.kind.value = splash ? 2 : snow ? 3 : kind==="sand"||kind==="soil" ? 1 : 0;
    u.strength.value = splash
      ? (breaking ? .68*wave.breaker : .43)
      : snow
        ? 0.75
        : u.kind.value===1
          ? Math.min(0.36, 0.026 * wind + 0.16 * s.motor)*(1-(s.director?.rain??0))
          : 0.56;
    pool.geometry.setDrawRange(
      0,
      ([0, 80, 170, 270][tier.quality] * (snow ? 1.6 : 1)) | 0,
    );
    pool.visible = u.strength.value>0 && (splash || snow || kind!=="sealed");
  };
}

// Detail meshes are streamed in a bounded window. No colliders depend on
// these disposable props. Never change the density of the obstacle forest.
export function groundDetails(scene, id, ground, park = parks[id], stones = null) {
  const root = new T.Group();
  root.name = "Understory";
  scene.add(root);
  // One small mesh takes four shapes in the vertex stage: a worn pebble, a
  // bent stem, a flower with ten petals, and a curled fallen leaf.
  const group = new T.SphereGeometry(1, 20, 6);
  group.deleteAttribute("uv");
  const material = new T.MeshStandardMaterial({
    roughness: 0.87,
    side: T.DoubleSide,
  });
  material.customProgramCacheKey = () => "understory";
  material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      "attribute float form;varying float petal;varying vec3 pebble;\n" +
      sh.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `vec3 unit=position,objectNormal=normal;
 float turn=atan(unit.z,unit.x),rim=length(unit.xz);
 petal=0.;pebble=unit*3.+instanceMatrix[3].xyz;
 if(form<.5){
  float k=sin(unit.x*3.1+instanceMatrix[3].x*9.)*cos(unit.z*2.7+instanceMatrix[3].z*7.)+.4*sin(unit.y*5.+unit.x*4.);
  unit*=1.+.13*k;
  objectNormal=normalize(normal+.16*vec3(cos(unit.x*6.),0.,sin(unit.z*6.)));
 }else if(form<1.5){
  unit.y=position.y;unit.x=unit.x*.7+(1.-unit.y*unit.y)*1.7;
 }else if(form<2.5){
  float lobe=abs(cos(turn*5.));
  float up=step(0.,position.y);
  petal=1.-smoothstep(.2,.42,rim);
  // Petals rise from a domed centre, arch over and dip at the tips.
  unit.xz*=mix(1.,.55+.45*sqrt(lobe),smoothstep(.3,.8,rim));
  unit.y=.5*petal+.8*rim-.95*rim*rim*rim+.08*up;
  objectNormal=normalize(vec3(unit.x*(.9-petal),1.,unit.z*(.9-petal)));
 }else{
  float along=unit.x;
  unit.z*=(1.-along*along*.35)*(1.-.4*along);
  unit.y=unit.y*.25+1.9*along*along+1.1*unit.z*unit.z;
  petal=-(1.-smoothstep(.0,.09,abs(unit.z)));
  objectNormal=normalize(vec3(-along*.5,1.,-unit.z*.5));
 }`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed=unit;");
    sh.fragmentShader =
      "varying float petal;varying vec3 pebble;\n" +
      sh.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 if(petal>.0)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.55,.29,.02),smoothstep(.15,.6,petal));
 diffuseColor.rgb*=1.+.3*min(petal,0.);
 diffuseColor.rgb*=.9+.16*sin(pebble.x*13.+2.*sin(pebble.z*9.))*sin(pebble.y*11.+pebble.z*17.);`,
      );
  };
  // Stream independent 20 m cells into a single instanced draw. The CPU
  // store survives culling, and only a changed visible set dirties the GPU.
  const maxCells = 49,
    capacity = 28 * 2;
  const batch = new T.InstancedMesh(group, material, maxCells * capacity);
  batch.instanceColor = new T.InstancedBufferAttribute(
    new Float32Array(maxCells * capacity * 3),
    3,
  );
  const forms = new T.InstancedBufferAttribute(
    new Float32Array(maxCells * capacity),
    1,
  );
  group.setAttribute("form", forms);
  for (const a of [batch.instanceMatrix, batch.instanceColor, forms])
    a.setUsage(T.DynamicDrawUsage);
  batch.count = 0;
  batch.frustumCulled = false;
  batch.visible = false;
  root.add(batch);
  const vp = new T.Matrix4(),
    frustum = new T.Frustum(),
    point = new T.Vector3();
  const records = new Map(),
    free = [];
  const matrix = new T.Matrix4(),
    spin = new T.Matrix4(),
    color = new T.Color();
  function fill(x, z) {
    const b = free.pop() || {
      transforms: new Float32Array(capacity * 16),
      colors: new Float32Array(capacity * 3),
      forms: new Float32Array(capacity),
      bounds: new T.Box3(),
      shown: false,
    };
    b.bounds.makeEmpty();
    b.shown = false;
    const put = (form, px, y, pz, sx, sy, sz, c, yaw) => {
      matrix
        .makeRotationY(yaw)
        .multiply(spin.makeScale(sx, sy, sz))
        .setPosition(px, y, pz)
        .toArray(b.transforms, b.count * 16);
      b.bounds.expandByPoint(point.set(px, y, pz));
      b.forms[b.count] = form;
      color.setHex(c).toArray(b.colors, b.count++ * 3);
    };
    let seed = Math.imul(x, 84821) ^ Math.imul(z, 8971) ^ park.seed;
    const rand = () =>
      ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    b.count = 0;
    for (let j = 0; j < 28; j++) {
      const px = 20 * (x + rand()),
        pz = 20 * (z + rand()),
        y = ground(px, pz);
      if (y < 0.5 || y > 440 || Math.abs(ground(px + 1, pz) - y) > 0.42)
        continue;
      const r = rand(),
        yaw = rand() * 6.283;
      if (id === 1 || r < 0.28) {
        const a = 0.03 + rand() ** 3 * 0.2;
        put(0, px, y + a * 0.08, pz, a, a * (0.42 + 0.2 * rand()), a * (0.6 + 0.3 * rand()),
          stones ? stones[j % stones.length] : id === 1 ? 0xb77040 : 0x656650, yaw);
      } else if (r < 0.76) {
        // Real blossoms are two to five centimetres across on a thin stalk.
        const h = 0.07 + rand() * 0.2,
          w = 0.011 + rand() * 0.014;
        put(1, px, y + h * 0.46, pz, 0.0035, h * 0.54, 0.0035, 0x5f7a31, yaw);
        put(2, px, y + h, pz, w, w * 0.7, w,
          rand() < 0.39 ? 0xf2b51c : r < 0.51 ? 0xc9a8ea : 0xf4efe0, yaw);
      } else {
        const a = 0.035 + rand() * 0.035;
        put(3, px, y + 0.006, pz, a, 0.008, a * 0.5,
          r < 0.82 ? 0x8a4e27 : r < 0.9 ? 0xa3782e : 0x6b5a28, yaw);
      }
    }
    if (b.count) b.bounds.expandByScalar(0.4);
    records.set(x + ":" + z, { x, z, b });
  }
  let lastX,
    lastZ,
    lastR,
    ready = false;
  return {
    update(p, tier, eye) {
      const moving =
        !ready ||
        lastX !== Math.floor(p.x / 20) ||
        lastZ !== Math.floor(p.z / 20);
      const prevR = lastR;
      stream(p, tier);
      let dirty = moving || prevR !== lastR;
      if (eye)
        frustum.setFromProjectionMatrix(
          vp.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse),
        );
      for (const { b } of records.values()) {
        const show = b.count > 0 && (!eye || frustum.intersectsBox(b.bounds));
        if (show !== b.shown) dirty = true;
        b.shown = show;
      }
      if (!dirty) return;
      let count = 0;
      const { instanceMatrix, instanceColor } = batch;
      for (const { b } of records.values()) {
        if (!b.shown) continue;
        instanceMatrix.array.set(
          b.transforms.subarray(0, b.count * 16),
          count * 16,
        );
        instanceColor.array.set(b.colors.subarray(0, b.count * 3), count * 3);
        forms.array.set(b.forms.subarray(0, b.count), count);
        count += b.count;
      }
      batch.count = count;
      batch.visible = count > 0;
      if (!count) return;
      for (const attr of [instanceMatrix, instanceColor, forms]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    },
    size() {
      return records.size;
    },
    dispose() {
      batch.dispose();
      group.dispose();
      material.dispose();
      root.clear();
      records.clear();
      free.length = 0;
    },
  };
  function stream(p, tier) {
    const x = Math.floor(p.x / 20),
      z = Math.floor(p.z / 20);
    const r =
      p.y - ground(p.x, p.z) > 60
        ? -1
        : [-1, 1, 2, 3][
            tier.vegetation +
              (tier.quality === 3 && tier.vegetation === 2 ? 1 : 0)
          ];
    if (ready && lastX === x && lastZ === z && lastR === r) return;
    lastX = x;
    lastZ = z;
    lastR = r;
    ready = true;
    for (const [k, cell] of records) {
      if (Math.abs(cell.x - x) <= r && Math.abs(cell.z - z) <= r) continue;
      records.delete(k);
      free.push(cell.b);
    }
    let uploads = 0;
    for (let ring = 0; ring <= r; ring++)
      for (let u = -ring; u <= ring; u++)
        for (let v = -ring; v <= ring; v++) {
          if (
            Math.max(Math.abs(u), Math.abs(v)) !== ring ||
            records.has(x + u + ":" + (z + v))
          )
            continue;
          if (uploads === 2) {
            ready = false;
            return;
          }
          fill(x + u, z + v);
          uploads++;
        }
  }
}
