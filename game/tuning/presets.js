// Game-only controller schedules. See PRESETS.md and checks/preset-study.mjs.
import { airframe } from "../airframe.js";
import { hardware } from "../garage/parts.js";
import { alternate, specs, starter } from "../garage/firmware.js";
import { initial } from "../settings.js";
import { familyOf, group } from "../firmware/registry.js";
import {
  basicKeys,
  clamp,
  current,
  profile,
  slots,
  update,
  versions,
  writeBank,
} from "./profile.js";

// Rows follow frame indices. Each starts with P, D, feedforward, I.
// BF uses slider percentages, INAV adds yaw P/CD, Copter uses milli-P,
// 1e-4 D, milli-FF, milli-I, milli-yaw-P and yaw error cutoff in Hz.
// TrueQuad's last column is gyro cutoff in Hz.
const schedule = {
  bf: {
    shop: [
      [100, 130, 50, 100],
      [70, 130, 135, 100],
      [100, 195, 170, 80],
      [70, 85, 30, 100],
      [70, 85, 30, 80],
      [70, 85, 30, 100],
      [120, 195, 170, 60],
    ],
    loaner: [
      [120, 165, 170, 120],
      [100, 165, 135, 120],
      [145, 195, 170, 60],
      [100, 130, 70, 120],
      [100, 105, 70, 100],
      [100, 130, 135, 120],
      [145, 195, 170, 60],
    ],
  },
  inav: {
    shop: [
      [38, 50, 85, 12, 50, 60],
      [24, 50, 120, 12, 50, 60],
      [40, 50, 120, 12, 95, 60],
      [18, 30, 60, 12, 35, 35],
      // Quill: leave phase margin during sustained yaw and reversals.
      [30, 40, 60, 12, 25, 35],
      // Avoid roll/pitch oscillation during a rapid descent recovery.
      [30, 34, 60, 12, 35, 60],
      [48, 50, 120, 12, 150, 0],
    ],
    loaner: [
      [38, 50, 85, 12, 125, 35],
      [24, 38, 120, 12, 95, 35],
      [48, 50, 120, 12, 150, 60],
      [24, 30, 60, 20, 35, 60],
      [24, 38, 85, 12, 35, 60],
      [38, 50, 85, 12, 95, 0],
      [62, 50, 120, 12, 150, 35],
    ],
  },
  ap: {
    shop: [
      [55, 24, 0, 45, 190, 5],
      [90, 40, 0, 100, 260, 5],
      [110, 40, 0, 45, 320, 5],
      [70, 18, 0, 220, 190, 5],
      [55, 12, 0, 45, 135, 5],
      [35, 12, 0, 220, 155, 5],
      [135, 40, 0, 45, 390, 5],
    ],
    loaner: [
      [170, 40, 0, 175, 430, 20],
      [135, 40, 0, 100, 430, 20],
      [200, 40, 0, 45, 430, 20],
      [135, 40, 0, 220, 430, 20],
      [110, 40, 0, 45, 350, 20],
      [110, 40, 0, 135, 430, 20],
      [200, 40, 0, 45, 430, 20],
    ],
  },
  basic: {
    loaner: [
      [85, 160, 35, 160, 180],
      [85, 160, 35, 160, 180],
      [80, 160, 35, 160, 180],
      [95, 160, 35, 160, 180],
      [85, 160, 35, 100, 180],
      [95, 160, 35, 160, 180],
      [80, 160, 35, 160, 180],
    ],
    shop: [
      [80, 160, 35, 160, 180],
      [65, 160, 35, 50, 180],
      [65, 160, 35, 50, 180],
      [80, 160, 35, 160, 180],
      [80, 160, 35, 70, 180],
      [95, 160, 35, 160, 180],
      [65, 160, 35, 50, 180],
    ],
  },
};
export const controller = (o) => familyOf(o) || "basic";
const five = (x) => clamp(Math.round(x / 5) * 5, 5, 200);
const baseline = new Map();
function response(o, hw) {
  const a = airframe(o, hw);
  // Around hover dT/du is proportional to maxSpin * d² * sqrt(ct * mass).
  // Use ratios only. The common air-density and gravity terms cancel.
  const lift = a.maxSpin * a.d ** 2 * Math.sqrt(a.ct * a.mass);
  const lever = (a.d * a.cp) / a.ct;
  return {
    a,
    roll: (lift * a.arm * (a.f.aspect ?? 1)) / a.J[2],
    pitch: (lift * a.armZ) / a.J[0],
    yaw: (lift * lever) / a.J[1],
    lag: a.tau * 1000 * (0.5 + o.brake / 200),
    delay: o.processing + o.latency + o.esc,
  };
}
export function quadPreset(options, f = controller(options)) {
  const o = { ...initial, ...options },
    frame = o.frame ?? 0;
  o.frame = frame;
  const hw = o.parts ? hardware(o.parts,o.construction) : null;
  const type = hw ? "shop" : "loaner",
    id = type + frame;
  if (!baseline.has(id)) {
    const base = hw ? hardware({ frame: "frame-" + frame }) : null;
    baseline.set(id, response({ ...initial, frame, ...base?.settings }, base));
  }
  const ref = baseline.get(id),
    r = response(o, hw);
  const [p, d, ff, i, y, j] = schedule[f][type][frame];
  // Bounded gain scheduling, fitted around the reference builds. Keep
  // extra margin for phase lag and slower spin-down on modified quads.
  const lag = clamp(r.lag / ref.lag, 0.5, 2);
  const delay = clamp((9 + ref.delay) / (9 + r.delay), 0.45, 1.25);
  const authority = (k) =>
    clamp(((ref[k] / r[k]) ** 0.7 * delay) / Math.sqrt(lag), 0.42, 1.55);
  // Reduce loop gain further where the mixed motor commands can
  // produce unusually large rotations per tick on a light build.
  const margin = clamp(Math.sqrt((1.15 * ref.roll) / r.roll), 0.5, 1);
  const roll = authority("roll"),
    pitch = authority("pitch"),
    yaw = authority("yaw");
  const damping = Math.sqrt(lag);
  const capacity = Math.round((r.a.f.capacity * o.capacity) / 100);
  if (f === "bf") {
    const c = profile({
      v: current,
      motor_kv: r.a.kv,
      bat_capacity: capacity,
      simplified_pi_gain: p,
      simplified_d_gain: five(d * damping),
      simplified_i_gain: i,
      simplified_feedforward_gain: ff,
      simplified_pitch_pi_gain: five((100 * pitch) / roll),
      simplified_pitch_d_gain: five((100 * pitch) / roll),
    });
    // Derive direct gains through the same path as a slider gesture.
    return profile(update(c, "simplified_master_multiplier", five(100 * roll)));
  }
  if (f === "basic") {
    // TrueQuad commands torque with a nominal inertia pre-factor.
    const scale = clamp(
      (delay / Math.sqrt(lag)) *
        Math.sqrt(
          (r.a.J[0] / r.a.controlJ[0] + r.a.J[2] / r.a.controlJ[2]) / 2,
        ),
      0.5,
      1.4,
    );
    return {
      ...Object.fromEntries(basicKeys.map((k) => [k, initial[k]])),
      P: clamp(Math.round(p * scale), 50, 150),
      I: Math.min(160, Math.round(i * scale)),
      D: Math.min(160, Math.round(d * scale * damping)),
      feed: Math.round(
        ff *
          clamp(scale, 0.5, 1) *
          clamp((yaw - 0.65) / 0.35) *
          ([3, 4].includes(frame) && hw ? 0.55 : 1),
      ),
      filter: y,
    };
  }
  const values = {};
  if (f === "inav") {
    for (const [axis, scale] of [
      ["roll", roll],
      ["pitch", pitch],
    ]) {
      values["mc_p_" + axis] = p * scale;
      values["mc_d_" + axis] = d * scale * damping;
      values["mc_i_" + axis] = i * scale;
      values["mc_cd_" + axis] = ff * scale;
    }
    values.mc_p_yaw = y * yaw * margin;
    values.mc_cd_yaw = j * yaw * margin;
    values.battery_capacity = capacity;
  } else {
    for (const [axis, scale] of [
      ["RLL", roll * margin],
      ["PIT", pitch * margin],
    ]) {
      const key = "ATC_RAT_" + axis + "_";
      values[key + "P"] = 0.001 * p * scale;
      values[key + "I"] = 0.001 * i * scale;
      values[key + "D"] = 0.0001 * d * scale * damping;
      values[key + "FF"] = 0.001 * ff * scale;
    }
    // Yaw loses phase margin first on the high-KV, low-inertia builds.
    // Derate the step-fit candidates after the longer release trials.
    values.ATC_RAT_YAW_P = 0.001 * y * Math.min(yaw, 1.15) * margin;
    values.ATC_RAT_YAW_FLTE = margin < 0.81 ? 2.5 : j;
    // Reserve low-stick mixer headroom on light/high-KV builds. A
    // linear pilot curve avoids applying hover expo to trim a second time.
    values.MOT_SPIN_MIN = 0.05;
    values.ACRO_THR_MID = 0.5;
    values.BATT_CAPACITY = capacity;
  }
  return alternate(f, values).values;
}

// Presets own the rate loop, filters and stick curves. Keep calibration,
// radio endpoints, display settings, battery warnings and unrelated systems.
export function tuneKey(f, k) {
  if (f === "basic") return basicKeys.includes(k);
  if (
    [
      "motor_kv",
      "bat_capacity",
      "battery_capacity",
      "BATT_CAPACITY",
      "battery_capacity_unit",
    ].includes(k)
  )
    return true;
  if (f === "bf") {
    const scope = versions[current][k]?.[4];
    return (
      scope === "PID" ||
      scope === "Rates" ||
      /^(gyro_(lpf|notch)|dyn_notch_|rpm_filter_|simplified_|rc_smoothing|pid_process_denom$|deadband$|yaw_deadband$|motor_idle$|rpm_limit|mixer_type$)/.test(
        k,
      )
    );
  }
  const section = specs[f]?.[k]?.group;
  return (
    section &&
    !["Battery", "Radio calibration", "Alignment"].includes(section) &&
    ![
      "motor_poles",
      "motor_direction_inverted",
      "min_check",
      "fpv_mix_degrees",
    ].includes(k)
  );
}
export const tuningExtension = (k) =>
  group(k) === "Filters" ||
  /^(ATC_|ACRO_|antigravity_|acc_notch_|throttle_tilt_comp_str|auto_profile_cell_count$)/.test(
    k,
  );
const stock = {
  basic: initial,
  bf: profile({ v: current }),
  inav: starter("inav").values,
  ap: starter("ap").values,
};
const same = (a, b) =>
  a === b || (Array.isArray(a) && JSON.stringify(a) === JSON.stringify(b));
export function automatic(o = {}) {
  const f = controller(o);
  if (!Object.hasOwn(stock, f)) return false;
  if (o.presetMode === "custom") return false;
  if (o.presetMode === f) return true;
  if (
    f === "bf" &&
    Array.isArray(o.banks?.[current]?.cellProfiles) &&
    o.banks[current].cellProfiles.some(Boolean)
  )
    return false;
  // Older saves contain no flag. Migrate untouched starters only.
  const values = o.bf ?? o.altTune?.values ?? o;
  return (
    !Object.keys(o.extensions?.[f] ?? {}).some(tuningExtension) &&
    Object.entries(stock[f]).every(
      ([k, v]) =>
        !tuneKey(f, k) || values[k] === undefined || same(values[k], v),
    )
  );
}
export function tuneLabel(o) {
  return automatic(o) ? "Quad preset" : "Custom tune";
}

// This is a pure edit of the current draft. Other banks, names, cosmetic
// settings, pilot preferences and the actual build survive a tune reset.
export function restoreTune(o, f = controller(o)) {
  const base = quadPreset(o, f),
    prev = controller(o) === f;
  const next = { ...o, presetMode: f, bf: null, altTune: null };
  if (f === "basic") return Object.assign(next, base);
  const ex = o.extensions?.[f];
  if (ex)
    next.extensions = {
      ...o.extensions,
      [f]: Object.fromEntries(
        Object.entries(ex).filter(([k]) => !tuningExtension(k)),
      ),
    };
  const old = prev ? (o.bf ?? o.altTune?.values) : null;
  if (old)
    for (const [k, v] of Object.entries(old)) {
      if (!tuneKey(f, k) && Object.hasOwn(base, k)) base[k] = v;
    }
  if (f === "bf") {
    next.bf = profile(base);
    const bank = slots(o.banks, current);
    if (!o.banks) {
      for (const scope of ["PID", "Rates"])
        for (const slot of bank.data[scope])
          for (const k of Object.keys(slot)) slot[k] = next.bf[k];
    }
    next.banks = { [current]: bank };
    bank.cellProfiles[bank.PID] = 0;
    writeBank(next.banks, next.bf);
  } else next.altTune = alternate(f, base);
  return next;
}
export function syncTune(o) {
  if (!automatic(o)) return { ...o, presetMode: "custom" };
  return restoreTune(o);
}
