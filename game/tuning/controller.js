// Virtual controller. Body axes X pitch, Y yaw, Z roll, rates in rad/s.
// Convert to degrees/s at the PID boundary. Terms are stored as fractions
// of the motor command range. See RESPONSE.md for source and sampling limits.
import { clamp, rate, throttleTable, throttleCurve } from "./profile.js";
const names = ["pitch", "yaw", "roll"],
  rad = Math.PI / 180;
const tau = Math.PI * 2;
export function proportional(gain, error) {
  return 0.032029 * gain * error;
}
// Carry state across retuning. Direct form I stores past samples instead
// of recomputing delay state from a single output on each frequency change.
export function low(h, hz, type = "PT1", initial = 0) {
  if (type === "BIQUAD") return section(h, hz, Math.SQRT1_2, true, initial);
  const n = type === "PT3" ? 3 : type === "PT2" ? 2 : 1;
  const scale = (tau * h) / Math.sqrt(2 ** (1 / n) - 1);
  const state = new Float64Array(n).fill(initial);
  return (x, f = hz) => {
    const a = f ? (f * scale) / (1 + f * scale) : 1;
    for (let i = 0; i < n; i++) x = state[i] += a * (x - state[i]);
    return x;
  };
}
export function section(h, hz, q, lpf = false, initial = 0) {
  let x1 = initial,
    x2 = initial,
    y1 = initial,
    y2 = initial;
  let last = -1,
    b,
    d,
    e,
    g;
  return (x, frequency = hz) => {
    const f = lpf ? Math.min(frequency, 0.45 / h) : frequency;
    if (!f || f >= 0.5 / h) {
      x2 = x1;
      y2 = y1;
      x1 = y1 = x;
      return x;
    }
    if (f !== last) {
      last = f;
      const w = tau * h * f,
        c = Math.cos(w),
        alpha = Math.sin(w) / (2 * q);
      b = (lpf ? (1 - c) / 2 : 1) / (1 + alpha);
      d = (lpf ? 1 - c : -2 * c) / (1 + alpha);
      e = (-2 * c) / (1 + alpha);
      g = (1 - alpha) / (1 + alpha);
    }
    const y = b * (x + x2) + d * x1 - e * y1 - g * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}
function chain(c, id, h, start) {
  const l = c[id + "_lpf1_dyn_min_hz"],
    m = c[id + "_lpf1_dyn_max_hz"],
    e = c[id + "_lpf1_dyn_expo"] / 10;
  const one = low(h, 0, c[id + "_lpf1_type"], start);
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
  return section(h, 0, q / 100, false, start);
}
// Betaflight rc.c, rcSmoothingSetFilterCutoffs. The virtual link supplies
// its nominal frame rate instead of a hardware arrival-time estimator.
export function autoCutoff(receiverHz, factor) {
  return Math.max(15, 1.5 * receiverHz / (1 + factor / 10));
}
// PID updates per 480 Hz physics tick. pid_process_denom divides the 8 kHz
// gyro clock. Above about 2 kHz the extra delay saved is under 0.3 ms, so the
// virtual loop stops at four updates (1.92 kHz).
export const loopCount = (denom) =>
  clamp(Math.round(8000 / Math.max(1, denom) / 480), 1, 4);
// h is the PID period and step is the physics tick used for stick handling.
function axisFilters(c, h, i, seed, receiverHz, step) {
  const smooth = c.rc_smoothing === "ON";
  const rcHz = autoCutoff(receiverHz, c.rc_smoothing_auto_factor);
  const rc = smooth ? c.rc_smoothing_setpoint_cutoff || rcHz : 0;
  const smoothFactor = c.feedforward_smooth_factor / 100;
  const alpha =
    c.iterm_limit != null
      ? 1 - smoothFactor
      : step / (step + (0.004 * smoothFactor) / Math.max(0.001, 1 - smoothFactor));
  return {
    gyro: chain(c, "gyro", h, seed),
    d: chain(c, "dterm", h, seed),
    lastD: seed,
    dynamic: Array.from({ length: c.dyn_notch_count }, () =>
      tracking(h, c.dyn_notch_q, seed),
    ),
    rpm: Array.from(
      { length: c.dshot_bidir === "ON" ? 4 * c.rpm_filter_harmonics : 0 },
      () => tracking(h, c.rpm_filter_q, seed),
    ),
    yaw: low(h, i === 1 ? c.yaw_lowpass_hz : 0),
    rc: low(step, rc, "PT3"),
    ff: low(
      step,
      smooth && c.rc_smoothing_feedforward_cutoff != null
        ? c.rc_smoothing_feedforward_cutoff || rcHz
        : rc,
      "PT3",
    ),
    relax: low(h, c.iterm_relax_cutoff),
    boost: low(h, 35, "PT2"),
    motion: low(h, 85, "PT2"),
    alpha,
    stick: 0,
    movement: 0,
    speed: 0,
    change: 0,
    goal: 0,
    cursor: 0,
    history: new Float64Array(parseInt(c.feedforward_averaging) || 1),
  };
}
export class Tune {
  constructor(c, step, sensor = [0, 0, 0], receiverHz = 120) {
    this.receiverHz = receiverHz;
    this.loops = loopCount(c.pid_process_denom);
    const h = step;
    this.c = c;
    this.throttleTable = throttleTable(c);
    const maxYaw = rate(c, "yaw", 1);
    this.threshold =
      c.yaw_spin_recovery === "OFF"
        ? Infinity
        : c.yaw_spin_recovery === "ON"
          ? c.yaw_spin_threshold
          : clamp(maxYaw + Math.max(200, maxYaw / 4), 500, 1950);
    this.recovering = false;
    this.crashSince = null;
    this.leveling = false;
    this.until = 0;
    this.h = h;
    this.period = h / this.loops;
    this.filters = names.map((_, i) =>
      axisFilters(c, this.period, i, sensor[i], receiverHz, h));
    this.idleI = 0;
    this.rpmMean = low(h, 6);
    this.offset = low(h, 2);
    this.limitI = 0;
    this.prevError = 0;
    this.telemetry = c.dshot_bidir === "ON";
    this.poleScale = 14 / c.motor_poles;
    this.startIdle =
      c.dyn_idle_start_increase != null
        ? c.dyn_idle_start_increase / 1000
        : c.motor_idle / 10000;
    this.throttleOld = null;
    this.idle = (c.motor_idle ?? c.dshot_idle_value) / 10000;
    this.tpaFaded = false;
    this.hold = 0;
    this.rpm = Array.from({ length: 4 }, () => low(h, c.rpm_filter_lpf_hz));
    this.tones = new Float64Array(4);
    this.gravity = low(h, c.anti_gravity_cutoff_hz, "PT2");
    this.rcHz =
      c.rc_smoothing === "ON"
        ? c.rc_smoothing_throttle_cutoff ||
          autoCutoff(receiverHz, c.rc_smoothing_auto_factor_throttle)
        : 0;
    this.throttleRC = null;
    this.ceiling = c.motor_output_limit / 100;
  }
  prime(p) {
    const { h, c } = this;
    this.throttleRC = low(h, this.rcHz, "PT3", p);
    this.boost = low(
      h,
      c.throttle_boost_cutoff,
      "PT1",
      p,
    );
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
  receiverThrottle(raw) {
    const span = 2000 - this.c.min_check;
    return span > 0 ? clamp(1 - (1000 - 1000 * raw) / span) : 0;
  }
  // Steady trim probes must leave smoothing and transient boost untouched.
  throttle(x, steady = false) {
    const c = this.c,
      limit = c.throttle_limit_percent / 100;
    const raw = throttleCurve(c, x, this.throttleTable);
    if (!steady && !this.throttleRC) this.prime(raw);
    let p = steady ? raw : this.throttleRC(raw);
    if (c.throttle_limit_type === "SCALE") p *= limit;
    if (c.throttle_limit_type === "CLIP") p = Math.min(p, limit);
    if (!steady) p = clamp(p + c.throttle_boost * 0.1 * (p - this.boost(p)));
    const e = c.thrust_linear / 100;
    return c.thr_hover == null
      ? p / (1 + (e - 0.5 * e * e) * (1 - p) ** 2)
      : clamp(p * (1 - e * (1 - p)));
  }
  // The limiter uses sensed electrical speed and an estimated loaded motor speed.
  // Neither setting changes the physical KV or the pole count of the virtual motor.
  limitRPM(s, throttle, raw) {
    const { c, h } = this;
    if (!this.telemetry || c.rpm_limit !== "ON") return throttle;
    const u = s.meter.display * c.motor_kv;
    const estimate = clamp(
      c.rpm_limit_value / Math.max(1, u * (0.944 - 5.44e-6 * u)),
    );
    if (this.initialScale === undefined)
      this.initialScale = this.learned = estimate;
    const rpm = this.rpmMean(
      s.rps.reduce((sum, x) => sum + x, 0) * 15 * this.poleScale,
    );
    const error = rpm - c.rpm_limit_value;
    this.limitI = Math.max(
      0,
      this.limitI + error * c.rpm_limit_i * 0.001 * h,
    );
    const correction =
      this.limitI +
      error * c.rpm_limit_p * 15e-6 +
      ((error - this.prevError) * c.rpm_limit_d * 3e-7) / h;
    const us = 1000 + 1000 * raw;
    if (error > 0 && us < c.max_check) this.learned *= 1 - 4.8 * h;
    else if (correction < -400 * h && us >= c.max_check - 5 && !s.clipped)
      this.learned *= 1 + 3.2 * h;
    this.learned = clamp(this.learned, 0.01, 1);
    this.limited = clamp(
      throttle *
        clamp(this.learned + this.offset(estimate - this.initialScale)) -
        Math.max(0, correction),
    );
    this.prevError = error;
    return this.limited;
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
  // Uses the last completed gyro and mixer sample for all three axes.
  crashCheck(s, target) {
    const c = this.c;
    if (
      !s.powered ||
      c.crash_recovery === "OFF" ||
      ((s.o.assist || s.o.aid === 1) && s.t < 1)
    )
      return;
    if (this.crashSince === null) {
      if (s.mixRange < 1 || !s.mixRange) return;
      for (let axis = 0; axis < 3; axis++) {
        if (
          Math.abs(s.der[axis]) <= c.crash_dthreshold * 1000 * rad ||
          Math.abs(target[axis] - s.sensor[axis]) <= c.crash_gthreshold * rad ||
          Math.abs(target[axis]) >= c.crash_setpoint_threshold * rad
        )
          continue;
        if (c.crash_recovery === "DISARM") {
          s.powered = false;
          s.crashStopped = true;
          return;
        }
        this.crashSince = s.t;
        this.crashAxis = axis;
        break;
      }
      if (this.crashSince === null) return;
    }
    const elapsed = (s.t - this.crashSince) * 1000;
    const i = this.crashAxis;
    if (elapsed < c.crash_delay) {
      if (
        Math.abs(target[i] - s.sensor[i]) < c.crash_gthreshold * rad ||
        Math.abs(target[i]) > c.crash_setpoint_threshold * rad
      )
        this.crashSince = null;
      return;
    }
    const e = s.controlAttitude ?? s.heading;
    const settled =
      s.mixRange < 1 &&
      s.sensor.every((x) => Math.abs(x) < c.crash_recovery_rate * rad);
    if (
      (settled || elapsed > c.crash_time) &&
      Math.max(Math.abs(e.x), Math.abs(e.z)) < c.crash_recovery_angle * rad
    ) {
      this.crashSince = null;
      this.leveling = false;
      return;
    }
    if (!this.leveling && c.crash_recovery === "BEEP") s.recoveryBeep = true;
    this.leveling = true;
    target[0] = -e.x * c.angle_p_gain * 0.1;
    target[2] = -e.z * c.angle_p_gain * 0.1;
    s.ffSpeed.fill(0);
  }
  prepare(s, target, rps, sticks) {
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
    const dp = p - (this.throttleOld ?? p);
    this.anti =
      this.gravity(
        Math.abs(dp / h) * (1 - p) ** 2 * (dp > 0 ? (1 - p) * 0.5 : 1),
      ) * c.anti_gravity_gain;
    this.throttleOld = p;
    this.rps = rps;
    for (let j = 0; j < 4; j++)
      this.tones[j] = this.rpm[j](s.rps[j] * this.poleScale);
    this.peak = s.f.res * Math.sqrt(s.o.stiffness / 100);
    if (this.telemetry && c.dyn_idle_min_rpm) {
      if (p * 100 >= c.airmode_start_throttle_percent) this.raised = true;
      const min = Math.min(...s.rps) * this.poleScale,
        error = (c.dyn_idle_min_rpm * 100) / 60 - min,
        limit = this.raised ? c.dyn_idle_max_increase * 0.001 : this.startIdle;
      this.idleI = clamp(
        this.idleI + Math.max(-0.1, error) * c.dyn_idle_i_gain * 0.01 * h,
        0,
        limit,
      );
      const prior = this.min ?? min;
      this.min = prior + clamp(40 * h) * (min - prior);
      this.idle = clamp(
        error * c.dyn_idle_p_gain * 0.00015 +
          this.idleI +
          ((prior - this.min) * c.dyn_idle_d_gain * 0.0000003) / h,
        0,
        limit,
      );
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
      const ff = this.feedforward(filter, i, target[i] / rad, sticks[i]);
      s.ffSpeed[i] =
        s.o.assist && i !== 1 && !(i === 0 && c.level_race_mode === "ON")
          ? 0
          : ff;
      const goal = filter.rc(target[i]);
      target[i] = d ? clamp(goal, prev - d, prev + d) : goal;
    }
    this.crashCheck(s, target);
  }
  // Sample the unsmoothed command. The history advances once per controller
  // update, even when the PID loop is decimated relative to the simulation.
  feedforward(f, i, goal, stick) {
    const { c, h } = this;
    const movement = 500 * Math.abs(stick - f.stick);
    const legacy = c.iterm_limit != null;
    const threshold = c.feedforward_jitter_factor;
    const jitter = legacy
      ? movement < threshold
        ? 1 - clamp(1 - (movement + f.movement) / (2 * threshold)) ** 2
        : 1
      : clamp(
          (1 + 0.5 * (movement + f.movement)) /
            (1 + c.feedforward_jitter_factor),
        );
    f.stick = stick;
    f.movement = movement;
    const prev = f.speed;
    f.speed += f.alpha * ((goal - f.goal) / h - prev);
    f.change += f.alpha * (f.speed - prev - f.change);
    f.goal = goal;
    let ff = f.speed * jitter;
    if (i !== 1 || legacy)
      ff +=
        (jitter *
          (legacy ? jitter : 1) *
          c.feedforward_boost *
          0.001 *
          f.change) /
        h;
    if (i !== 1) {
      if (c.feedforward_max_rate_limit && goal * ff > 0) {
        const cap =
          Math.max(0, rate(c, names[i], 1) - Math.abs(goal)) *
          c.feedforward_max_rate_limit;
        ff = clamp(ff, -cap, cap);
      }
    } else if (c.feedforward_yaw_hold_gain) {
      const ms = c.feedforward_yaw_hold_time;
      this.hold += (h / (h + ms * 0.001)) * (goal - this.hold);
      ff +=
        (goal - this.hold) *
        c.feedforward_yaw_hold_gain *
        Math.max(1, 150 / (ms + 50));
    }
    if (c.feedforward_transition)
      ff *= clamp((100 * Math.abs(stick)) / c.feedforward_transition);
    f.history[f.cursor] = ff;
    f.cursor = (f.cursor + 1) % f.history.length;
    return f.ff(f.history.reduce((a, b) => a + b, 0) / f.history.length);
  }
  axis(s, i, sample) {
    const { c, period: h, tpa } = this,
      filter = this.filters[i],
      axis = names[i],
      isYaw = i === 1;
    let y = sample;
    for (let j = 0; j < filter.rpm.length; j++) {
      const harmonic = j >> 2;
      const tone = this.tones[j % 4] * (harmonic + 1);
      const a =
        tone < c.rpm_filter_min_hz || tone >= 0.5 / h
          ? 0
          : c.rpm_filter_fade_range_hz
            ? clamp((tone - c.rpm_filter_min_hz) / c.rpm_filter_fade_range_hz)
            : 1;
      y +=
        (c.rpm_filter_weights[harmonic] / 100) *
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
    const goal = s.setpoint[i] / rad,
      p = s.throttle;
    y = s.sensor[i] = filter.gyro(y, p);
    const err =
        this.leveling && isYaw
          ? clamp(goal - y / rad, -c.crash_limit_yaw, c.crash_limit_yaw)
          : goal - y / rad,
      dGyro = filter.d(y, p);
    s.der[i] = (dGyro - filter.lastD) / h;
    filter.lastD = dGyro;
    const der = s.der[i] / rad;
    s.targetHistory[i] = s.setpoint[i];
    const limit = isYaw ? c.pidsum_limit_yaw : c.pidsum_limit;
    const legacy = c.iterm_limit != null;
    const iCap = legacy ? c.iterm_limit : (limit * c.iterm_windup) / 100;
    let iErr = err;
    if (c.iterm_relax !== "OFF" && (!isYaw || c.iterm_relax.includes("Y"))) {
      const slow = filter.relax(goal),
        activity = Math.abs(goal - slow);
      if (!c.iterm_relax.endsWith("_INC") || s.I[i] * err >= 0) {
        const delta = slow - y / rad;
        iErr =
          c.iterm_relax_type === "GYRO"
            ? Math.sign(delta) * Math.max(0, Math.abs(delta) - activity)
            : err *
              clamp(1 - activity / (!legacy && s.o.assist && !isYaw ? 8 : 40));
      }
    }
    // The assisted mixer reports which yaw direction ran out of room.
    // Freeze growth there but always allow the integral to unwind.
    if (isYaw && s.o.assist && s.o.antiWindup && s.yawLimited * iErr > 0 &&
        s.I[i] * iErr >= 0) iErr = 0;
    const active = c.pid_at_min_throttle === "ON" || p > 0.001;
    const anti = isYaw ? 0 : this.anti;
    const ki = 0.244381 * c["i_" + axis] * (isYaw ? 2.5 : 1);
    const room =
      s.o.antiWindup && legacy && c.iterm_windup < 100
        ? clamp((1 - (s.mixRange || 0)) / (1 - c.iterm_windup / 100))
        : 1;
    const cap = s.o.antiWindup ? iCap : Infinity;
    s.I[i] = active
      ? clamp(s.I[i] + (ki + 0.34 * anti) * iErr * h * room, -cap, cap)
      : 0;
    const direct = c["d_" + axis],
      lo = legacy ? c["d_min_" + axis] : direct,
      hi = legacy ? direct : c["d_max_" + axis];
    const motion = Math.abs(filter.motion(der)) * c.d_max_gain;
    const demand =
      Math.abs(s.ffSpeed[i]) *
      c.d_max_advance *
      (legacy ? c.d_max_gain / 100 : 1);
    const boost = clamp(
      filter.boost((Math.max(motion, demand) * 0.00008) / 35),
    );
    const d = lo && hi > lo ? lo + (hi - lo) * boost : direct;
    const terms = s.terms;
    const pBoost =
      1 +
      (anti * c.anti_gravity_p_gain * 0.000034) /
        Math.max(1, Math.abs(goal) / 50);
    terms[0][i] =
      (proportional(c["p_" + axis], filter.yaw(err)) *
        (c.tpa_mode === "PD" ? tpa : 1) *
        pBoost) /
      1000;
    if (this.leveling) s.I[i] = 0;
    terms[1][i] = s.I[i] / 1000;
    terms[2][i] = (-0.000529 * d * der * tpa) / 1000;
    terms[3][i] = (0.013754 * 0.01 * c["f_" + axis] * s.ffSpeed[i]) / 1000;
    if (this.recovering) {
      terms[1][i] = s.I[i] = 0;
      if (!isYaw) for (const v of terms) v[i] = 0;
    }
    if (!active) for (const v of terms) v[i] = 0;
    const sum = terms.reduce((a, v) => a + v[i], 0);
    return clamp(sum, -limit / 1000, limit / 1000);
  }
}
