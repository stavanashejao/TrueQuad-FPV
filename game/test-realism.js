// Behaviour taken from bench data, flight physics and the owner's fix plan.
import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, frames, dt, g, rad } from "./physics.js";
import { fit, hardware } from "./garage/parts.js";
import { restoreTune } from "./tuning/presets.js";
import { migrateSpin, spinMismatch } from "./garage/rotors.js";
import { lipoVoltage, packOhms, loss, motorWatts } from "./motor-losses.js";
import { turbulence } from "./turbulence.js";
import { curves, evaluate, evaluateTorque, advanceScale } from "./propellers.js";

const fly = (raw, options = {}, family = "bf", speed = 0) => {
  let base = { ...factory(), windOn: speed > 0, assist: false };
  if (typeof raw === "string") {
    const parts = fit({ frame: raw });
    base = { ...base, ...hardware(parts).settings, parts };
  } else base.frame = raw;
  const o = { ...restoreTune(base, family), ...options };
  return new Flight(o, new Vector3(0, 200, 0), { alt: 0, az: 0, speed });
};
// Hold the quad still on a virtual thrust stand.
const stand = (s, throttle, seconds = 0.5) => {
  for (let i = 0; i < seconds / dt; i++) {
    s.step({ throttle });
    s.p.set(0, 200, 0);
    s.v.set(0, 0, 0);
    s.w.set(0, 0, 0);
    s.q.identity();
  }
  return s;
};

test("Loaner quads pull as hard as the matching shop build", () => {
  for (let i = 0; i < 7; i++) {
    const a = stand(fly(i), 1), b = stand(fly("frame-" + i), 1);
    const grams = (s) => (s.thrust[0] / g) * 1000;
    assert(Math.abs(grams(a) / grams(b) - 1) < 0.06, frames[i].name);
  }
});

test("A 2207-class motor on a 5 inch prop matches its published bench range", () => {
  const s = stand(fly("frame-0"), 1);
  const grams = (s.thrust[0] / g) * 1000, amps = s.amps / 4;
  assert(grams > 1100 && grams < 1500, String(grams));
  assert(amps > 22 && amps < 40, String(amps));
  // Copper loss grows with torque squared, iron and bearing loss with speed.
  const l = loss(32, 1750);
  assert(motorWatts(l, 1750, 0.2, 400, 25) > 3 * motorWatts(l, 1750, 0.1, 400, 25) * 0.9);
  assert(motorWatts(l, 1750, 0, 400, 25) > motorWatts(l, 1750, 0, 100, 25));
});

test("LiPo voltage falls quickly, holds a plateau, then drops off a cliff", () => {
  for (let i = 1; i <= 100; i++) assert(lipoVoltage(i / 100) > lipoVoltage((i - 1) / 100));
  assert.equal(lipoVoltage(1), 4.2);
  assert(Math.abs(lipoVoltage(0.5) - 3.84) < 0.02);
  assert(lipoVoltage(0.2) > 3.65 && lipoVoltage(0) < 3.4);
  // Smaller packs have more resistance, slightly less than in proportion.
  assert(packOhms(6, 650) > 1.6 * 6 && packOhms(6, 650) < 2 * 6);
});

test("A full-throttle pull sags the pack without instant burnout", () => {
  for (const frame of ["frame-0", "frame-5"]) {
    const s = stand(fly(frame), 1, 12);
    assert(!s.faultEvent, frame + " " + s.faultEvent?.reason);
    assert(s.volts / s.f.cells < 3.6 && s.volts / s.f.cells > 2.6);
  }
});

test("Props run out of thrust at speed, then brake", () => {
  for (const curve of curves) {
    let last = Infinity;
    for (let j = 0.1; j < 3; j += 0.05) {
      const x = evaluate(curve.ct, j);
      assert(x <= last + 1e-9);
      last = x;
    }
    assert(evaluate(curve.ct, 0.1) > 0 && evaluate(curve.ct, 2) < 0);
    assert(evaluateTorque(curve.cp, 0.2) > 0);
    // Steeper props keep pulling to a higher airspeed.
    assert(advanceScale(curve, 5, 5) < advanceScale(curve, 3, 5));
  }
});

test("Rotors coast down on disarm instead of stopping at once", () => {
  const s = fly("frame-0");
  for (let i = 0; i < 240; i++) s.step({ throttle: s.trim });
  const start = s.rps[0];
  s.powered = false;
  s.step({ throttle: 0 });
  assert(s.rps[0] > 0.9 * start);
  for (let i = 0; i < 0.6 / dt; i++) s.step({ throttle: 0 });
  assert(s.rps[0] < 0.7 * start);
  for (let i = 0; i < 5 / dt; i++) s.step({ throttle: 0 });
  assert.equal(s.rps[0], 0);
});

test("Spin damping depends on size, rotor speed and air, and fades without them", () => {
  const damping = (frame, powered, speed = 0) => {
    const s = fly(frame);
    for (let i = 0; i < 240; i++) s.step({ throttle: s.trim });
    if (!powered) { s.powered = false; s.rps.fill(0); }
    s.v.set(0, 0, -speed);
    s.w.set(3, 0, 0);
    s.step({ throttle: s.trim });
    return s.angularDrag[0];
  };
  assert(damping("frame-3", true) > damping("frame-0", true));
  assert(damping("frame-0", false) < 0.05);
  assert(damping("frame-0", false, 20) > 0.1);
});

test("A disarmed quad rocks and tumbles, a hovering one does not", () => {
  const fall = (pitch, speed, seed = 6215) => {
    const s = fly("frame-0", { seed });
    for (let i = 0; i < 240; i++) s.step({ throttle: s.trim });
    assert(s.up.y > 0.999);
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), pitch * rad);
    s.v.set(0, 0, -speed);
    s.powered = false;
    for (let i = 0; i < 1.5 / dt; i++) s.step({ throttle: 0 });
    return s;
  };
  const flat = fall(0, 0), dive = fall(-50, 20);
  assert(flat.up.y > 0.9 && flat.w.length() > 0.5 * rad);
  assert(dive.w.length() > 15 * rad && dive.up.y < 0.5);
  // The same seed repeats the same tumble and a different seed changes it.
  assert.deepEqual(fall(0, 0).q.toArray(), flat.q.toArray());
  assert.notDeepEqual(fall(0, 0, 9).q.toArray(), flat.q.toArray());
});

test("Gusts are random, repeatable by seed and never repeat like a wave", () => {
  const out = {}, read = (seed, x) => turbulence(out, seed, x, 0, 0, 30).u;
  const n = 24000, a = Float64Array.from({ length: n }, (_, i) => read(7, i * 0.25));
  const mean = a.reduce((x, y) => x + y, 0) / n;
  const variance = a.reduce((x, y) => x + (y - mean) ** 2, 0) / n;
  assert(Math.abs(mean) < 0.15 && variance > 0.6 && variance < 1.5, mean + " " + variance);
  assert.equal(read(7, 12.3), read(7, 12.3));
  assert.notEqual(read(7, 12.3), read(8, 12.3));
  // No lag beyond the largest eddy keeps a strong correlation.
  for (let lag = 400; lag < 6000; lag += 40) {
    let c = 0;
    for (let i = 0; i + lag < n; i++) c += (a[i] - mean) * (a[i + lag] - mean);
    assert(Math.abs(c / (n - lag) / variance) < 0.4, "lag " + lag * 0.25);
  }
  // Near the ground vertical gusts are weaker than along the wind.
  let low = 0, high = 0;
  for (let i = 0; i < 4000; i++) {
    low += turbulence(out, 7, i, 0, 0, 0.5).v ** 2;
    high += turbulence(out, 7, i, 0, 0, 60).v ** 2;
  }
  assert(low < 0.6 * high);
});

test("Filters off and high D make motors hot. The default tune stays cool", () => {
  const run = (patch) => {
    const s = fly("frame-0");
    if (patch) {
      Object.assign(s.o.bf, patch);
      s.retune({ bf: { ...s.o.bf, ...patch }, presetMode: "custom" });
    }
    for (let i = 0; i < 6 / dt; i++) { s.step({ throttle: 0.45 }); s.p.y = 200; s.v.set(0, 0, 0); }
    return s;
  };
  const clean = run(), raw = run({
    dshot_bidir: "OFF", dyn_notch_count: 0,
    gyro_lpf1_static_hz: 0, gyro_lpf1_dyn_min_hz: 0, gyro_lpf2_static_hz: 0,
    dterm_lpf1_static_hz: 0, dterm_lpf1_dyn_min_hz: 0, dterm_lpf2_static_hz: 0,
    d_roll: 90, d_pitch: 90,
  });
  assert(clean.commandNoise < 1e-4, String(clean.commandNoise));
  assert(raw.commandNoise > 20 * clean.commandNoise, String(raw.commandNoise));
  const top = (s) => Math.max(...s.powertrain.temp);
  assert(top(raw) > top(clean) + 5, top(raw) + " " + top(clean));
  assert(raw.amps > clean.amps);
});

test("Idle too low lets motors drop out in a falling recovery", () => {
  const dropouts = (idle) => {
    let n = 0;
    for (const seed of [1, 2, 3]) {
      const s = fly("frame-0", { seed });
      s.retune({ bf: { ...s.o.bf, motor_idle: idle, dyn_idle_min_rpm: 0 }, presetMode: "custom" });
      s.powertrain.stallSeed = seed * 991;
      for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 0.9 / dt; i++) s.step({ throttle: 0 });
        for (let i = 0; i < 0.5 / dt; i++) s.step({ throttle: 0.9 });
      }
      n += s.powertrain.dropouts;
    }
    return n;
  };
  assert.equal(dropouts(550), 0);
  assert(dropouts(150) > 0);
});

test("Motor direction must match the firmware, and old saves keep flying", () => {
  const yaw = (bf, rotors) => {
    const s = fly("frame-0");
    const o = { ...s.o, bf: { ...s.o.bf, ...bf }, presetMode: "custom",
      navigation: rotors ? { bf: { rotors } } : undefined };
    const q = new Flight(o, new Vector3(0, 50, 0), { alt: 0, az: 0, speed: 0 });
    for (let i = 0; i < 1 / dt; i++) q.step({ throttle: q.trim, yaw: i < 48 ? 0.1 : 0 });
    return Math.abs(q.w.y) / rad;
  };
  const out = { order: [4, 2, 1, 3], reversed: 15, hand: 15, inverted: 0 };
  assert(yaw({}, null) < 20);
  assert(yaw({ yaw_motors_reversed: "ON" }, out) < 20);
  assert(yaw({ yaw_motors_reversed: "ON" }, null) > 300);
  assert(yaw({}, out) > 300);
  const save = { bf: { yaw_motors_reversed: "ON" } };
  assert.equal(migrateSpin(save).navigation.bf.rotors.reversed, 15);
  assert(!spinMismatch(migrateSpin(save)) && spinMismatch(save));
  assert.equal(migrateSpin({ bf: {} }).navigation, undefined);
});
