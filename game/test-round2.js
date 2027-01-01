import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Scene } from "three";
import { ParkFlow } from "./park-flow.js";
import { rig } from "./checks/flight-study.js";
import { impactDamage } from "./damage.js";
import { stepFragments, fragmentView } from "./fragments.js";
import { ReceiverLink } from "./rf.js";
import { hubClearance } from "./garage/construction.js";
import { ringAxial } from "./wake.js";
import { gpsPacket } from "./firmware/sensors.js";
import { fatigue } from "./service-life.js";
import { skyMask, dilution } from "./navigation.js";
import { Flight, factory, g, dt } from "./physics.js";
test("Local projection slows normal flow at a wall and recovers above it", () => {
  const grid = new ParkFlow([[4, 0, 0, 2, 4, 8]]),
    p = new Vector3();
  grid.solve(p, 0, 1, 0);
  assert(grid.x < -0.2 && Math.abs(grid.z) < 0.03);
  assert(Math.hypot(grid.x, grid.z) <= 0.650001);
  grid.solve(p, 0.01, 0, 1);
  assert(grid.x < -0.2);
  p.y = 10;
  grid.solve(p, 1, 1, 0);
  // The 3D field still bends over the roof, outside the old horizontal slice.
  assert(grid.y > 0 && Math.abs(grid.x) < 0.01);
  p.y = 16;
  grid.solve(p, 2, 1, 0);
  assert.equal(grid.x, 0);
});
test("Prop release is confined to the struck side, moves independently and expires", () => {
  const s = rig({ frame: "frame-0" });
  s.v.set(-26, 0, 0);
  impactDamage(s, new Vector3(1, 0, 0), s.v, s.w);
  assert.equal(s.fragments.filter((a) => !a.kind).length, 2);
  assert.equal(s.damage[0], 1);
  assert.equal(s.damage[1], 0);
  const a = s.fragments[0],
    before = a.p.clone();
  stepFragments(s, 0.01, 0);
  assert(a.p.x < before.x && a.p.y < before.y);
  const scene = new Scene(),
    view = fragmentView(scene);
  view(s.fragments);
  assert.equal(scene.children[0].count, s.fragments.length);
  for (let i = 0; i < 2500; i++) stepFragments(s, dt, 0);
  view(s.fragments);
  assert.equal(scene.children[0].visible, false);
  assert.equal(s.fragments.length, 0);
});
test("Swept frame checks lateral offsets and exact tangency", () => {
  assert(hubClearance({ d: 2, armX: [1.4, 1.4, 2, 2], armZ: 0.99 }) > 0);
  assert.equal(hubClearance({ d: 2, armX: [1, 1, 1, 1], armZ: 1 }), 0);
});
test("Packet loss bursts repeat, hold a snapshot and preserve long-run delivery", () => {
  const r = new ReceiverLink(),
    input = { roll: 0.22 };
  r.read(input, 0, 1, 100);
  input.roll = 0.9;
  assert.equal(r.read(input, 0.005, 1, 100).roll, 0.22);
  function run() {
    r.reset();
    let n = 0,
      twice = 0;
    for (let i = 0; i < 20000; i++) {
      const last = r.lost;
      r.read(input, i * 0.011, 0.7, 100);
      if (r.lost) {
        n++;
        if (last) twice++;
      }
    }
    return [n, twice];
  }
  const a = run();
  assert.deepEqual(a, run());
  assert(Math.abs(a[0] / 20000 - 0.3) < 0.025);
  assert(a[1] / a[0] > 0.5);
});
test("ESC thermal recovery is hysteretic and leakage increases auxiliary demand", () => {
  const s = rig(),
    d = s.powertrain;
  d.esc = 100;
  d.supply(s);
  assert(d.derated);
  d.esc = 85;
  d.supply(s);
  assert.equal(d.escScale, 0.73);
  d.esc = 76;
  d.supply(s);
  assert.equal(d.escScale, 1);
  const dry = d.electronics;
  d.wet = 0.8;
  d.supply(s);
  assert(d.electronics > dry);
  d.load(s, 0, 1, 100, 100, dt);
  assert.equal(d.saturation[0], 1);
  assert(d.rotorPower[0] > 200 * Math.PI);
});
test("Damaged frame progressively weakens only while vibration stress is present", () => {
  const s = rig();
  s.frameDamage = s.ledger.frame[0] = 0.23;
  s.vibration = 0;
  fatigue(s, s.powertrain, 0.1);
  assert.equal(s.frameDamage, 0.23);
  s.vibration = 0.3;
  fatigue(s, s.powertrain, 0.1);
  assert(s.frameDamage > 0.23);
  assert(Math.abs(s.frameDamage - s.ledger.frame[0]) < 1e-12);
});
test("Ring radial field is antisymmetric across its plane", () => {
  const radial = (z) => ringAxial(0.08, z, 0.1, 0.2, 0.01, 0, 1);
  assert(radial(0.04) > 0);
  assert.equal(radial(0.04), -radial(-0.04));
});
test("GNSS changes geometry over time and drops queued positions when disabled", () => {
  const mask = skyMask(() => 0),
    p = new Vector3(0, 2, 0);
  assert.notEqual(dilution(mask(p, 0, 16)), dilution(mask(p, 2000, 16)));
  const nav = { gps: [{ due: 3 }], fix: { east: 0 } },
    s = rig();
  gpsPacket({ c: { SIM_GPS_DISABLE: 1 }, nav }, s);
  assert.equal(nav.fix, null);
  assert.equal(nav.gps.length, 0);
});
test("Wall interference follows actual rotor position and GPS reflections persist in still air", () => {
  const s = new Flight({ ...factory(), windOn: false }, new Vector3(0, 5, 0));
  s.step({}, 0, Infinity, s.d, 1, 0);
  assert(s.reflection > 0.9);
  assert(s.thrust[0] > s.thrust[1]);
});
test("Long vertical drop approaches terminal force balance on all frame classes", () => {
  for (let frame = 0; frame < 7; frame++) {
    const s = new Flight(
      { ...factory(), frame, assist: false, windOn: false, wakeOn: false },
      new Vector3(0, 500, 0),
    );
    s.powered = false;
    s.rps.fill(0);
    for (let i = 0; i < 480 * 11; i++) {
      s.step({ throttle: 0 });
      // Hold it flat. Free bodies rock and tumble, see test-realism.js.
      s.q.identity();
      s.w.set(0, 0, 0);
    }
    const terminal = Math.sqrt((2 * s.mass * g) / (s.rho * 1.65 * s.dragArea));
    assert(
      Math.abs(s.v.y + terminal) < terminal * 0.025,
      frame + " " + s.v.y + " " + terminal,
    );
  }
});
import { VirtualSystems } from "./firmware/flight.js";
test("Betaflight and INAV receiver checks follow lift and do not mutate valid samples", () => {
  for (const f of ["bf", "inav"]) {
    const ex = { f, c: { rx_min_usec: 950, rx_max_usec: 1850 }, held: {} };
    const s = { trim: 0.4 },
      input = { lift: 0, roll: 0.21 };
    const read = () => VirtualSystems.prototype.receive.call(ex, s, input);
    read();
    input.lift = 1;
    input.roll = -0.9;
    assert.equal(read().roll, 0.21);
    assert(ex.rejected);
    input.lift = -1;
    assert.equal(read().roll, -0.9);
    assert(!ex.rejected);
  }
});
test("Disabling damage prevents blade release at high impact speed", () => {
  const s = rig({ frame: "frame-0" }, { damageOn: false });
  s.v.set(-28, 0, 0);
  impactDamage(s, new Vector3(1, 0, 0), s.v, s.w);
  assert(!s.fragments?.length);
});
