// Body rates in rad/s. INAV gains operate on degrees/s, Copter uses
// radians/s. Both return normalized corrections before motor allocation.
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
  row("ap", "Rate " + title, prefix + "PDMX", 0, 0, 1, 0.01);
  row("ap", "Rate " + title, prefix + "D_FF", 0, 0, 0.02, 0.0001);
  if (!yaw) {
    row("ap", "Rate " + title, prefix + "FLTE", 0, 0, 100, 1, "Hz");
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
row("ap", "Acro", "ACRO_Y_RATE", 180, 1, 360, 1, "°/s");
row("ap", "Acro", "ACRO_RP_EXPO", 0.3, -0.5, 0.95, 0.01);
row("ap", "Acro", "ACRO_Y_EXPO", 0, 0, 0.95, 0.01);
row("ap", "Rate Yaw", "ATC_RAT_YAW_FLTE", 2.5, 0, 20, 0.1, "Hz");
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
export class RateLoop {
  constructor({ family, values: c }, dt) {
    this.h = dt;
    this.c = c;
    const ap = family === "ap",
      alpha = (hz) => (hz ? dt / (dt + 1 / (2 * Math.PI * hz)) : 1);
    this.gyro = alpha(ap ? c.INS_GYRO_FILTER : c.gyro_main_lpf_hz);
    this.ap = ap;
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
        dff: a("D_FF"),
        target: 0,
        err: 0,
        ef: ap ? alpha(a("FLTE")) : 1,
        tf: ap ? alpha(a("FLTT")) : 1,
        df: low(dt, ap ? a("FLTD") : c.dterm_lpf_hz, ap ? "PT1" : "PT2"),
        cf: low(dt, ap ? 0 : c.mc_cd_lpf_hz, "PT3"),
        accel: yaw ? c.rate_accel_limit_yaw : c.rate_accel_limit_roll_pitch,
        pf: low(dt, !ap && yaw ? c.yaw_lpf_hz : 0),
        relax: low(dt, c.mc_iterm_relax_cutoff),
        boostGyro: low(dt, c.d_boost_gyro_delta_lpf_hz, "BIQUAD"),
        boost: low(dt, 7, "PT1", 1),
      };
    });
  }
  rates(...sticks) {
    return sticks.map((x, i) => {
      const { rate, expo } = this.axes[i];
      return -rate * x * (1 - expo + expo * x * x);
    });
  }
  axis(s, i, reading) {
    const b = this.axes[i],
      last = s.sensor[i],
      before = b.target,
      h = this.h;
    s.sensor[i] += this.gyro * (reading - last);
    if (!this.ap && b.accel > 50) {
      const bound = b.accel * h * rad;
      s.setpoint[i] = clamp(s.setpoint[i], before - bound, before + bound);
    }
    b.target += b.tf * (s.setpoint[i] - before);
    const error = b.err + b.ef * (b.target - s.sensor[i] - b.err);
    s.der[i] = b.df((this.ap ? error - b.err : last - s.sensor[i]) / h);
    s.ffSpeed[i] = b.cf((b.target - before) / h);
    b.err = error;
    return this.ap
      ? this.copter(s, i, b)
      : this.inav(s, i, b, (last - s.sensor[i]) / h, (b.target - before) / h);
  }
  copter(s, i, b) {
    const [P, I, D, F] = s.terms;
    if (!s.o.antiWindup || !s.clipped || s.I[i] * b.err < 0)
      s.I[i] = clamp(s.I[i] + b.i * this.h * b.err, -b.ilim, b.ilim);
    P[i] = b.p * b.err;
    I[i] = s.I[i];
    D[i] = b.d * s.der[i];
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
      yaw || throttle <= c.tpa_breakpoint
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
    const relax = yaw
      ? 1
      : clamp(1 - Math.abs(b.target - b.relax(b.target)) / (40 * rad), 0, 1);
    const room = s.o.antiWindup
      ? clamp((1 - (s.mixRange || 0)) / (1 - c.iterm_windup * 0.01), 0, 1)
      : 1;
    const kt = s.o.antiWindup && kp > 0 && b.i ? 2 / (kp / b.i + kd / kp) : 0;
    const next =
      s.I[i] + this.h * room * (b.i * error * relax + kt * (output - sum));
    const cap = b.ilim ? b.ilim * limit : Infinity;
    s.I[i] = clamp(next, -cap, cap);
    return output / 1000;
  }
}
