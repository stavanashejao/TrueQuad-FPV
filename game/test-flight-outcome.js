import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { BoundaryReturn, impactFailure } from "./flight-outcome.js";
import { faultCard } from "./garage/fault-card.js";
import { rig } from "./checks/flight-study.js";
import { contact } from "./contact.js";
import { dt, factory } from "./physics.js";
import { report, staticBench } from "./garage/bench.js";
import { account, purchase, equip } from "./garage/store.js";
import { response } from "./checks/flight-loading.mjs";
import { releaseTrial } from "./checks/throttle-release.mjs";
import { hardware } from "./garage/parts.js";
import { descentDrag } from "./flight-loading.js";

test("Exactly 20 seconds of continuous time out of bounds, including diagonal exits and a paused clock", () => {
  const edge = new BoundaryReturn();
  let t = 235;
  assert(!edge.update(false, t));
  assert.match(
    edge.hint({ x: -101, z: -101, y: 0 }, 100, 60, t),
    /20 s · Turn southeast/,
  );
  for (let i = 0; i < 9600; i++) {
    assert(!edge.update(false, t));
    t += dt;
  }
  assert(edge.update(false, t));
  assert(!edge.update(true, t));
  assert(!edge.update(false, t + 3));
  assert(!edge.update(false, t + 3));
  assert.match(
    edge.hint({ x: 0, y: 61, z: 2 }, 100, 60, t + 3),
    /20 s · Descend/,
  );
  assert(!edge.update(true, t + 23));
  assert.equal(edge.deadline, null);
});

function hit(s, speed, surface = "solid", x = 1, y = 0, z = 0) {
  const n = new Vector3(x, y, z).normalize();
  s.v.copy(n).multiplyScalar(-speed);
  s.w.set(0, 0, 0);
  contact(s, n, 0.001, surface);
  return s;
}
const quad = (frame = "frame-4", rings = 0, options = {}) =>
  rig({ frame }, { construction: { rings }, ...options });
test("Rims absorb light strikes, then deform and expose only the struck blades", () => {
  for (const [id, rings] of [
    ["frame-1", 0],
    ["frame-3", 0],
    ["frame-4", 1],
    ["frame-4", 2],
    ["frame-1-2", 0],
  ]) {
    const s = hit(quad(id, rings), 7);
    assert(s.guardDamage[0] > 0 && !s.guardDamage[1]);
    assert(!s.propWear.some(Boolean) && !impactFailure(s));
    assert.equal(s.incidents[0].first, "Duct");
    hit(s, 14);
    assert(s.propWear[0] > 0 && !s.propWear[1]);
    assert.deepEqual(s.ledger.prop, s.propWear);
  }
  const s = hit(quad(), 7);
  assert(s.propWear[0] > 0 && !s.propWear[1]);
  assert.equal(s.incidents[0].first, "Prop");
});
test("A broken prop below 16 m/s or insufficient remaining lift ends play, light wear does not", () => {
  const s = hit(quad(), 5);
  assert(!impactFailure(s));
  hit(s, 15);
  s.crashReason = impactFailure(s);
  assert.match(s.crashReason, /Front left prop broke/);
  assert.match(faultCard(s, "Severe impact"), /g avg/);
  const weak = quad();
  weak.motorDamage.fill(0.8);
  assert.match(impactFailure(weak), /Remaining lift/);
  assert(!impactFailure(hit(quad("frame-0", 0, { damageOn: false }), 15)));
});
test("Guard geometry, mass, clearance, materials and purchase persist together", () => {
  const { next } = purchase(
    account(),
    { ...factory(), construction: { rings: 1 } },
    { frame: "frame-4" },
  );
  const restored = equip(factory(), next);
  assert.equal(restored.construction.rings, 1);
  const open = quad(),
    guard = quad("frame-4", 1),
    carbon = quad("frame-4", 2);
  assert(
    guard.f.duct &&
      !open.f.duct &&
      guard.mass > carbon.mass &&
      carbon.mass > open.mass,
  );
  assert(guard.dragArea > open.dragArea);
  assert.match(report(guard.hw), /PA12 nylon/);
  assert.equal(hardware({ frame: "frame-0" }, { rings: 1 }).frame.duct, false);
  assert.equal(
    quad("frame-4", 1, { diameter: 108 }).obstruction,
    "Prop hits duct",
  );
  assert(hit(carbon, 9).guardDamage[0] < hit(guard, 9).guardDamage[0]);
});
test("Impact location, surface compliance, absorbed work and material affect different parts", () => {
  const a = hit(quad(), 12, "metal", 0, 0, 1);
  const b = hit(quad(), 12, "soil", 0, 0, 1);
  const c = hit(quad(), 12, "metal", 0, 0, -1);
  assert(a.incidents[0].meanG > b.incidents[0].meanG);
  assert(
    a.ledger.camera[0] > c.ledger.camera[0] &&
      c.ledger.vtx[0] > a.ledger.vtx[0],
  );
  assert(a.ledger.camera[0] > b.ledger.camera[0]);
  assert.equal(hit(quad(), 10, "solid", 0, -1).incidents[0].first, "Battery");
  assert.equal(hit(quad(), 10, "solid", 0, 1).incidents[0].first, "Base");
});
test("Rotor drag is dissipative and fades with crossflow and thrust", () => {
  const d = (v, x = 0, i = 0) => descentDrag(0.005, 1.2, v, x, i);
  assert.equal(d(-2), 0);
  assert.equal(d(0), 0);
  assert(d(5) > 0 && d(10) > d(5) && d(10) > d(10, 12) && d(10) > d(10, 0, 9));
});

test("Quill keeps reserve power without outrunning the freestyle build, with distinct manual and assisted descents", () => {
  const quill = response("frame-4", { throttle: 0.5 }, 2);
  const bench = staticBench(quill.hw);
  assert(
    bench.ratio > 5 &&
      bench.ratio < 8 &&
      bench.rpm > 34000 &&
      bench.rpm < 41000,
  );
  assert(quill.p.y > 126 && quill.p.y < 140);
  assert(response("frame-0", { throttle: 0.5 }, 2).p.y > quill.p.y);
  const cut = response("frame-4", { throttle: 0 }, 3);
  const level = response("frame-4", { lift: -1 }, 2, true);
  assert(cut.v.y < -8 && cut.v.y > -12);
  assert(cut.v.y > response("frame-6", { throttle: 0 }, 3).v.y);
  assert(level.v.y > -4 && level.v.y < -2);
  assert(response("frame-4", { throttle: 1 }, 2).p.y > quill.p.y + 15);
});

test("Light taps scuff only once per bounce cluster and do not mask a hard second impact", () => {
  for (const id of ["frame-0", "frame-1", "frame-3", "frame-4", "frame-6"]) {
    const s = hit(quad(id), 4, "metal");
    // Full-speed blades graze the metal for one tick.
    assert(Math.max(...s.guardDamage, ...s.armDamage) < 0.01 && Math.max(...s.propWear) < 0.02);
    assert(!s.frameDamage && !s.motorDamage.some(Boolean));
    const before = JSON.stringify(s.ledger);
    s.t += 0.05;
    hit(s, 4, "metal");
    // Another touch only lets the spinning blades graze the metal.
    const again = JSON.parse(before), worn = JSON.parse(JSON.stringify(s.ledger));
    assert(worn.prop.every((x, i) => x - again.prop[i] < 0.02));
    worn.prop = again.prop;
    assert.deepEqual(worn, again);
    hit(s, 14, "metal");
    assert.notEqual(JSON.stringify(s.ledger), before);
  }
});

test("Centering Hover trim on the toothpick sustains hover through each receiver curve", () => {
  for (const family of ["bf", "inav", "ap"]) {
    const r = releaseTrial("frame-4", family);
    // INAV rounds the stick to whole microseconds, so its trim is coarser.
    assert(Math.abs(r.hoverChange) < (family === "inav" ? 0.9 : 0.4), family);
    assert(r.manualTime < 0.8 && r.manualDrop > 1 && r.manualDrop < 3, family);
    assert(r.descent > 2 && r.descent < 3.2, family);
    assert(r.arrestDistance > 0 && r.arrestDistance < 0.85, family);
    assert(Math.abs(r.residual) < 0.05 && r.upright > 0.99, family);
  }
});

test("Level brakes the tiny whoop sooner than the cruiser and INAV racer recovery stays stable", () => {
  const tiny = releaseTrial("frame-3", "bf");
  const cruiser = releaseTrial("frame-6", "bf");
  const racer = releaseTrial("frame-5", "inav");
  assert(tiny.descent < 2.7 && cruiser.descent > 6);
  assert(tiny.arrestDistance < cruiser.arrestDistance / 3);
  for (const r of [tiny, cruiser, racer]) {
    assert(r.arrestDistance > 0 && Math.abs(r.residual) < 0.05 && r.upright > 0.99);
  }
});

test("Manual cuts separate by loading even on identical frames", () => {
  function drop(weight) {
    const s = quad("frame-4", 0, { weight, assist: false, windOn: false });
    for (let i = 0; i < 2 / dt; i++) s.step({ throttle: 0 }, 0);
    return s;
  }
  const light = drop(80), heavy = drop(125);
  assert.equal(light.diskDragArea, heavy.diskDragArea);
  assert.equal(light.dragArea, heavy.dragArea);
  assert(light.v.y < -6 && heavy.v.y < light.v.y - 1);
  assert(heavy.p.y < light.p.y);
});
