import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { factory, Flight, dt } from "./physics.js";
import { driveFraction, rotorFraction } from "./systems.js";
import { alternate, RateLoop } from "./garage/firmware.js";
import { versions, profile, current } from "./tuning/profile.js";
import { Instruments } from "./tuning/instruments.js";
const flight = (args = {}) =>
  new Flight({ ...factory(), frame: 1, ...args }, new Vector3(0, 90, 0), {
    az: 0,
    alt: 0,
    speed: 0,
  });
test("VX3.5 curve has an exact inverse, monotonic response and a frame-specific scope", () => {
  const vx = flight({ vxDrive: true, assist: false });
  assert.equal(flight().bend, 0.5);
  assert.equal(flight({ vxDrive: true, frame: 2 }).bend, 0.5);
  assert.ok(Math.abs(vx.tau - 0.0380387238) < 1e-9);
  let prev = -1;
  for (let i = 0; i <= 100; i++) {
    const y = rotorFraction(i / 100, vx.bend);
    assert.ok(y > prev && y <= 1);
    assert.ok(Math.abs(driveFraction(y, vx.bend) - i / 100) < 1e-12);
    prev = y;
  }
  assert.ok(
    Math.abs(
      (rotorFraction(vx.trim, vx.bend) * vx.maxSpin * vx.volts) / 16.8 -
        vx.hoverSpin,
    ) < 1e-8,
  );
  const stock = flight({ assist: false });
  for (const s of [stock, vx])
    for (let i = 0; i < 480; i++)
      s.step({ throttle: 0.55, roll: i < 30 ? 0.04 : 0 });
  assert.ok(vx.rps.every(Number.isFinite) && vx.rps[0] > stock.rps[0]);
});
test("Virtual low-voltage protection ramps over ten seconds and remains latched after recovery", () => {
  for (const v of Object.keys(versions)) {
    const bf = profile({
      v,
      vbat_cutoff_percent: 50,
      vbat_display_lpf_period: 0,
    });
    const s = { o: { bf }, f: { cells: 4 }, volts: 16.5, amps: 3.6 };
    const meter = new Instruments(s);
    s.volts = 12;
    for (let i = 0; i < 480; i++) meter.update(s, dt);
    assert.equal(meter.stage, 2);
    assert.ok(Math.abs(meter.used - 1) < 1e-8);
    assert.ok(meter.alert && meter.cut > 0.94 && meter.cut < 0.96);
    s.volts = 16;
    for (let i = 0; i < 4800; i++) meter.update(s, dt);
    assert.equal(meter.alert, false);
    assert.equal(meter.cut, 0.5);
    assert.equal(s.volts, 16);
  }
});
test("Disabled DShot telemetry prevents dynamic idle and RPM filtering", () => {
  const bf = { v: current, dyn_idle_min_rpm: 40, rpm_filter_harmonics: 3 };
  const off = flight({ bf: { ...bf, dshot_bidir: "OFF" } });
  const on = flight({ bf: { ...bf, dshot_bidir: "ON" } });
  assert.equal(off.tune.filters[0].rpm.length, 0);
  assert.equal(on.tune.filters[0].rpm.length, 12);
  const idle = off.tune.idle;
  for (const s of [off, on]) {
    s.rps.fill(1);
    s.step({ throttle: 0 });
  }
  assert.equal(off.tune.idle, idle);
  assert.notEqual(on.tune.idle, idle);
});
test("INAV and Copter virtual receiver calibration isolates yaw and roll, limits throttle", () => {
  const ap = new RateLoop(
    alternate("ap", {
      RC1_DZ: 60,
      RC1_REVERSED: 1,
      RC3_MIN: 1750,
      RC3_MAX: 1200,
    }),
    dt,
  );
  assert.equal(Math.abs(ap.input("roll", 0.08)), 0);
  assert.ok(ap.input("roll", 0.8) < 0 && ap.input("yaw", 0.8) > 0);
  assert.equal(ap.throttle(0.8), 0);
  const nav = new RateLoop(
    alternate("inav", { deadband: 25, yaw_deadband: 0, throttle_scale: 0.5 }),
    dt,
  );
  assert.equal(nav.input("roll", 0.04), 0);
  assert.equal(nav.input("yaw", 0.04), 0.04);
  for (let i = 0; i < 240; i++) nav.throttle(1);
  assert.ok(Math.abs(nav.throttle(1) - 0.5) < 0.0001);
});

test("Firmware accelerometer cutoff filters sensor data without changing applied forces", () => {
  for (const config of [
    (hz) => ({ bf: { v: current, acc_lpf_hz: hz } }),
    (hz) => ({ altTune: alternate("inav", { acc_lpf_hz: hz }) }),
    (hz) => ({ altTune: alternate("ap", { INS_ACCEL_FILTER: hz }) }),
  ]) {
    const filtered = flight(config(8));
    const bypass = flight(config(0));
    let filteredMovement = 0;
    let bypassMovement = 0;
    for (let i = 0; i < 120; i++) {
      const input = { throttle: i < 60 ? 0.85 : 0.2 };
      filtered.step(input);
      bypass.step(input);
      assert.deepEqual(filtered.acceleration, bypass.acceleration);
      filteredMovement += Math.abs(filtered.acc[1] - 9.80665);
      bypassMovement += Math.abs(bypass.acc[1] - 9.80665);
    }
    assert(filteredMovement < bypassMovement);
  }
});

test("INAV PT1 and biquad select different accelerometer responses", () => {
  const filter = (type) =>
    flight({ altTune: alternate("inav", { acc_lpf_type: type }) });
  const pt1 = filter(0);
  const biquad = filter(1);
  assert(pt1.accFilter[0](1) > biquad.accFilter[0](1));
});

test("Copter yaw error filtering slows the first proportional response", () => {
  const simulate = (hz) => {
    const s = flight({ altTune: alternate("ap", { ATC_RAT_YAW_FLTE: hz }) });
    s.setpoint[1] = 1;
    s.alt.axis(s, 1, 0);
    return Math.abs(s.alt.axes[1].err);
  };
  assert(simulate(5) < simulate(0));
});

test("Betaflight meter battery overrides affect readings without changing the pack", () => {
  const s = flight({
    bf: { v: current, bat_capacity: 1000, force_battery_cell_count: 5 },
  });
  s.meter.used = 250;
  s.meter.update(s, 0);
  assert.equal(s.meter.percent, 0.75);
  assert.equal(s.meter.cells, 5);
  assert.notEqual(s.f.cells, 5);
});

test("Copter slew protection reduces transient P response and leaves I intact", () => {
  const run = (limit) => {
    const s = flight({ altTune: alternate("ap", { ATC_RAT_RLL_SMAX: limit }) });
    s.setpoint[2] = 8;
    s.alt.axis(s, 2, 0);
    return [s.terms[0][2], s.I[2]];
  };
  const [limited, integral] = run(0.5);
  const [unlimited, reference] = run(0);
  assert(limited < unlimited);
  assert.equal(integral, reference);
});

test("INAV dynamic notch attenuates the modeled frame resonance", () => {
  const run = (enabled) => {
    const s = flight({
      altTune: alternate("inav", { dynamic_gyro_notch_enabled: enabled }),
    });
    const hz = s.f.res * Math.sqrt(s.o.stiffness / 100);
    let energy = 0;
    for (let n = 0; n < 480; n++) {
      // The filters run four times per physics tick.
      const y = s.alt.filters.apply(s, 0, Math.sin(2 * Math.PI * hz * n * dt / 4));
      if (n >= 240) energy += y * y;
    }
    return energy;
  };
  assert(run(1) < run(0) * 0.1);
});

test("Fawkes drive is confined to the practice racer and preserves hover trim", () => {
  const racer = flight({ frame: 5, fawkesDrive: true });
  assert.equal(racer.bend, 0.629291);
  assert.ok(Math.abs(racer.tau - 0.052828464) < 1e-8);
  assert.equal(flight({ fawkesDrive: true }).bend, 0.5);
  assert.equal(flight({ frame: 5, fawkesDrive: true, parts: { frame: "frame-5" } }).bend, 0.5);
  const u = racer.trim;
  assert.ok(Math.abs(driveFraction(rotorFraction(u, racer.bend), racer.bend) - u) < 1e-12);
});
test("Betaflight smoothing follows virtual receiver changes and manual overrides", () => {
  const bf = profile({ v: current, rc_smoothing_auto_factor_throttle: 15 });
  const s = flight({ bf, packetMode: 2 });
  assert.equal(s.tune.rcHz, 90);
  s.retune({ packetMode: 1 });
  assert.equal(s.tune.rcHz, 30);
  s.retune({ bf: { ...bf, rc_smoothing_throttle_cutoff: 47 } });
  assert.equal(s.tune.rcHz, 47);
  s.retune({ bf: { ...bf, rc_smoothing: "OFF" } });
  assert.equal(s.tune.rcHz, 0);
});
