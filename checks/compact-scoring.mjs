// Isolated sensor fixtures exercise real scoring branches, not flight-path validation.
import { catalog, compile } from "../expansion/plan.js";
import { Attempt } from "../parks/activities.js";
import { scenery } from "../expansion/scene.js";
import { Vector3 as V, Scene, Quaternion } from "three";
import fs from "node:fs";
import assert from "node:assert/strict";
for (const m of catalog) {
  const model = compile(
    m,
    JSON.parse(fs.readFileSync("map-packs/" + m.id + ".json")),
  );
  const { tasks, path, ground } = model,
    { life } = scenery(new Scene(), model, m.light);
  for (const task of tasks) {
    const a = new Attempt(task, path, ground, task.start.p);
    const sim = {
      energy: 1,
      arm: 0.12,
      t: 0,
      p: new V(),
      q: new Quaternion(),
      v: new V(),
      w: new V(),
      up: new V(0, 1, 0),
      o: { assist: false, tilt: 0 },
    };
    const tick = (from) => {
      sim.t += 0.025;
      a.tick(sim, from, 0.025, 0, null, true);
    };
    assert(!a.won);
    while (a.current) {
      const i = a.index,
        s = a.current;
      a.updateTarget(life.subjects);
      sim.p.copy(s.p);
      sim.v.set(0, 0, 0);
      sim.w.set(0, 0, 0);
      if (s.gap) {
        sim.p.z += s.gap.d + 0.5;
        while (a.index === i && sim.p.z >= s.p.z - s.gap.d - 0.5) {
          const old = sim.p.clone();
          sim.p.z -= 0.25;
          tick(old);
        }
      } else if (s.frame) {
        sim.p.z += 10;
        for (let j = 0; j < 90 && a.current === s; j++) {
          tick(sim.p);
          if (s.photo) a.shutter(sim);
        }
      } else if (s.land) {
        sim.energy = 0.001;
        assert(!a.land(sim));
        sim.energy = 1;
        a.land(sim);
      } else if (s.axis !== undefined) {
        sim.w.z = 6;
        for (let j = 0; j < 60 && a.current === s; j++) tick(sim.p);
      } else {
        if (s.surf) {
          sim.p.y = ground(sim.p.x, sim.p.z) + 3;
          sim.v.z = 5;
        }
        if (s.down) sim.v.y = -5;
        tick(sim.p);
      }
      assert.equal(a.index, i + 1, task.id + " " + s.label);
    }
    assert(a.won && a.points > 0 && a.splits.length === a.stages.length);
    const expired = new Attempt(task, path, ground, task.start.p);
    sim.t = expired.limit + 1;
    expired.tick(sim, sim.p, 0.01, 0, null, true);
    assert(expired.failure && !expired.won, task.id);
  }
  console.log(m.id, tasks.length, "score and timeout fixtures passed");
}
