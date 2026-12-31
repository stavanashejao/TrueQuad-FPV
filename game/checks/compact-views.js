import * as T from "three";
import { compile, catalog } from "../expansion/plan.js";
import { scenery } from "../expansion/scene.js";
import { Flight, factory } from "../physics.js";
import { collisionGrid } from "../landmarks.js";
const covers = new URLSearchParams(location.search).has("covers");
const renderer = new T.WebGLRenderer({
  antialias: covers,
  preserveDrawingBuffer: true,
});
renderer.setSize(covers ? 1920 : 512, covers ? 1080 : 288);
document.body.append(renderer.domElement);
window.capture = async (i) => {
  const m = catalog[i],
    data = await (await fetch("/map-packs/" + m.id + ".json")).json();
  const model = compile(m, data),
    { spec, path, ground } = model;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(82, 512 / 288, 0.04, 4500);
  const { world, stuff, life, events } = scenery(scene, model, m.light);
  await world.ready;
  const probe = collisionGrid(stuff.boxes, world, { ground }, path.pad);
  const l = path.launches[0],
    sim = new Flight(
      { ...factory(), frame: spec.room ? 3 : 0 },
      l.p.clone().add(new T.Vector3(0, 0.25, 0)),
      { alt: m.alt, az: 0.2, speed: 0 },
    );
  const views = [],
    metrics = [];
  for (let j = 0; j < (covers ? 1 : 3); j++) {
    const p =
      j === 0 ? l.aim : j === 1 ? path.destinations[1].p : path.secrets[0].p;
    if (!j)
      cam.position.copy(l.p).add(new T.Vector3(0, spec.small ? 1 : 1.6, 0));
    else
      cam.position
        .copy(p)
        .add(
          new T.Vector3(
            ...(j === 1
              ? [-spec.width * 0.55, spec.height * 0.4, spec.approach * 0.86]
              : [spec.width * 0.26, spec.height * 0.25, spec.width * 2.65]),
          ),
        );
    cam.lookAt(p);
    life.draw(3 + j);
    events.forEach((e) => e.draw(3 + j));
    world.reflect(renderer, cam, 3 + j, true, sim);
    renderer.render(scene, cam);
    views.push(covers ? renderer.domElement.toDataURL("image/jpeg", 0.93) : renderer.domElement.toDataURL("image/jpeg", 0.86));
    metrics.push({ ...renderer.info.render });
  }
  const from = sim.p.clone();
  for (let k = 0; k < 960; k++)
    sim.step(
      {
        lift: k < 270 ? 0.46 : 0.045,
        pitch: k < 300 ? 0.04 : 0,
        yaw: k > 720 ? 0.15 : 0,
      },
      probe(sim.p, 0.18).floor,
    );
  const distance = from.distanceTo(sim.p);
  if (!(distance > 0.35) || !Number.isFinite(distance))
    throw Error("Movement probe failed " + m.id + " " + distance);
  const disposed = new Set();
  world.dispose();
  scene.traverse((o) => {
    for (const obj of [o.geometry, o.material, o.isInstancedMesh ? o : null])
      if (obj && !disposed.has(obj)) {
        disposed.add(obj);
        obj.dispose();
      }
  });
  return {
    views,
    metrics,
    distance,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
  };
};

// Render the same stretch of shoreline with individual effects isolated.
// Avoid tests that only exercise a dry launch view while looking inland.
window.coastalStudy = async () => {
  const m = catalog[20];
  const model = compile(
    m,
    await (await fetch("/map-packs/" + m.id + ".json")).json(),
  );
  const { spec: s } = model;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(74, 16 / 9, 0.04, 4500);
  const { world, life } = scenery(scene, model, 2, { quality: 3 });
  await world.ready;
  cam.position.set(0, 4, s.half * 0.86);
  cam.lookAt(0, 2, s.half * 0.62);
  const state = {
    p: cam.position,
    v: new T.Vector3(),
    wind: new T.Vector3(-3, 0, 1),
    motor: 0.5,
    arm: 0.16,
    director: { hour: 12, sun: 1, rain: 0, mist: 0, windX: 12 },
  };
  const sea = scene.getObjectByName("Wind sea");
  const views = {};
  function frame(name, t = 3, scale = 1) {
    life.draw(t);
    world.reflect(renderer, cam, t, true, state, scale);
    renderer.render(scene, cam);
    views[name] = renderer.domElement.toDataURL("image/png");
    return sea.material.uniforms.strength.value;
  }
  if (frame("day") !== 1) throw Error("missing mirror");
  world.display(3, 0, {
    quality: 3,
    vegetation: 2,
    effects: true,
    water: 0,
    shadow: 2,
  });
  if (frame("sky") !== 0) throw Error("mirror still enabled");
  world.display(3, 0);
  state.wind.set(11, 0, 3);
  frame("waves", 4);
  state.director.rain = 0.8;
  state.director.mist = 0.5;
  frame("storm", 5);
  Object.assign(state.director, { hour: 18, sun: 0.05, rain: 0, mist: 0 });
  frame("dusk", 6);
  Object.assign(state.director, { hour: 23, sun: -0.8 });
  frame("night", 7);
  world.display(1, 0);
  frame("medium", 8);
  if (frame("adaptive", 9, 0.6) !== 0) throw Error("adaptive mirror");
  if (frame("recovered", 10) !== 1) throw Error("reflection recovery");
  world.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  return { views, resources: { ...renderer.info.memory } };
};

// Fixed time and camera. Compare only one physical driver at a time.
window.surfaceStudy = async (index) => {
  const meta = catalog[index];
  const model = compile(
    meta,
    await (await fetch("/map-packs/" + meta.id + ".json")).json(),
  );
  const { spec, path, ground } = model;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(72, 16 / 9, 0.03, 4096);
  const { world } = scenery(scene, model, 2, { quality: 3 });
  await world.ready;
  const ocean = index === 20;
  const foot = ocean
    ? new T.Vector3(0, 0, spec.half * 0.86)
    : path.launches[0].p.clone();
  if (!ocean) {
    const heading = path.launches[0].aim.clone().sub(foot);
    heading.y = 0;
    foot.addScaledVector(heading.normalize(), 6);
  }
  foot.y = Math.max(0, ground(foot.x, foot.z));
  const state = {
    p: foot.clone().add(new T.Vector3(0, 0.22, 0)),
    wind: new T.Vector3(),
    v: new T.Vector3(),
    arm: 0.15,
    motor: 0,
    up: new T.Vector3(0, 1, 0),
    director: { hour: 14, sun: 0.81, rain: 0, mist: 0, windX: 0, windZ: 0 },
  };
  cam.position.copy(foot).add(new T.Vector3(0.8, 1.32, 2.1));
  cam.lookAt(foot);
  const views = {};
  function draw(name) {
    world.reflect(renderer, cam, 2.74, true, state);
    renderer.render(scene, cam);
    if (name) views[name] = renderer.domElement.toDataURL("image/png");
  }
  // Finish streamed near detail before comparing.
  for (let i = 0; i < 25; i++) world.reflect(null, cam, 2.74, false, state);
  draw("idle");
  state.motor = 0.67;
  draw("powered");
  const plume = scene.getObjectByName("Rotor spray and dust");
  if (!plume.visible || plume.material.uniforms.spray.value !== +ocean)
    throw Error("Wrong plume");
  state.wind.x = 6;
  draw("gust");
  state.director.rain = 0.96;
  draw("rain");
  state.motor = 0;
  state.wind.x = 0;
  state.director.rain = 0;
  draw("reset");
  world.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  return { views, resources: { ...renderer.info.memory } };
};
