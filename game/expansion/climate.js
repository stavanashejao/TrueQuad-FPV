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
  const haze = !s.room && valleyAtmosphere(scene, direction);
  const water = s.water ? lagoon(scene, s, g, sky, direction) : null;
  const contact = contactDisc(scene, g),
    probe = skyProbe(scene, light);
  const climate = {
    clock: { value: 0 },
    breeze: { value: new T.Vector2() },
    rotorFlow: { value: new T.Vector4() },
  };
  const grass =
    !s.room && theme.floor === "grass"
      ? meadow(scene, g, s.seed, climate, launches)
      : null;
  const particles = s.room
    ? null
    : airDetails(scene, s.biome, g, climate, s, theme.floor, launches);
  const understory =
    !s.room && ["grass", "soil", "sand", "stone"].includes(theme.floor)
      ? groundDetails(scene, theme.floor === "grass" ? 0 : 1, g, s)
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
  const lastEye = new T.Vector3(Infinity, 0, 0);
  function lighting(renderer, cam, t, state, tier) {
    const d = state.director;
    const sunHeight =
      d?.sun ?? (light === 3 ? -0.6 : light === 2 ? 0.96 : 0.32);
    const daylight = T.MathUtils.smoothstep(sunHeight, -0.18, 0.54);
    const cloud = Math.min(1, (d?.rain ?? 0) * 0.78 + (d?.mist ?? 0) * 0.46);
    sky.copy(tint);
    zenith.copy(upper);
    if (d) {
      direction
        .set(
          -Math.cos(((d.hour - 6) * Math.PI) / 12),
          Math.max(0.21, sunHeight),
          0.39,
        )
        .normalize();
      sky
        .copy(nightTint)
        .lerp(warm, T.MathUtils.smoothstep(sunHeight, -0.24, 0.03))
        .lerp(noon, T.MathUtils.smoothstep(sunHeight, 0.02, 0.77));
      zenith.copy(nightTint).lerp(upper, daylight);
    }
    sky.lerp(storm, cloud * daylight);
    zenith.lerp(storm, cloud * daylight);
    scene.fog.color.copy(sky);
    scene.fog.density =
      (0.67 + cloud * 0.9 + 2.6 * (d?.mist || 0)) / Math.max(110, s.half);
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
    sun.intensity = (0.64 + 1.76 * daylight) * (1 - cloud * 0.72);
    ambient.intensity = 0.87 + 0.54 * daylight;
    if (haze) haze(d, tier, t, daylight, cloud);
    probe(d);
    const shadow = tier.shadow > 0 && renderer?.shadowMap && !s.room;
    if (renderer?.shadowMap) {
      renderer.shadowMap.enabled = !!shadow;
      owner = renderer;
    }
    const shadowSize = tier.shadow === 2 ? 1024 : 512;
    if (shadow && sun.shadow.mapSize.x !== shadowSize) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.setScalar(shadowSize);
      previousShadow = false;
    }
    sun.castShadow = !!shadow;
    sun.shadow.intensity = 0.55 * (1 - cloud * 0.75);
    if (
      shadow &&
      (!previousShadow ||
        t < lastBake ||
        t - lastBake > (tier.shadow === 2 ? 0.18 : 0.42) ||
        cam.position.distanceToSquared(lastEye) > 625)
    ) {
      lastBake = t;
      lastEye.copy(cam.position);
      sun.target.position.copy(cam.position);
      sun.shadow.needsUpdate = true;
    }
    previousShadow = shadow;
    sun.position.copy(sun.target.position).addScaledVector(direction, 230);
    contact(state);
  }
  return {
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

// Two samples of a drifting, height-dependent haze layer. Use the same
// world-space projection across the ground, cliff and canopy materials.
function valleyAtmosphere(scene, solar) {
  const layer = { value: new T.Vector4() };
  const materials = new Set();
  scene.traverse((o) => {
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
    mat.customProgramCacheKey = () => priorKey + ":valley";
    mat.onBeforeCompile = function (sh, renderer) {
      prior.call(this, sh, renderer);
      Object.assign(sh.uniforms, { layer, solarDirection: { value: solar } });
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
        `varying vec3 hazePos;uniform vec4 layer;uniform vec3 solarDirection;
 float bank(vec3 p){
 vec2 w=p.xz*.065+layer.xy;
 float h=p.y+sin(w.y)*3.+cos(w.x+w.y)*2.;
 return (1.-smoothstep(2.,21.,h))*(.65+.35*cos(w.x*1.7+.6*sin(w.y)));
 }
 ` +
        sh.fragmentShader.replace(
          "#include <fog_fragment>",
          `#include <fog_fragment>
 #ifdef USE_FOG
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
  return (d, tier, t, day, cloud) => {
    const active = tier.effects && tier.quality >= 2;
    layer.value.set(
      -0.014 * (d?.windX ?? t),
      -0.014 * (d?.windZ ?? 0),
      active ? 0.12 + 0.73 * (d?.mist ?? 0) : 0,
      active ? day * (1 - cloud) : 0,
    );
  };
}
