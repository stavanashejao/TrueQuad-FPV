import fs from "node:fs";
import { catalog, compile } from "../expansion/plan.js";
import { scenery } from "../expansion/scene.js";
import { collisionGrid } from "../landmarks.js";
import { Attempt } from "../parks/activities.js";
import { Scene, Vector3 as V, Quaternion } from "three";
for (const m of catalog) {
  const model = compile(
    m,
    JSON.parse(fs.readFileSync("map-packs/" + m.id + ".json")),
  );
  const { world, stuff, life } = scenery(new Scene(), model, m.light),
    probe = collisionGrid(stuff.boxes, world, model, model.path.pad);
  const safe = (p) => {
    const r = probe(p, 0.25);
    return !r.hit && r.floor <= p.y - 0.24 && r.ceiling >= p.y + 0.24;
  };
  let errors = [];
  const actors = new Set();
  for (const task of model.tasks)
    for (const stage of task.stages) {
      if (stage.actor) {
        actors.add(stage.actor);
        continue;
      }
      if (stage.land || stage.gap) continue;
      if (!safe(stage.p)) errors.push([task.name, stage.label]);
    }
  const test = {
    p: new V(),
    q: new Quaternion(),
    o: { tilt: 0, assist: false },
  };
  for (const id of actors) {
    const subject = life.subjects[id],
      stage = { actor: id, frame: true, p: new V(), seconds: 1.5 };
    const view = new Attempt(
      { limit: 160, stages: [stage] },
      model.path,
      model.ground,
      model.path.start,
    );
    let best = 0,
      streak = 0;
    for (let i = 0; i < 1200; i++) {
      subject.pose(i * 0.1);
      view.updateTarget(life.subjects);
      if (!safe(stage.p)) errors.push([id, i]);
      test.p.copy(stage.p);
      test.p.z += 7;
      streak = safe(test.p) && view.frame(test, probe) ? streak + 1 : 0;
      best = Math.max(best, streak);
    }
    if (best < 17) errors.push([id, "no long view", best]);
  }
  if (model.tasks[0].stages.some((s) => s.both)) {
    const lead = life.subjects.lead,
      tail = life.subjects.tail;
    const stage = { actor: "lead", frame: true, p: new V(), both: true };
    const view = new Attempt(
      { limit: 160, stages: [stage] },
      model.path,
      model.ground,
      model.path.start,
    );
    let best = 0,
      count = 0;
    for (let i = 0; i < 1200; i++) {
      lead.pose(i * 0.1);
      tail.pose(i * 0.1);
      view.updateTarget(life.subjects);
      test.p.lerpVectors(stage.p, view.other, 0.5);
      test.p.z += 47;
      count = safe(test.p) && view.frame(test, probe) ? count + 1 : 0;
      best = Math.max(count, best);
    }
    if (best < 17) errors.push(["pair", best]);
  }
  console.log(m.id, Array.from(actors), JSON.stringify(errors.slice(0, 6)));
  if (errors.length) process.exitCode = 1;
}
