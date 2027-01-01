import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { jet, rotorWash, thrustOf } from "./parks/wash.js";
import { looseLeaves } from "./parks/leaves.js";

const craft = (mass, d, arm, y) => ({
  p: new T.Vector3(0, y, 0),
  v: new T.Vector3(),
  wind: new T.Vector3(),
  up: new T.Vector3(0, 1, 0),
  d, arm, mass,
  tick: 1,
  thrust: new Float64Array(4).fill((mass * 9.80665) / 4),
});
const five = (y = 1) => craft(0.7, 0.127, 0.11, y);

test("Hover wake speed follows momentum theory and slows with distance like a free jet", () => {
  const s = five(0.05);
  const near = jet(s, () => 0);
  // T = 6.865 N over pi d^2 = 0.0507 m2 gives 14.9 m/s in the contracted wake.
  assert.ok(Math.abs(near.U - 14.87) < 0.05, near.U);
  assert.ok(near.hit && Math.abs(near.length - 0.05) < 1e-6);
  const two = jet(five(2), () => 0).U,
    four = jet(five(4), () => 0).U;
  assert.ok(Math.abs(two / four - 2) < 0.02, `${two} ${four}`);
  assert.ok(four > 3 && four < 5);
});

test("A whoop barely reaches the grass from a height where a heavy quad still blows hard", () => {
  const whoop = jet(craft(0.028, 0.031, 0.033, 2), () => 0),
    seven = jet(craft(1.8, 0.178, 0.16, 2), () => 0);
  assert.ok(whoop.U < 2);
  assert.ok(seven.U > 10);
  const still = five(1);
  still.thrust.fill(0);
  assert.equal(jet(still, () => 0).q, 0);
});

test("The footprint moves with tilt, lags behind in fast flight, drifts with wind and stops at a roof", () => {
  const s = five(3);
  s.up.set(Math.sin(0.5), Math.cos(0.5), 0);
  const tilted = jet(s, () => 0, {});
  assert.ok(Math.abs(tilted.x + 3 * Math.tan(0.5)) < 0.1, tilted.x);
  s.up.set(0, 1, 0);
  s.v.set(20, 0, 0);
  const fast = jet(s, () => 0, {});
  assert.ok(fast.x < -3);
  assert.ok(fast.q < tilted.q);
  s.v.set(0, 0, 0);
  s.wind.set(0, 0, 5);
  assert.ok(jet(s, () => 0, {}).z > 0.5);
  s.wind.set(0, 0, 0);
  s.clearance = 0.5;
  const roof = jet(s, () => 0, {});
  assert.ok(Math.abs(roof.y - 2.5) < 0.01);
  // Upside down the air goes up and nothing below moves.
  s.up.set(0, -1, 0);
  assert.equal(jet(s, () => 0, {}).hit, false);
});

test("Air spreads outward along the ground, weakens with radius and dies above the sheet", () => {
  const wash = rotorWash(() => 0),
    out = new T.Vector3();
  wash.update(five(1), 0);
  const u = (r, h = 0.03) => wash.at(r, h, 0, out).x;
  assert.ok(u(0.5) > u(1) && u(1) > u(2) && u(2) > 0.8);
  assert.ok(wash.at(-1, 0.03, 0, out).x < 0);
  assert.equal(u(1, 2), 0);
});

test("Stirred plants calm down after the aircraft leaves, and a seek starts from still air", () => {
  const wash = rotorWash(() => 0),
    trail = wash.uniforms.washTrail.value;
  for (let t = 0; t < 1; t += 1 / 60) wash.update(five(1), t);
  const peak = Math.max(...trail.map((v) => v.w));
  assert.ok(peak > 8);
  const idle = five(1);
  idle.thrust.fill(0);
  for (let t = 1; t < 4; t += 1 / 60) wash.update(idle, t);
  assert.ok(Math.max(...trail.map((v) => v.w)) < 0.4);
  wash.update(five(1), 4);
  wash.update(null, 0);
  assert.ok(trail.every((v) => v.w === 0));
  assert.equal(wash.uniforms.washFrom.value.w, 0);
});

test("Recorded motor activity drives the same air in a replay without reading live forces", () => {
  const live = five(1),
    replay = Object.create(live);
  replay.motor = 0;
  assert.equal(thrustOf(replay), 0);
  replay.motor = 0.5;
  assert.ok(Math.abs(thrustOf(replay) - 0.7 * 9.80665) < 1e-6);
});

test("Loose leaves rest until the air reaches them, blow outward, settle and obey the graphics level", () => {
  const scene = new T.Scene(),
    wash = rotorWash(() => 0),
    update = looseLeaves(scene, () => 0, wash),
    mesh = scene.children[0],
    tier = { quality: 3, effects: true };
  const where = () => {
    const m = new T.Matrix4(), list = [];
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      list.push(new T.Vector3().setFromMatrixPosition(m));
    }
    return list;
  };
  const run = (s, from, seconds) => {
    for (let t = from; t < from + seconds; t += 1 / 60) {
      wash.update(s, t);
      update(s, tier);
    }
  };
  run(five(9), 0, 0.3);
  const before = where();
  run(five(9), 0.3, 0.3);
  assert.ok(where().every((p, i) => p.distanceTo(before[i]) < 1e-9));
  run(five(0.6), 0.6, 2);
  const after = where();
  const close = before.map((p, i) => [p, after[i]]).filter(([p]) => Math.hypot(p.x, p.z) < 1.2);
  assert.ok(close.length >= 2);
  const mean = (k) => close.reduce((n, e) => n + Math.hypot(e[k].x, e[k].z), 0) / close.length;
  assert.ok(mean(1) > mean(0) + 0.5, `${mean(0)} ${mean(1)}`);
  assert.ok(after.every((p) => p.y >= 0 && p.y < 4 && Number.isFinite(p.x)));
  tier.quality = 1;
  update(five(1), tier);
  assert.equal(mesh.count, 30);
  tier.effects = false;
  update(five(1), tier);
  assert.equal(mesh.visible, false);
});
