import { materialLoader, loadRadiance } from "./parks/materials.js";
import { grounding } from "./parks/grounding.js";
import { rotorWash } from "./parks/wash.js";
import { liftFraction, rotorEffect } from "./parks/interaction.js";
import {crag} from "./parks/organic.js";
import { waterVisibility } from "./water-visibility.js";
import { groundDetails, airDetails } from "./parks/atmosphere.js";
import {
  graphics,
  adaptiveDetail,
  skyProbe,
  contactMap,
  contactDisc,
} from "./parks/graphics.js";
import { skyLighting } from "./weather-view.js";
import { WaterField, shelf } from "./parks/water.js";
import { terrainPatches, terrainDetail } from "./terrain-mesh.js";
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
  oceanFS, swellVertex,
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
function outcrops(scene, stones, shared, detail, sandstone) {
  const m = new T.Object3D(),
    rand = rng(742);
  const material = new T.ShaderMaterial({
    uniforms: shared,
    defines: { INSTANCED_ROCK: 1, STONE_ONLY: 1 },
    vertexShader: groundVS,
    fragmentShader: groundFS,
  });
  // Preserve the deterministic transform sequence, then group by location.
  // One dynamic upload replaces drawing thousands of off-screen stones.
  const cell = 190,
    bins = new Map(),
    last = new T.Vector3(Infinity, Infinity, Infinity);
  for (const [x, y, z, r] of stones) {
    m.position.set(x, y - r * 0.14, z);
    m.scale.set((0.78 + rand() * 0.62) * r, (0.54 + rand() * 0.39) * r, r);
    m.rotation.set(rand() * 0.67, rand() * 6.28, rand() - 0.5);
    m.updateMatrix();
    const col = Math.floor(x / cell),
      row = Math.floor(z / cell),
      key = row * 1000 + col;
    if (!bins.has(key))
      bins.set(key, {
        x: (col + 0.5) * cell,
        z: (row + 0.5) * cell,
        matrices: [],
      });
    bins.get(key).matrices.push(...m.matrix.elements);
  }
  // Cache the transform-dependent part of each conservative bound.
  for (const b of bins.values()) {
    const src = b.matrices = new Float32Array(b.matrices);
    b.radii = new Float64Array(src.length / 16);
    for (let j=0; j<src.length; j+=16)
      b.radii[j/16] = 1.41*Math.hypot(src[j+8],src[j+9],src[j+10]);
  }
  const bounds=new T.Sphere(),frustum=new T.Frustum(),vp=new T.Matrix4();
  const prevQ=new T.Quaternion();
  const rocks = new T.InstancedMesh(
    crag(1,[1,2,3,4][detail],3,sandstone),
    material,
    stones.length,
  );
  rocks.instanceMatrix.setUsage(T.DynamicDrawUsage);
  rocks.name = "Local rocks";
  rocks.count = 0;
  const group = new T.Group();
  group.add(rocks);
  scene.add(group);
  let previous, fov, aspect;
  return (camera, quality, mirror=null, depth=false) => {
    const p=camera.position;
    if (!mirror && !depth && previous === quality && last.distanceToSquared(p) < 1 && fov===camera.fov && aspect===camera.aspect && Math.abs(prevQ.dot(camera.quaternion))>.9999)return;
    prevQ.copy(camera.quaternion);fov=camera.fov;aspect=camera.aspect;
    if(!depth){const eye=mirror??camera;frustum.setFromProjectionMatrix(vp.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));}
    last.copy(p);
    previous = mirror||depth?undefined:quality;
    const range = [240, 415, 680, 870][quality] + cell * 0.71 + 28;
    let i = 0;
    for (const b of bins.values()) {
      if ((p.x - b.x) ** 2 + (p.z - b.z) ** 2 > range ** 2) continue;
      const src=b.matrices,dst=rocks.instanceMatrix.array;
      for(let j=0;j<src.length;j+=16){
        const c=bounds.center.set(src[j+12],src[j+13],src[j+14]);
        bounds.radius=1.05+.03*c.distanceTo(p)+b.radii[j/16];
        if(!depth&&!frustum.intersectsSphere(bounds))continue;
        for(let k=0;k<16;k++)dst[i++]=src[j+k];
      }
    }
    rocks.count = i / 16;
    if (i) {
      const attr = rocks.instanceMatrix;
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, i);
      attr.needsUpdate = true;
      rocks.frustumCulled=false;
    }
  };
}

export async function landscape(
  scene,
  id,
  land,
  quality,
  course,
  light = id,
  grade = 1,
  tier = graphics({ quality }),
  parkOptions = {},
) {
  const { N, coords, heights, ground } = land;
  const world = worlds[id],
    area = areas[id],
    load = materialLoader(parkOptions.renderer,quality);
  const [
    sky,
    gravel,
    rock,
    sand,
    photo,
    horizon,
    wood,
    leafFloor,
    rockSurface,
    soilSurface,
    radiance,
    pavement,
    aggregate,
    cragMap,
    plantSheet,
  ] = await Promise.all(
    [
      worlds[light === 3 ? 2 : light].sky,
      world.ground,
      world.rock,
      "aerial_beach_01",
      land.real ? "/land/area" + id : null,
      land.real ? "/land/horizon" + id : null,
      "fir_tree_01_bark_diff",
      id === 1 ? "red_sand" : "leafy_grass",
      world.rock + "_surface",
      world.ground + "_surface",
      "@radiance",
      id===1 && quality>0 ? "asphalt_02" : null,
      id===1 && quality>0 ? "asphalt_02-n" : null,
      id === 1 ? "marble_cliff_03_crag" : "marble_cliff_01_crag",
      "plants",
    ].map(async (file) => {
      if (!file) return null;
      if (file === "@radiance") return loadRadiance(worlds[light === 3 ? 2 : light].sky, quality);
      let tex;
      try {
        tex = await load(file);
      } catch (err) {
        console.warn("Fallback surface", file, err.message);
        tex = new T.DataTexture(
          new Uint8Array(
            /_surface$|_crag$|^plants$/.test(file)
              ? [128, 128, 191, 255]
              : [118, 124, 123, 255],
          ),
          1,
          1,
        );
        tex.needsUpdate = true;
      }
      if (!file.startsWith("/")) tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.anisotropy = [1, 2, 4, 6][quality];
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
  const air = rotorWash((x, z) => Math.max(0, ground(x, z)));
  const shared = {
    sky: { value: sky },
    skyRadiance: { value: radiance ?? sky },
    useRadiance: { value: 0 },
    skyLight: { value: new T.Color() },
    rockSurface: { value: rockSurface },
    cragMap: { value: cragMap },
    plantSheet: { value: plantSheet },
    soilSurface: { value: soilSurface },
    pavement: {value:pavement},
    aggregate: {value:aggregate},
    ambientMap: { value: null },
    diameter: { value: 2 * ground.half },
    detailLevel: { value: quality },
    lowLight: { value: 0 },
    linearTarget: { value: 0 },
    vibrance: { value: [0, 0.65, 1][grade] ?? 0.65 },
    fastShadow: { value: tier.shadow < 2 ? 1 : 0 },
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
    cloudTravel: { value: new T.Vector2() },
    cloudShade: { value: 0 },
    wetness: { value: 0 },
    valleyMist: { value: 0 },
    nearShade: { value: null },
    nearArea: { value: new T.Vector3() },
    nightSky: { value: 0 },
    skyMotion: { value: globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches?0:1 },
    aurora: { value: 0 },
    skyTint: { value: v(1, 1, 1) },
    rotorFlow: { value: new T.Vector4() },
    ...air.uniforms,
    breeze: { value: new T.Vector2(world.speed, 0) },
    leafFloor: { value: leafFloor },
    wood: { value: wood },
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
        "varying vec3 dir;void main(){dir=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}",
      fragmentShader:
        lightingGLSL +
        skySource +
        " varying vec3 dir;void main(){gl_FragColor=vec4(finishColor(panorama(normalize(dir))),1.);}",
    }),
  );
  dome.frustumCulled = false;
  // Draw the sky at far depth after opaque land. Hardware early-Z can
  // reject covered fragments before the panorama and cloud shader runs.
  dome.renderOrder = 10;
  dome.name = "Sky";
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
      for (
        let j = 9;
        j < 610;
        j *= Math.max(Math.abs(x), Math.abs(z)) < 1100 ? 1.72 : 2.85
      ) {
        const u = x + j * sun.x,
          w = z + j * sun.z;
        if (Math.max(Math.abs(u), Math.abs(w)) > ground.half + 60) break;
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
  // Occlude expensive material work with buildings and foreground props.
  for (const patch of [terrain,...terrain.children]) patch.renderOrder=2;
  const horizonMaterial=land.real?null:new T.ShaderMaterial({
    uniforms:shared, defines:{DISTANT_ONLY:1},vertexShader:groundVS,fragmentShader:groundFS,
  });
  const mirrorGround=land.real?null:new T.ShaderMaterial({
    uniforms:shared, defines:{BELOW_WATER_VIEW:1},vertexShader:groundVS,fragmentShader:groundFS,
  });
  const levels = terrainDetail(terrain, N, horizonMaterial, scene);
  terrain.name = "Terrain";
  scene.add(terrain);
  const waterTarget = new T.WebGLRenderTarget(
    tier.water === 2 ? 768 : 384,
    tier.water === 2 ? 432 : 216,
  );
  const mirrorCam = new T.PerspectiveCamera(),
    mirrorVP = new T.Matrix4();
  const wash = new T.Vector4(),
    speedXZ = new T.Vector2();
  // Dense local water rings follow the eye on a snapped grid. The outer
  // rings extend beyond every shoreline, including from the far corner.
  const ocean = id === 2;
  const previewSea = new WaterField(id,ground);
  const table = new T.DataTexture(shelf,128,1,T.RGBAFormat,T.FloatType);
  table.needsUpdate=true;
  const side = ocean ? 144 : 112;
  const sea = new T.PlaneGeometry(2,2,side,side).rotateX(-Math.PI/2);
  const vertices = sea.attributes.position;
  const offset = (a) => {
    const i = Math.round(Math.abs(a)*side/2);
    // 25 cm sampling across the centre. Wider rings resolve long swell.
    const j=Math.max(0,i-32), k=Math.max(0,i-side/2+10);
    return Math.sign(a)*(.25*i+.11*j*j+7.3*k**3);
  };
  for (let j = 0; j < vertices.count; j++)
    vertices.setXYZ(j, offset(vertices.getX(j)), 0, offset(vertices.getZ(j)));
  const origin = new T.Vector2();
  const updateSea = waterVisibility(sea,side);
  const water = new T.Mesh(
    sea,
    new T.ShaderMaterial({
      uniforms: {
        ...shared,
        gridSize: { value: N + 1 },
        seaFloor: { value: seaFloor },
        shoalTable: { value: table },
        waves: { value: previewSea.modes },
        waveHeight: { value: 0 },
        seaWind: { value: new T.Vector2() },
        extinction: { value: [v(.33,.115,.17),v(.28,.39,.65),v(.3,.088,.056)][id] },
        origin: { value: origin },
        surf: { value: id === 2 ? 1 : 0 },
        wash: { value: wash },
        speedXZ: { value: speedXZ },
        noiseMap: { value: noiseTexture() },
        mirrorMap: { value: waterTarget.texture },
        mirrorVP: { value: mirrorVP },
        reflecting: { value: tier.water > 0 ? 1 : 0 },
        base: { value: colors(land.real ? area.water : world.water) },
      },
      vertexShader: swellVertex,
      fragmentShader: oceanFS,
      // Blends into the sand over the last few centimetres of depth.
      transparent: true,
    }),
  );
  water.renderOrder = -4;
  water.frustumCulled = false;
  water.name = "Water";
  scene.add(water);
  scene.fog = new T.FogExp2(fog, light === 3 ? 0.0036 : 0.00082);
  const sunlight = new T.DirectionalLight(
    [0xffd398, 0xffad74, 0xfff9e2, 0xe3e8ed][light],
    light === 3 ? 0.57 : 2.28,
  );
  sunlight.position.copy(sun);
  const fill = new T.HemisphereLight(0xe0eeff, 0x977e63, 1.63);
  scene.add(sunlight, fill);
  const probe = skyProbe(scene, light),
    contact = contactDisc(scene, ground);
  const illuminate = skyLighting(scene, sunlight, fill, shared);
  const forest = vegetation(
    scene,
    id,
    land,
    course,
    photo,
    area.width,
    tier.vegetation,
    shared,
  );
  const rockBatches = outcrops(scene, forest.stones, shared, quality, id === 1);
  const details = groundDetails(scene, id, ground),
    particles = airDetails(scene, id, ground, shared, undefined, undefined, undefined, air);
  const depthOnly = new T.MeshDepthMaterial();
  depthOnly.colorWrite = false;
  // Procedural trees use packed branch parameters as vertices. Their
  // material has to perform that expansion in the sun pass too.
  forest.group.traverse((node) => {
    if (node.material) node.material.allowOverride = false;
  });
  const omit = [];
  scene.traverse((node) => {
    if (
      node.name === "Cascade" ||
      node.name === "Wind particles" ||
      node.name === "Rotor spray and dust" ||
      node.name === "Understory" ||
      node.name === "Near contact"
    )
      omit.push(node);
  });

  // Reuse one orthographic depth atlas including cutout foliage.
  // Update only when the sun direction changes appreciably.
  let atlas,
    mirrorReady = false,
    choose = adaptiveDetail(tier);
  const ferry = new T.Vector4(),
    speedboat = new T.Vector4();
  water.material.uniforms.ferry = { value: ferry };
  water.material.uniforms.speedboat = { value: speedboat };
  function boat(v, actor) {
    if (actor) v.set(actor.position.x, actor.position.z, actor.cos, -actor.sin);
    else v.set(0, 0, 0, 0);
  }
  let selectCliffs, base;
  function hideTransient(depth=false) {
    selectCliffs?.(depth ? null : mirrorCam);
    levels.coarse(true,depth?null:mirrorGround,depth?null:mirrorCam);
    forest.fine.visible = false;
    forest.secondary(true,depth,depth?null:mirrorCam);
    for (const m of omit) {
      m.userData.savedVisible = m.visible;
      m.visible = false;
    }
  }
  function restoreTransient() {
    levels.coarse(false);
    forest.secondary(false);
    forest.fine.visible = true;
    for (const m of omit) m.visible = m.userData.savedVisible;
  }
  const bakedSun = new T.Vector3();
  const lastMirror = new T.Vector3(), lastRotation = new T.Quaternion();
  let lastMirrorTime=-Infinity, lastMirrorFov, lastMirrorAspect;
  function bake(renderer) {
    const size = Math.min(
      tier.shadow === 2 ? 3072 : 1536,
      renderer.capabilities?.maxTextureSize || 3072,
      renderer.capabilities?.maxRenderbufferSize || 3072,
    );
    bakedSun.copy(sun);
    atlas ??= new T.WebGLRenderTarget(size, size, {
      depthTexture: new T.DepthTexture(size, size),
    });
    atlas.depthTexture.compareFunction = T.LessEqualCompare;
    atlas.depthTexture.magFilter = atlas.depthTexture.minFilter =
      T.LinearFilter;
    const extent = ground.half * Math.SQRT2 + 120;
    const eye = new T.OrthographicCamera(
      -extent,
      extent,
      extent,
      -extent,
      1,
      12000,
    );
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
    hideTransient(true);
    const transit = scene.children.filter(
      (node) => (node.name === "Moving transport"||node.name==="Cliff depth"||node.userData.sighting) && node.visible,
    );
    for (const node of transit) node.visible = false;
    const previous = scene.overrideMaterial;
    scene.overrideMaterial = depthOnly;
    try {
      renderer.render(scene, eye);
    } finally {
      scene.overrideMaterial = previous;
      for (const node of transit) node.visible = true;
      restoreTransient();
      renderer.setRenderTarget(null);
      dome.visible = water.visible = true;
    }
    shared.shadeMap.value = atlas.depthTexture;
    shared.texel.value = 1 / size;
    dome.visible = water.visible = true;
  }
  return {
    display(next, color, options = graphics({ quality: next })) {
      shared.vibrance.value = [0, 0.65, 1][color];
      const former = tier;
      tier = options;
      choose = adaptiveDetail(tier);
      shared.detailLevel.value = next;
      if (former.vegetation !== tier.vegetation)
        forest.setQuality(tier.vegetation);
      for (const tex of [
        sky,
        gravel,
        rock,
        sand,
        leafFloor,
        wood,
        rockSurface,
        soilSurface,
      ]) {
        const value = [1, 2, 4, 6][next];
        if (tex.anisotropy !== value) {
          tex.anisotropy = value;
          tex.needsUpdate = true;
        }
      }
      if (
        former.shadow === tier.shadow &&
        former.water === tier.water &&
        next === quality
      )
        return;
      quality = next;
      shared.fastShadow.value = tier.shadow < 2 ? 1 : 0;
      shared.shadeMap.value = null;
      shared.texel.value = 0;
      atlas?.dispose();
      atlas = null;
      water.material.uniforms.reflecting.value = tier.water > 0 ? 1 : 0;
      mirrorReady = false;
      waterTarget.setSize(
        tier.water === 2 ? 768 : 384,
        tier.water === 2 ? 432 : 216,
      );
    },
    invalidate() {
      shared.shadeMap.value=null;
      shared.texel.value=0;
      atlas?.dispose();
      atlas=null;
      mirrorReady=false;
      water.material.uniforms.reflecting.value=0;
    },
    linearOutput(on) {
      shared.linearTarget.value = on ? 1 : 0;
    },
    detailCount: details.size,
    photo: photo?.image,
    clearLaunch: forest.clearLaunch,
    items: forest.items,
    stones: forest.stones,
    prepare(stuff) {
      shared.ambientMap.value = contactMap(
        ground.half,
        { ...forest, ground },
        stuff.boxes,
      );
      base = grounding(ground, {
        trees: forest.items.map(([x, , z, h]) => [x, z, h * 0.03, h]),
        stones: forest.stones.map(([x, , z, r]) => [x, z, r]),
        boxes: stuff.boxes,
      });
      Object.assign(shared.nearShade, base.uniforms.nearShade);
      shared.nearArea.value = base.uniforms.nearArea.value;
      stuff.updateDistricts?.bindSurfaces(shared, groundVS, groundFS);
      selectCliffs = stuff.updateDistricts?.selectCliffs;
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
      radiance?.dispose();
      pavement?.dispose();
      aggregate?.dispose();
      depthOnly.dispose();
      details.dispose();
      levels.dispose();
      horizonMaterial?.dispose();
      mirrorGround?.dispose();
      forest.dispose();
      table.dispose();
      base?.dispose();
      seaFloor.dispose();
      waterTarget.dispose();
      atlas?.dispose();
    },
    reflect(renderer, cam, t, active, sim, scale = 1, actors) {
      const current = choose(scale);
      shared.detailLevel.value = current.quality;
      shared.useRadiance.value = radiance && current.post ? 1 : 0;
      shared.fastShadow.value = tier.shadow < 2 || current !== tier ? 1 : 0;
      if (ocean) {
        boat(ferry, actors?.[0]);
        boat(speedboat, actors?.[1]);
      }
      illuminate(sim?.director, sim?.o?.night);
      const weather = sim?.director;
      // Without live weather the fair-weather clouds drift on a light breeze.
      if (weather) shared.cloudTravel.value.set(weather.windX * 1.6, weather.windZ * 1.6);
      else shared.cloudTravel.value.set(4.6 * t, 1.9 * t);
      const bright = weather ? clamp(weather.sun * 5) * (1 - clamp(weather.rain * 1.3 + weather.mist)) : light === 3 ? 0 : 1;
      shared.cloudShade.value = current.effects && current.quality > 0 ? 0.62 * bright : 0;
      shared.wetness.value = weather ? Math.max(weather.rain, weather.wet ?? 0) : 0;
      shared.valleyMist.value = current.effects ? (weather ? weather.morning : light === 0 && id !== 1 ? 0.5 : 0) : 0;
      scene.userData.solarDirection = sun;
      scene.userData.solarPower = weather
        ? clamp(weather.sun*6)*(1-clamp(weather.rain*.9+weather.mist*.7))
        : (light===3?0:1);
      shared.nightSky.value = weather ? clamp(-weather.sun * 4) : (light===3?1:0);
      shared.aurora.value = id===0 && parkOptions.aurora!==false && current.effects && current.quality>0 ? .82 : 0;
      const skySource = probe(sim?.director);
      shared.skyLight.value
        .copy(skySource.color)
        .multiplyScalar(skySource.intensity);
      contact(sim);
      shared.clock.value = t;
      air.update(sim, t);
      air.passing(actors, cam.position);
      const field = sim?.water ?? previewSea;
      if (field===previewSea) field.setWind(sim?.wind.x??0,sim?.wind.z??0);
      const uniforms=water.material.uniforms;
      uniforms.waves.value=field.pack(t);
      uniforms.waveHeight.value=field.hs;
      uniforms.seaWind.value.set(field.x,field.z);
      if (!sim) {
        wash.set(0, 0, 0, 1);
        shared.rotorFlow.value.set(0, 0, 0, 0);
        shared.breeze.value.set(0, 0);
        speedXZ.set(0, 0);
      } else {
        shared.rotorFlow.value.set(
          sim.p.x,
          sim.p.y,
          sim.p.z,
          Math.min(1, liftFraction(sim)),
        );
        shared.breeze.value.set(sim.wind.x, sim.wind.z);
        if (current.effects && sim.p.y < 6 && ground(sim.p.x, sim.p.z) < 0)
          rotorEffect(wash, sim, field.height(sim.p.x, sim.p.z, t));
        else wash.set(0, 0, 0, 1);
        speedXZ.set(sim.v.x, sim.v.z);
      }
      origin.set(Math.round(cam.position.x * 4) / 4, Math.round(cam.position.z * 4) / 4);
      updateSea(cam,origin);
      const wet = levels.update(cam, current.quality, current.water);
      // Refresh the depth atlas at intervals as the sun moves.
      base?.update(cam.position, current.quality > 0);
      details.update(cam.position, current, cam);
      particles(sim, current);
      forest.update(cam, current.vegetation);
      if (tier.shadow && (!atlas || bakedSun.dot(sun) < 0.995)){
        rockBatches(cam,current.quality,null,true);
        bake(renderer);
      }
      // Select the main view once, after any secondary pass has finished.
      try {
        const reflections = wet && current.water > 0;
        water.material.uniforms.reflecting.value =
          reflections && mirrorReady ? 1 : 0;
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
        // Static camera: reuse the projected reflection briefly. Never skip a
        // changed projection, time reversal or a fast pass.
        if(mirrorReady && t>=lastMirrorTime && t-lastMirrorTime<.125 &&
          cam.fov===lastMirrorFov && cam.aspect===lastMirrorAspect &&
          cam.position.distanceToSquared(lastMirror)<.0025 &&
          Math.abs(cam.quaternion.dot(lastRotation))>.999999)return;
        lastMirror.copy(cam.position);
        lastRotation.copy(cam.quaternion);
        lastMirrorFov=cam.fov;lastMirrorAspect=cam.aspect;lastMirrorTime=t;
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
        rockBatches(cam,current.quality,mirrorCam);
        hideTransient();
        try {
          renderer.render(scene, mirrorCam);
          mirrorReady = true;
          water.material.uniforms.reflecting.value = 1;
        } finally {
          restoreTransient();
          renderer.setRenderTarget(null);
          shared.vibrance.value = amount;
          water.visible = true;
        }
      } finally {
        rockBatches(cam,current.quality);
        selectCliffs?.(cam);
      }
    },
  };
}
