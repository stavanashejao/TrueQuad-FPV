import { solar } from "../solar.js";
import { meadow } from "./canopy.js";
import { liftFraction } from "../parks/interaction.js";
import * as T from "three";
import { lagoon } from "./lagoon.js";
import {
  graphics,
  adaptiveDetail,
  contactDisc,
  skyProbe,
} from "../parks/graphics.js";
import { airDetails, groundDetails } from "../parks/atmosphere.js";
import { reflectSky } from "../parks/sky-mirror.js";
import { mood } from "./moods.js";
export function climateSystem(
  scene,
  s,
  g,
  theme,
  light,
  options,
  sky,
  sun,
  ambient,
  dome,
  details,
  launches,
) {
  const direction = dome.material.uniforms.solar.value;
  const look = mood(s.n + 2);
  const haze = valleyAtmosphere(scene, direction, details.mirror, s.room, light === 0 && theme.floor === "grass" ? 0.4 : 0);
  const gloss = (scene.userData.gloss = new T.Vector2(
    0,
    { tile: 0.62, wood: 0.24 }[theme.floor] ?? 0,
  ));
  const water = s.water ? lagoon(scene, s, g, sky, direction, light === 0 && theme.floor === "grass" ? 0.4 : 0) : null;
  const contact = contactDisc(scene, g),
    probe = skyProbe(scene, light);
  const climate = {
    clock: { value: 0 },
    breeze: { value: new T.Vector2() },
    rotorFlow: { value: new T.Vector4() },
  };
  Object.assign(climate, details.wash.uniforms);
  const grass =
    !s.room && ["grass", "soil", "sand", "stone"].includes(theme.floor) && !["rubble", "scaffold", "ramps", "refinery"].includes(theme.style)
      ? meadow(
          scene, g, s.seed, climate, launches,
          [19, 20, 24, 31].includes(s.n) ? "cold" : theme.floor !== "grass" ? "desert" : [17, 22].includes(s.n) ? "forest" : "meadow",
          details.plantPhoto,
        )
      : null;
  const particles = s.room
    ? null
    : airDetails(scene, s.biome, g, climate, s, theme.floor, launches, details.wash);
  const understory =
    !s.room && ["grass", "soil", "sand", "stone"].includes(theme.floor)
      ? groundDetails(scene, theme.floor === "grass" ? 0 : 1, g, s, litter(s, theme))
      : null;
  let select = adaptiveDetail(
      options.tier ?? graphics({ quality: options.quality ?? 2 }),
    ),
    lastBake = -10,
    previousShadow = 0,
    owner;
  const tint = sky.clone(),
    zenith = dome.material.uniforms.zenith.value,
    upper = zenith.clone();
  const storm = new T.Color(0x8b9aa6),
    nightTint = new T.Color(0x1b2a48),
    warm = new T.Color(0xfdb183),
    noon = new T.Color(0x93ceef);
  const moon = new T.Color(0x829ddd),
    amber = new T.Color(0xffab60),
    white = new T.Color(0xfff1d7);
  const nightSky = new T.Color(0x9db6ef),
    daySky = new T.Color(0xcbeaff),
    bounce = new T.Color(
      theme.floor === "sand"
        ? 0xdeb080
        : theme.floor === "grass"
          ? 0x859866
          : 0xab9c93,
    );
  scene.add(sun.target);
  sun.shadow.autoUpdate = false;
  sun.shadow.bias = -0.00032;
  sun.shadow.normalBias = 0.075;
  sun.shadow.radius = 2;
  const shadowCam = sun.shadow.camera;
  Object.assign(shadowCam, {
    near: 1,
    far: 490,
    left: -95,
    right: 95,
    top: 95,
    bottom: -95,
  });
  shadowCam.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar((options.quality ?? 2) >= 2 ? 1024 : 512);
  const lastEye = new T.Vector3(Infinity, 0, 0),
    east = new T.Vector3(),
    north = new T.Vector3(),
    upright = new T.Vector3(0, 1, 0);
  let reach = 95;
  function lighting(renderer, cam, t, state, tier) {
    const d = state.director;
    const sunHeight =
      d?.sun ?? (light === 3 ? -0.6 : light === 2 ? 0.96 : 0.32);
    const daylight = T.MathUtils.smoothstep(sunHeight, -0.18, 0.54);
    const cloud = Math.min(1, (d?.rain ?? 0) * 0.78 + (d?.mist ?? 0) * 0.46);
    sky.copy(tint);
    zenith.copy(upper);
    if (d) {
      const path = d.solar ?? solar(d.hour);
      direction
        .set(path.x, Math.max(0.21, sunHeight), path.z)
        .normalize();
      sky
        .copy(nightTint)
        .lerp(warm, T.MathUtils.smoothstep(sunHeight, -0.24, 0.03))
        .lerp(noon, T.MathUtils.smoothstep(sunHeight, 0.02, 0.77));
      zenith.copy(nightTint).lerp(upper, daylight);
    }
    sky.lerp(look.colour, (light === 3 ? 0.3 : 0.34) * (1 - cloud) * (d ? 0.35 + 0.65 * daylight : 1));
    sky.lerp(storm, cloud * daylight);
    zenith.lerp(storm, cloud * daylight);
    scene.fog.color.copy(sky);
    scene.fog.density =
      // Haze lies low. A climb of some fifty metres gets above half of it.
      (0.67 * look.haze *
        (1 - 0.5 * T.MathUtils.smoothstep(cam.position.y, 12, 70)) +
        cloud * 0.9 +
        2.6 * (d?.mist || 0)) /
      Math.max(110, s.half);
    dome.material.uniforms.cover.value = cloud;
    dome.material.uniforms.day.value = daylight;
    dome.material.uniforms.drift.value = (d?.windX ?? 0) * 0.00008;
    sun.color
      .copy(moon)
      .lerp(amber, T.MathUtils.smoothstep(sunHeight, -0.21, 0.04))
      .lerp(white, T.MathUtils.smoothstep(sunHeight, 0.1, 0.7));
    ambient.color
      .copy(nightSky)
      .lerp(daySky, daylight)
      .lerp(storm, 0.4 * cloud);
    ambient.groundColor.copy(bounce).multiplyScalar(0.51 + 0.49 * daylight);
    dome.material.uniforms.lightColor.value
      .copy(sun.color)
      .multiplyScalar((0.15 + 0.85 * daylight) * (1 - cloud * 0.94));
    scene.userData.solarDirection = direction;
    scene.userData.solarPower = s.room
      ? 0
      : T.MathUtils.smoothstep(sunHeight, 0, 0.18) * (1 - cloud);
    // Clear daylight is one strong lamp and a weak blue dome, roughly five to
    // one. Cloud moves that light out of the sun and into the sky.
    sun.intensity = s.room
      ? 1.5 + 1.1 * daylight
      : (0.64 + 3.05 * daylight) * (1 - cloud * 0.84);
    ambient.intensity = s.room
      ? 1.15
      : 0.87 + daylight * (-0.02 + 0.55 * cloud);
    const reflected = details.mirror;
    reflected.mirrorLow.value.copy(sky);
    reflected.mirrorHigh.value.copy(zenith);
    reflected.mirrorFloor.value
      .copy(ambient.groundColor)
      .multiplyScalar(s.room ? 0.24 : 0.05 + 0.13 * daylight);
    if (s.room) {
      // Indoors the surroundings are lit walls, not open sky.
      reflected.mirrorLow.value.set(0.34, 0.3, 0.25);
      reflected.mirrorHigh.value.set(0.55, 0.5, 0.42);
      if (light === 3) {
        reflected.mirrorLow.value.set(0.15, 0.09, 0.2);
        reflected.mirrorHigh.value.set(0.22, 0.15, 0.3);
      }
    }
    reflected.mirrorState.value.set(
      reflected.mirrorPhoto.value && tier.quality > 0 && !s.room ? 1 : 0,
      daylight,
      cloud,
      details.turn + dome.material.uniforms.drift.value,
    );
    details.weather.mirrorDay.value = daylight * (1 - cloud);
    gloss.x = tier.effects && !s.room ? details.weather.rainfall.value : 0;
    haze(d, tier, t, daylight, cloud);
    probe(d);
    const shadow = tier.shadow > 0 && renderer?.shadowMap && !s.room;
    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = !!shadow;
      owner = renderer;
    }
    const shadowSize =
      tier.shadow === 2 ? (tier.quality === 3 ? 2048 : 1024) : 512;
    // Widen the lit area with height, in steps, so that a climbing pilot keeps
    // the shadows of the whole block. Hysteresis stops a hover at the limit
    // from switching back and forth.
    const height = cam.position.y - Math.max(0, g(cam.position.x, cam.position.z));
    const wide =
      tier.shadow === 2 ? (height > 75 ? 210 : height > 34 ? 145 : 95) : 95;
    if (wide > reach || wide < reach * (height < reach * 0.3 ? 1 : 0.66)) {
      reach = wide;
      Object.assign(shadowCam, {
        left: -reach,
        right: reach,
        top: reach,
        bottom: -reach,
      });
      shadowCam.updateProjectionMatrix();
      previousShadow = false;
    }
    if (shadow && sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.setScalar(shadowSize);
      previousShadow = false;
    }
    sun.castShadow = !!shadow;
    sun.shadow.intensity = (0.62 + 0.33 * daylight) * (1 - cloud * 0.55);
    // Penumbra of about half a degree, wider under thin cloud.
    sun.shadow.radius = (1.15 + 2.6 * cloud) * (shadowSize / 1024) * (95 / reach);
    if (
      shadow &&
      (!previousShadow ||
        t < lastBake ||
        t - lastBake > (tier.shadow === 2 ? 0.18 : 0.42) ||
        cam.position.distanceToSquared(lastEye) > 625)
    ) {
      lastBake = t;
      lastEye.copy(cam.position);
      // Move the shadow camera in whole texels. Edges then stay put on the
      // ground while the aircraft drifts over them.
      const grid = (2 * reach) / shadowSize;
      east.crossVectors(upright, direction).normalize();
      north.crossVectors(direction, east);
      const u = Math.round(cam.position.dot(east) / grid) * grid,
        v = Math.round(cam.position.dot(north) / grid) * grid,
        w = cam.position.dot(direction);
      sun.target.position
        .copy(direction)
        .multiplyScalar(w)
        .addScaledVector(east, u)
        .addScaledVector(north, v);
      sun.shadow.needsUpdate = true;
    }
    previousShadow = shadow;
    sun.position.copy(sun.target.position).addScaledVector(direction, 230);
    contact(state);
  }
  return {
    // Actors join the scene after the climate. Give them the same air.
    adopt: haze.adopt,
    display(q, c, tier) {
      select = adaptiveDetail(tier ?? graphics({ quality: q }));
    },
    dispose() {
      details.dispose();
      understory?.dispose();
      water?.dispose();
      sun.shadow.dispose();
      if (owner) owner.shadowMap.enabled = false;
    },
    update(renderer, cam, t, flag, state, scale = 1) {
      const tier = select(scale);
      lighting(renderer, cam, t, state, tier);
      climate.clock.value = t;
      climate.breeze.value.set(state.wind?.x || 0, state.wind?.z || 0);
      climate.rotorFlow.value.set(
        state.p.x,
        state.p.y,
        state.p.z,
        liftFraction(state),
      );
      details.tick(t, state, cam, tier);
      grass?.(cam, tier);
      understory?.update(cam.position, tier, cam);
      particles?.(state, tier);
      water?.update(renderer, cam, t, flag, state, tier);
    },
  };
}

// Fade the shadow near the border of its map. Without this the lit area ends
// in a straight line across the ground.
const softEdge = (() => {
  let text = T.ShaderChunk.shadowmap_pars_fragment;
  const hard = "return mix( 1.0, shadow, shadowIntensity );";
  const parts = text.split("float getShadow(");
  for (let i = 1; i < parts.length; i++)
    parts[i] = parts[i].replace(
      hard,
      `vec2 shadowRim = abs( shadowCoord.xy - .5 );
			return mix( 1.0, shadow, shadowIntensity * ( 1. - smoothstep( .41, .495, max( shadowRim.x, shadowRim.y ) ) ) );`,
    );
  return parts.join("float getShadow(");
})();

// Loose stones and leaves take the colour of the local ground.
function litter(s, theme) {
  if (theme.floor === "grass") return null;
  if (s.n === 19) return [0x6d7178, 0x53565c, 0x8d9096];
  if (s.n === 20 || s.n === 31) return [0x8c867c, 0x6f6a62, 0xa39b8e];
  if (s.n === 24) return [0x2b2c30, 0x3b3a3b, 0x1f2024];
  const base = new T.Color(theme.c).lerp(new T.Color(0x8a8378), 0.35);
  return [0.62, 0.84, 1.05].map((k) =>
    base.clone().multiplyScalar(k).getHex(),
  );
}

// Two samples of a drifting, height-dependent haze layer. Use the same
// world-space projection across the ground, cliff and canopy materials.
function valleyAtmosphere(scene, solar, mirror, room, resting = 0) {
  const layer = { value: new T.Vector4() };
  // Cloud travel in metres, strength of the shade, and the morning mist.
  const cloudy = { value: new T.Vector4() };
  const materials = new Set();
  const adopt = (root) => root.traverse((o) => {
    const mat = o.material;
    if (
      !mat ||
      mat.isShaderMaterial ||
      !mat.fog ||
      mat.transparent ||
      materials.has(mat)
    )
      return;
    materials.add(mat);
    const prior = mat.onBeforeCompile,
      priorKey = mat.customProgramCacheKey();
    mat.customProgramCacheKey = () => priorKey + ":valley" + !!room;
    mat.onBeforeCompile = function (sh, renderer) {
      prior.call(this, sh, renderer);
      if (mat.isMeshStandardMaterial) reflectSky(sh, mirror);
      sh.fragmentShader = sh.fragmentShader.replace(
        "#include <shadowmap_pars_fragment>",
        softEdge,
      );
      if (room) return;
      Object.assign(sh.uniforms, { layer, cloudy, solarDirection: { value: solar } });
      sh.vertexShader =
        "varying vec3 hazePos;\n" +
        sh.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>
 vec4 hazeLocal=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 hazeLocal=instanceMatrix*hazeLocal;
 #endif
 hazePos=(modelMatrix*hazeLocal).xyz;`,
        );
      sh.fragmentShader =
        `varying vec3 hazePos;uniform vec4 layer,cloudy;uniform vec3 solarDirection;
 float cloudShadow(vec3 at){
 if(cloudy.z<=0.)return 1.;
 vec2 a=(at.xz-solarDirection.xz/max(.25,solarDirection.y)*at.y-cloudy.xy)*.0115;
 a+=.35*vec2(sin(a.y*2.7+1.),sin(a.x*2.3));
 float n=sin(a.x+sin(a.y*1.6))*.5+sin(a.y*2.3-a.x)*.27+sin(a.x*4.1+a.y*3.3)*.12+sin(a.y*7.9-a.x*5.7)*.05;
 return 1.-cloudy.z*smoothstep(.12,.42,n);
 }
 float bank(vec3 p){
 vec2 w=p.xz*.065+layer.xy;
 float h=p.y+sin(w.y)*3.+cos(w.x+w.y)*2.;
 return (1.-smoothstep(2.,21.,h))*(.65+.35*cos(w.x*1.7+.6*sin(w.y)));
 }
 ` +
        sh.fragmentShader.replace(
          "#include <aomap_fragment>",
          `{float shade=cloudShadow(hazePos);reflectedLight.directDiffuse*=shade;
 #if defined(STANDARD)
 reflectedLight.directSpecular*=shade;
 #endif
 }
 #include <aomap_fragment>`,
        ).replace(
          "#include <fog_fragment>",
          `#include <fog_fragment>
 #ifdef USE_FOG
 if(cloudy.w>.01){
// Density halves every few metres of height, integrated along the view.
 float h=4.2+1.1*sin(hazePos.x*.035+layer.x*9.)+.9*sin(hazePos.z*.041-layer.y*9.);
 float up=max(-1.,cameraPosition.y)/h,down=max(-1.,hazePos.y)/h,dh=down-up;
 float column=abs(dh)<.02?exp(-up):(exp(-up)-exp(-down))/dh;
 float sheet=1.-exp(-length(hazePos-cameraPosition)*.019*max(0.,column));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*1.05+.015,cloudy.w*sheet);
 }
 if(layer.z>.001){
 vec3 line=hazePos-cameraPosition;
 float low=bank(cameraPosition+.33*line)+bank(cameraPosition+.77*line);
 float depth=1.-exp(-.009*length(line));
 float glow=pow(max(0.,dot(normalize(line),solarDirection)),13.);
 vec2 shaft=hazePos.xz-solarDirection.xz*hazePos.y/max(.18,solarDirection.y);
 float light=.5+.5*sin(shaft.x*.63+1.2*sin(shaft.y*.81+layer.x));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,depth*low*.36*layer.z);
 gl_FragColor.rgb+=vec3(1.,.84,.59)*layer.w*depth*glow*(.03+.065*light);
 }
 #endif`,
        );
    };
  });
  adopt(scene);
  const update = (d, tier, t, day, cloud) => {
    const active = tier.effects && tier.quality >= 2;
    const drift = d ? [d.windX * 1.6, d.windZ * 1.6] : [3.8 * t, 1.5 * t];
    cloudy.value.set(
      drift[0], drift[1],
      tier.effects && tier.quality > 0 && !room ? 0.6 * day * (1 - Math.min(1, cloud * 1.6)) : 0,
      tier.effects && !room ? (d ? (d.morning ?? 0) : resting) * 0.8 : 0,
    );
    layer.value.set(
      -0.014 * (d?.windX ?? t),
      -0.014 * (d?.windZ ?? 0),
      active ? 0.12 + 0.73 * (d?.mist ?? 0) : 0,
      active ? day * (1 - cloud) : 0,
    );
  };
  update.adopt = adopt;
  return update;
}
