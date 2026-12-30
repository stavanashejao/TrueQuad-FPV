import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { activities, Attempt, departure } from "./parks/activities.js";
import { parkLife } from "./parks/life.js";
import { traffic, swell } from "./parks/traffic.js";
import { makeLand, course } from "./world.js";
import { landmarks, collisionGrid } from "./landmarks.js";
import { launchSite } from "./launch.js";
import { inside } from "./parks/catalog.js";

const vec = (...xyz) => new T.Vector3(...xyz);
const north = vec(0, 0, -1);
for (let id = 0; id < 3; id++) {
  const land = makeLand(id),
    g = land.ground,
    path = course(id, g),
    scene = new T.Scene(),
    stuff = landmarks(scene, id, g, path);
  const detect = collisionGrid(
    stuff.boxes,
    { items: [], stones: [] },
    land,
    path.pad,
  );
  const fleet = traffic(scene, id, path),
    life = parkLife(scene, id, fleet, g);
  test("Park " + id + " · actor clearance and reversible clocks", () => {
    for (const a of Object.values(life.subjects)) {
      const p = a.pose(1).position.clone();
      for (let j = 0; j < 1440; j++) {
        a.pose(j / 12);
        const centre = a.position.clone();
        centre.y += a.height || 1;
        const contact = detect(centre, 0.3);
        assert(!contact.hit && contact.floor < centre.y, a.id + " at " + j);
        assert(inside(id, centre.x, centre.z, centre.y));
      }
      assert.deepEqual(a.pose(1).position, p);
    }
  });
  for (const task of activities[id]) {
    const anchor = departure(task, path);
    const pad = launchSite(anchor.p, g, detect, anchor.heading || 0);
    const origin = vec(pad.x, pad.y + 0.07, pad.z);
    const make = (practice = false) =>
      new Attempt(task, path, g, origin, practice);
    test(
      task.id +
        " · survey both lines, timeout, assisted return and discontinuity",
      () => {
        assert(task.limit > 0 && task.brief.length > 25);
        for (const practice of [true, false]) {
          const run = make(practice);
          for (const s of run.stages) {
            if (s.actor) {
              assert(life.subjects[s.actor]);
              continue;
            }
            assert(inside(id, s.p.x, s.p.z, s.p.y));
            if (!s.land && !s.orbit && !s.frame && !s.wave) {
              const hit = detect(s.p, 0.32);
              assert(!hit.hit && hit.floor < s.p.y, task.id + " " + s.label);
            }
          }
          run.tick({ t: run.limit + 1, p: origin }, origin, 0.01);
          assert.equal(run.failure, "Time expired");
          assert(!run.won);
        }
        const a = make();
        a.interrupt();
        assert(a.failure);
        const b = make();
        b.tick({ p: vec(0, 1000, 500), t: 2 }, origin, 0.01);
        assert(b.failure);
      },
    );
    // Synthetic trajectories exercise every acceptance predicate, not a
    // complete stick flight. Reposition only BETWEEN independent stages.
    test(
      task.id + " · complete ordered stage predicates and lock score",
      () => {
        const sim = {
          p: origin.clone(),
          t: 0,
          v: vec(0, 0, 6),
          w: vec(),
          up: vec(0, 1, 0),
          q: new T.Quaternion(),
          o: { tilt: 0, fov: 70, charge: 100 },
          energy: 0.7,
        };
        const run = make();
        const dt = 1 / 60;
        for (let j = 0; j < run.stages.length; j++) {
          const s = run.current;
          sim.v.set(0, s.down ? -3 : 0, 6);
          sim.w.set(0, 0, 0);
          let prev;
          for (let n = 0; run.index === j && n < 4200; n++) {
            sim.t += dt;
            if (s.actor) {
              life.subjects[s.actor].pose(sim.t);
              run.updateTarget(life.subjects);
            }
            sim.p.copy(s.p);
            if (s.gap) sim.p.z += s.gap.d + 1 - n * 0.25;
            else if (s.frame) {
              sim.p.add(vec(0, s.above ? 19 : 3, 19));
              sim.q.setFromUnitVectors(
                north,
                s.p.clone().sub(sim.p).normalize(),
              );
            } else if (s.axis !== undefined) sim.w.setComponent(s.axis, 6);
            else if (s.orbit)
              sim.p.add(
                vec(
                  Math.cos(n * 0.03) * 26,
                  12 - n * 0.1,
                  Math.sin(n * 0.03) * 26,
                ),
              );
            else if (s.wave) {
              sim.p.x += n * 0.1;
              sim.p.y = swell(sim.p.x, sim.p.z, sim.t) + 2;
              sim.v.set(6, 0, 0);
            }
            if (s.land) {
              assert(!run.land(sim));
              sim.v.set(0, -0.1, 0);
              assert(run.land(sim));
              break;
            }
            run.tick(sim, prev || sim.p, dt, s.deck ? n * dt : 0, null, true);
            if (s.photo && run.hold >= s.seconds)
              assert(run.shutter(sim, () => ({ floor: -10 })));
            prev = sim.p.clone();
          }
          assert.equal(
            run.index,
            j + 1,
            task.name + " " + s.label + " " + (run.failure || ""),
          );
        }
        assert(run.won);
        const result = run.result(sim, 100);
        run.tick(sim, sim.p, 0.01, 0, null, true);
        assert.deepEqual(result, run.result(sim, 100));
        assert(result.rating > 0 && result.splits.length === run.stages.length);
      },
    );
  }
}
test("Film checks reject occlusion and looking away. A stationary, blocked shot never wins", () => {
  const land = makeLand(0),
    path = course(0, land.ground),
    r = new Attempt(activities[0][9], path, land.ground, path.start);
  const s = {
    p: r.current.p.clone().add(vec(0, 0, 10)),
    q: new T.Quaternion(),
    o: { tilt: 0 },
    w: vec(),
    t: 0,
  };
  assert(r.frame(s, () => ({ floor: -10 })));
  assert(!r.frame(s, () => ({ hit: true })));
  s.q.setFromAxisAngle(vec(0, 1, 0), Math.PI);
  assert(!r.frame(s));
  for (let n = 0; n < 200; n++) {
    s.t += 0.05;
    r.tick(s, s.p, 0.05);
  }
  assert.equal(r.index, 0);
});
import { sceneEvent } from "./parks/events.js";
for (let id = 0; id < 3; id++)
  test("Scheduled sighting " + id + " uses a bounded, reversible clock", () => {
    const scene = new T.Scene(),
      event = sceneEvent(scene, id);
    const g = scene.getObjectByName(event.name);
    event.draw(4, event.anchor);
    assert(g.visible);
    const pos = g.children[0].position.clone(),
      n = g.children.length;
    event.draw(6, event.anchor);
    assert(pos.distanceTo(g.children[0].position) > 1);
    event.draw(4, event.anchor);
    assert.deepEqual(pos, g.children[0].position);
    event.draw(4, vec(6000, 500, 6000));
    assert(!g.visible);
    const out = event.schedule(0).remaining + 0.2;
    event.draw(out, event.anchor);
    assert(!g.visible);
    assert(!event.schedule(out).active);
    assert.equal(g.children.length, n);
  });
for (const [id, name] of [
  [0, "cabin"],
  [2, "surfer"],
])
  test(name + " contact survives the full moving envelope", () => {
    const life = parkLife(new T.Scene(), id, null, () => 0);
    const a = life.subjects[name];
    for (let t = 0; t < 80; t += 0.25) {
      const point = a.pose(t).position.clone();
      point.y += name === "surfer" ? 0.65 : 1.17;
      const info = life.probe(point, 0.13, t, { floor: -10 });
      assert(info.actor === name && (info.hit || info.floor > point.y));
    }
  });
