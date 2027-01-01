// INAV 9.0.1 common/lulu.c, flight/{rate_dynamics,adaptive_filter,
// dynamic_lpf,rpm_filter}.c and fc/rc_smoothing.c. See FIRMWARE.md.
import { low, section } from "../tuning/controller.js";
import { clamp } from "../tuning/profile.js";
const rad = Math.PI / 180;

// Parallel peak and pit removal with opposite polarity. Causal delay N samples.
export function lulu(window) {
  const n = clamp(Math.trunc(window), 1, 15),
    len = 2 * n + 1;
  let index = 0;
  const a = new Float64Array(len),
    b = new Float64Array(len);
  function sweep(buffer, offset, size, peak) {
    let last = buffer[offset];
    for (let j = 1; j <= size; j++) {
      const i = (offset + j) % len,
        next = buffer[(i + size) % len],
        value = buffer[i];
      buffer[i] = peak
        ? Math.min(value, Math.max(last, next))
        : Math.max(value, Math.min(last, next));
      last = value;
    }
  }
  return (x) => {
    a[index] = x;
    b[index] = -x;
    for (let width = 1; width <= n; width++) {
      const offset = (index + len - 2 * width) % len;
      sweep(a, offset, width, true);
      sweep(b, offset, width, true);
      sweep(a, offset, width, false);
      sweep(b, offset, width, false);
    }
    const i = (index + len - n) % len;
    index = (index + 1) % len;
    return (a[i] - b[i]) / 2;
  };
}
export function stickDynamics(c, h) {
  // Model a uniform 120 Hz virtual receiver for the automatic cutoff.
  const freq = c.rc_filter_auto
    ? 60 - Math.trunc((48 * (c.rc_filter_smoothing_factor - 1)) / 99)
    : c.rc_filter_lpf_hz;
  const rc = low(h, Math.max(15, freq), "PT3");
  const gain = (x) => x / (62.5 * h * (100 - x) + x);
  const p = c.rate_dynamics_center_sensitivity / 100,
    q = c.rate_dynamics_end_sensitivity / 100;
  const i = gain(c.rate_dynamics_center_correction),
    j = gain(c.rate_dynamics_end_correction);
  const d = gain(c.rate_dynamics_center_weight),
    e = gain(c.rate_dynamics_end_weight);
  let acc = 0,
    last = 0;
  return (x, throttle = false) => {
    if (throttle) return rc(x);
    const f = Math.abs(x);
    const y = x * (p + (q - p) * f);
    acc += (x - y - acc) * (i + (j - i) * f);
    last = y + acc + (last - y - acc) * (d + (e - d) * f);
    return rc(last);
  };
}
export class InavFilters {
  constructor(c, h) {
    this.c = c;
    this.h = h;
    this.clock = 0;
    this.integral = 0;
    this.cutoff = c.gyro_main_lpf_hz;
    this.banks = Array.from({ length: 3 }, () => ({
      aa: low(h, c.gyro_anti_aliasing_lpf_hz),
      lulu: c.gyro_lulu_enabled ? lulu(c.gyro_lulu_sample_count) : null,
      bank: Array.from(
        { length: c.rpm_gyro_filter_enabled ? 4 * c.rpm_gyro_harmonics : 0 },
        () => section(h, 0, c.rpm_gyro_q / 100),
      ),
      resonanceNotch: c.dynamic_gyro_notch_enabled
        ? section(h, 0, c.dynamic_gyro_notch_q / 100)
        : null,
      main: low(h, 0),
      hp: low(h, c.gyro_adaptive_filter_hpf_hz),
      sd: low(0.01, c.gyro_adaptive_filter_std_lpf_hz),
      samples: new Float64Array(64),
    }));
  }
  apply(s, i, input) {
    const { c, banks, h } = this,
      b = banks[i];
    let y = b.aa(input);
    for (let j = 0; j < b.bank.length; j++) {
      const hz = ((s.rps[j % 4] * 14) / c.motor_poles) * (1 + (j >> 2));
      y = b.bank[j](y, clamp(hz, c.rpm_gyro_min_hz, 0.48 / h));
    }
    // Use the virtual airframe resonance as the tracked peak.
    if (b.resonanceNotch) {
      const peak = s.f.res * Math.sqrt(s.o.stiffness / 100);
      y = b.resonanceNotch(y, peak >= c.dynamic_gyro_notch_min_hz ? peak : 0);
    }
    if (b.lulu) y = b.lulu(y);
    const p = s.throttle;
    if (c.gyro_filter_mode === 2)
      this.cutoff =
        c.gyro_dyn_lpf_min_hz +
        (c.gyro_dyn_lpf_max_hz - c.gyro_dyn_lpf_min_hz) *
          p *
          (1 + ((1 - p) * c.gyro_dyn_lpf_curve_expo) / 10);
    if (c.gyro_filter_mode) y = b.main(y, this.cutoff);
    if (c.gyro_filter_mode === 3) {
      b.samples[(b.cursor = ((b.cursor ?? 0) + 1) % 64)] = (y - b.hp(y)) / rad;
      if (i === 2 && (this.clock += h) >= 0.01) {
        this.clock -= 0.01;
        if (p > 0.2) this.adjust(s);
      }
    }
    return y;
  }
  adjust(s) {
    const { c } = this;
    for (let i = 0; i < 3; i++) {
      const b = this.banks[i];
      let sum = 0,
        sq = 0;
      for (const v of b.samples) {
        sum += v;
        sq += v * v;
      }
      const std = Math.sqrt(Math.max(0, (sq - (sum * sum) / 64) / 63));
      const activity = clamp(Math.abs(s.setpoint[i]) / s.alt.axes[i].rate);
      // This tag hard codes the target despite a similarly named YAML row.
      this.integral += (b.sd(std) - 3.5) * (1 - activity) * 0.01;
    }
    const change =
      this.integral > c.gyro_adaptive_filter_integrator_threshold_high
        ? -1
        : this.integral < c.gyro_adaptive_filter_integrator_threshold_low
          ? 1
          : 0;
    if (change) {
      this.cutoff = clamp(
        this.cutoff + change,
        c.gyro_adaptive_filter_min_hz,
        Math.max(c.gyro_adaptive_filter_min_hz, c.gyro_adaptive_filter_max_hz),
      );
      this.integral = 0;
    }
  }
}
