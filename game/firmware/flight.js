import { Euler } from "three";
import { low } from "../tuning/controller.js";
import { clamp, slots, selected } from "../tuning/profile.js";
import { resolve, familyOf, video, registry } from "./registry.js";
import { randomSource, voltage } from "./sensors.js";
import { filters } from "./filters.js";
const rad = Math.PI / 180;
export function controlsChanged(a, b) {
  const f = familyOf(b),
    x = a.extensions?.[f] ?? {},
    y = b.extensions?.[f] ?? {};
  return Object.keys({ ...x, ...y }).some(
    (k) =>
      x[k] !== y[k] &&
      !/^(overlay$|gps_update_rate_hz$|gps_use_3d_speed$|pwm$|strip$|ledstrip_|blackbox_|LOG_|stats|osd|OSD|rssi|report_cell_voltage|tz_offset|.*name$)/.test(
        k,
      ),
  );
}
export function updateDisplay(s, next) {
  if (!s.ext || !next.ext) {
    s.ext = next.ext;
    return;
  }
  // Preserve integrators and sensor delays when only the HUD or log changes.
  s.ext.c = next.ext.c;
  s.ext.raw = next.ext.raw;
}

export function autoProfile(o, cells) {
  const count = o.extensions?.bf?.auto_profile_cell_count;
  if (!o.bf || !count || count === cells || !o.banks) return;
  const v = o.bf.v,
    b = slots(o.banks, v);
  const assignments = b.cellProfiles;
  assignments[b.PID] = count;
  let index = -1;
  for (let j = 1; j < assignments.length; j++) {
    const i = (b.PID + j) % assignments.length;
    if (assignments[i] === cells) {
      index = i;
      break;
    }
    if (index < 0 && assignments[i] === 0) index = i;
  }
  if (index < 0) return;
  b.PID = index;
  o.extensions.bf.auto_profile_cell_count = assignments[index];
  o.extensions.bf.profile_name = b.names.PID[index].replace(/[^\w .+-]/g, "");
  o.banks = { [v]: b };
  o.bf = selected(o.banks, v);
}
function limiter(c, h, key) {
  const continuous = c["limit_cont_" + key] / 10,
    burst = c["limit_burst_" + key] / 10;
  if (!continuous) return null;
  const span = Math.max(0, burst - continuous),
    max = span * c["limit_burst_" + key + "_time"] * 0.1,
    fade = span * c["limit_burst_" + key + "_falldown_time"] * 0.1;
  const filter = low(h, c.limit_attn_filter_cutoff);
  let reserve = max,
    integral = 0;
  return (ex) => {
    const v = key === "current" ? 1 : Math.max(0.1, ex.volts);
    const measured = ex.current * v;
    reserve = clamp(reserve + (continuous - measured) * h, 0, max);
    const limit =
      continuous + (reserve ? span * (fade ? clamp(reserve / fade) : 1) : 0);
    const over = (measured - limit) / v;
    integral = clamp(integral + over * c.limit_pi_i * h * 0.02);
    return filter(Math.max(0, over) * c.limit_pi_p * 0.0001 + integral);
  };
}
export function extensions(o, h) {
  const f = familyOf(o),
    raw = o.extensions?.[f];
  return f && raw && Object.keys(raw).length
    ? new VirtualSystems(f, raw, o, h)
    : null;
}
export class VirtualSystems {
  constructor(f, raw, o, h) {
    this.f = f;
    this.raw = raw;
    this.c = resolve(f, raw);
    this.h = h;
    const c = this.c,
      has = (re) => Object.keys(raw).some((k) => re.test(k));
    // Gyro filters run at the fast sample rate, slower shaping once per tick.
    this.filters = filters(f, c, h, f === "bf" ? h : h / 4);
    this.noise = randomSource((o.seed ?? 6215) ^ 989);
    this.navNoise = randomSource((o.seed ?? 6215) ^ 1789);
    this.nav = { nextBaro: 0, next: 0, history: [], gps: [], alt: 0, sats: 0 };
    this.integral = [0, 0, 0];
    this.zero = [0, 0, 0];
    this.rx = {};
    this.sign = 1;
    this.spool = 0;
    this.limit = 1;
    this.current = 0;
    this.overflow = 0;
    this.launch = !!c.launch;
    this.airmode = false;
    this.rssi = 100;
    this.lastThrottle = 0;
    this.ag = 1;
    this.gain = 1;
    this.wind = 0;
    this.distance = 0;
    this.raised = false;
    this.held = {};
    this.esc = new Float64Array(4);
    this.radio = video(c, f, true);
    this.standby = video(c, f, false, true);
    if (f === "bf") {
      this.order =
        registry.bf.motor_output_reordering[1][c.motor_output_reordering];
      if (has(/^gyro_calib/)) {
        // Stationary preflight window, independent of the live gyro RNG.
        const n = Math.round((c.gyro_calib_duration * 0.01) / h),
          samples = randomSource((o.seed ?? 6215) ^ 993);
        let sum = 0,
          sq = 0;
        for (let i = 0; i < n; i++) {
          const x = samples() * o.noise * 0.0005;
          sum += x;
          sq += x * x;
        }
        this.calibrationRejected =
          !!c.gyro_calib_noise_limit &&
          (Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)) * 16.4) / rad >
            c.gyro_calib_noise_limit;
        if (!this.calibrationRejected) this.zero[2] = -o.bias * rad - sum / n;
      }
    }
    if (f === "inav") {
      this.airEnabled = has(/^airmode/);
      this.agFilter = low(h, c.antigravity_cutoff_lpf_hz);
      this.currentLimit = limiter(c, h, "current");
      this.powerLimit = limiter(c, h, "power");
    }
    if (f === "ap") {
      this.remap = has(/^RCMAP/);
      this.mixing = has(/^ATC_THR_MIX/);
      this.yawGain = has(/^ATC_(SLEW_YAW|ANG_YAW_P)/);
      this.yawError = 0;
    }
    if (has(/^(ahrs_|imu_)/)) this.estimate = new Euler(0, 0, 0, "YXZ");
  }
  setupMeter(s) {
    const { c, f } = this,
      m = s.meter;
    this.volts = voltage(this, s);
    m.display ??= this.volts;
    if (
      f === "inav" &&
      (c.bat_cells || this.raw.vbat_cell_detect_voltage !== undefined)
    )
      m.cells =
        c.bat_cells ||
        clamp(
          Math.floor((voltage(this, s) * 100) / c.vbat_cell_detect_voltage) + 1,
          1,
          12,
        );
    if (f === "bf") {
      const v = m.display * 100;
      m.absent = !(
        (v >= c.vbat_detect_cell_voltage &&
          v <= s.o.bf.vbat_max_cell_voltage) ||
        v > 2 * c.vbat_detect_cell_voltage
      );
      if (c.battery_continue) m.used = c.prior || c.stats_mah_used;
    }
  }
  receive(s, input) {
    const { c, f, rx } = this;
    if (f === "ap") {
      if (!this.remap) return input;
      const t =
        input.throttle === undefined ? input.lift || 0 : input.throttle * 2 - 1;
      const channel = (n) =>
        n === 1
          ? input.roll || 0
          : n === 2
            ? input.pitch || 0
            : n === 3
              ? t
              : n === 4
                ? input.yaw || 0
                : 0;
      rx.roll = channel(c.RCMAP_ROLL);
      rx.pitch = channel(c.RCMAP_PITCH);
      rx.yaw = channel(c.RCMAP_YAW);
      rx.lift = channel(c.RCMAP_THROTTLE);
      rx.throttle =
        input.throttle === undefined && c.RCMAP_THROTTLE === 3
          ? undefined
          : (1 + rx.lift) * 0.5;
      return rx;
    }
    this.rejected = false;
    for (const k of ["pitch", "roll", "yaw", "throttle"]) {
      const pulse =
        k === "throttle"
          ? 1000 + 1000 * (input.throttle ??
            (s.trim+(input.lift??0)*((input.lift??0)>0?1-s.trim:s.trim)))
          : 1500 + 500 * (input[k] || 0);
      if (pulse < c.rx_min_usec || pulse > c.rx_max_usec) {
        this.rejected = true;
        return this.held;
      }
    }
    // Keep an independent last-good sample when the touch input mutates.
    this.held.pitch=input.pitch;this.held.roll=input.roll;this.held.yaw=input.yaw;
    this.held.throttle=input.throttle;this.held.lift=input.lift;
    return input;
  }
  shape(s, target, e, pitch, roll) {
    const { c, f, h } = this,
      manual = !s.o.assist;
    if (f === "ap") {
      if (c.ACRO_TRAINER && manual && s.o.aid !== 1) {
        const limited = c.ACRO_TRAINER === 2;
        const mix = limited
          ? 1
          : clamp(1 - Math.hypot(pitch, roll)) * clamp(s.up.y);
        for (const i of [0, 2]) {
          const angle = i ? e.z : e.x,
            max = s.alt.axes[i].max || Math.PI / 4;
          target[i] -=
            mix *
            clamp(angle, -Math.PI / 4, Math.PI / 4) *
            (i ? c.ACRO_BAL_ROLL : c.ACRO_BAL_PITCH);
          if (limited) target[i] -= (angle - clamp(angle, -max, max)) * 6;
        }
      }
      if (c.ATC_PIRO_COMP) {
        const a = s.sensor[1] * h,
          r = s.I[2],
          p = s.I[0];
        s.I[2] = r * Math.cos(a) + p * Math.sin(a);
        s.I[0] = p * Math.cos(a) - r * Math.sin(a);
      }
      if (!manual && this.yawGain) {
        const max = (c.ATC_SLEW_YAW * rad) / 100;
        this.yawError = clamp(
          this.yawError + (target[1] - s.sensor[1]) * h,
          -0.5,
          0.5,
        );
        target[1] += clamp(c.ATC_ANG_YAW_P * this.yawError, -max, max);
      }
      this.gain =
        1 +
        c.ATC_THR_G_BOOST *
          clamp(Math.abs(s.throttle - this.lastThrottle) * 10);
      this.lastThrottle = s.throttle;
    } else if (f === "bf") {
      if (c.launch && manual) {
        if (this.rawThrottle > c.launch_trigger_throttle_percent * 0.01) {
          if (this.launch) this.launchTime = s.t;
          this.launch = false;
        } else if (c.launch_trigger_allow_reset && this.rawThrottle < 0.02)
          this.launch = true;
        if (this.launch) {
          const upper = c.launch_angle_limit
            ? clamp((c.launch_angle_limit - e.x / rad) / 10)
            : 1;
          target[0] = clamp(-pitch * 100 * rad, -100 * rad, 100 * rad * upper);
          if (c.launch_control_mode !== 2) target[1] = 0;
          if (c.launch_control_mode === 1) target[2] = 0;
        }
      }
    } else
      this.ag =
        1 +
        Math.abs(s.throttle - this.agFilter(s.throttle)) *
          c.antigravity_accelerator *
          (c.antigravity_gain - 1);
  }
  beforeMix(s, cmd, deflection) {
    const { f, c, h } = this;
    if (f === "ap") {
      if (
        c.MOT_HOVER_LEARN &&
        s.autoThrust &&
        Math.abs(s.v.y) < 0.6 &&
        s.up.y > 0.95
      ) {
        const a = s.alt.c;
        a.MOT_THST_HOVER = clamp(
          a.MOT_THST_HOVER + ((s.throttle - a.MOT_THST_HOVER) * h) / (10 + h),
          0.125,
          0.6875,
        );
      }
      if (
        !s.o.assist &&
        !(c.ACRO_OPTIONS & 1) &&
        s.throttle <= 0.001 &&
        this.raw.ACRO_OPTIONS !== undefined
      )
        cmd.fill(0);
      if (c.MOT_BAT_CURR_MAX) {
        this.limit = clamp(
          this.limit +
            (h / (h + c.MOT_BAT_CURR_TC)) *
              (1 - this.current / c.MOT_BAT_CURR_MAX),
          0.2,
          1,
        );
        const hover = s.alt.c.MOT_THST_HOVER;
        s.throttle = Math.min(s.throttle, hover + (1 - hover) * this.limit);
      }
      if (c.MOT_BAT_VOLT_MAX > c.MOT_BAT_VOLT_MIN && c.MOT_BAT_VOLT_MAX > 0) {
        const scale =
          c.MOT_BAT_VOLT_MAX /
          clamp(
            this.volts,
            Math.max(0.6 * c.MOT_BAT_VOLT_MAX, c.MOT_BAT_VOLT_MIN),
            c.MOT_BAT_VOLT_MAX,
          );
        s.throttle = clamp(s.throttle * (s.autoThrust ? scale : scale * scale));
      }
    } else if (f === "inav") {
      if (this.airEnabled) {
        if (c.airmode_type === 1)
          this.airmode ||=
            1000 + s.throttle * 1000 >= c.airmode_throttle_threshold;
        else if (c.airmode_type === 0) this.airmode = deflection < 0.1;
        else this.airmode ||= deflection < 0.1;
      }
      if (s.o.assist || s.o.aid === 1)
        s.throttle = clamp(
          s.throttle *
            (1 +
              c.throttle_tilt_comp_str *
                0.01 *
                (1 / Math.max(0.5, s.up.y) - 1)),
        );
      s.throttle = clamp(
        s.throttle -
          Math.max(
            this.currentLimit?.(this) || 0,
            this.powerLimit?.(this) || 0,
          ),
      );
    } else {
      if (this.launch && !s.o.assist) {
        s.throttle = 0;
        for (let i = 0; i < 3; i++)
          cmd[i] =
            c.launch_control_mode === 1 && i !== 0
              ? 0
              : (cmd[i] * c.launch_control_gain) / 40;
      }
      if (s.o.assist && s.up.y > 0)
        s.throttle = clamp(
          s.throttle +
            c.thr_corr_value *
              0.001 *
              Math.sin(
                (Math.PI / 2) *
                  clamp(
                    (Math.acos(clamp(s.up.y)) * 10) / (rad * c.thr_corr_angle),
                  ),
              ),
        );
      if (this.overflow > s.t) cmd.fill(0);
    }
    if (c.reversible && !s.o.assist) {
      const x = 2 * this.rawThrottle - 1,
        zone = c["3d_deadband_throttle"] * 0.002;
      this.sign = c["3d_switched_mode"] ? (c.reverse ? -1 : 1) : x < 0 ? -1 : 1;
      s.throttle = c["3d_switched_mode"]
        ? this.rawThrottle
        : clamp((Math.abs(x) - zone) / (1 - zone));
      if (this.sign < 0) {
        cmd[0] *= -1;
        cmd[2] *= -1;
      }
    }
    this.raised ||= s.throttle > 0.1;
    this.deflection = deflection;
  }
  afterMix(s) {
    const { c, f, h } = this,
      y = s.outputs;
    if (f === "ap" && c.spool) {
      const up = s.throttle > 0.001;
      this.spool = clamp(
        this.spool +
          ((up ? 1 : -1) * h) /
            (up ? c.MOT_SPOOL_TIME : c.MOT_SPOOL_TIM_DN || c.MOT_SPOOL_TIME),
      );
      for (let i = 0; i < 4; i++)
        y[i] = c.MOT_SPIN_ARM + (y[i] - c.MOT_SPIN_ARM) * this.spool;
    }
    if (
      f === "inav" &&
      c.motorStop &&
      c.motorstop_on_low &&
      this.rawThrottle < 0.05 &&
      !s.autoThrust &&
      !this.airmode
    )
      y.fill(0);
    if (c.reversible && !s.o.assist) {
      const start = c[this.sign > 0 ? "3d_deadband_high" : "3d_deadband_low"],
        end =
          this.sign > 0
            ? (c["3d_limit_high"] ?? 2000)
            : (c["3d_limit_low"] ?? 1000);
      for (let i = 0; i < 4; i++) {
        const pulse = s.throttle
          ? start + (end - start) * y[i]
          : c["3d_neutral"];
        this.esc[i] = pulse;
        // Model the independent ESC endpoints, including neutral miscalibration.
        y[i] = clamp(Math.max((pulse - 1514) / 486, (1406 - pulse) / 406));
      }
    }
    if (this.order && this.order !== "0123") {
      this.esc.set(y);
      for (let i = 0; i < 4; i++) y[+this.order[i]] = this.esc[i];
    }
  }
  landing(impact, s) {
    return (
      this.c.landing_disarm_threshold > 0 &&
      this.raised &&
      s.throttle < 0.05 &&
      this.deflection < 0.05 &&
      impact / (9.80665 * 0.02 ** 2) > this.c.landing_disarm_threshold * 10
    );
  }
}
export function canStart(s) {
  const angle = s.ext?.c.small_angle;
  if (angle == null || angle === 180) return true;
  // Ready can precede the first solver tick. Use the same board alignment
  // and accelerometer trim as the attitude controller.
  s.heading.setFromQuaternion(s.q, "YXZ");
  const e = s.meter.attitude(s);
  return Math.cos(e.x) * Math.cos(e.z) >= Math.cos(angle * rad) - 1e-12;
}
