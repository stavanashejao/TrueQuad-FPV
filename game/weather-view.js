import { solar } from "./solar.js";
import * as T from "three";

// Visual approximation of a local solar day. All animation reads the
// simulation clock. Nothing here can advance the director or aircraft.
const clamp = (x) => Math.min(1, Math.max(0, x));
const horizon = new T.Vector3(0.99, 0.61, 0.36),
  noon = new T.Vector3(0.71, 0.83, 0.94),
  cloud = new T.Vector3(0.64, 0.71, 0.76),
  night = new T.Vector3(0.053, 0.089, 0.16),
  fallback = new T.Vector3(),
  tint = new T.Vector3();
export function skyLighting(scene, sunlight, fill, shared = null) {
  const original = {
    color: scene.fog.color.clone(),
    background: scene.background?.clone(),
    far: scene.fog.far,
    density: scene.fog.density,
    direct: sunlight.intensity,
    light: sunlight.color.clone(),
    position: sunlight.position.clone(),
    ambient: fill.intensity,
    fill: fill.color.clone(),
    base: shared?.directC.value.clone(),
    ambientC: shared?.ambientC.value.clone(),
    fog: shared?.fogC.value.clone(),
    mist: shared?.mist.value,
  };
  let changed = false;
  return (sky, visibility = 1) => {
    if (!sky) {
      if (!changed) return;
      scene.fog.color.copy(original.color);
      if (scene.fog.isFogExp2) scene.fog.density = original.density;
      else scene.fog.far = original.far;
      if (original.background) scene.background.copy(original.background);
      sunlight.color.copy(original.light);
      sunlight.position.copy(original.position);
      sunlight.intensity = original.direct;
      fill.color.copy(original.fill);
      fill.intensity = original.ambient;
      if (shared) {
        shared.sun.value.copy(original.position);
        shared.directC.value.copy(original.base);
        shared.ambientC.value.copy(original.ambientC);
        shared.fogC.value.copy(original.fog);
        shared.mist.value = original.mist;
        shared.skyTint.value.set(1, 1, 1);
        shared.rain.value = shared.dynamicSky.value = 0;
      }
      if (shared?.lowLight) shared.lowLight.value = 0;
      changed = false;
      return;
    }
    changed = true;
    const day = clamp((sky.sun + 0.13) * 3.9),
      // Visual adaptation for the FPV camera only. Keep the sun below
      // the horizon and the original daylight solution unchanged.
      exposure = (1 - day) * ([0.24, 0.76, 1.12][visibility] ?? 0.76),
      high = clamp(sky.sun * 1.75),
      overcast = clamp(0.86 * sky.rain + 0.72 * sky.mist);
    const sun = shared?.sun.value || fallback;
    const path = sky.solar ?? solar(sky.hour);
    sun.set(path.x, Math.max(0.06, sky.sun), path.z).normalize();
    tint
      .copy(horizon)
      .lerp(noon, high)
      .lerp(cloud, overcast)
      .lerp(night, 1 - day);
    tint.x += 0.19 * exposure;
    tint.y += 0.24 * exposure;
    tint.z += 0.28 * exposure;
    scene.fog.color.setRGB(tint.x, tint.y, tint.z, T.SRGBColorSpace);
    if (scene.fog.isFogExp2) scene.fog.density = 0.00082 + 0.003 * sky.mist;
    else scene.fog.far = 230 - 143 * sky.mist;
    if (original.background) scene.background.copy(scene.fog.color);
    sunlight.position.copy(sun);
    const direct = day * (1 - 0.9 * overcast) * (0.58 + 0.42 * high);
    sunlight.color.setRGB(1, 0.48 + 0.48 * high, 0.26 + 0.58 * high);
    sunlight.intensity = 2.3 * direct;
    fill.intensity = 0.2 + 1.55 * day + exposure * 1.32;
    fill.color.setRGB(0.48 + 0.37 * day, 0.66 + 0.24 * day, 1);
    if (shared) {
      shared.dynamicSky.value = 1;
      if (shared.lowLight) shared.lowLight.value = exposure;
      shared.rain.value = sky.rain;
      shared.mist.value = sky.mist;
      shared.fogC.value.copy(tint);
      shared.directC.value
        .set(1, 0.58 + 0.35 * high, 0.29 + 0.55 * high)
        .multiplyScalar(direct);
      shared.ambientC.value.set(
        0.11 + 0.36 * day + 0.51 * exposure,
        0.17 + 0.39 * day + 0.54 * exposure,
        0.28 + 0.38 * day + 0.58 * exposure,
      );
      shared.skyTint.value
        .set(
          0.08 + 0.98 * day + exposure * 0.35,
          0.13 + day * (0.59 + 0.29 * high) + exposure * 0.4,
          0.23 + day * (0.25 + 0.53 * high) + exposure * 0.42,
        )
        .multiplyScalar(1 - 0.26 * overcast);
    }
  };
}

// An inexpensive local volume of rain, advected by accumulated simulated
// wind. Keep coordinates world-relative when the camera changes direction.
export function precipitation(scene, quality, reduced) {
  let mesh;
  const counts = [440, 980, 1800];
  return (sky, wind, detail = quality) => {
    if (!sky?.rain || reduced) {
      if (mesh) mesh.visible = false;
      return;
    }
    if (!mesh) {
      const count = counts[2];
      const vertices = new Float32Array(count * 6);
      let seed = 9257;
      const random = () =>
        (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      for (let i = 0; i < count; i++) {
        const x = random() * 24,
          y = random() * 18,
          z = random() * 24;
        vertices.set([x, y, z, x, y, z], 6 * i);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(vertices, 3));
      const mat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          drift: { value: new T.Vector3() },
          direction: { value: new T.Vector3() },
          opacity: { value: 0 },
        },
        vertexShader: `
        uniform vec3 drift,direction;
        varying float fade;
        void main(){
          vec3 bounds=vec3(24.,18.,24.);
          vec3 delta=mod(position+drift-cameraPosition+0.5*bounds,bounds)-0.5*bounds;
          float d=length(delta);
          fade=smoothstep(.45,2.,d)*(1.-smoothstep(7.,12.,d));
          vec3 p=delta+cameraPosition+direction*float(gl_VertexID%2);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
        fragmentShader: `
        uniform float opacity; varying float fade;
        void main(){gl_FragColor=vec4(.81,.90,1.,opacity*fade);}`,
      });
      mesh = new T.LineSegments(geo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      scene.add(mesh);
    }
    mesh.geometry.setDrawRange(0, 2 * counts[detail]);
    mesh.visible = true;
    const u = mesh.material.uniforms;
    u.drift.value.set(sky.windX, -8.5 * sky.now, sky.windZ);
    u.direction.value.set(wind.x, wind.y - 8.5, wind.z).multiplyScalar(0.022);
    u.opacity.value = sky.rain * (0.18 + 0.26 * clamp(sky.sun + 0.25));
  };
}
