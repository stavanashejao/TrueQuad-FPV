// Exercise each setting through the same profile normalization and 480 Hz loop as flight.
import { Flight, factory } from "./physics.js";
import { account, checkout, equip } from "./garage/store.js";
import { Vector3 } from "three";
import { profile, update, limits, versions } from "./tuning/profile.js";
import { specs, alternate } from "./garage/firmware.js";
const gpsKit = equip(
  factory(),
  checkout(account(), { frame: "frame-1", gps: "gps-1" }),
);
const conditions = {
  gyro_notch1_hz: 120,
  gyro_notch1_cutoff: 80,
  gyro_notch2_hz: 90,
  gyro_notch2_cutoff: 60,
  dterm_notch_hz: 100,
  dterm_notch_cutoff: 50,
  gyro_lpf2_static_hz: 130,
  dterm_lpf2_static_hz: 110,
  gyro_lpf1_dyn_min_hz: 70,
  gyro_lpf1_dyn_max_hz: 160,
  dterm_lpf1_dyn_min_hz: 55,
  dterm_lpf1_dyn_max_hz: 150,
  dyn_notch_min_hz: 60,
  dyn_notch_max_hz: 180,
  rpm_filter_min_hz: 60,
  roll_expo: 25,
  yaw_expo: 25,
  pitch_expo: 25,
  thr_expo: 25,
  throttle_limit_type: "SCALE",
  dyn_idle_min_rpm: 70,
  tpa_low_rate: 40,
  tpa_low_breakpoint: 1300,
  d_yaw: 15,
  d_max_yaw: 30,
  feedforward_yaw_hold_gain: 25,
  yaw_spin_recovery: "ON",
  yaw_spin_threshold: 550,
  simplified_pids_mode: "RPY",
  mixer_type: "EZLANDING",
  acro_trainer_angle_limit: 12,
};
function run(config, mode) {
  const s = new Flight(
    {
      ...factory(),
      ...(mode === "gps" ? gpsKit : {}),
      ...config,
      frame: 1,
      assist: mode === "level",
      aid: mode === "horizon" ? 1 : mode === "trainer" ? 2 : 0,
    },
    new Vector3(0, 120, 0),
    { alt: 0, speed: 3, az: 0 },
  );
  if (mode === "gps") s.v.x = 12;
  if (mode === "spin") s.w.y = 17;
  const trace = [];
  for (let i = 0; i < 180; i++) {
    if (mode === "impact" && i === 25) {
      s.w.set(15, 7, 18);
      s.q.setFromAxisAngle(new Vector3(0, 0, 1), 0.24);
    }
    const a =
      mode === "impact"
        ? 0.42
        : i < 15
          ? 0
          : i < 65
            ? 0.85
            : i < 105
              ? -0.65
              : 0.04;
    s.step({
      pitch: a * 0.87,
      yaw: a * 0.62,
      roll: a,
      throttle: i < 45 ? 0.19 : i < 97 ? 0.92 : 0,
    });
    trace.push(...s.outputs, s.w.x, s.w.y, s.w.z);
  }
  if (!trace.every(Number.isFinite)) throw Error("Nonfinite trace");
  return trace;
}
console.log(
  "profile,setting,probe,from,to,peak_motor_delta,peak_rate_delta_rad_s",
);
for (const family of [...Object.keys(versions), ...Object.keys(specs)]) {
  const bf = !!versions[family];
  const base = bf ? profile({ v: family }) : alternate(family).values;
  for (const k of Object.keys(base)) {
    if (k === "v") continue;
    let best = null;
    for (const pass of ["standard", "conditional"]) {
      const mode = k.startsWith("crash_")
        ? "impact"
        : k === "ez_landing_speed"
          ? "gps"
          : /^horizon/.test(k)
            ? "horizon"
            : /trainer/.test(k)
              ? "trainer"
              : /angle|level|ATC_ANG|ANGLE_MAX/.test(k)
                ? "level"
                : /yaw_spin/.test(k)
                  ? "spin"
                  : "acro";
      const extra = pass === "standard" ? {} : { ...conditions };
      if (k.startsWith("crash_"))
        Object.assign(extra, {
          crash_recovery: "ON",
          crash_gthreshold: 100,
          crash_dthreshold: 10,
          crash_delay: 0,
          crash_setpoint_threshold: 350,
          crash_time: 200,
        });
      if (k === "crash_time")
        Object.assign(extra, {
          crash_recovery_angle: 30,
          crash_recovery_rate: 50,
        });
      if (k === "crash_recovery_rate")
        Object.assign(extra, { crash_recovery_angle: 30, crash_time: 500 });
      if (k === "throttle_limit_type") extra.throttle_limit_percent = 65;
      if (k === "d_min_yaw") Object.assign(extra, { d_yaw: 35, d_min_yaw: 10 });
      if (k === "tpa_breakpoint") extra.tpa_rate = 45;
      if (k === "simplified_pids_mode")
        Object.assign(extra, { p_roll: 37, simplified_pids_mode: "OFF" });
      if (/^simplified_(dterm|gyro)_filter$/.test(k))
        Object.assign(extra, { [k]: "OFF", [k + "_multiplier"]: 80 });
      if (k === "ez_landing_speed")
        Object.assign(extra, {
          mixer_type: "EZLANDING",
          ez_landing_threshold: 100,
          ez_landing_limit: 0,
        });
      if (k.includes("static_hz"))
        Object.assign(extra, {
          gyro_lpf1_dyn_min_hz: 0,
          dterm_lpf1_dyn_min_hz: 0,
        });
      if (k.includes("quickrates")) extra.rates_type = "QUICK";
      if (k.endsWith("filter_multiplier"))
        Object.assign(extra, {
          simplified_gyro_filter: "ON",
          simplified_dterm_filter: "ON",
        });
      if (!bf && pass === "conditional")
        Object.assign(extra, {
          ATC_RAT_YAW_D: 0.003,
          mc_d_yaw: 25,
          ATC_RAT_YAW_PDMX: 0.15,
        });
      const c = bf
        ? profile({ ...base, ...extra })
        : alternate(family, { ...base, ...extra }).values;
      const spec = specs[family]?.[k];
      const [, lo, hi] = bf ? limits(c, k) : [0, spec.min, spec.max];
      const wrap = (x) => (bf ? { bf: x } : { altTune: alternate(family, x) });
      const first = run(wrap(c), mode);
      for (const value of Array.isArray(c[k])
        ? [c[k].map(() => 0)]
        : Array.isArray(lo)
          ? lo
          : [
              lo,
              hi,
              ...(lo === 0 ? [1] : []),
              ...(k === "rate_accel_limit_roll_pitch" ? [500] : []),
            ]) {
        if (c[k] === value) continue;
        const changed = bf ? update(c, k, value) : { ...c, [k]: value };
        const second = run(wrap(changed), mode);
        let motor = 0,
          rate = 0;
        for (let i = 0; i < first.length; i++) {
          const d = Math.abs(first[i] - second[i]);
          if (i % 7 < 4) motor = Math.max(motor, d);
          else rate = Math.max(rate, d);
        }
        best = [
          family,
          k,
          pass + "-" + mode,
          String(c[k]).replaceAll(",", "/"),
          String(value).replaceAll(",", "/"),
          motor,
          rate,
        ];
        if (rate > 1e-7) break;
      }
      if (best?.[6] > 1e-7) break;
    }
    console.log(best.join(","));
  }
}
