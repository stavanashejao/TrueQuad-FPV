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
      assist: mode === "level" || mode === "expo-level",
      aid: mode === "horizon" ? 1 : mode === "trainer" ? 2 : 0,
    },
    new Vector3(0, 120, 0),
    { alt: 0, speed: 3, az: 0 },
  );
  if (mode === "gps") s.v.x = 12;
  if (mode === "spin") s.w.y = 17;
  const trace = [];
  const battery = mode === "battery";
  for (let i = 0; i < (mode === "adaptive" ? 720 : battery ? 720 : 180); i++) {
    if (battery) s.volts = s.f.cells * (i < 10 ? 4.1 : i < 90 ? 3.48 : 3.1);
    if (mode === "idle" && i < 2) s.rps.fill(1);
    if (mode === "adaptive" && i % 5 === 0) s.w.x += i % 10 === 0 ? 1 : -1;
    if (mode === "overrun" && i < 60) s.rps.fill(300);
    if (mode === "saturation" && i === 19) s.w.set(18, 16, 18);
    if (mode === "impact" && i === 25) {
      s.w.set(15, 7, 18);
      s.q.setFromAxisAngle(new Vector3(0, 0, 1), 0.24);
    }
    const a =
      mode.startsWith("expo-") ? 0.34 :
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
      throttle:
        mode === "adaptive" || battery
          ? 0.7
          : mode === "idle"
            ? 0.05
            : i < 45
              ? 0.19
              : i < 97
                ? 0.92
                : 0,
    });
    trace.push(
      ...s.outputs,
      s.w.x,
      s.w.y,
      s.w.z,
      s.meter.display,
      s.meter.percent ?? -1,
      s.meter.stage,
      Number(s.meter.alert),
      s.meter.cut,
      s.alt?.filters?.cutoff ?? 0,
      ...s.acc,
    );
  }
  if (!trace.every(Number.isFinite)) throw Error("Nonfinite trace");
  return trace;
}
console.log(
  "profile,setting,probe,from,to,peak_motor_delta,peak_rate_delta_rad_s,peak_instrument_or_filter_delta",
);
for (const family of [...Object.keys(versions), ...Object.keys(specs)]) {
  const bf = !!versions[family];
  const base = bf ? profile({ v: family }) : alternate(family).values;
  for (const k of Object.keys(base)) {
    if (k === "v") continue;
    let best = null;
    for (const pass of ["standard", "conditional"]) {
      const mode =
        // Large, brief deflections can saturate the Copter acceleration
        // limiter for the whole probe. Exercise expo at a held partial input.
        k === "PILOT_Y_EXPO" ? "expo-level" :
        /^ACRO_(RP|Y)_EXPO$/.test(k) ? "expo-acro" :
        k === "rpm_limit_i"
          ? "overrun"
          : k === "MOT_YAW_HEADROOM"
            ? "saturation"
            : /^(use_cbat|cbat_alert|bat_capacity|force_battery_cell_count|use_vbat|vbat_(?!sag)|BATT_|battery_capacity)/.test(
                  k,
                )
              ? "battery"
              : /^gyro_adaptive/.test(k)
                ? "adaptive"
                : /^(airmode_start|dyn_idle_start)/.test(k)
                  ? "idle"
                  : k === "mc_d_level"
                    ? "horizon"
                    : /^(acc_trim|ATC_INPUT|ATC_RATE_[RPY]_MAX|PILOT_Y|ATC_ANGLE_BOOST|ATC_ANG|.*inclination)/.test(
                          k,
                        )
                      ? "level"
                      : k.startsWith("crash_")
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
      if (
        bf &&
        /^(rpm_|motor_(poles|kv)|dyn_idle|airmode_start|max_check)/.test(k)
      )
        extra.dshot_bidir = "ON";
      if (bf && /cbat/.test(k))
        Object.assign(extra, {
          bat_capacity: 2,
          use_cbat_alerts: k === "use_cbat_alerts" ? "OFF" : "ON",
        });
      if (bf && /^(rpm_limit|motor_kv|max_check)/.test(k))
        Object.assign(extra, { rpm_limit: "ON", rpm_limit_value: 8000 });
      if (bf && /^(airmode_start|dyn_idle_start)/.test(k))
        Object.assign(extra, {
          dyn_idle_min_rpm: 70,
          dyn_idle_p_gain: 200,
          dyn_idle_max_increase: 100,
        });
      if (bf && k.startsWith("vbat_sag")) extra.vbat_sag_compensation = 70;
      if (family === "inav") {
        if (k === "thr_mid") extra.thr_expo = 70;
        if (k === "rc_filter_lpf_hz") extra.rc_filter_auto = 0;
        if (k.includes("correction"))
          extra.rate_dynamics_center_sensitivity = 40;
        if (k === "tpa_on_yaw") extra.tpa_rate = 50;
        if (k.startsWith("gyro_dyn")) extra.gyro_filter_mode = 2;
        if (k.startsWith("gyro_adaptive"))
          Object.assign(extra, {
            gyro_filter_mode: 3,
            gyro_adaptive_filter_integrator_threshold_high: 1,
            gyro_adaptive_filter_integrator_threshold_low: 0,
          });
        if (k === "gyro_adaptive_filter_max_hz")
          Object.assign(extra, { gyro_adaptive_filter_min_hz: 0 });
        if (k === "gyro_lulu_sample_count") extra.gyro_lulu_enabled = 1;
        if (k === "motor_poles" || k.startsWith("rpm_gyro_"))
          Object.assign(extra, { rpm_gyro_filter_enabled: 1, motor_poles: 42 });
        if (k.startsWith("battery_capacity"))
          Object.assign(extra, {
            battery_capacity: 100,
            battery_capacity_warning: 90,
            battery_capacity_critical: 80,
          });
      }
      if (k === "rpm_limit_i")
        Object.assign(extra, { rpm_limit_p: 0, rpm_limit_d: 0 });
      if (family === "ap") {
        if (/^RC[124]_/.test(k))
          Object.assign(extra, {
            ATC_ACCEL_R_MAX: 0,
            ATC_ACCEL_P_MAX: 0,
            ATC_ACCEL_Y_MAX: 0,
          });
        if (k.startsWith("BATT_"))
          Object.assign(extra, {
            BATT_LOW_TIMER: 1,
            BATT_LOW_VOLT: 15,
            BATT_CRT_VOLT: 13,
          });
        if (k === "ATC_RATE_FF_ENAB" || k.includes("RATE_TC"))
          Object.assign(extra, {
            ATC_ACCEL_R_MAX: 0,
            ATC_ACCEL_P_MAX: 0,
            ATC_ACCEL_Y_MAX: 0,
            ACRO_RP_RATE_TC: 0.15,
          });
      }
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
              ...(mode.startsWith("expo-") ? [0.9] : []),
              ...(k === "gyro_adaptive_filter_max_hz" ? [55] : []),
              ...(k.endsWith("PDMX") ? [0.01] : []),
              ...(k.endsWith("SMAX") ? [0.5] : []),
              ...(/^RC[1-4]_MIN/.test(k)
                ? [1250]
                : /^RC[1-4]_MAX/.test(k)
                  ? [1700]
                  : /^RC[1-4]_TRIM/.test(k)
                    ? [1420]
                    : []),
              ...(/^ATC_RATE_[RPY]_MAX/.test(k) ? [15] : []),
              ...(k === "motor_poles" ? [84] : []),
              ...(k === "rpm_gyro_min_hz" ? [200] : []),
              ...(k === "BATT_LOW_TIMER" ? [0] : []),
              lo,
              hi,
              ...(lo === 0 ? [1] : []),
              ...(k === "rate_accel_limit_roll_pitch" ? [500] : []),
            ]) {
        if (c[k] === value) continue;
        const changed = bf ? update(c, k, value) : { ...c, [k]: value };
        const second = run(wrap(changed), mode);
        let motor = 0,
          rate = 0,
          other = 0;
        for (let i = 0; i < first.length; i++) {
          const d = Math.abs(first[i] - second[i]);
          if (i % 16 < 4) motor = Math.max(motor, d);
          else if (i % 16 < 7) rate = Math.max(rate, d);
          else other = Math.max(other, d);
        }
        best = [
          family,
          k,
          pass + "-" + mode,
          String(c[k]).replaceAll(",", "/"),
          String(value).replaceAll(",", "/"),
          motor,
          rate,
          other,
        ];
        if (Math.max(rate, motor, other) > 1e-7) break;
      }
      if (best && Math.max(...best.slice(5)) > 1e-7) break;
    }
    if (!best || Math.max(...best.slice(5)) <= 1e-7) {
      console.error("No observed change", family, k);
      process.exitCode = 1;
    }
    console.log(best.join(","));
  }
}
