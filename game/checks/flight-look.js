import { cameraProfile } from "../parks/film-light.js";
// Render the shipping scene modules with a fixed camera, no HUD or video link.
// The synthetic clock does not advance during timing and pixel comparisons.
import * as T from "three";
import { makeLand, course, worlds } from "../world.js";
import { landscape } from "../landscape.js";
import { landmarks } from "../landmarks.js";
import { catalog, compile } from "../expansion/plan.js";
import { mood } from "../expansion/moods.js";
import { scenery } from "../expansion/scene.js";
import { graphics, finishPass } from "../parks/graphics.js";
import { Flight, factory } from "../physics.js";
import { scenario } from "../director.js";

const renderer = new T.WebGLRenderer({
  preserveDrawingBuffer: true,
  antialias: false,
});
renderer.setSize(448, 252);
renderer.info.autoReset = false;
const gl = renderer.getContext();

const pixel = new Uint8Array(4);
const shots = [
  [
    [-65, 48, 143],
    [0, 31, 109],
  ],
  [
    [-517, 82, 1799],
    [-547, 71, 1720],
  ],
  [
    [1704, 15, 2370],
    [1683, 3, 2341],
  ],
];
window.sample = async (
  id,
  quality,
  repeats,
  fallback = false,
  check = false,
  bloom = 1,
  shot = {},
) => {
  // Review framing only: larger stills, another hour or rain, a raised eye.
  const [wide, tall] = shot.size ?? [448, 252];
  renderer.setSize(wide, tall);
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(77, 16 / 9, 0.038, 9900);
  const lens = finishPass(renderer, cameraProfile(id), mood(id));
  renderer.toneMapping = id > 2 ? T.CustomToneMapping : T.NoToneMapping;
  const tier = graphics({ quality, color: 1, bloom, ...shot.options });
  const meta = catalog[id - 3],
    light = meta?.light ?? id;
  const options = { quality, tier, renderer: fallback ? undefined : renderer };
  let world, stuff, actors;
  if (meta) {
    const data = await (await fetch("/map-packs/" + meta.id + ".json")).json();
    const model = compile(meta, data);
    const local = scenery(scene, model, light, options);
    world = local.world;
    actors = local.life;
    const launch = model.path.launches[0];
    eye.position.copy(launch.p);
    eye.position.y += model.spec.small ? 1 : 1.6;
    eye.lookAt(launch.aim);
    if (shot.up || shot.ahead || shot.turn || shot.tilt) {
      eye.translateZ(-(shot.ahead ?? 0));
      eye.position.y = Math.max(eye.position.y, launch.p.y) + (shot.up ?? 0);
      eye.rotation.reorder("YXZ");
      eye.rotation.y += shot.turn ?? 0;
      eye.rotation.x = shot.tilt ?? eye.rotation.x;
    }
    await world.ready;
  } else {
    const land = makeLand(id),
      path = course(id, land.ground);
    world = await landscape(
      scene,
      id,
      land,
      quality,
      path,
      light,
      1,
      tier,
      options,
    );
    stuff = landmarks(scene, id, land.ground, path);
    world.prepare(stuff);
    eye.position.fromArray(shots[id][0]);
    eye.lookAt(...shots[id][1]);
  }
  eye.updateMatrixWorld();
  const s = new Flight({ ...factory(), blur: 80 }, eye.position);
  s.wind.set(3, 0, 1);
  s.v.set(3, 0, -12);
  s.phase = 0;
  const hour = shot.hour ?? [8, 17, 13, 23][light];
  s.director = scenario(
    { mode: "fixed", hour, start: "breeze", seed: 411 },
    meta?.biome ?? id,
    false,
  );
  if (shot.rain) Object.assign(s.director, { rain: shot.rain, now: 4 });
  let compressed = 0;
  const textures = new Set();
  scene.traverse((o) => {
    const m = o.material;
    if (!m) return;
    for (const t of [
      m.map,
      ...Object.values(m.uniforms ?? {}).map((u) => u.value),
    ]) {
      if (t?.isTexture) textures.add(t);
    }
  });
  for (const t of textures) if (t.isCompressedTexture) compressed++;
  function draw(refresh, post = tier.post) {
    renderer.info.reset();
    actors?.draw(4);
    stuff?.updateDistricts(eye.position, quality, hour);
    world.reflect(renderer, eye, 4, refresh, s, 1);
    world.linearOutput?.(post);
    if (post) lens.draw(scene, eye, 0, s, tier);
    else renderer.render(scene, eye);
    world.linearOutput?.(false);
    gl.readPixels(222, 122, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    if (gl.getError() || gl.isContextLost())
      throw Error("WebGL draw failed " + id);
  }
  draw(true);
  draw(false);
  const frames = [];
  for (let j = 0; j < repeats; j++) {
    const start = performance.now();
    draw(false);
    frames.push(+(performance.now() - start).toFixed(2));
  }
  const result = {
    id,
    name: meta?.name ?? worlds[id].name,
    quality,
    frames,
    compressed,
    bloom: tier.bloom,
    etc: renderer.extensions.has("WEBGL_compressed_texture_etc"),
    hdr:
      quality === 3 &&
      !!tier.post &&
      renderer.extensions.has("EXT_color_buffer_float"),
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    textures: renderer.info.memory.textures,
    heap: performance.memory?.usedJSHeapSize,
    image: renderer.domElement.toDataURL("image/png"),
  };
  if (check && tier.post) {
    // Hold all geometry stationary. Only the lens is under test here.
    function view(speed, amount) {
      s.v.set(0, 0, -speed);
      s.o.blur = amount;
      world.linearOutput?.(true);
      lens.draw(scene, eye, 0, s, tier);
      world.linearOutput?.(false);
      const rgba = new Uint8Array(448 * 252 * 4);
      gl.readPixels(0, 0, 448, 252, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
      if (gl.getError() || gl.isContextLost())
        throw Error("Invalid lens frame");
      return rgba;
    }
    function changes(a, b) {
      let center = 0,
        edge = 0,
        delta = 0;
      for (let i = 0; i < a.length; i += 4) {
        const x = (((i / 4) % 448) - 223.5) / 224,
          y = (Math.floor(i / 1792) - 125.5) / 126;
        const diff = b[i] + b[i + 1] + b[i + 2] - a[i] - a[i + 1] - a[i + 2];
        if (diff === 0) continue;
        if (x * x + y * y < 0.27 * 0.27) center++;
        else edge++;
        delta += diff;
      }
      return { center, edge, delta };
    }
    const still = view(0, 100);
    const threshold = changes(still, view(60 / 3.6, 100));
    const fast = changes(still, view(39, 100));
    const disabled = changes(still, view(39, 0));
    if (
      threshold.center ||
      threshold.edge ||
      fast.center ||
      !fast.edge ||
      disabled.center ||
      disabled.edge
    )
      throw Error(
        "Motion threshold " + JSON.stringify({ threshold, fast, disabled }),
      );
    tier.bloom = false;
    const glow = changes(view(0, 100), still);
    if (id === 3 && glow.delta <= 0) throw Error("Night illumination missing");
    result.deltas = { threshold, fast, disabled, glow };
  }
  world.dispose();
  lens.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  textures.forEach((t) => t.dispose());
  renderer.renderLists.dispose();
  return result;
};
