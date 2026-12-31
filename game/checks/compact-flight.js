// Short scripted motion using the production Flight, collision grid and
// scenery renderer. No HUD, game menu, autopilot or WebView assumptions.
import * as T from "three";
import { compile, catalog } from "../expansion/plan.js";
import { scenery } from "../expansion/scene.js";
import { Flight, factory } from "../physics.js";
import { collisionGrid } from "../landmarks.js";
const gpu = new T.WebGLRenderer({ antialias: false });
gpu.setSize(240, 135);
document.body.append(gpu.domElement);
window.fly = async (i) => {
  const m = catalog[i],
    model = compile(
      m,
      await (await fetch("/map-packs/" + m.id + ".json")).json(),
    );
  const { spec, path, ground } = model,
    scene = new T.Scene(),
    cam = new T.PerspectiveCamera(83, 240 / 135, 0.045, 5000);
  const { world, stuff, life, events } = scenery(scene, model, m.light, {quality: 0});
  await world.ready;
  const probe = collisionGrid(stuff.boxes, world, { ground }, path.pad);
  const l = path.launches[0],
    s = new Flight(
      { ...factory(), frame: spec.room ? 3 : 0, seed: spec.seed },
      l.p.clone().add(new T.Vector3(0, 0.25, 0)),
      { alt: m.alt, az: 0.2, speed: 0 },
    );
  let hits = 0,
    maxYaw = 0,
    calls = 0,
    triangles = 0,
    climb = 0;
  for (let k = 0; k < 1920; k++) {
    const c = probe(s.p, 0.18);
    if (c.hit || s.p.y > c.ceiling - 0.1) hits++;
    s.step(
      {
        lift: k < 360 ? 0.5 : 0.01,
        pitch: k < 520 ? 0.09 : 0,
        yaw: k > 920 && k < 1520 ? 0.82 : 0,
      },
      c.floor,
      c.ceiling,
    );
    maxYaw = Math.max(maxYaw, Math.abs(s.w.y));
    climb = Math.max(climb, s.p.y - l.p.y);
    if (k % 120 === 0) {
      life.draw(s.t);
      events.forEach((e) => e.draw(s.t));
      cam.position.copy(s.p);
      cam.quaternion.copy(s.q);
      world.reflect(gpu, cam, s.t, false, s);
      gpu.render(scene, cam);
      calls = Math.max(calls, gpu.info.render.calls);
      triangles = Math.max(triangles, gpu.info.render.triangles);
    }
  }
  world.dispose();
  scene.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
  return {
    park: m.id,
    hits,
    calls,
    triangles,
    climb,
    maxYaw,
    final: s.p.toArray(),
    geometries: gpu.info.memory.geometries,
  };
};
