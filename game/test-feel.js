import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Scene } from "three";
import { Flight, factory } from "./physics.js";
import { collisionGrid } from "./landmarks.js";
import { brushTree } from "./damage.js";
import { flightSound } from "./acoustics.js";
import { windField } from "./air.js";
import { shedLeaves } from "./parks/shed.js";
import { rotorWash } from "./parks/wash.js";
import { crowns } from "./expansion/canopy.js";

const tree = Object.assign([0, 0, 0, 10], { kind: "oak", width: 0.36, base: 0.27, round: true, soft: true });
const detect = collisionGrid([], { items: [], stones: [], crowns: [tree] }, { ground: () => 0 }, new Vector3(200, 0, 200));
const craft = (o = {}) => new Flight({ ...factory(), frame: 0, wind: 0, gust: 0, eddy: 0, thermal: 0, draft: 0, damageOn: false, ...o }, new Vector3(0, 5, 0), { speed: 8, az: 0, alt: 0 });

test("Crowns in the smaller parks brush the aircraft without becoming a wall", () => {
  const inside = detect(new Vector3(2, 6, 0), 0.1);
  assert.equal(inside.hit, false);
  assert.ok(inside.density > 0.1 && inside.foliage === tree);
  assert.equal(detect(new Vector3(2, 1, 0), 0.1).density, 0);
  assert.equal(detect(new Vector3(9, 6, 0), 0.1).density, 0);
  const made = crowns([{ kind: "fir", x: 1, y: 2, z: 3, h: 9, w: 8 }, { kind: "bush", x: 0, y: 0, z: 0, h: 1, w: 1 }]);
  assert.equal(made.length, 1);
  assert.ok(made[0].soft && !made[0].round);
});
test("Twigs slow and twist the aircraft, and count the leaves they lose", () => {
  const run = (speed) => {
    const s = craft();
    s.p.set(3.2, 6, 0.4);
    s.v.set(-speed, 0, 0);
    for (let i = 0; i < 40; i++) {
      s.t += 1 / 480;
      brushTree(s, { foliage: tree, density: 0.35 }, 1 / 480);
    }
    return s;
  };
  const fast = run(9), slow = run(1);
  assert.ok(fast.v.length() < 9);
  assert.ok(fast.w.length() > 0.15 && fast.w.length() < 14, String(fast.w.length()));
  assert.ok(slow.w.length() < fast.w.length());
  assert.ok(fast.leafStrike > slow.leafStrike && slow.leafStrike > 0);
});
test("Struck leaves fall slowly to the ground and then disappear", () => {
  const scene = new Scene(), shed = shedLeaves(scene, () => 0), tier = { effects: true, quality: 2 };
  const s = { p: new Vector3(0, 4, 0), v: new Vector3(), wind: new Vector3(), arm: 0.12, leafStrike: 0, struckTree: tree };
  shed(s, tier, 0);
  assert.equal(shed.mesh.visible, false);
  s.leafStrike = 1;
  shed(s, tier, 1 / 60);
  assert.equal(shed.mesh.visible, true);
  for (let t = 2 / 60; t < 11; t += 1 / 60) shed(s, tier, t);
  assert.equal(shed.mesh.visible, false);
  s.leafStrike = 3;
  shed(s, { effects: false, quality: 0 }, 12);
  assert.equal(shed.mesh.visible, false);
});
test("Air behind a tree is slower, recovers downwind and leaves the upwind side alone", () => {
  const lee = (x, y = 4, z = 0) => detect.lee(new Vector3(x, y, z), 1, 0);
  assert.ok(lee(8) > 0.3);
  assert.ok(lee(8) > lee(40));
  assert.equal(lee(-12), 0);
  assert.equal(lee(8, 30), 0);
  assert.equal(lee(8, 4, 30), 0);
  const s = craft({ wind: 100, shelterOn: true });
  s.p.set(8, 4, 0);
  const wind = () => {
    let sum = 0;
    for (s.tick = 0; s.tick < 24000; s.tick++) {
      s.t += 1 / 480;
      windField(s, 0, Infinity, 0, 0);
      if (s.tick >= 4000) sum += s.wind.x;
    }
    return sum / 20000;
  };
  const open = wind();
  s.treesUpwind = detect.lee;
  assert.ok(wind() < open * 0.9, "open " + open);
});
test("Echoes follow the distance to walls, roofs and ground", () => {
  const s = craft();
  s.motor = 0.6;
  s.p.set(0, 1, 0);
  const view = { active: true, floor: 0, id: 0, venue: 0 };
  Object.assign(s, { wallGap: 1.5, roofGap: Infinity });
  const near = flightSound(s, view);
  s.wallGap = 20;
  const far = flightSound(s, view);
  assert.ok(near.echo[0] < far.echo[0] && near.space > far.space);
  Object.assign(s, { covered: true, roofGap: 3 });
  const bridge = flightSound(s, view);
  s.roofGap = 14;
  assert.ok(bridge.space > flightSound(s, view).space);
  s.p.y = 0.4;
  const low = flightSound(s, view);
  s.p.y = 6;
  const high = flightSound(s, view);
  assert.ok(low.hollow.level > 0.1 && high.hollow.level === 0);
  s.leavesNear = () => 1;
  assert.ok(flightSound(s, view).rustle > 0.1 && high.rustle === 0);
});
test("The nearest passing vehicle moves plants, and a parked one does not", () => {
  const wash = rotorWash(() => 0), car = (x, v) => ({ position: new Vector3(x, 0, 0), velocity: new Vector3(v, 0, 0) });
  wash.passing([car(30, 20), car(10, 16)], new Vector3());
  assert.equal(wash.uniforms.washPass.value.x, 10);
  wash.passing([car(4, 0)], new Vector3());
  assert.equal(wash.uniforms.washPass.value.w, 0);
  wash.passing(undefined, new Vector3());
});
