// Virtual controller. Body axes X pitch, Y yaw, Z roll, rates in rad/s.
// Betaflight inputs drive the game's torque model. All PID gain conversions,
// envelopes and tracking filters here are educational approximations.
import { clamp, rate, throttleCurve } from "./profile.js";
const names = ["pitch", "yaw", "roll"],
  rad = Math.PI / 180;
const tau = Math.PI * 2;
function low(h, hz, type = "PT1", initial = 0) {
  if (!hz) return (x) => x;
  if (type === "BIQUAD")
    return section(h, Math.min(hz, 0.45 / h), Math.SQRT1_2, true, initial);
  const n = type === "PT3" ? 3 : type === "PT2" ? 2 : 1;
  const k = (tau * h * hz) / Math.sqrt(2 ** (1 / n) - 1),
    a = k / (1 + k);
  const state = new Float64Array(n).fill(initial);
  return (x) => {
    for (let i = 0; i < n; i++) x = state[i] += a * (x - state[i]);
    return x;
  };
}
function section(h, hz, q, lpf = false, initial = 0) {
  const w = tau * h * hz,
    c = Math.cos(w),
    alpha = Math.sin(w) / (2 * q);
  const b = (lpf ? (1 - c) / 2 : 1) / (1 + alpha),
    d = (lpf ? 1 - c : -2 * c) / (1 + alpha);
  const e = (-2 * c) / (1 + alpha),
    g = (1 - alpha) / (1 + alpha);
  let u = (1 - b) * initial,
    v = (b - g) * initial;
  return (x) => {
    const y = b * x + u;
    u = d * x - e * y + v;
    v = b * x - g * y;
    return y;
  };
}
// Dynamic filters are updated in 5 Hz bands and primed at the previous value.
// The search bands follow known synthetic vibration sources, not a firmware FFT.
function moving(make, start = 0) {
  let current = -1,
    fn,
    last = start;
  return (x, hz) => {
    const f = hz > 0 ? Math.max(1, 5 * Math.round(hz / 5)) : 0;
    if (f !== current) {
      fn = make(f, last);
      current = f;
    }
    return (last = fn(x));
  };
}
function chain(c, id, h, start) {
  const l = c[id + "_lpf1_dyn_min_hz"],
    m = c[id + "_lpf1_dyn_max_hz"],
    e = c[id + "_lpf1_dyn_expo"] / 10;
  const one = moving((f, z) => low(h, f, c[id + "_lpf1_type"], z), start);
  const two = low(h, c[id + "_lpf2_static_hz"], c[id + "_lpf2_type"], start);
  const notches = [];
  for (const key of id === "gyro"
    ? ["gyro_notch1", "gyro_notch2"]
    : ["dterm_notch"]) {
    const f = c[key + "_hz"],
      cut = c[key + "_cutoff"];
    if (f < 0.5 / h && cut > 0 && cut < f)
      notches.push(
        section(h, f, (f * cut) / (f * f - cut * cut), false, start),
      );
  }
  return (x, p) => {
    const freq = l
      ? e
        ? l + Math.max(0, m - l) * p * (1 + (1 - p) * e)
        : Math.max(l, 1.5 * m * p * (1 - (p * p) / 3))
      : c[id + "_lpf1_static_hz"];
    for (const notch of notches) x = notch(x);
    return two(one(x, freq));
  };
}
function tracking(h, q, start) {
  return moving(
    (f, z) => (f && f < 0.5 / h ? section(h, f, q / 100, false, z) : (x) => x),
    start,
  );
}
function axisFilters(c, h, i, seed) {
  const smooth = c.rc_smoothing === "ON";
  const rcHz = Math.max(15, 150 / (1 + c.rc_smoothing_auto_factor / 10));
  return {
    gyro: chain(c, "gyro", h, seed),
    d: chain(c, "dterm", h, 0),
    dynamic: Array.from({ length: c.dyn_notch_count }, () =>
      tracking(h, c.dyn_notch_q, seed),
    ),
    rpm: Array.from({ length: c.rpm_filter_harmonics }, () =>
      tracking(h, c.rpm_filter_q, seed),
    ),
    yaw: low(h, i === 1 ? c.yaw_lowpass_hz : 0),
    rc: low(h, smooth ? c.rc_smoothing_setpoint_cutoff || rcHz : 0, "PT3"),
    ff: low(
      h,
      smooth && c.rc_smoothing_feedforward_cutoff != null
        ? c.rc_smoothing_feedforward_cutoff || rcHz
        : 0,
      "PT2",
    ),
    relax: low(h, c.iterm_relax_cutoff),
    boost: low(h, 20),
    lastDelta: 0,
    history: new Float64Array(parseInt(c.feedforward_averaging) || 1),
  };
}
export class Tune {
  constructor(c, h, sensor = [0, 0, 0]) {
    this.c = c;
    const maxYaw = rate(c, "yaw", 1);
    this.threshold =
      c.yaw_spin_recovery === "OFF"
        ? Infinity
        : c.yaw_spin_recovery === "ON"
          ? c.yaw_spin_threshold
          : clamp(maxYaw + Math.max(200, maxYaw / 4), 500, 1950);
    this.recovering = false;
    this.until = 0;
    this.h = h;
    this.filters = names.map((_, i) => axisFilters(c, h, i, sensor[i]));
    this.idleI = 0;
    this.throttleOld = null;
    this.idle = (c.motor_idle ?? c.dshot_idle_value) / 10000;
    this.tpaFaded = false;
    this.hold = 0;
    this.rpm = low(h, c.rpm_filter_lpf_hz);
    this.gravity = low(h, c.anti_gravity_cutoff_hz);
    this.throttleRC = low(
      h,
      c.rc_smoothing === "ON"
        ? c.rc_smoothing_throttle_cutoff ||
            Math.max(15, 150 / (1 + c.rc_smoothing_auto_factor_throttle / 10))
        : 0,
      "PT3",
    );
    this.boost = low(h, c.throttle_boost_cutoff);
    this.ceiling = c.motor_output_limit / 100;
  }
  rates(pitch, yaw, roll) {
    const c = this.c,
      a = c.fpv_mix_degrees * rad;
    const u = rate(c, "roll", roll),
      v = rate(c, "yaw", yaw);
    return [
      -rate(c, "pitch", pitch) * rad,
      -clamp(v * Math.cos(a) + u * Math.sin(a), -1998, 1998) * rad,
      -clamp(u * Math.cos(a) - v * Math.sin(a), -1998, 1998) * rad,
    ];
  }
  throttle(x) {
    const c = this.c,
      limit = c.throttle_limit_percent / 100;
    let p = this.throttleRC(throttleCurve(c, x));
    if (c.throttle_limit_type === "SCALE") p *= limit;
    if (c.throttle_limit_type === "CLIP") p = Math.min(p, limit);
    p = clamp(p + c.throttle_boost * 0.1 * (p - this.boost(p)));
    const e = c.thrust_linear / 100;
    return c.thr_hover == null
      ? p / (1 + (e - 0.5 * e * e) * (1 - p) ** 2)
      : clamp(p * (1 - e * (1 - p)));
  }
  motor(x) {
    const e = this.c.thrust_linear / 100;
    return clamp(
      x *
        (1 +
          e *
            (1 - x) *
            (this.c.thr_hover == null ? 1 - x : 1 + e * (1 - 2 * x))),
    );
  }
  prepare(s, target, rps) {
    const { c, h } = this,
      p = s.throttle;
    const speed = Math.abs(s.sensor[1]) / rad;
    if (speed > this.threshold) this.recovering = true;
    if (this.recovering) {
      if (speed >= this.threshold - 100) this.until = s.t + 0.02;
      else if (s.t > this.until) this.recovering = false;
    }
    const high = (c.tpa_breakpoint - 1000) / 1000,
      low = (c.tpa_low_breakpoint - 1000) / 1000;
    if ((p >= low || low <= 0.01) && c.tpa_low_always === "OFF")
      this.tpaFaded = true;
    this.tpa =
      1 -
      (p < low && !this.tpaFaded
        ? c.tpa_low_rate * clamp(1 - p / low)
        : c.tpa_rate * clamp((p - high) / Math.max(0.001, 1 - high))) /
        100;
    this.anti =
      (this.gravity(Math.abs(p - (this.throttleOld ?? p)) / h) *
        c.anti_gravity_gain) /
      800;
    this.throttleOld = p;
    this.rps = this.rpm(rps);
    this.peak = s.f.res * Math.sqrt(s.o.stiffness / 100);
    if (c.dyn_idle_min_rpm) {
      const min = Math.min(...s.rps),
        error = (c.dyn_idle_min_rpm * 100) / 60 - min,
        limit = c.dyn_idle_max_increase * 0.001;
      this.idleI = clamp(
        this.idleI + error * c.dyn_idle_i_gain * 0.01 * h,
        0,
        limit,
      );
      this.idle = clamp(
        error * c.dyn_idle_p_gain * 0.00015 +
          this.idleI +
          (((this.min ?? min) - min) * c.dyn_idle_d_gain * 0.0000003) / h,
        0,
        limit,
      );
      this.min = min;
    }
    if (c.iterm_rotation === "ON") {
      const [x, y, z] = s.I,
        w = s.w;
      s.I[0] += h * (z * -w.y + y * w.z);
      s.I[1] += h * (z * w.x - x * w.z);
      s.I[2] += h * (x * w.y - y * w.x);
    }
    for (let i = 0; i < 3; i++) {
      const filter = this.filters[i];
      const d = (i === 1 ? c.acc_limit_yaw : c.acc_limit) * 100 * rad * h,
        prev = s.targetHistory[i];
      const goal = filter.rc(target[i]);
      target[i] = d ? clamp(goal, prev - d, prev + d) : goal;
    }
  }
  axis(s, i, sample) {
    const { c, h, tpa } = this,
      filter = this.filters[i],
      axis = names[i],
      isYaw = i === 1;
    let y = sample;
    for (let j = 0; j < filter.rpm.length; j++) {
      const tone = this.rps * (j + 1);
      const a =
        tone < c.rpm_filter_min_hz || tone >= 0.5 / h
          ? 0
          : c.rpm_filter_fade_range_hz
            ? clamp((tone - c.rpm_filter_min_hz) / c.rpm_filter_fade_range_hz)
            : 1;
      y +=
        (c.rpm_filter_weights[j] / 100) *
        a *
        (filter.rpm[j](y, a ? tone : 0) - y);
    }
    for (let j = 0; j < filter.dynamic.length; j++) {
      const tone = j === 0 ? this.peak : this.rps * j;
      y = filter.dynamic[j](
        y,
        tone >= c.dyn_notch_min_hz && tone <= c.dyn_notch_max_hz ? tone : 0,
      );
    }
    if (isYaw && this.recovering) s.setpoint[i] = 0;
    const old = s.sensor[i],
      goal = s.setpoint[i],
      p = s.throttle;
    y = s.sensor[i] = filter.gyro(y, p);
    const err = goal - y,
      der = (s.der[i] = filter.d((y - old) / h, p));
    const prev = s.targetHistory[i],
      delta = (goal - prev) / h;
    s.targetHistory[i] = goal;
    const limit = isYaw ? c.pidsum_limit_yaw : c.pidsum_limit;
    const legacy = c.iterm_limit != null;
    const iCap = legacy ? c.iterm_limit : (limit * c.iterm_windup) / 100;
    const relaxInput = c.iterm_relax_type === "GYRO" ? y : goal;
    let relax = 1;
    if (c.iterm_relax !== "OFF" && (!isYaw || c.iterm_relax.includes("Y"))) {
      const activity = Math.abs(relaxInput - filter.relax(relaxInput));
      if (!c.iterm_relax.endsWith("_INC") || s.I[i] * err >= 0)
        relax = clamp(1 - activity / (40 * rad));
    }
    const active = c.pid_at_min_throttle === "ON" || p > 0.001;
    const g = s.controlJ[i] * (isYaw ? 0.18 : 1);
    const maxTorque =
      s.mass * 9.80665 * (isYaw ? (s.d * s.cp) / (tau * s.ct) : s.arm);
    const anti = isYaw ? 0 : this.anti;
    const ki = c["i_" + axis] * 1.66 * g;
    if (!active || !ki) s.I[i] = 0;
    else if (!s.o.antiWindup || !s.clipped || s.I[i] * err < 0) {
      const room =
        legacy && c.iterm_windup < 100
          ? clamp((1 - (s.mixRange || 0)) / (1 - c.iterm_windup / 100))
          : 1;
      const cap = s.o.antiWindup
        ? Math.min(3, (maxTorque * iCap) / (500 * ki))
        : 3;
      s.I[i] = clamp(s.I[i] + err * h * (1 + anti) * relax * room, -cap, cap);
    }
    const direct = c["d_" + axis],
      lo = legacy ? c["d_min_" + axis] : direct,
      hi = legacy ? direct : c["d_max_" + axis];
    const activity = filter.boost(
      clamp(
        c.d_max_gain *
          0.0001 *
          (Math.abs(der) + c.d_max_advance * 0.01 * Math.abs(delta)),
      ),
    );
    const d = lo && hi > lo ? lo + (hi - lo) * activity : direct;
    let ff = delta;
    let yawHold = 0;
    if (isYaw && c.feedforward_yaw_hold_gain) {
      const decay = h / (h + c.feedforward_yaw_hold_time * 0.001);
      this.hold += decay * (goal - this.hold);
      yawHold = (goal - this.hold) * c.feedforward_yaw_hold_gain * 0.1;
    }
    ff += c.feedforward_boost * 0.01 * (delta - filter.lastDelta);
    filter.lastDelta = delta;
    const history = filter.history;
    history[s.tick % history.length] = ff;
    ff = filter.ff(history.reduce((a, b) => a + b, 0) / history.length);
    ff *=
      Math.abs(delta) /
      (Math.abs(delta) + c.feedforward_jitter_factor * 0.1 + 1e-10);
    ff += yawHold;
    if (c.feedforward_transition)
      ff *= clamp(
        ((Math.abs(goal) / Math.max(1, rate(c, axis, 1) * rad)) * 100) /
          c.feedforward_transition,
      );
    const cap = (rate(c, axis, 1) * rad * c.feedforward_max_rate_limit) / 100;
    if (cap > 0 && goal * ff > 0) ff *= clamp(1 - Math.abs(goal) / cap);
    s.ffSpeed[i] +=
      Math.max(0.01, 1 - c.feedforward_smooth_factor / 100) *
      (ff - s.ffSpeed[i]);
    const terms = s.terms;
    terms[0][i] =
      g *
      c["p_" + axis] *
      1.12 *
      filter.yaw(err) *
      (c.tpa_mode === "PD" ? tpa : 1) *
      (1 + anti * c.anti_gravity_p_gain * 0.001);
    terms[1][i] = ki * s.I[i];
    terms[2][i] = -g * d * (isYaw ? 0.00035 : 0.0047) * der * tpa;
    terms[3][i] = g * c["f_" + axis] * 0.001 * s.ffSpeed[i];
    if (this.recovering) {
      terms[1][i] = s.I[i] = 0;
      if (!isYaw) for (const v of terms) v[i] = 0;
    }
    if (!active) for (const v of terms) v[i] = 0;
    const sum = terms.reduce((a, v) => a + v[i], 0);
    const bound = (limit * maxTorque) / 500;
    return clamp(sum, -bound, bound);
  }
}
