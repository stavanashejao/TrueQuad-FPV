import { packetProfile, evaluate } from "./rf.js";
import { contact, kinetic } from "./contact.js";
import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { rig } from "./checks/flight-study.js";
import { strikeArm, flexFactor } from "./fracture.js";
import { account, checkout, settle, installedWear } from "./garage/store.js";
import { requestFault } from "./damage.js";
import { record, sample } from "./telemetry.js";
import { factory } from "./physics.js";
import { RotorFlow } from "./rotor-flow.js";
import { discOverlap, downwashDeficit } from "./wake.js";
import { pathSampler, terrainLoss, diffraction } from "./rf.js";
import { geometryDop, solveRanges, skyMask, Receiver } from "./navigation.js";
import { slantFactor } from "./range-delay.js";
import { videoInput } from "./video-supply.js";
import { stand, motorPoint } from "./motor-reference.js";
import { throttleCurve } from "./tuning/profile.js";
import { inavThrottle, copterShape } from "./garage/firmware.js";
function near(x, y, tol = 1e-9) {
  assert(Math.abs(x - y) < tol, x + " != " + y);
}
test("Rotating plates reverse axial flow under pitch reversal. Flat or stationary blades cannot pump", () => {
  const run = (pitchRatio, speed = 1) => {
    const f = new RotorFlow({ size: 24, blades: 2, pitchRatio, speed });
    for (let i = 0; i < 24; i++) f.step();
    const r = f.result();
    assert(r.after <= 0.03 * r.before);
    assert(r.top.some((w) => w > 0.5));
    assert(r.plane.every(Number.isFinite));
    return r.mean;
  };
  const a = run(0.8),
    b = run(-0.8);
  assert(a > 0.01 && b < -0.01);
  near(run(0), 0);
  near(run(0.8, 0), 0);
  near(run(0.8), a);
  assert.throws(() => new RotorFlow({ size: 9999 }));
  assert.throws(() => new RotorFlow({ pitchRatio: NaN }));
});
test("Finite-disc wake kernel matches direct area quadrature including oblique offsets", () => {
  for (const v of [0.001, 0.08, 0.36, 0.64, 0.89])
    for (const axial of [0, 0.31, 1.9])
      for (const r of [0, 0.19, 0.81, 1.6, 2.8]) {
        let sum = 0;
        for (let i = 0; i < 100; i++)
          for (let j = 0; j < 128; j++) {
            const t = (v * (i + 0.5)) / 100;
            sum += Math.exp(
              -axial -
                r * r -
                t +
                2 * r * Math.sqrt(t) * Math.cos((2 * Math.PI * j) / 128),
            );
          }
        near(discOverlap(axial + r * r, axial, v), sum / 12800, 0.00075);
      }
});
test("Recorded-pair lab load is isolated and applied before the IMU and trajectory updates", () => {
  const a = record(factory(), 28, false),
    b = record(factory(), 28, true);
  near(a[600].passingWake, 0);
  near(b[600].passingWake, 100 * downwashDeficit(0));
  assert(b[600].ay < a[600].ay - 1);
  assert(b[600].accY < a[600].accY - 1);
  assert(b.at(-1).pos[1] < a.at(-1).pos[1]);
});
test("Bending, compression, material choice, persistence, and repairs affect distinct arm sections", () => {
  const strike = (n, layup = 0) => {
    const s = rig({ frame: "frame-0" }, { construction: { layup } });
    strikeArm(s, 0, -s.arm, -s.arm, n, 8, 1, 0, 0.1);
    return s;
  };
  const a = strike(new Vector3(1, 0, 1).normalize());
  const b = strike(new Vector3(0, 1, 0)),
    c = strike(new Vector3(0, 1, 0), 2);
  assert(a.sectionsWear[2] > a.sectionsWear[0]);
  assert(
    b.sectionsWear[0] > b.sectionsWear[1] &&
      b.sectionsWear[1] >= b.sectionsWear[2],
  );
  assert(c.flexFactor > b.flexFactor && c.flexFactor < 1);
  assert(a.sectionsWear.slice(3).every((x) => x === 0));
  near(sample(a).mountWear, a.sectionsWear[2] * 100);
  near(flexFactor(Array(12).fill(0)), 1);
  const saved = account(
    settle(checkout(account(), a.o.parts), { sim: a, time: 1, score: 0 }),
  );
  const wear = installedWear(saved);
  assert.deepEqual(wear.sectionsWear, a.sectionsWear);
  assert.equal(rig(a.o.parts, { wear }).flexFactor, a.flexFactor);
  const repair = checkout(saved, a.o.parts, [a.o.parts.frame]);
  assert(installedWear(repair).sectionsWear.every((x) => x === 0));
  requestFault(a, "repair");
  near(a.flexFactor, 1);
  assert(a.sectionsWear.every((x) => x === 0));
  assert(a.ledger.sectionsWear[2] > 0);
});
test("UNIFY PRO32 HV reference watts and HDZero Whoop Lite load reach the battery solver", () => {
  const p = { vtx: { id: "vtx-0" } };
  for (const [v, lo, hi] of [
    [14.8, 0.13, 0.45],
    [22, 0.09, 0.3],
  ]) {
    near(videoInput(p, 0.025, v), v * lo);
    near(videoInput(p, 1, v), v * hi);
  }
  const s = rig({ frame: "frame-0", vtx: "vtx-0", power: "power-1000" });
  s.step({});
  near(s.powertrain.videoWatts, 6.66);
  assert(s.powertrain.electronics > s.powertrain.videoWatts);
  const h = rig({ frame: "frame-1", vtx: "vtx-6" });
  h.step({});
  near(h.powertrain.videoWatts, 5);
});
test("Bitcraze fixture preserves all measured anchors and rejects extrapolation", () => {
  assert.equal(stand.length, 16);
  for (const [duty, amps, grams, volts, rpm] of stand) {
    const value = motorPoint(duty);
    near(value.rpm, rpm);
    near(value.watts, amps * volts);
    near(value.thrust, grams * 0.00980665);
    assert(value.measured);
  }
  assert(!motorPoint(55).measured);
  assert.throws(() => motorPoint(100));
});
test("Two isolated ridges use the separation term once, reciprocal on all bands", () => {
  const a = new Vector3(0, 5, 0),
    b = new Vector3(900, 5, 0);
  const trace = pathSampler(
    (x) => (Math.abs(x - 300) < 1 || Math.abs(x - 600) < 1 ? 35 : 0),
    [],
    [],
  );
  const p = trace(a, b);
  near(p.pair.correction, 10 * Math.log10(4 / 3));
  for (const ghz of [0.868, 0.915, 2.4, 5.8]) {
    const edge = diffraction(15 * Math.sqrt((4 * ghz) / (300 * 0.299792458)));
    assert(edge > 15);
    near(terrainLoss(p, ghz), 2 * edge + 10 * Math.log10(4 / 3));
    near(terrainLoss(p, ghz), terrainLoss(trace(b, a), ghz));
  }
  assert.equal(
    pathSampler((x) => (x >= 300 && x <= 600 ? 35 : 0), [], [])(a, b).pair,
    null,
  );
});
test("Position and receiver clock separate, masks retain satellite identity and remove stale fixes", () => {
  const rays = skyMask(() => 0)(new Vector3(0, 1, 0), 9, 16);
  const projection = [];
  const dop = geometryDop(rays, projection);
  const d = solveRanges(
    projection,
    rays.map(([x, z, y]) => 32000 - 3 * x + 7 * z - 12 * y),
  );
  near(d[0], 3);
  near(d[1], -7);
  near(d[2], 12);
  near(d[3], 32000);
  near(
    projection.reduce((s, k) => s + k[0] ** 2 + k[1] ** 2 + k[2] ** 2, 0),
    dop.pdop ** 2,
  );
  const rx = new Receiver(() => rays.slice(2));
  const s = rig({ gps: "gps-2" });
  rx.sample(s, 32);
  assert.equal(rx.rays[0].sv, 2);
  const p = rx.displacement(s, 32, true).slice();
  s.reflectX = 1;
  s.reflection = 1;
  assert.notDeepEqual(rx.displacement(s, 32, true), p);
  s.weather.indoor = true;
  rx.sample(s, 33);
  assert(!rx.locked && rx.projection.length === 0);
  near(slantFactor(1), 1);
  assert(slantFactor(0.2) > 4);
});
test("Throttle curve boundaries and Copter acceleration limits stay finite at input extremes", () => {
  near(throttleCurve({ thr_mid: 100, thr_hover: 23, thr_expo: 0 }, 1), 0.23);
  near(throttleCurve({ thr_mid: 0, thr_hover: 23, thr_expo: 0 }, 0), 0);
  const c = { min_check: 1100, thr_mid: 50, thr_expo: 0, throttle_idle: 8 };
  near(inavThrottle(c, 0.1), 0);
  near(inavThrottle(c, 1), 1);
  near(inavThrottle({ ...c, min_check: 2000 }, 1), 0);
  near(copterShape(0, 4, 5, 0.1, 0.01), 0.5);
  near(copterShape(0, 4, 0, 0.1, 0.01), 4);
});

test("Released assemblies preserve rigid momentum and use a bounded share of contact loss", () => {
  for (let frame = 0; frame < 7; frame++) {
    const s = rig({
      frame: "frame-" + frame,
      gps: "gps-1",
      buzzer: "buzzer-1",
    });
    s.v.set(-40, 2, 4);
    s.q.setFromAxisAngle(new Vector3(0, 1, 0), 0.25);
    s.w.set(1, 2, 3);
    const initial = kinetic(s);
    contact(s, new Vector3(1, 0, 0), 0.005);
    const angular = s.w.clone().applyQuaternion(s.q);
    const impulse = new Vector3(),
      moment = new Vector3();
    let energy = 0;
    for (const a of s.fragments.filter((a) => a.slot)) {
      const r = a.p.clone().sub(s.p);
      const init = angular.clone().cross(r).add(s.v);
      const delta = a.v.clone().sub(init).multiplyScalar(a.mass);
      impulse.add(delta);
      moment.add(r.cross(delta));
      energy += 0.5 * a.mass * (a.v.lengthSq() - init.lengthSq());
      near(a.spin, angular.length());
    }
    near(impulse.length(), 0);
    near(moment.length(), 0);
    assert(energy > 0);
    near(energy, 0.03 * (initial - kinetic(s)), 1e-7);
  }
});

test("ELRS rates change relative sensitivity and packet cadence without changing the video model", () => {
  const path = pathSampler(
    () => 0,
    [],
    [],
  )(new Vector3(0, 150, 0), new Vector3(8000, 150, 0));
  for (const [rx, sensitivity, rates] of [
    ["rx-0", [-108, -115, -112, -108], [250, 50, 150, 250]],
    ["rx-1", [-117, -120, -117, -111], [100, 50, 100, 250]],
  ]) {
    const s = rig({ rx, radio: "radio-" + rx.at(-1) + "-0" });
    const results = rates.map((rate, i) => {
      s.o.packetMode = i;
      const v = evaluate(path, s);
      assert.equal(v.sensitivity, sensitivity[i]);
      assert.equal(v.rate, rate);
      assert.equal(packetProfile(rx, i).loss, sensitivity[i] - sensitivity[0]);
      return v;
    });
    assert(results[1].rc > results[3].rc);
    near(results[1].video, results[3].video);
  }
});
