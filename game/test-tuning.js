import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, frames } from "./physics.js";
import {
  versions,
  current,
  profile,
  reference,
  limits,
  slots,
  selected,
  writeBank,
  update,
  rate,
  throttleCurve,
} from "./tuning/profile.js";
import { factor, pid, rates, filters, receiver, t } from "./tuning/fields.js";
import modern from "./tuning/2026.12.2-catalog.json" with { type: "json" };
import app from "./tuning/app.json" with { type: "json" };
const pos = new Vector3(0, 60, 0);
const create = (bf, extra = {}) =>
  new Flight({ ...factory(), frame: 1, assist: false, bf, ...extra }, pos, {
    alt: 100,
    az: 0,
    speed: 2,
  });
const fly = (s, n = 180) => {
  for (let i = 0; i < n; i++) {
    s.step({
      // Include small receiver movements below the legacy jitter threshold.
      roll: i < 80 ? 0.52 + 0.003 * (i % 3) : -0.13,
      yaw: 0.21,
      pitch: i > 55 ? 0.28 : 0,
      throttle: i < 50 ? 0.5 : i < 100 ? 0.7 : 0.28,
    });
    assert(
      s.outputs.every((x) => x >= 0 && x <= 1) &&
        Number.isFinite(s.w.length() + s.p.length() + s.volts),
    );
  }
  return [s.p.toArray(), s.w.toArray(), s.q.toArray(), s.sensor, s.volts];
};
test("Offline catalog has unique keys, tag-specific line links and matching UI controls", () => {
  for (const [v, catalog, count, active] of [[current, modern, 937, 194]]) {
    const c = profile({ v });
    assert.equal(catalog.filter((row) => row[1] !== "CLI").length, count);
    assert.equal(
      new Set(catalog.filter((row) => row[1] !== "CLI").map((row) => row[0]))
        .size,
      count,
    );
    assert.equal(Object.keys(c).length - 1, active);
    const views =
      pid(c, true) +
      rates(c) +
      receiver(c) +
      filters(c) +
      filters({ ...c, gyro_lpf1_dyn_min_hz: 0, dterm_lpf1_dyn_min_hz: 0 });
    for (const [key, [d, min, max, line]] of Object.entries(versions[v])) {
      assert(
        catalog.some(([name, , , , n]) => n === line && name === key),
        key,
      );
      assert(
        Array.isArray(d)
          ? d.every((x) => x >= min && x <= max)
          : Array.isArray(min)
            ? min.includes(d)
            : d >= min && d <= max,
        key,
      );
      assert.equal(
        views.includes('data-bf="' + key + '"'),
        !reference(key),
        key,
      );
      if (!reference(key)) assert.deepEqual(c[key], d, key);
    }
    assert(!views.includes("undefined"));
    assert.equal(factor(c, "anti_gravity_gain"), 0.1);
    assert.equal(factor(c, "roll_rc_rate"), 10);
    assert.equal(factor(c, "thr_expo"), 0.01);
  }
  assert.equal(app.length, 240);
  assert.equal(t("SubTabPid"), "PID Profile Settings");
  assert.equal(t("DGainSlider"), "Damping:\nD Gains");
});
test("Profile scope, invalid input and simplified/direct settings remain isolated", () => {
  const banks = {};
  for (const v of Object.keys(versions)) {
    let b = (banks[v] = slots(null, v));
    const c = selected(banks, v);
    const d = update(c, "simplified_master_multiplier", 140);
    assert.equal(d.p_roll, 63);
    assert.equal(d[v === current ? "d_max_pitch" : "d_pitch"], 64);
    assert.equal(update(d, "i_roll", 22).simplified_pids_mode, "OFF");
    assert.equal(
      update(update(c, "simplified_pids_mode", "RP"), "p_yaw", 32)
        .simplified_pids_mode,
      "RP",
    );
    assert.equal(
      update(c, "gyro_lpf1_static_hz", 67).simplified_gyro_filter,
      "OFF",
    );
    assert.equal(
      update(c, "simplified_dterm_filter_multiplier", 160).dterm_lpf2_static_hz,
      240,
    );
    writeBank(banks, { ...d, roll_srate: 93, deadband: 4 });
    b.PID = 3;
    assert.equal(selected(banks, v).p_roll, 45);
    assert.equal(selected(banks, v).roll_srate, 93);
    b.Rates = 3;
    assert.equal(selected(banks, v).roll_srate, 67);
    assert.equal(selected(banks, v).deadband, 4);
    assert.deepEqual(slots(JSON.parse(JSON.stringify(banks)), v), b);
    assert.equal(profile({ v, p_roll: Infinity }).p_roll, 45);
    assert.equal(profile({ v, roll_srate: 900 }).roll_srate, 200);
    assert.deepEqual(
      profile({ v, rpm_filter_weights: [-1, 14, 999] }).rpm_filter_weights,
      [0, 14, 100],
    );
    assert.equal(profile({ v, rates_type: "x" }).rates_type, "ACTUAL");
  }
  assert.equal(profile({ v: "__proto__" }), null);
});
test("Five bounded stick laws, axis signs and the 12-knot throttle curve", () => {
  for (const v of Object.keys(versions)) {
    let c = profile({ v });
    assert.equal(rate(c, "roll", 1), 670);
    // The midpoint falls between knots 5 and 6, even with expo at zero.
    const mid = throttleCurve({ ...c, thr_hover: 35 }, 0.5);
    assert(Math.abs(mid - (35/110 + 45/110)/2)<1e-12);
    for (const mode of versions[v].rates_type[1]) {
      c = update(c, "rates_type", mode);
      for (const x of ["pitch", "roll", "yaw"]) {
        assert(rate(c, x, 1) > 0);
        assert.equal(rate(c, x, 0.7), -rate(c, x, -0.7));
        assert.equal(rate(c, x, 0), 0);
        assert(rate({ ...c, [x + "_rate_limit"]: 200 }, x, 1) <= 200);
        assert(limits(c, x + "_srate")[2] >= c[x + "_srate"]);
      }
    }
    const s = create({ ...c, rc_smoothing: "OFF", yaw_control_reversed: "ON" });
    s.step({ roll: 0.45, yaw: 0.3, pitch: 0.1 });
    assert(s.setpoint[0] < 0 && s.setpoint[1] > 0 && s.setpoint[2] < 0);
  }
});
test("Retune preserves dynamic state, resizes delay queues and rejects collisions atomically", () => {
  const s = create(null, { frame: 5 });
  fly(s, 90);
  const pose = () => [
    s.t,
    s.p.toArray(),
    s.v.toArray(),
    s.w.toArray(),
    s.q.toArray(),
    s.energy,
    s.seed,
    [...s.rps],
    s.powertrain.pack,
    s.damage.slice(),
  ];
  const before = pose(),
    prev = s.o;
  assert.throws(() => s.retune({ diameter: 110, span: 92 }), RangeError);
  assert.equal(s.o, prev);
  s.retune({
    bf: { v: current, p_roll: 64 },
    latency: 9,
    processing: 8,
    weight: 120,
    stickMode: 3,
  });
  assert.deepEqual(pose(), before);
  assert.equal(s.mass, 0.558);
  assert.equal(s.tune.c.p_roll, 64);
  assert.equal(s.cmdDelay.length, 5);
  fly(s, 90);
  s.retune({ bf: null });
  assert.equal(s.tune, null);
  fly(s, 90);
});
test("Both controller profiles change dynamics deterministically on all seven quads", () => {
  for (const v of Object.keys(versions)) {
    const basis = profile({ v, dshot_bidir: "ON" });
    for (let frame = 0; frame < frames.length; frame++) {
      const a = fly(create(basis, { frame }));
      assert.deepEqual(fly(create(basis, { frame })), a);
      assert.notDeepEqual(fly(create({ ...basis, p_roll: 20 }, { frame })), a);
    }
    for (const changes of [
      { rc_smoothing: "OFF" },
      { i_roll: 0 },
      { d_roll: 0 },
      { f_roll: 0 },
      { p_yaw: 5 },
      { gyro_lpf1_dyn_min_hz: 0, gyro_lpf1_static_hz: 15 },
      { gyro_notch1_hz: 100, gyro_notch1_cutoff: 80 },
      { rpm_filter_harmonics: 0 },
      { rpm_filter_weights: [0, 0, 0] },
      { dyn_notch_count: 0 },
      { motor_output_limit: 65 },
      { throttle_limit_type: "SCALE", throttle_limit_percent: 60 },
      { tpa_rate: 0 },
      { fpv_mix_degrees: 22 },
      { anti_gravity_gain: 0 },
      { feedforward_jitter_factor: 16 },
      { thrust_linear: 50 },
    ])
      assert.notDeepEqual(
        fly(create({ ...basis, ...changes })),
        fly(create(basis)),
        JSON.stringify(changes),
      );
  }
});
test("Registry numeric extremes, enum choices and disabled modes remain finite", () => {
  for (const v of Object.keys(versions)) {
    const basis = profile({ v });
    for (const [key, [d, a, b]] of Object.entries(versions[v])) {
      if (reference(key) || Array.isArray(d)) continue;
      for (const value of Array.isArray(a) ? a : [a, b]) {
        const c = profile(update(basis, key, value));
        assert(Number.isFinite(c[key]) || a.includes(c[key]), key);
        fly(create(c), 12);
      }
    }
  }
});

test("Legacy Betaflight saves migrate to the sole selectable profile", () => {
  assert.deepEqual(Object.keys(versions), [current]);
  assert.equal(profile({ v: "4.5.5", p_roll: 52 }).v, current);
  assert.equal(profile({ v: "4.5.5", p_roll: 52 }).p_roll, 52);
  const old = { PID: 1, data: { PID: [{}, { p_roll: 53 }] } };
  const migrated = slots({ "4.5.5": old }, current);
  assert.equal(selected({ [current]: migrated }, current).p_roll, 53);
  assert.equal(slots({ "4.5.5": old, [current]: { PID: 2 } }, current).PID, 2);
});

test("Hover trim inverts the configured response without priming live filters or bypassing limits", () => {
  const changed = profile({
    v: current, min_check: 1120, thr_mid: 43, thr_hover: 36, thr_expo: 47,
    thrust_linear: 28, throttle_limit_type: "SCALE", throttle_limit_percent: 83,
    motor_output_limit: 90,
  });
  const s = create(changed);
  const t = s.tune;
  assert.equal(t.throttleRC, null);
  const drive = (x) => t.idle + (1 - t.idle) * t.motor(t.throttle(t.receiverThrottle(x), true));
  assert(Math.abs(drive(s.trim) - s.outputs[0]) < 0.00001);
  assert.equal(t.throttleRC, null);
  const limited = create(profile({
    v: current, throttle_limit_type: "CLIP", throttle_limit_percent: 25,
    motor_output_limit: 20,
  }));
  assert(Math.abs(limited.trim - (0.05 + 0.95 * 0.25)) < 0.00001);
  assert(limited.tune.throttle(limited.tune.receiverThrottle(limited.trim)) <= 0.25);
});
