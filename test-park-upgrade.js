import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3, Scene } from "three";
import { makeLand, course } from "./world.js";
import { Flight, factory } from "./physics.js";
import { Attempt, departure, allFlights } from "./parks/activities.js";
import { spots, courseCard, bestSectors } from "./parks/flow.js";
import { parkEvents } from "./parks/events.js";
import { Take, restoreFilm, cameraAt } from "./parks/film.js";
import { parks } from "./parks/catalog.js";
import { enterPass } from "./routes.js";

const V = (...a) => new Vector3(...a);
for (let id = 0; id < 3; id++) {
  const { ground } = makeLand(id),
    path = course(id, ground);
  test(
    "Map " + id + " · seeded sightings, range, clocks, replay and night gate",
    () => {
      const scene = new Scene();
      const events = parkEvents(scene, id, ground);
      assert.equal(events.length, [4, 2, 4][id]);
      assert.equal(new Set(events.map((e) => e.key)).size, events.length);
      events.forEach((e, i) => {
        const mesh = scene.children[i];
        if (e.kind === "stars") assert(e.schedule(0, 13).nightOnly);
        e.replay(211.25);
        assert.equal(e.schedule(211.25, 23).phase, 0);
        for (let j = 0; j < 40; j++) {
          const t = 211.25 + (e.duration * (j + 0.5)) / 40;
          assert(e.schedule(t, 23).active);
          e.draw(t, e.anchor, 23);
          assert(mesh.visible);
          if (e.kind) {
            assert(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count);
            const a = mesh.instanceMatrix.array;
            assert(a.every(Number.isFinite));
            const prev = Array.from(a.subarray(0, mesh.count * 16));
            e.draw(t + 0.4, e.anchor, 23);
            e.draw(t, e.anchor, 23);
            assert.deepEqual(Array.from(a.subarray(0, mesh.count * 16)), prev);
          }
          e.draw(t, V(8100, 200, 0), 23);
          assert(!mesh.visible);
        }
      });
    },
  );
  test("Map " + id + " · distinct course cards and freestyle IDs", () => {
    assert.equal(new Set(allFlights[id].map((t) => t.id)).size, 20);
    for (const r of parks[id].races) {
      const card = courseCard(r, 20, []);
      assert.equal(card.match(/<circle/g).length, 11);
      assert(!/NaN|undefined/.test(card));
    }
  });
  for (const task of spots[id]) {
    test(task.id + " · trick, recovery, exit, timeout & assist", () => {
      const create = () =>
        new Attempt(task, path, ground, departure(task, path).p);
      const a = create(),
        d = task.place;
      const s = {
        p: V(),
        v: V(0, 0, -5),
        w: V(),
        up: V(0, 1, 0),
        arm: 0.17,
        t: 0,
      };
      const tick = (from, acro = true) => {
        s.t += 0.02;
        a.tick(s, from, 0.02, 0, null, acro);
      };
      // Synthetic one-stage traces exercise scoring logic, not a flight controller.
      function pass() {
        const gap = a.current.gap;
        s.p.copy(gap.p);
        s.p.z += gap.d + 1;
        for (let j = 0; j < 30 && a.current?.gap === gap; j++) {
          const old = s.p.clone();
          s.p.z -= 0.4;
          tick(old);
        }
      }
      pass();
      assert.equal(a.index, 1);
      for (const [i, kind] of task.pair.entries()) {
        assert.equal(a.current.trick, kind);
        function pose(k) {
          const u = k / 160,
            b = 2 * Math.PI * u;
          return kind === 7
            ? V(
                d.x + 19 * Math.sin(b),
                d.y + d.rise + 12,
                d.z + 19 * Math.cos(b),
              )
            : V(
                d.x,
                d.y + d.rise + 9 + 12 * Math.sin(Math.PI * u),
                d.z + 16 - 32 * u,
              );
        }
        s.p.copy(pose(0));
        for (let j = 1; j <= 160; j++) {
          const from = s.p.clone();
          s.p.copy(pose(j));
          s.v.subVectors(s.p, from).multiplyScalar(50);
          s.w.set(0, 0, 0);
          if ([0, 2].includes(kind) && j < 81) s.w.z = kind === 2 ? 2 : 4;
          if ([2, 3, 4, 5].includes(kind) && j >= 81) s.w.x = 4;
          if (kind === 1) s.w.y = 2;
          s.up.y = ![1, 6, 7].includes(kind) && j >= 78 && j < 132 ? -1 : 1;
          tick(from);
        }
        s.v.set(0, 0, -5);
        s.w.set(0, 0, 0);
        s.up.y = 1;
        for (let j = 0; j < 16 && a.index === i + 1; j++) {
          const from = s.p.clone();
          s.p.z -= 0.1;
          tick(from);
        }
        assert.equal(a.index, i + 2, a.label);
      }
      pass();
      assert(a.won);
      assert.equal(a.points, 460);
      const b = create();
      b.tick({ ...s, t: task.limit + 1 }, s.p, 0.02);
      assert.equal(b.failure, "Time expired");
      const c = create();
      c.interrupt();
      assert(c.failure);
      const m = create();
      m.advance(0);
      m.tick(s, s.p, 0.02, 0, null, false);
      assert.equal(m.motion.hint, "Use Acro");
    });
  }
}
test("Swept gaps include rotor radius and reject glances and reversals", () => {
  const g = { p: V(), w: 1, h: 1, d: 0.4 };
  assert.equal(enterPass(g, V(0, 0, 1), V(0, 0, -1), 0, 0.2), 2);
  assert.equal(enterPass(g, V(0.85, 0, 1), V(0.85, 0, -1), 0, 0.2), 0);
  assert.equal(enterPass(g, V(), V(0, 0, 0.1), 1, 0.2), 0);
  assert.equal(enterPass(g, V(), V(1, 0, -0.3), 1, 0.2), 0);
  assert.deepEqual(bestSectors([3, 2, 12], [2, 6, 11]), [2, 2, 5]);
});
test("Local film import checks park, cadence, transforms and keyframes after rollover", () => {
  const s = new Flight({ ...factory(), frame: 1 }, V(0, 24, 0), {
      speed: 3,
      az: 0,
      alt: 90,
    }),
    take = new Take();
  for (let i = 0; i < 2400; i++) {
    s.p.x = s.t = i / 30;
    take.record(s, 2, 0, 0);
  }
  const meta = { park: "alpine", revision: 2, seed: 3343, venue: 0 };
  const data = take.toJSON(meta);
  data.camera = [
    [39, 10, 0, 2],
    [49, 0, 10, 4],
  ];
  const { tape, camera } = restoreFilm(data, meta);
  assert(Math.abs(tape.at(48.2, s).p.x - 48.2) < 0.0001);
  assert.deepEqual(cameraAt(camera, 44).toArray(), [5, 5, 3]);
  assert.throws(() => restoreFilm(data, { ...meta, revision: 3 }));
  assert.throws(() => restoreFilm({ ...data, camera: [[0, 0, 0, 0]] }, meta));
  assert.throws(() =>
    restoreFilm({ ...data, frames: data.frames.slice(0, 1) }, meta),
  );
  data.frames[2][0] += 1;
  assert.throws(() => restoreFilm(data, meta));
  data.frames[2][0] -= 1;
  data.frames[1][9] = NaN;
  assert.throws(() => restoreFilm(data, meta));
});
