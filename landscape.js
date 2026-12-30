import { skyLighting } from "./weather-view.js";
import {swellVertex} from "./parks/traffic.js";
import { terrainPatches,terrainDetail } from "./terrain-mesh.js";
import * as T from "three";
import { clamp } from "./physics.js";
import { rng, worlds } from "./world.js";
import { areas } from "./survey.js";
import { vegetation } from "./vegetation.js";
import {
  lightingGLSL,
  skySource,
  groundVS,
  groundFS,
  oceanFS,
} from "./surfaces.js";
const v = (...a) => new T.Vector3(...a);
const colors = (hex) =>
  v(hex >> 16, (hex >> 8) & 255, hex & 255).multiplyScalar(1 / 255);

function noiseTexture() {
  const values = new Uint8Array(256 * 256 * 4),
    random = rng(1571);
  for (let i = 0; i < values.length; i++) values[i] = random() * 256;
  const t = new T.DataTexture(values, 256, 256);
  t.generateMipmaps = true;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
function outcrops(scene, stones, shared) {
  const m = new T.Object3D(),
    rand = rng(742);
  const material = new T.ShaderMaterial({
    uniforms: shared,
    defines: { INSTANCED_ROCK: 1, STONE_ONLY: 1 },
    vertexShader: groundVS,
    fragmentShader: groundFS,
  });
  const rocks = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    material,
    stones.length,
  );
  stones.forEach(([x, y, z, r], i) => {
    m.position.set(x, y - r * 0.14, z);
    m.scale.set((0.78 + rand() * 0.62) * r, (0.54 + rand() * 0.39) * r, r);
    m.rotation.set(rand() * 0.67, rand() * 6.28, rand() - 0.5);
    m.updateMatrix();
    rocks.setMatrixAt(i, m.matrix);
  });
  const group = new T.Group();
  group.add(rocks);
  scene.add(group);
}

export async function landscape(
  scene,
  id,
  land,
  quality,
  course,
  light = id,
  grade = 1,
) {
  const { N, coords, heights, ground } = land;
  const world = worlds[id],
    area = areas[id],
    loader = new T.TextureLoader();
  const [sky, gravel, rock, sand, photo, horizon, wood, twig, mask, leafFloor] =
    await Promise.all(
      [
        worlds[light === 3 ? 2 : light].sky,
        world.ground,
        world.rock,
        "aerial_beach_01",
        land.real ? "/land/area" + id : null,
        land.real ? "/land/horizon" + id : null,
        "fir_tree_01_bark_diff",
        "fir_tree_01_twig_diff",
        "fir_tree_01_twig_alpha",
        id === 1 ? "red_sand" : "leafy_grass",
      ].map(async (file) => {
        if (!file) return null;
        let tex = await loader.loadAsync(
          (file.startsWith("/") ? file : "/terrain/" + file) + ".jpg",
        );
        if (!file.startsWith("/")) tex.wrapS = tex.wrapT = T.RepeatWrapping;
        tex.anisotropy = [1, 2, 4][quality];
        return tex;
      }),
    );
  const sun = v(-0.58, [0.36, 0.254, 1.32, 0.85][light], -0.83).normalize();
  const fog = [0xc3ced6, 0xeec3a2, 0xb8d4eb, 0xb7c3c7][light];
  const seaFloor = new T.DataTexture(
    heights,
    N + 1,
    N + 1,
    T.RedFormat,
    T.FloatType,
  );
  seaFloor.needsUpdate = true;
  const shared = {
    sky: { value: sky },
    lowLight: { value: 0 },
    vibrance: { value: [0, 0.65, 1][grade] ?? 0.65 },
    fastShadow: { value: quality < 2 ? 1 : 0 },
    sun: { value: sun },
    offset: { value: [0.967, 0.958, 0.946, 0.946][light] },
    directC: {
      value: [
        v(1.11, 0.92, 0.69),
        v(1.04, 0.79, 0.59),
        v(0.86, 0.85, 0.79),
        v(0.23, 0.22, 0.21),
      ][light],
    },
    ambientC: {
      value: [
        v(0.46, 0.55, 0.65),
        v(0.59, 0.55, 0.57),
        v(0.45, 0.56, 0.66),
        v(0.72, 0.78, 0.83),
      ][light],
    },
    mist: { value: light === 3 ? 1 : 0 },
    clock: { value: 0 },
    rain: { value: 0 },
    dynamicSky: { value: 0 },
    skyTint: { value: v(1, 1, 1) },
    rotorFlow: { value: new T.Vector4() },
    breeze: { value: new T.Vector2(world.speed, 0) },
    leafFloor: { value: leafFloor },
    wood: { value: wood },
    twig: { value: twig },
    mask: { value: mask },
    horizon: { value: horizon || sand },
    gravel: { value: gravel },
    rock: { value: rock },
    sand: { value: sand },
    aerial: { value: photo || sand },
    extent: { value: land.real ? area.width : 0 },
    biome: { value: id },
    fogC: { value: colors(fog) },
    shadeMap: { value: null },
    texel: { value: 0 },
    shadowVP: { value: new T.Matrix4() },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(4270, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: shared,
      vertexShader:
        "varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}",
      fragmentShader:
        lightingGLSL +
        skySource +
        " varying vec3 dir;void main(){gl_FragColor=vec4(finishColor(panorama(normalize(dir))),1.);}",
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -3;
  scene.add(dome);
  let geo = new T.PlaneGeometry(1, 1, N, N);
  geo.rotateX(-Math.PI / 2);
  const a = geo.attributes.position,
    shade = new Float32Array(a.count);
  for (let k = 0; k < a.count; k++) {
    const x = coords[k % (N + 1)],
      z = coords[Math.floor(k / (N + 1))],
      h = heights[k];
    a.setXYZ(k, x, h, z);
    let horizon = 0;
    if (Math.abs(x) <= ground.half && Math.abs(z) <= ground.half)
      for (let j = 9; j < 610; j *= Math.max(Math.abs(x),Math.abs(z))<1100?1.72:2.85) {
        const u = x + j * sun.x,
          w = z + j * sun.z;
        if (Math.max(Math.abs(u), Math.abs(w)) > ground.half+60) break;
        horizon = Math.max(
          horizon,
          clamp((ground(u, w) - h - j * sun.y) / (0.19 * j)),
        );
      }
    shade[k] = 1 - horizon * 0.81;
  }
  geo.setAttribute("shadow", new T.BufferAttribute(shade, 1));
  geo.computeVertexNormals();
  const terrain = terrainPatches(
    geo,
    N,
    new T.ShaderMaterial({
      uniforms: shared,
      vertexShader: groundVS,
      fragmentShader: groundFS,
    }),
  );
  const levels=terrainDetail(terrain,N);
  scene.add(terrain);
  const waterTarget = new T.WebGLRenderTarget(
    quality === 2 ? 768 : 384,
    quality === 2 ? 432 : 216,
  );
  const mirrorCam = new T.PerspectiveCamera(),
    mirrorVP = new T.Matrix4();
  const wash = new T.Vector4(),
    speedXZ = new T.Vector2();
  // Dense local water rings follow the eye on a snapped grid. The outer
  // rings extend beyond every shoreline, including from the far corner.
  const ocean = id===2;
  const sea=new T.PlaneGeometry(2,2,ocean?144:1,ocean?144:1).rotateX(-Math.PI/2);
  const vertices=sea.attributes.position;
  const offset=a=>ocean?216*a+Math.sign(a)*12*Math.max(0,Math.abs(a)*72-48)**2:a*7300;
  for(let j=0;j<vertices.count;j++)vertices.setXYZ(j,offset(vertices.getX(j)),0,offset(vertices.getZ(j)));
  const origin=new T.Vector2();
  const water = new T.Mesh(
    sea,
    new T.ShaderMaterial({
      uniforms: {
        ...shared,
        gridSize: { value: N + 1 },
        seaFloor: { value: seaFloor },
        origin:{value:origin},
        surf: { value: id === 2 ? 1 : 0 },
        wash: { value: wash },
        speedXZ: { value: speedXZ },
        noiseMap: { value: noiseTexture() },
        mirrorMap: { value: waterTarget.texture },
        mirrorVP: { value: mirrorVP },
        reflecting: { value: quality > 0 ? 1 : 0 },
        base: { value: colors(land.real ? area.water : world.water) },
      },
      vertexShader:swellVertex,
      fragmentShader: oceanFS,
    }),
  );
  water.frustumCulled=false;
  scene.add(water);
  scene.fog = new T.FogExp2(fog, light === 3 ? 0.0036 : 0.00082);
  const sunlight = new T.DirectionalLight(
    [0xffd398, 0xffad74, 0xfff9e2, 0xe3e8ed][light],
    light === 3 ? 0.57 : 2.28,
  );
  sunlight.position.copy(sun);
  const fill = new T.HemisphereLight(0xe0eeff, 0x977e63, 1.63);
  scene.add(sunlight, fill);
  const illuminate = skyLighting(scene, sunlight, fill, shared);
  const forest = vegetation(
    scene,
    id,
    land,
    course,
    photo,
    area.width,
    quality,
    shared,
  );
  outcrops(scene, forest.stones, shared);
  // Reuse one orthographic depth atlas including cutout foliage.
  // Update only when the sun direction changes appreciably.
  let atlas;
  const bakedSun = new T.Vector3();
  function bake(renderer) {
    const size = quality === 2 ? 3072 : 1536;
    bakedSun.copy(sun);
    atlas ??= new T.WebGLRenderTarget(size, size, {
      depthTexture: new T.DepthTexture(size, size),
    });
    atlas.depthTexture.compareFunction = T.LessEqualCompare;
    atlas.depthTexture.magFilter = atlas.depthTexture.minFilter =
      T.LinearFilter;
    const extent = ground.half * Math.SQRT2 + 120;
    const eye = new T.OrthographicCamera(-extent, extent, extent, -extent, 1, 12000);
    eye.position.copy(sun).multiplyScalar(5800);
    eye.lookAt(0, 0, 0);
    eye.updateMatrixWorld();
    shared.shadowVP.value.multiplyMatrices(
      eye.projectionMatrix,
      eye.matrixWorldInverse,
    );
    dome.visible = water.visible = false;
    // Detach the previous sampler before drawing back to the same texture.
    shared.shadeMap.value = null;
    shared.texel.value = 0;
    renderer.setRenderTarget(atlas);
    // The shadow map spans the world. Camera-local detail has no place
    // in that cache and could imprint stale shadows after the camera moves.
    forest.fine.visible = false;
    try {
      renderer.render(scene, eye);
    } finally {
      forest.fine.visible = true;
    }
    renderer.setRenderTarget(null);
    shared.shadeMap.value = atlas.depthTexture;
    shared.texel.value = 1 / size;
    dome.visible = water.visible = true;
  }
  return {
    display(next, color) {
      shared.vibrance.value = [0, 0.65, 1][color];
      if (next === quality) return;
      quality = next;
      shared.fastShadow.value = quality < 2 ? 1 : 0;
      shared.shadeMap.value = null;
      shared.texel.value = 0;
      atlas?.dispose();
      atlas = null;
      water.material.uniforms.reflecting.value = quality > 0 ? 1 : 0;
      waterTarget.setSize(quality === 2 ? 768 : 384, quality === 2 ? 432 : 216);
      forest.setQuality(quality);
    },
    photo: photo?.image,
    clearLaunch: forest.clearLaunch,
    items: forest.items,
    stones: forest.stones,
    prepare(stuff) {
      if (stuff.cliffs) {
        stuff.cliffs.material.dispose();
        stuff.cliffs.material = new T.ShaderMaterial({
          uniforms: shared,
          side: T.DoubleSide,
          defines: { STACK: 1, STONE_ONLY: 1 },
          vertexShader: groundVS,
          fragmentShader: groundFS,
        });
      }
    },
    dispose() {
      levels.dispose();
      forest.dispose();
      waterTarget.dispose();
      atlas?.dispose();
    },
    reflect(renderer, cam, t, active, sim) {
      illuminate(sim?.director, sim?.o?.night);
      shared.clock.value = t;
      if (sim) {
        shared.rotorFlow.value.set(
          sim.p.x,
          sim.p.y,
          sim.p.z,
          Math.max(0, sim.up.y) * Math.min(1, sim.motor * 2),
        );
        shared.breeze.value.set(sim.wind.x, sim.wind.z);
        wash.set(
          sim.p.x,
          sim.p.z,
          Math.exp(-Math.max(0, sim.p.y) * 1.45) *
            Math.min(1.45, sim.throttle * 3),
          0,
        );
        speedXZ.set(sim.v.x, sim.v.z);
      }
      if(ocean)origin.set(Math.round(cam.position.x/3)*3,Math.round(cam.position.z/3)*3);
      const wet=levels.update(cam,quality);
      // Refresh the depth atlas at intervals as the sun moves.
      if (quality && (!atlas || bakedSun.dot(sun) < 0.995)) bake(renderer);
      forest.update(cam);
      const reflections = wet && quality > 0 && sim?.o?.reflections !== 0;
      water.material.uniforms.reflecting.value = reflections ? 1 : 0;
      if (!reflections || !active) return;
      // The mirrored layer is a cache, including its own view/projection.
      // Avoid the pass when the entire viewing cone is above the water.
      const diagonal = Math.atan(
        Math.tan((cam.fov * Math.PI) / 360) * Math.hypot(1, cam.aspect),
      );
      if (
        cam.position.y > 0 &&
        -cam.matrixWorld.elements[9] > Math.sin(diagonal)
      )
        return;
      mirrorCam.copy(cam);
      mirrorCam.position.y *= -1;
      mirrorCam.quaternion.x *= -1;
      mirrorCam.quaternion.z *= -1;
      mirrorCam.updateMatrixWorld(true);
      mirrorVP.multiplyMatrices(
        mirrorCam.projectionMatrix,
        mirrorCam.matrixWorldInverse,
      );
      water.visible = false;
      // Apply the display grade once, on the final water surface.
      const amount = shared.vibrance.value;
      shared.vibrance.value = 0;
      renderer.setRenderTarget(waterTarget);
      // Reflections only need the base forest. The additional near-camera
      // branches and streamed grass would otherwise be submitted twice.
      forest.fine.visible = false;
      try {
        renderer.render(scene, mirrorCam);
      } finally {
        forest.fine.visible = true;
      }
      renderer.setRenderTarget(null);
      shared.vibrance.value = amount;
      water.visible = true;
    },
  };
}
