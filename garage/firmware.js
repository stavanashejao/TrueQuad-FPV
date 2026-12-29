// Educational rate controllers. Units at the interface are radians/sec, Nm
// and seconds. Game gains below are synthetic conversions to the Apex plant.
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
row("ap", "Acro", "ACRO_Y_RATE", 180, 1, 360, 1, "°/s");
row("ap", "Acro", "ACRO_RP_EXPO", 0.3, -0.5, 0.95, 0.01);
row("ap", "Acro", "ACRO_Y_EXPO", 0, 0, 0.95, 0.01);
row("ap", "Rate Yaw", "ATC_RAT_YAW_FLTE", 2.5, 0, 20, 0.1, "Hz");
row("ap", "Filters", "INS_GYRO_FILTER", 20, 0, 256, 1, "Hz");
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
const rad = Math.PI / 180;
export class RateLoop {
  constructor({ family, values: c }, dt) {
    this.h = dt;
    const ap = family === "ap",
      alpha = (hz) => (hz ? 1 - Math.exp(-2 * Math.PI * hz * dt) : 1);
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
        level: yaw ? 0 : ap ? c["ATC_ANG_" + code + "_P"] : c.mc_p_level * 0.25,
        max: yaw
          ? 0
          : (ap
              ? c.ANGLE_MAX / 100
              : c["max_angle_inclination_" + code.toLowerCase()] / 10) * rad,
        p: ap ? a("P") * 350 : n("p") * 1.2,
        i: ap ? a("I") * 850 : n("i") * 3.8,
        d: ap ? a("D") * 36 : n("d") * 0.006,
        ff: ap ? a("FF") * 200 : n("cd") * 0.003,
        ilim: ap ? a("IMAX") * 100 : 50,
        target: 0,
        err: 0,
        ef: ap && yaw ? alpha(a("FLTE")) : 1,
        tf: ap ? alpha(a("FLTT")) : 1,
        df: alpha(ap ? a("FLTD") : c.dterm_lpf_hz),
        cf: ap ? 1 : alpha(c.mc_cd_lpf_hz),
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
      before = b.target;
    s.sensor[i] += this.gyro * (reading - last);
    b.target += b.tf * (s.setpoint[i] - before);
    const error = b.err + b.ef * (b.target - s.sensor[i] - b.err),
      h = this.h;
    const change = this.ap ? error - b.err : last - s.sensor[i];
    b.err = error;
    s.der[i] += b.df * (change / h - s.der[i]);
    s.ffSpeed[i] += b.cf * ((b.target - before) / h - s.ffSpeed[i]);
    if (!s.clipped || s.I[i] * error < 0)
      s.I[i] = clamp(s.I[i] + b.i * h * error, -b.ilim, b.ilim);
    const inertia = s.controlJ[i] * (i === 1 ? 0.18 : 1);
    s.terms[0][i] = inertia * b.p * error;
    s.terms[1][i] = inertia * s.I[i];
    s.terms[2][i] = inertia * b.d * s.der[i];
    s.terms[3][i] = inertia * b.ff * (this.ap ? b.target : s.ffSpeed[i]);
    return s.terms[0][i] + s.terms[1][i] + s.terms[2][i] + s.terms[3][i];
  }
}
