import test from "node:test";
import assert from "node:assert/strict";
import { Quaternion, Vector3 as V } from "three";
import { integrateAttitude, principalInertia } from "./dynamics.js";
import { inducedSpeed, Wake } from "./wake.js";
import { Flight, frames, factory, dt, g } from "./physics.js";

test("Moments are realizable for all frames, spreads and weights", () => {
  for (const f of frames)
    for (const s of [0.75, 1, 1.3])
      for (const m of [0.75, 1, 1.35]) {
        const [a, b, c] = principalInertia(
          f.mass * 0.001 * m,
          (f.span * 0.001) / Math.sqrt(8),
          s,
        );
        assert(a > 0 && b > 0 && c > 0 && a + b > c && a + c > b && b + c > a);
      }
});
test("Torque-free tumbling conserves both energy and world angular momentum for 60 s", () => {
  const j = [0.0013, 0.0021, 0.0016],
    w = new V(9, -2, 4.7),
    q = new Quaternion(),
    inc = new Quaternion();
  const momentum = () => w.clone().multiply(new V(...j));
  const h = momentum(),
    e = h.dot(w) * 0.5;
  for (let i = 0; i < 60 / dt; i++) {
    integrateAttitude(w, q, inc, j, 0, 0, 0, 0, dt);
    if (i % 480 === 0) {
      assert(Math.abs((momentum().dot(w) * 0.5) / e - 1) < 1e-9);
      assert(momentum().applyQuaternion(q).distanceTo(h) / h.length() < 1e-9);
    }
  }
});
test("Constant torque follows the analytical rotation, with second order convergence", () => {
  const error = (steps) => {
    const j = [0.001, 0.0016, 0.001],
      w = new V(),
      q = new Quaternion(),
      inc = new Quaternion();
    for (let i = 0; i < steps; i++)
      integrateAttitude(w, q, inc, j, 0.004, 0, 0, 0, 1 / steps);
    assert(Math.abs(w.x - 4) < 1e-9);
    return Math.abs(2 * Math.atan2(q.x, q.w) - 2);
  };
  const coarse = error(240),
    normal = error(480),
    fine = error(960);
  assert(coarse / normal > 3.95 && normal / fine > 3.95 && normal < 1e-5);
});
test("A turning rotor exchanges equal and opposite angular momentum with the body", () => {
  const j = [0.001, 0.0016, 0.001],
    w = new V(),
    q = new Quaternion(),
    inc = new Quaternion();
  const delta = 0.001;
  integrateAttitude(w, q, inc, j, 0, -delta / dt, 0, delta / 2, dt);
  assert(Math.abs(w.y * j[1] + delta) < 1e-12);
});
test("Wake strength, delay, advection and memory depend on past motion", () => {
  const p = new V(),
    up = new V(0, 1, 0);
  const vi = inducedSpeed(0.8, 0.089, 1.2);
  assert(
    Math.abs(2 * 1.2 * Math.PI * (0.089 / 2) ** 2 * vi ** 2 - 0.8) < 1e-12,
  );
  function cross(speed, elapsed, source = 0) {
    let field = new Wake(0.089);
    field.start(0);
    field.emit(source, p, up, new V(speed, 0, 0), 0, vi);
    const point = new V(0, -vi * 0.03, 0);
    return field.encounter(0, point, elapsed, up, vi, dt, 1);
  }
  assert.equal(cross(0, 0), 0);
  assert(cross(0, 0.03) > cross(8, 0.03));
  assert(cross(0, 0.03, 1) > 0);
  assert.equal(cross(0, 0.35), 0);
});
test("Normalized descent into a fresh rotor wake causes greater exposure than lateral flight", () => {
  for (const frame of [0, 1, 2]) {
    const exposure = (side, seed) => {
      const s = new Flight(
        { ...factory(), frame, assist: false, seed, noise: 0, flex: 0 },
        new V(0, 100, 0),
        { speed: 0, alt: 0, az: 0 },
      );
      const vh = inducedSpeed((s.mass * g) / 4, s.d, s.rho);
      s.v.set(side * vh, -vh, 0);
      let exposure = 0;
      for (let j = 0; j < 80; j++) {
        s.step({});
        exposure += s.fx.wash / 80;
      }
      return [exposure, s.w.z];
    };
    const vertical = exposure(0, 121);
    assert(vertical[0] > exposure(1.25, 121)[0] + 0.15);
    assert.deepEqual(exposure(0, 121), vertical);
    assert.notEqual(exposure(0, 122)[1], vertical[1]);
  }
});
test("No negative dissipation from body drag, hover holds per axis and finite battery power at slider limits", () => {
  for (let frame of [0, 1, 2])
    for (let end of [false, true]) {
      const s = new Flight(
        {
          ...factory(),
          frame,
          assist: false,
          weight: end ? 135 : 75,
          spread: end ? 1.3 * 100 : 75,
          propMass: end ? 150 : 60,
          lag: end ? 160 : 60,
          cg: end ? 7 : -7,
          temp: end ? 25 : -20,
          wind: 230,
          gust: 120,
          P: 150,
          I: 160,
          D: 160,
          latency: 10,
          processing: 8,
        },
        new V(0, 90, 0),
        { speed: 5.6, az: 2.8, alt: 1480 },
      );
      for (let j = 0; j < 2 / dt; j++) {
        s.step({
          throttle: (j % 250) / 250,
          pitch: Math.sin(j / 100),
          roll: Math.cos(j / 84),
          yaw: 0.67,
        });
        assert(s.dragVelocity.dot(s.air) >= 0);
        assert(
          Number.isFinite(s.p.length() + s.w.length() + s.power) && s.volts > 0,
        );
        // A prop overtaken by the air brakes, but never by more than its drag.
        assert(s.rps.every((x) => x >= 0) && s.thrust.every((x) => x > -s.mass * 9.81));
      }
    }
});
import { ringAxial } from "./wake.js";
test("Ring quadrature agrees with the centerline limit and reverses sign outside the disk", () => {
  const R = 0.05,
    gamma = 0.12;
  for (const h of [0, 0.03, 0.08]) {
    const exact = (gamma * R ** 2) / (2 * (R ** 2 + h ** 2) ** 1.5);
    assert(Math.abs(ringAxial(0, h, R, gamma, 0) - exact) < 1e-12);
  }
  assert(ringAxial(0.1, 0, R, gamma, 0.01) < 0);
});
test("Per-hub wind gradients act through local rotor flow and the no-wind switch removes them", () => {
  const make = (windOn) =>
    new Flight(
      {
        ...factory(),
        windOn,
        noise: 0,
        flex: 0,
        shear: 1,
        eddy: 85,
        thermal: 4,
      },
      new V(0, 24, 0),
      { alt: 800, speed: 5, az: 0 },
    );
  const a = make(true),
    b = make(false);
  a.step({});
  b.step({});
  assert(a.wind.distanceTo(a.hubWind) > 1e-5);
  assert.equal(b.wind.length() + b.hubWind.length(), 0);
});

test("A rebuilt wake sheds at 120 Hz immediately and disabling it clears prior crossflow", () => {
  const field = new Wake(0.089);
  const emitted = [];
  for (let i=0;i<48;i++) {
    field.start(15+i*dt);
    if (field.shed) emitted.push(i);
  }
  assert.deepEqual(emitted,Array.from({length:12},(_,i)=>i*4));
  const s=new Flight(factory(),new V(0,10,0),{speed:0,az:0});
  s.wake.externalFlow.fill(.6);
  s.retune({wakeOn:false});
  assert.deepEqual([...s.wake.externalFlow],[0,0,0,0]);
  s.retune({wakeOn:true});
  assert.equal(s.wake.write,0);
});
