import * as T from "three";
import { compile, catalog } from "../expansion/plan.js";
import { scenery } from "../expansion/scene.js";
import { Flight, factory } from "../physics.js";
import { collisionGrid } from "../landmarks.js";
const renderer = new T.WebGLRenderer({
  antialias: false,
  preserveDrawingBuffer: true,
});
renderer.setSize(512, 288);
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
  for (let j = 0; j < 3; j++) {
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
    views.push(renderer.domElement.toDataURL("image/jpeg", 0.86));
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
