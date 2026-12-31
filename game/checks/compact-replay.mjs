// Same simulated time, different grouping of ticks between display updates.
import { catalog, compile } from "../expansion/plan.js";
import { Flight, factory } from "../physics.js";
import { Take, restoreFilm } from "../parks/film.js";
import fs from "node:fs";
import assert from "node:assert/strict";
import { Vector3 } from "three";
for (const m of catalog) {
  const { spec, path, ground } = compile(
    m,
    JSON.parse(fs.readFileSync("map-packs/" + m.id + ".json")),
  );
  const meta = {
    park: m.id,
    revision: m.rev,
    seed: spec.seed,
    venue: 0,
    trafficRate: 1,
  };
  function run(fps) {
    const base = path.launches[0].p.clone();
    const s = new Flight(
      { ...factory(), seed: spec.seed, frame: spec.room ? 3 : 0 },
      base.clone().add(new Vector3(0, 0.25, 0)),
      { alt: m.alt, az: 0.2, speed: spec.room ? 0 : 2 },
    );
    const take = new Take(),
      states = [];
    for (let frame = 0; frame < fps * 3; frame++) {
      for (let j = 0; j < 480 / fps; j++) {
        const k = (frame * 480) / fps + j;
        s.step(
          {
            lift: k < 270 ? 0.46 : 0.045,
            pitch: k < 300 ? 0.04 : 0,
            yaw: k > 720 ? 0.65 : 0,
          },
          ground(s.p.x, s.p.z),
        );
        take.record(s, 0, 0, 0);
      }
      if ((frame + 1) % (fps / 30) === 0)
        states.push([
          ...s.p.toArray(),
          ...s.q.toArray(),
          ...s.v.toArray(),
          s.energy,
        ]);
    }
    const data = take.toJSON(meta);
    const { tape } = restoreFilm(data, meta);
    assert.throws(() => restoreFilm(data, { ...meta, trafficRate: 0.5 }));
    assert.throws(() => restoreFilm(data, { ...meta, revision: 99 }));
    assert(tape.at(tape.last, s).p.distanceTo(s.p) < 0.2, m.id);
    assert(states.flat().every(Number.isFinite));
    return states;
  }
  const a = run(30),
    b = run(60);
  assert.deepEqual(a, b, m.id);
  assert.deepEqual(a, run(120), m.id);
  console.log(m.id, a.length, "identical checkpoints and film roundtrip");
}
