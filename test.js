import {
  Flight,
  frames,
  factory,
  signal,
  dt,
  g,
  density,
  thrust,
  aero,
} from "./physics.js";
import { Vector3 } from "three";
import test from "node:test";
import assert from "node:assert/strict";
const model = (o = {}, speed = 0) =>
  new Flight(
    { ...factory(), flex: 0, noise: 0, gust: 0, ...o },
    new Vector3(0, 20, 0),
    { alt: 500, speed, az: 0 },
  );
const run = (s, u = {}, seconds = 2) => {
  for (let j = 0; j < seconds / dt; j++) s.step(u);
  return s;
};
test("Weight = mg, level hover and density at altitude", () => {
  for (let i = 0; i < 3; i++) {
    let s = run(model({ frame: i }));
    assert(Math.abs(s.p.y - 20) < 0.01);
    assert(Math.abs(s.thrust.reduce((x, y) => x + y) - s.mass * g) < 0.001);
  }
  assert(density(0) > density(1300) && density(100, 20) < density(100, -5));
  assert.equal(thrust(1, 200, 0.1, 0.12), 4 * thrust(1, 100, 0.1, 0.12));
  assert.equal(thrust(1, 100, 0.2, 0.12), 16 * thrust(1, 100, 0.1, 0.12));
});
test("Mass, geometry, prop and motor lag influence independent terms", () => {
  const s = model(),
    h = model({ weight: 120 });
  assert(h.mass > s.mass && h.rps[0] > s.rps[0]);
  assert(model({ spread: 120 }).J[0] > s.J[0]);
  assert(model({ propMass: 130 }).tau > s.tau);
  assert(model({ lag: 150 }).tau > s.tau);
  assert(model({ pitch: 120 }).ct > s.ct);
  assert(Math.abs(run(model({ cg: 4 }), {}, 0.1).w.z) > 0.01);
});
test("Wind moves an uncorrected quad downwind and closed loop brakes when sticks release", () => {
  for (let frame of [0, 1, 2]) {
    let s = run(model({ assist: false, frame }, 5));
    let dx = s.p.x;
    assert(dx > 0 && s.v.x > 0 && s.v.x < 5);
    assert(run(s).p.x > 2 * dx);
  }
  let r = run(model(), { pitch: 0.6 });
  assert(r.p.z < -4);
  let a = r.v.length();
  assert(run(r, {}, 3).v.length() < a * 0.35);
});
test("Gust, wake and surfaces with directional motion", () => {
  let a = aero(0.04, 0.08, 0.1, 0.14, 6, 6, 0),
    b = aero(2, 2, 2, 0.14, 6, 6, 20);
  for (let k of ["floor", "ceiling", "wall", "wash"]) assert(a[k] > b[k]);
  assert.equal(aero(2, 2, 2, 0.2, -5, 7, 1).wash, 0);
  assert(run(model({ gust: 40 }, 6)).v.distanceTo(run(model({}, 6)).v) > 0.001);
});
test("Reaction yaw, rate PID, latency, gyro vibration and battery sag", () => {
  assert(run(model(), { yaw: 0.7 }, 0.35).w.y < -0.5);
  const measure = (o) => run(model(o), { roll: 0.45 }, 0.067).w.z;
  const ref = measure({});
  for (let o of [
    { latency: 9 },
    { P: 60 },
    { I: 30 },
    { D: 120 },
    { processing: 0 },
    { processing: 6 },
    { filter: 20 },
    { flex: 85 },
    { noise: 90 },
  ])
    assert.notEqual(measure(o), ref);
  assert(run(model(), { lift: 1 }, 0.25).volts < run(model(), {}, 0.25).volts);
});
test("Signal attenuation, terrain shadow and band", () => {
  assert(signal(250, 5.8, false) > signal(250, 5.8, true));
  assert(signal(900, 2.4, false) > signal(900, 5.8, false));
});
test("Deterministic mixed maneuvers and stable state under gusts", () => {
  function maneuver(i) {
    let s = model({ ...factory(), frame: i, wind: 170 }, 7);
    for (let j = 0; j < 480 * 18; j++)
      s.step({
        pitch: Math.sin(j / 550),
        roll: Math.cos(j / 790),
        lift: 0.45,
        yaw: -0.42,
      });
    assert(Math.abs(s.q.length() - 1) < 1e-7 && s.v.length() < 60);
    return s.p;
  }
  for (let i = 0; i < frames.length; i++)
    assert.deepEqual(maneuver(i), maneuver(i));
});
import { compare, cases } from "./bench.js";
test("Each paired experiment has a finite, measurable effect on all frames", () => {
  for (let frame = 0; frame < frames.length; frame++) {
    for (let i = 0; i < cases.length; i++) {
      let {
        spec,
        traces: [a, b],
      } = compare(i, { ...factory(), P: 72, frame });
      assert(a.every(Number.isFinite) && b.every(Number.isFinite));
      assert(
        a.some((v, j) => Math.abs(v - b[j]) > 1e-6),
        spec.title,
      );
      if (i === 0) assert(a[11] > b[11]);
      if (i === 3) assert(b.at(-1) > a.at(-1));
    }
  }
});
import { curves, evaluate } from "./propellers.js";
test("Held-out UIUC propeller points, separate RPM sweeps", () => {
  // Actual J, CT and CP points in the test sweeps listed in prop_fit.py.
  for (let [i, j, ct, cp] of [
    [0, 0.340766, 0.141014, 0.098034],
    [1, 0.22383, 0.094456, 0.049965],
    [2, 0.344, 0.0489, 0.036],
  ]) {
    assert(Math.abs(ct - evaluate(curves[i].ct, j)) < 0.009);
    assert(Math.abs(cp - evaluate(curves[i].cp, j)) < 0.006);
  }
});
test("Bank reduces vertical support, inverted thrust adds to gravity", () => {
  for (let frame of [0, 1, 2])
    for (let angle of [0, Math.PI / 3, Math.PI / 2, Math.PI]) {
      const s = model({ assist: false, frame });
      s.q.setFromAxisAngle(new Vector3(0, 0, 1), angle);
      s.step({});
      assert(Math.abs(s.force.y / s.mass - g * (Math.cos(angle) - 1)) < 0.0001);
      assert(Math.abs(s.force.x / s.mass + g * Math.sin(angle)) < 0.0001);
    }
});
test("Roll, pitch and yaw signs, torque cancellation and return to zero rate", () => {
  for (let frame of [0, 1, 2])
    for (let [key, axis] of [
      ["roll", "z"],
      ["pitch", "x"],
      ["yaw", "y"],
    ]) {
      const a = run(model({ assist: false, frame }), { [key]: 0.5 }, 0.22);
      const b = run(model({ assist: false, frame }), { [key]: -0.5 }, 0.22);
      assert(a.w[axis] < -1 && b.w[axis] > 1);
      assert(Math.abs(a.w[axis] + b.w[axis]) < 0.02);
      assert(Math.abs(run(a, {}, 0.25).w[axis]) < 0.35);
    }
});
test("Gravity and drag compare with analytic quadratic-drag fall from rest", () => {
  for (let frame of [0, 1, 2]) {
    const s = model({ frame, assist: false });
    // Remove only rotor speed for this limiting case. Air density varies slightly as altitude falls.
    s.powered = false;
    s.rps.fill(0);
    const terminal = Math.sqrt((2 * s.mass * g) / (s.rho * 1.65 * s.dragArea));
    run(s, { throttle: 0 }, 1);
    const exactV = terminal * Math.tanh(g / terminal);
    const exactY = (terminal ** 2 / g) * Math.log(Math.cosh(g / terminal));
    assert(
      Math.abs(-s.v.y - exactV) < 0.012 && Math.abs(20 - s.p.y - exactY) < 0.01,
    );
  }
});
