// Body rates in rad/s. INAV gains operate on degrees/s, Copter uses
// radians/s. Both return normalized corrections before motor allocation.
import { InavFilters, stickDynamics, lulu } from "./filters.js";
import { low } from "../tuning/controller.js";
export const firmware = {
  bf: "Betaflight 2026.12.2",
  inav: "INAV 9.0.1",
  ap: "ArduPilot Copter 4.6.3",
};
export const specs = { inav: {}, ap: {} };
function row(f, group, k, v, min, max, step = 1, unit = "") {
  specs[f][k] = { k, group, v, min, max, step, unit };
}
export const axes = ["pitch", "yaw", "roll"];
export const codes = ["PIT", "YAW", "RLL"];
for (const i of [2, 0, 1]) {
  const axis = axes[i],
    yaw = i === 1,
    prefix = "ATC_RAT_" + codes[i] + "_";
  const title = axis[0].toUpperCase() + axis.slice(1);
  for (const [j, name] of ["p", "i", "d", "cd"].entries())
    row(
      "inav",
      title,
      "mc_" + name + "_" + axis,
      (yaw ? [85, 45, 0, 60] : [40, 30, 23, 60])[j],
      0,
      255,
    );
  row(
    "inav",
    "Rates & Expo",
    axis + "_rate",
    20,
    yaw ? 1 : 4,
    180,
    1,
    "×10 °/s",
  );
  row(
    "ap",
    "Rate " + title,
    prefix + "P",
    yaw ? 0.18 : 0.135,
    yaw ? 0.1 : 0.01,
    yaw ? 2.5 : 0.5,
    0.001,
  );
  row(
    "ap",
    "Rate " + title,
    prefix + "I",
    yaw ? 0.018 : 0.135,
    0.01,
    yaw ? 1 : 2,
    0.001,
  );
  row(
    "ap",
    "Rate " + title,
    prefix + "D",
    yaw ? 0 : 0.0036,
    0,
    yaw ? 0.02 : 0.05,
    0.0001,
  );
  row("ap", "Rate " + title, prefix + "FF", 0, 0, 0.5, 0.001);
  row("ap", "Rate " + title, prefix + "IMAX", 0.5, 0, 1, 0.01);
  row(
    "ap",
    "Rate " + title,
    prefix + "FLTT",
    20,
    yaw ? 1 : 5,
    yaw ? 50 : 100,
    1,
    "Hz",
  );
  row("ap", "Rate " + title, prefix + "FLTD", 20, 5, yaw ? 50 : 100, 1, "Hz");
  row("ap", "Rate " + title, prefix + "SMAX", 0, 0, 200, 0.5);
  row("ap", "Rate " + title, prefix + "PDMX", 0, 0, 1, 0.01);
  row("ap", "Rate " + title, prefix + "D_FF", 0, 0, 0.02, 0.0001);
  row(
    "ap",
    "Rate " + title,
    prefix + "FLTE",
    yaw ? 2.5 : 0,
    0,
    yaw ? 20 : 100,
    yaw ? 0.5 : 1,
    "Hz",
  );
  if (!yaw) {
    row(
      "inav",
      "Level",
      "max_angle_inclination_" + codes[i].toLowerCase(),
      450,
      100,
      900,
      1,
      "0.1°",
    );
    row("ap", "Stabilize", "ATC_ANG_" + codes[i] + "_P", 4.5, 3, 12, 0.1);
  }
}
row("inav", "Level", "mc_p_level", 20, 0, 255);
row("inav", "Rates & Expo", "rc_expo", 70, 0, 100, 1, "%");
row("inav", "Rates & Expo", "rc_yaw_expo", 20, 0, 100, 1, "%");
for (const [k, v, max] of [
  ["gyro_main_lpf_hz", 60, 500],
  ["dterm_lpf_hz", 110, 500],
  ["mc_cd_lpf_hz", 30, 200],
])
  row("inav", "Filters", k, v, 0, max, 1, "Hz");
row("ap", "Stabilize", "ANGLE_MAX", 4500, 1000, 8000, 10, "0.01°");
row("ap", "Acro", "ACRO_RP_RATE", 360, 1, 1080, 1, "°/s");
row("ap", "Acro", "ACRO_Y_RATE", 202.5, 1, 360, 0.1, "°/s");
row("ap", "Acro", "ACRO_RP_EXPO", 0.3, -0.5, 1, 0.01);
row("ap", "Acro", "ACRO_Y_EXPO", 0, -0.5, 1, 0.01);
row("ap", "Rate Yaw", "ATC_RAT_YAW_FLTE", 2.5, 0, 20, 0.1, "Hz");
row("inav", "Filters", "acc_lpf_hz", 15, 0, 200, 1, "Hz");
option("inav", "Filters", "acc_lpf_type", 1, ["PT1", "BIQUAD"]);
row("ap", "Filters", "INS_ACCEL_FILTER", 20, 0, 256, 1, "Hz");
row("ap", "Filters", "INS_GYRO_FILTER", 20, 0, 256, 1, "Hz");
row("ap", "Motors", "MOT_THST_EXPO", 0.65, -1, 1, 0.01);
row("ap", "Motors", "MOT_SPIN_MIN", 0.15, 0, 0.25, 0.01);
row("ap", "Motors", "MOT_SPIN_MAX", 0.95, 0.9, 1, 0.01);
row("ap", "Motors", "MOT_YAW_HEADROOM", 200, 0, 500, 1, "µs");
row(
  "inav",
  "Rates & Expo",
  "rate_accel_limit_roll_pitch",
  0,
  0,
  500000,
  1,
  "°/s²",
);
row(
  "inav",
  "Rates & Expo",
  "rate_accel_limit_yaw",
  10000,
  0,
  500000,
  1,
  "°/s²",
);
row("inav", "Filters", "yaw_lpf_hz", 0, 0, 200, 1, "Hz");
row("inav", "I-term", "iterm_windup", 50, 0, 90, 1, "%");
row("inav", "I-term", "pid_iterm_limit_percent", 33, 0, 200, 1, "%");
row("inav", "I-term", "mc_iterm_relax_cutoff", 15, 1, 100, 1, "Hz");
row("inav", "D boost", "d_boost_min", 0.5, 0, 1, 0.01);
row("inav", "D boost", "d_boost_max", 1.25, 1, 3, 0.01);
row(
  "inav",
  "D boost",
  "d_boost_max_at_acceleration",
  7500,
  1000,
  16000,
  1,
  "°/s²",
);
row("inav", "Filters", "d_boost_gyro_delta_lpf_hz", 80, 10, 250, 1, "Hz");
row("inav", "TPA", "tpa_breakpoint", 1500, 1000, 2000, 1, "µs");
row("inav", "TPA", "tpa_rate", 0, 0, 200, 1, "%");
// Numeric enum values are local storage indexes. Show the upstream labels.
const on = ["OFF", "ON"];
function option(f, group, k, v, labels = on) {
  row(f, group, k, v, 0, labels.length - 1);
  specs[f][k].options = labels;
}
for (const [k, v, min, max, unit] of [
  ["deadband", 2, 0, 32, "µs"],
  ["yaw_deadband", 2, 0, 100, "µs"],
  ["min_check", 1100, 1000, 2000, "µs"],
  ["fpv_mix_degrees", 0, 0, 50, "°"],
  ["thr_mid", 50, 0, 100, "%"],
  ["thr_expo", 0, 0, 100, "%"],
  ["rc_filter_lpf_hz", 50, 15, 250, "Hz"],
  ["rc_filter_smoothing_factor", 30, 1, 100, "%"],
])
  row("inav", "Rates & Expo", k, v, min, max, 1, unit);
option("inav", "Rates & Expo", "rc_filter_auto", 1);
for (const area of ["center", "end"]) {
  for (const [name, v, min, max] of [
    ["sensitivity", 100, 25, 175],
    ["weight", 0, 0, 95],
    ["correction", 10, 10, 95],
  ])
    row(
      "inav",
      "Rate dynamics",
      "rate_dynamics_" + area + "_" + name,
      v,
      min,
      max,
      1,
      "%",
    );
}
row("inav", "Level", "mc_i_level", 15, 0, 255, 1, "Hz");
row("inav", "Level", "mc_d_level", 75, 0, 255, 1, "Horizon %");
option("inav", "I-term", "mc_iterm_relax", 1, ["OFF", "RP", "RPY"]);
option("inav", "TPA", "tpa_on_yaw", 0);
option("inav", "Motors", "motor_direction_inverted", 0);
row("inav", "Motors", "throttle_idle", 8, 0, 30, 1, "%");
row("inav", "Motors", "throttle_scale", 1, 0, 1, 0.01);
row("inav", "Motors", "motor_poles", 14, 4, 255);
for (const name of axes)
  row("inav", "Alignment", "align_board_" + name, 0, -1800, 3600, 1, "0.1°");
option("inav", "Filters", "gyro_filter_mode", 1, [
  "OFF",
  "STATIC",
  "DYNAMIC",
  "ADAPTIVE",
]);
option("inav", "Filters", "dterm_lpf_type", 2, [
  "PT1",
  "BIQUAD",
  "PT2",
  "PT3",
  "LULU",
]);
option("inav", "Filters", "gyro_lulu_enabled", 0);
option("inav", "Filters", "dynamic_gyro_notch_enabled", 1);
row("inav", "Filters", "dynamic_gyro_notch_q", 120, 1, 1000);
row("inav", "Filters", "dynamic_gyro_notch_min_hz", 50, 30, 250, 1, "Hz");
option("inav", "Filters", "rpm_gyro_filter_enabled", 0);
for (const [name, v, min, max] of [
  ["gyro_anti_aliasing_lpf_hz", 250, 0, 1000],
  ["gyro_lulu_sample_count", 3, 1, 15],
  ["gyro_dyn_lpf_min_hz", 200, 40, 400],
  ["gyro_dyn_lpf_max_hz", 500, 40, 1000],
  ["gyro_dyn_lpf_curve_expo", 5, 1, 10],
  ["rpm_gyro_harmonics", 1, 1, 3],
  ["rpm_gyro_min_hz", 100, 30, 200],
  ["rpm_gyro_q", 500, 1, 3000],
  ...[
    ["min_hz", 50, 0, 250],
    ["max_hz", 150, 0, 505],
    ["std_lpf_hz", 2, 0, 10],
    ["hpf_hz", 10, 1, 50],
    ["integrator_threshold_high", 4, 1, 10],
    ["integrator_threshold_low", -2, -10, 0],
  ].map(([x, ...r]) => ["gyro_adaptive_filter_" + x, ...r]),
])
  row("inav", "Filters", name, v, min, max, 1, name.endsWith("hz") ? "Hz" : "");
for (const [k, v] of [
  ["max", 420],
  ["warning", 350],
  ["min", 330],
])
  row(
    "inav",
    "Battery",
    "vbat_" + k + "_cell_voltage",
    v,
    100,
    500,
    1,
    "0.01 V",
  );
option("inav", "Battery", "battery_capacity_unit", 0, ["MAH", "MWH"]);
for (const k of ["", "_warning", "_critical"])
  row("inav", "Battery", "battery_capacity" + k, 0, 0, 4294967295);
for (const [i, axis] of ["P", "Y", "R"].entries()) {
  row(
    "ap",
    "Stabilize",
    "ATC_ACCEL_" + axis + "_MAX",
    i === 1 ? 27000 : 110000,
    0,
    i === 1 ? 72000 : 180000,
    1,
    "0.01°/s²",
  );
  row("ap", "Stabilize", "ATC_RATE_" + axis + "_MAX", 0, 0, 1080, 1, "°/s");
}
row("ap", "Stabilize", "ATC_INPUT_TC", 0.15, 0, 1, 0.01, "s");
option("ap", "Stabilize", "ATC_RATE_FF_ENAB", 1);
option("ap", "Stabilize", "ATC_ANGLE_BOOST", 1);
for (const tag of ["ACRO_RP", "ACRO_Y", "PILOT_Y"])
  row(
    "ap",
    tag === "PILOT_Y" ? "Stabilize" : "Acro",
    tag + "_RATE_TC",
    0,
    0,
    1,
    0.01,
    "s",
  );
row("ap", "Stabilize", "PILOT_Y_RATE", 202.5, 1, 360, 0.1, "°/s");
row("ap", "Stabilize", "PILOT_Y_EXPO", 0, -0.5, 1, 0.01);
row("ap", "Acro", "ACRO_THR_MID", 0, 0, 1, 0.01);
row("ap", "Acro", "PILOT_THR_FILT", 0, 0, 10, 0.5, "Hz");
row("ap", "Motors", "MOT_THST_HOVER", 0.35, 0.125, 0.6875, 0.0001);
for (const dir of ["UP", "DN"])
  row("ap", "Motors", "MOT_SLEW_" + dir + "_TIME", 0, 0, 0.5, 0.001, "s");
for (const n of [1, 2, 3, 4]) {
  const id = "RC" + n + "_";
  for (const [suffix, v] of [
    ["MIN", 1100],
    ["TRIM", 1500],
    ["MAX", 1900],
  ]) {
    if (n === 3 && suffix === "TRIM") continue;
    row("ap", "Radio calibration", id + suffix, v, 800, 2200, 1, "µs");
  }
  row("ap", "Radio calibration", id + "DZ", n === 3 ? 30 : 20, 0, 200, 1, "µs");
  option("ap", "Radio calibration", id + "REVERSED", 0, ["Normal", "Reversed"]);
}
row("ap", "Battery", "BATT_CAPACITY", 3300, 0, 100000, 1, "mAh");
row("ap", "Battery", "BATT_LOW_TIMER", 10, 0, 120, 1, "s");
for (const type of ["LOW", "CRT"]) {
  row(
    "ap",
    "Battery",
    "BATT_" + type + "_VOLT",
    type === "LOW" ? 10.5 : 0,
    0,
    100,
    0.1,
    "V",
  );
  row("ap", "Battery", "BATT_" + type + "_MAH", 0, 0, 100000, 1, "mAh");
}
const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
export function alternate(f, raw = {}) {
  if (typeof f !== "string" || !Object.hasOwn(specs, f)) return null;
  const values = {};
  for (const { k, v, min, max, step } of Object.values(specs[f])) {
    const x = raw?.[k];
    values[k] = Number.isFinite(x)
      ? clamp(+(Math.round(x / step) * step).toFixed(4), min, max)
      : v;
  }
  return { family: f, values };
}
// Explicit game preset. Keep the documented values in specs and never
// silently change the gains of a stored build.
export function starter(family) {
  return alternate(
    family,
    family === "ap"
      ? {
          ATC_RAT_RLL_P: 0.055,
          ATC_RAT_PIT_P: 0.055,
          ATC_RAT_RLL_D: 0.0008,
          ATC_RAT_PIT_D: 0.0008,
        }
      : {},
  );
}
const rad = Math.PI / 180;
// ArduCopter 4.6.3 AP_Math/control.cpp input_expo (including bypass).
export function copterExpo(x,e){
  // The upstream comparison uses a double literal against a float.
  // At the menu value 0.95 the rounded float still takes the curve.
  x=f32(clamp(x,-1,1));
  e=f32(e);
  return e<.95 ? f32(f32(f32(1-e)*x)/f32(1-f32(e*Math.abs(x)))) : x;
}
// INAV 9.0.1 fc/rc_curves.c rcLookup receives a rescaled integer
// deflection and uses single-precision arithmetic and nearest-even rounding.
const f32=Math.fround;
export function inavExpo(x,percent){
  const tick=Math.round(500*clamp(x,-1,1));
  const t=f32(tick/100);
  const q=f32(f32(f32(2500 + f32(percent*f32(f32(t*t)-25)))*t)/25);
  const lower=Math.floor(q);
  return (q-lower===.5 ? lower+(lower&1) : Math.round(q))/500;
}
// INAV 9.0.1, multirotor PWM range 1000..2000. Quantize in the
// idle-to-full range, then remove idle since the mixer supplies it once.
export function inavTable(c) {
  const span = 1000 - 10*c.throttle_idle;
  return Int16Array.from({length:11}, (_, i) => {
    const d = i*10 - c.thr_mid, y = d<0 ? c.thr_mid : 100-c.thr_mid;
    const boost = Math.trunc(c.thr_expo*d*d/Math.max(1,y*y));
    const value = 10*c.thr_mid + Math.trunc(d*(100-c.thr_expo+boost)/10);
    return Math.trunc(span*value/1000);
  });
}
export function inavThrottle(c,x,table=inavTable(c)) {
  if (c.min_check >= 2000) return 0;
  const pulse = 1000 + Math.round(1000*clamp(x,0,1));
  const t = Math.trunc(Math.max(0,pulse-c.min_check)*1000/(2000-c.min_check));
  if(t>=1000) return 1;
  const i = Math.floor(t/100);
  return (table[i]+Math.trunc((t%100)*(table[i+1]-table[i])/100))/(1000-10*c.throttle_idle);
}

// Copter 4.6.3 input_shaping_ang_vel sets the second-order limit to
// zero. In this branch sqrt_controller is proportional with a dt cap.
export function copterShape(prev, goal, accel, dt, tc) {
  const fraction = tc>0 ? Math.min(1,dt/Math.max(.01,tc)) : 1;
  const step=(goal-prev)*fraction;
  return prev + (accel>0 ? clamp(step,-accel*dt,accel*dt) : step);
}

export class RateLoop {
  // INAV runs its PID loop at 2 kHz. Copter filters the gyro that fast but
  // updates the rate controller once per 480 Hz tick, close to its 400 Hz.
  constructor({ family, values: c }, step, loops = 4) {
    this.h = step;
    this.loops = loops;
    this.c = c;
    const ap = family === "ap",
      fast = step / loops,
      dt = ap ? step : fast;
    this.period = dt;
    const
      alpha = (hz) => (hz ? dt / (dt + 1 / (2 * Math.PI * hz)) : 1);
    this.gyro = c.INS_GYRO_FILTER
      ? fast / (fast + 1 / (2 * Math.PI * c.INS_GYRO_FILTER)) : 1;
    this.held = [0, 0, 0];

    this.ap = ap;
    this.lag = [0, 0, 0];
    if (!ap) {
      this.filters = new InavFilters(c, dt);
      this.throttleFilter = stickDynamics(c, step);
      this.idle = c.throttle_idle / 100;
      this.curve = inavTable(c);
    } else this.throttleFilter = low(dt, c.PILOT_THR_FILT);
    this.axes = axes.map((k, i) => {
      const yaw = i === 1,
        tag = yaw ? "Y" : "RP",
        code = codes[i];
      const a = (id) => c["ATC_RAT_" + code + "_" + id];
      const n = (id) => c["mc_" + id + "_" + k];
      return {
        rate: (ap ? c["ACRO_" + tag + "_RATE"] : 10 * c[k + "_rate"]) * rad,
        expo: ap
          ? c["ACRO_" + tag + "_EXPO"]
          : c[yaw ? "rc_yaw_expo" : "rc_expo"] / 100,
        level: yaw ? 0 : ap ? c["ATC_ANG_" + code + "_P"] : c.mc_p_level / 6.56,
        hold: ap ? c["ATC_ANG_" + code + "_P"] ?? 4.5 : 0,
        max: yaw
          ? 0
          : (ap
              ? c.ANGLE_MAX / 100
              : c["max_angle_inclination_" + code.toLowerCase()] / 10) * rad,
        p: ap ? a("P") : n("p") / 31,
        i: ap ? a("I") : n("i") / 4,
        d: ap ? a("D") : n("d") / 1905,
        ff: ap ? a("FF") : n("cd") / 7270,
        ilim: ap ? a("IMAX") : c.pid_iterm_limit_percent * 0.01,
        pdmax: a("PDMX"),
        slewLimit: a("SMAX"),
        previousPD: 0,
        pdSlew: ap ? low(dt, 25) : null,
        dff: a("D_FF"),
        target: 0,
        shaped: 0,
        angle: 0,
        stick: ap ? null : stickDynamics(c, step),
        angleFilter: ap ? null : low(step, c.mc_i_level),
        maxAccel: ap ? c["ATC_ACCEL_" + code[0] + "_MAX"] * 0.01 * rad : 0,
        maxRate: ap ? c["ATC_RATE_" + code[0] + "_MAX"] * rad : 0,
        err: 0,
        ef: ap ? alpha(a("FLTE")) : 1,
        tf: ap ? alpha(a("FLTT")) : 1,
        df:
          !ap && c.dterm_lpf_type === 4 && c.dterm_lpf_hz
            ? lulu(c.dterm_lpf_hz)
            : low(
                dt,
                ap ? a("FLTD") : c.dterm_lpf_hz,
                ap
                  ? "PT1"
                  : specs.inav.dterm_lpf_type.options[c.dterm_lpf_type],
              ),
        cf: low(dt, ap ? 0 : c.mc_cd_lpf_hz, "PT3"),
        accel: yaw ? c.rate_accel_limit_yaw : c.rate_accel_limit_roll_pitch,
        pf: low(dt, !ap && yaw ? c.yaw_lpf_hz : 0),
        relax: low(dt, c.mc_iterm_relax_cutoff),
        boostGyro: low(dt, c.d_boost_gyro_delta_lpf_hz, "BIQUAD"),
        boost: low(dt, 7, "PT1", 1),
      };
    });
  }
  input(key, x) {
    const c = this.c;
    if (!this.ap) {
      const dz = (key === "yaw" ? c.yaw_deadband : c.deadband) / 500;
      return (Math.sign(x) * Math.max(0, Math.abs(x) - dz)) / (1 - dz);
    }
    const prefix = key === "roll" ? "RC1_" : key === "pitch" ? "RC2_" : "RC4_";
    const d = 400 * x + 1500 - c[prefix + "TRIM"],
      dz = c[prefix + "DZ"];
    const range =
      d < 0
        ? c[prefix + "TRIM"] - c[prefix + "MIN"]
        : c[prefix + "MAX"] - c[prefix + "TRIM"];
    return (
      (c[prefix + "REVERSED"] ? -1 : 1) *
      Math.sign(d) *
      clamp((Math.abs(d) - dz) / Math.max(1, range - dz), 0, 1)
    );
  }
  throttle(x, steady = false) {
    const c = this.c;
    if (!this.ap) {
      const raw = inavThrottle(c, x, this.curve);
      return c.throttle_scale * (steady ? raw : this.throttleFilter(raw, true));
    }
    const width = c.RC3_MAX - c.RC3_MIN;
    if (width <= c.RC3_DZ) return 0;
    const value = 1100 + 800 * x;
    const t = clamp(
      ((c.RC3_REVERSED ? c.RC3_MAX - value : value - c.RC3_MIN) - c.RC3_DZ) /
        (width - c.RC3_DZ),
      0,
      1,
    );
    const m =
      width > 2 * c.RC3_DZ ? (width / 2 - c.RC3_DZ) / (width - c.RC3_DZ) : 0.5;
    const a = t < m ? (0.5 * t) / m : 0.5 + (0.5 * (t - m)) / (1 - m);
    const e = clamp(
      (0.5 - (c.ACRO_THR_MID || c.MOT_THST_HOVER)) / 0.375,
      -0.5,
      1,
    );
    const demand = a * (1 - e + e * a * a);
    return steady ? demand : this.throttleFilter(demand);
  }
  slew(previous, desired) {
    const time =
      desired > previous ? this.c.MOT_SLEW_UP_TIME : this.c.MOT_SLEW_DN_TIME;
    return time
      ? clamp(desired, previous - this.h / time, previous + this.h / time)
      : desired;
  }
  rates(pitch, yaw, roll, level, aid) {
    const c = this.c;
    const scale = this.ap ? Math.max(1, Math.hypot(pitch, roll)) : 1;
    const rates = [pitch / scale, yaw, roll / scale].map((x, i) => {
      const b = this.axes[i],
        pilot = this.ap && level && i === 1;
      const e = pilot ? c.PILOT_Y_EXPO : b.expo;
      const u = this.ap ? copterExpo(x,e) : inavExpo(x,Math.round(e*100));
      return (
        -(pilot ? c.PILOT_Y_RATE * rad : b.rate) * (this.ap ? u : b.stick(u))
      );
    });
    if (!this.ap && !level && aid !== 1 && c.fpv_mix_degrees) {
      const a = c.fpv_mix_degrees * rad,
        r = rates[2],
        y = rates[1];
      rates[1] = y * Math.cos(a) + r * Math.sin(a);
      rates[2] = r * Math.cos(a) - y * Math.sin(a);
    }
    return rates;
  }
  shape(s, target, pitch, roll, e) {
    const c = this.c,
      level = s.o.assist;
    if (!this.ap) {
      const horizon = !level && s.o.aid === 1;
      if (!level && !horizon) return;
      const blend = clamp(
        (Math.max(Math.abs(pitch), Math.abs(roll)) * 100) /
          clamp(c.mc_d_level, 1, 100),
        0,
        1,
      );
      for (const i of [0, 2]) {
        const b = this.axes[i];
        const angle = horizon ? -(i === 0 ? e.x : e.z) * b.level : target[i];
        const correction = b.angleFilter(clamp(angle, -b.rate, b.rate));
        target[i] = horizon
          ? correction * (1 - blend) + target[i] * blend
          : correction;
      }
      return;
    }
    // Reduced outer attitude loop. The angular-velocity input shaper follows
    // input_shaping_ang_vel. The inner rate controller operates in radians.
    const holding = !level && s.powered && !s.landed && !(s.ext?.c.ACRO_OPTIONS & 2);
    if (holding) {
      // Acro also holds the attitude the sticks asked for, so wind and drag
      // cannot slowly roll the quad away. "Rate loop only" turns this off.
      const e = this.lag, [x, y, z] = s.sensor, h = this.h;
      const turn = [y * e[2] - z * e[1], z * e[0] - x * e[2], x * e[1] - y * e[0]];
      for (let i = 0; i < 3; i++)
        e[i] = clamp(e[i] + h * (this.axes[i].shaped - s.sensor[i] - turn[i]), -0.5, 0.5);
    } else this.lag.fill(0);
    for (let i = 0; i < 3; i++) {
      const b = this.axes[i];
      const stabilizing = level && i !== 1;
      const tc = stabilizing
        ? c.ATC_INPUT_TC
        : i !== 1
          ? c.ACRO_RP_RATE_TC
          : level
            ? c.PILOT_Y_RATE_TC
            : c.ACRO_Y_RATE_TC;
      const hold = (i === 1 && s.ext?.c.ATC_ANG_YAW_P) || b.hold;
      let goal = target[i];
      if (level && b.maxRate) goal = clamp(goal, -b.maxRate, b.maxRate);
      if ((!level && s.ext?.c.ACRO_OPTIONS & 2) || !c.ATC_RATE_FF_ENAB) {
        b.shaped = goal;
        target[i] = goal + hold * this.lag[i];
        continue;
      }
      b.shaped = copterShape(b.shaped, goal, b.maxAccel, this.h, tc);
      target[i] = b.shaped + hold * this.lag[i];
    }
  }
  // Called once per gyro sample. final marks the last sample of the tick.
  axis(s, i, reading, final = true) {
    const b = this.axes[i],
      last = s.sensor[i],
      before = b.target,
      h = this.period;
    const filters = s.ext?.filters[i];
    if (filters) reading = filters.gyro(s, reading, i);
    s.sensor[i] = this.ap
      ? last + this.gyro * (reading - last)
      : this.filters.apply(s, i, reading);
    if (this.ap && !final) return this.held[i];
    if (!this.ap && b.accel > 50) {
      const bound = b.accel * h * rad;
      s.setpoint[i] = clamp(s.setpoint[i], before - bound, before + bound);
    }
    b.target +=
      b.tf * ((filters?.target?.(s.setpoint[i]) ?? s.setpoint[i]) - before);
    const raw = b.target - s.sensor[i];
    const error = b.err + b.ef * ((filters?.error?.(raw) ?? raw) - b.err);
    s.der[i] = b.df((this.ap ? error - b.err : last - s.sensor[i]) / h);
    s.ffSpeed[i] = b.cf((b.target - before) / h);
    b.err = error;
    return (this.held[i] = this.ap
      ? this.copter(s, i, b)
      : this.inav(s, i, b, (last - s.sensor[i]) / h, (b.target - before) / h));
  }
  copter(s, i, b) {
    const [P, I, D, F] = s.terms;
    if (!s.o.antiWindup || !s.clipped || s.I[i] * b.err < 0)
      s.I[i] = clamp(s.I[i] + b.i * this.h * b.err, -b.ilim, b.ilim);
    P[i] = b.p * b.err * (s.ext?.gain ?? 1);
    I[i] = s.I[i];
    D[i] = b.d * s.der[i] * (s.ext?.gain ?? 1);
    // Reduced slew protection for the combined feedback terms.
    if (b.slewLimit > 0) {
      const pd = P[i] + D[i];
      const slew = Math.abs(b.pdSlew((pd - b.previousPD) / this.h));
      b.previousPD = pd;
      if (slew > b.slewLimit) {
        const gain = Math.max(0.1, b.slewLimit / slew);
        P[i] *= gain;
        D[i] *= gain;
      }
    }
    const mag = Math.abs(P[i] + D[i]);
    if (b.pdmax && mag > b.pdmax) {
      P[i] *= b.pdmax / mag;
      D[i] *= b.pdmax / mag;
    }
    F[i] = b.ff * b.target + b.dff * s.ffSpeed[i];
    return P[i] + I[i] + D[i] + F[i];
  }
  inav(s, i, b, gyroDelta, targetDelta) {
    const c = this.c,
      yaw = i === 1,
      [P, I, D, F] = s.terms;
    const throttle = 1000 + 1000 * s.throttle;
    const tpa =
      (yaw && !c.tpa_on_yaw) || throttle <= c.tpa_breakpoint
        ? 1
        : 1 -
          (0.01 * c.tpa_rate * (throttle - c.tpa_breakpoint)) /
            (2000 - c.tpa_breakpoint);
    const targetAccel = Math.abs(targetDelta) / rad;
    const accel = Math.abs(b.boostGyro(gyroDelta)) / rad;
    const scale =
      accel >= targetAccel
        ? 1 + (accel * (c.d_boost_max - 1)) / c.d_boost_max_at_acceleration
        : 1 + (targetAccel * (c.d_boost_min - 1)) / ((10 * b.rate) / rad);
    const boost = clamp(b.boost(scale), c.d_boost_min, c.d_boost_max);
    const kp = b.p * tpa,
      kd = b.d * tpa;
    const error = b.err / rad;
    P[i] = b.pf(kp * error) / 1000;
    I[i] = s.I[i] / 1000;
    D[i] = (kd * boost * s.der[i]) / rad / 1000;
    F[i] = (tpa * b.ff * s.ffSpeed[i]) / rad / 1000;
    const sum = (P[i] + I[i] + D[i] + F[i]) * 1000,
      limit = yaw ? 400 : 500;
    const output = clamp(sum, -limit, limit);
    const relax =
      !c.mc_iterm_relax || (yaw && c.mc_iterm_relax === 1)
        ? 1
        : clamp(1 - Math.abs(b.target - b.relax(b.target)) / (40 * rad), 0, 1);
    const blocked = yaw && s.o.assist && s.o.antiWindup &&
      s.yawLimited * error > 0 && s.I[i] * error >= 0;
    const room = s.o.antiWindup
      ? clamp((1 - (s.mixRange || 0)) / (1 - c.iterm_windup * 0.01), 0, 1)
      : 1;
    const kt = s.o.antiWindup && kp > 0 && b.i ? 2 / (kp / b.i + kd / kp) : 0;
    const next =
      s.I[i] +
      this.period *
        room *
        (b.i * (blocked ? 0 : error) * relax * (s.ext?.ag ?? 1) + kt * (output - sum));
    const cap = b.ilim ? b.ilim * limit : Infinity;
    s.I[i] = clamp(next, -cap, cap);
    return output / 1000;
  }
}
