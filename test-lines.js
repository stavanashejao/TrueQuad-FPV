import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { PaceLine } from "./parks/pace-line.js";
import { template, parseLine, customRace, checkLine } from "./parks/lines.js";
import { Take } from "./parks/film.js";
import { Flight, factory } from "./physics.js";
import { scenario } from "./director.js";
import { makeLand, course } from "./world.js";
import { landmarks, collisionGrid } from "./landmarks.js";
import { launchSite } from "./launch.js";

for (let id = 0; id < 3; id++)
  test("Editable gates, pads and checked approaches in park " + id, () => {
    const land = makeLand(id),
      path = course(id, land.ground);
    const { boxes } = landmarks(new T.Scene(), id, land.ground, path);
    const detect = collisionGrid(
      boxes,
      { items: [], stones: [] },
      land,
      path.pad,
    );
    for (let i = 0; i < 10; i++) {
      const def = template(id, i),
        text = JSON.stringify(def);
      assert.deepEqual(parseLine(id, text), def);
      const race = customRace(id, def);
      const a = race.place;
      const site = launchSite(
        new T.Vector3(a.x, a.y, a.z + 58),
        land.ground,
        detect,
        0,
      );
      checkLine(race, site, detect);
      assert.throws(
        () => checkLine(race, site, () => ({ hit: true })),
        /Blocked/,
      );
      assert.throws(() => parseLine((id + 1) % 3, text));
    }
  });
test("Route import rejects unsafe, incompatible or nonsensical data", () => {
  const a = template(0);
  for (const text of ["x".repeat(4097), "null", "{}", "["])
    assert.throws(() => parseLine(0, text));
  for (const patch of [
    { units: "ft" },
    { v: 4 },
    { revision: -1 },
    { heading: 90 },
    { pad: "__proto__" },
    { gates: [] },
    { gates: Array(60).fill(a.gates[0]) },
  ])
    assert.throws(() => customRace(0, { ...a, ...patch }));
  for (const [idx, value] of [
    [0, Infinity],
    [1, -1],
    [2, 7000],
    [3, 0],
    [4, 150],
    [1, "0"],
  ]) {
    const b = structuredClone(a);
    b.gates[0][idx] = value;
    assert.throws(() => customRace(0, b));
  }
  const moved = structuredClone(a);
  moved.gates[0][4] = 8;
  moved.gates[0][3] = 3;
  assert(
    customRace(0, moved).normals[0].angleTo(customRace(0, a).normals[0]) > 0.08,
  );
});
test("Pace pilot replay is read-only, noncolliding and tied to the exact route", () => {
  const store = new Map(),
    scene = new T.Scene(),
    race = customRace(0, template(0));
  globalThis.localStorage = {
    setItem: (k, v) => store.set(k, v),
    getItem: (k) => store.get(k),
  };
  const line = (r, extra = {}) =>
    new PaceLine(scene, r, r.gates, r.place, { companion: 2, ...extra });
  const a = line(race);
  for (let i = 0; i <= 480; i++)
    a.sample({
      t: i / 480,
      p: new T.Vector3(i / 48, 1, 2),
      q: new T.Quaternion(),
    });
  assert.equal(a.record.length, 77);
  a.split(1);
  a.save(race, 1);
  const b = line(race);
  b.draw(0.35);
  assert(Math.abs(b.shadow.position.x - 3.5) < 1e-5);
  assert.equal(b.guide.visible, true);
  assert.equal(b.split(1.5), " · +0.50 s");
  b.save(race, 1.5);
  assert.equal(line(race).best.time, 1);
  assert(!line(race, { ghost: false, companion: 0 }).shadow);
  const def = template(0);
  def.gates[1][4] = 6;
  assert(!line(customRace(0, def)).shadow);
  delete globalThis.localStorage;
});
test("Film ring keeps 45 s, interpolates attitude, weather, wear and preserves live state", () => {
  const s = new Flight({ ...factory(), frame: 1 }, new T.Vector3(0, 24, 0), {
    speed: 3,
    az: 0,
    alt: 90,
  });
  s.director = scenario(
    {
      mode: "fixed",
      start: "shower",
      seed: 411,
      interval: 10,
      hour: 15,
      strength: 100,
    },
    0,
    false,
  );
  const tape = new Take();
  for (let i = 0; i <= 480 * 60; i++) {
    s.t = i / 480;
    s.p.x = s.t;
    s.damage[0] = s.t / 80;
    s.director.rain = s.t / 100;
    s.q.setFromAxisAngle(new T.Vector3(0, 1, 0), s.t);
    tape.record(s, 0.4, 3, 0.7);
  }
  assert.equal(tape.first, 15);
  assert.equal(tape.last, 60);
  assert(tape.buffer.byteLength < 300 * 1024);
  const t = 53.119,
    frame = tape.at(t, s);
  assert(Math.abs(frame.p.x - t) < 1e-4);
  assert(Math.abs(frame.damage[0] - t / 80) < 1e-5);
  assert(Math.abs(frame.director.rain - t / 100) < 1e-5);
  assert(Math.abs(frame.q.length() - 1) < 1e-5);
  frame.p.x = -88;
  frame.director.rain = 0.1;
  frame.damage[0] = 0;
  assert.equal(s.p.x, 60);
  assert.equal(s.director.rain, 0.6);
  assert(s.damage[0] > 0.7);
  assert.equal(tape.at(99, s).p.x, 60);
  assert.equal(tape.at(-1, s).p.x, 15);
});
test("Film export stays chronological after rollover and fits local Android save", () => {
  const s = new Flight({ ...factory(), frame: 1 }, new T.Vector3(0, 24, 0), {
    speed: 3,
    az: 0,
    alt: 90,
  });
  const tape = new Take();
  for (let i = 0; i < 3000; i++) {
    s.t = i / 30;
    tape.record(s, 2, 0, 0.73);
  }
  const data = tape.toJSON({ park: "alpine" }),
    text = JSON.stringify(data);
  assert.equal(data.frames.length, 1351);
  assert(text.startsWith('{"synthetic":true,') && text.length < 6e6);
  assert(
    data.frames.every(
      (a, i) =>
        a.length === 52 &&
        a.every(Number.isFinite) &&
        (!i || a[0] > data.frames[i - 1][0]),
    ),
  );
});
