// A single-field differential audit. Control values and raw settings are never
// part of a measured snapshot. No reference to a hardware link is needed.
import { HomeFlight } from "../home.js";
import { Flight, factory } from "../physics.js";
import { Vector3 } from "three";
import { current, slots } from "../tuning/profile.js";
import { starter } from "../garage/firmware.js";
import { resolve, registry, group, pack, clean } from "../firmware/registry.js";
import {
  policy,
  collect,
  totals,
  report,
  lap,
  archiveLog,
} from "../firmware/records.js";
import { display, link } from "../firmware/display.js";
import { led } from "../firmware/lights.js";
import { inertial } from "../firmware/sensors.js";
import { canStart } from "../firmware/flight.js";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
export function flight(f, values, extra = {}) {
  const bf = f === "bf" ? { v: current } : null,
    altTune = bf ? null : starter(f);
  if (f === "inav")
    Object.assign(altTune.values, {
      dynamic_gyro_notch_enabled: 1,
      dynamic_gyro_notch_min_hz: 50,
    });
  return new Flight(
    {
      ...factory(),
      frame: 1,
      assist: false,
      windOn: true,
      noise: 50,
      bias: 1,
      rcLag: 0,
      jitter: 0,
      bf,
      altTune,
      extensions: { [f]: values },
      ...extra,
    },
    new Vector3(0, 8, 0),
    { speed: 2, alt: 0, az: 0.15 },
  );
}
function screenProbe(f, k, v) {
  const n = k.match(/^OSD(\d)_/)?.[1] || "1",
    prefix = "OSD" + n + "_";
  const settings = { overlay: 1, video: 1 };
  if (f === "ap") {
    settings.OSD1_ENABLE = 0;
    settings[prefix + "ENABLE"] = 1;
    for (const id in registry.ap)
      if (id.startsWith(prefix) && id.endsWith("_EN")) settings[id] = 1;
  } else if (f === "bf") {
    for (const id in registry.bf)
      if (id.endsWith("_pos")) settings[id] = pack(8, 10, 1);
    settings.osd_stat_bitmask = 2147483647;
    settings.osd_rssi_alarm = 60;
  } else {
    Object.assign(settings, {
      stats: 1,
      osd_hud_homepoint: 1,
      osd_camera_uptilt: 8,
      osd_ahi_camera_uptilt_comp: 1,
      osd_units: 0,
      osd_left_sidebar_scroll: 1,
      osd_right_sidebar_scroll: 2,
      osd_gforce_axis_alarm_min: -20,
      osd_gforce_axis_alarm_max: 20,
      osd_gforce_alarm: 20,
      osd_current_alarm: 0,
      osd_link_quality_alarm: 10,
      osd_rssi_alarm: 10,
    });
  }
  settings[k] = v;
  const s = flight(f, settings, {parts:{frame:"frame-1",gps:"gps-2"}}),
    ex = s.ext;
  s.step({ throttle: 0.55, roll: 0.31 });
  s.v.set(3, 5, 1);
  s.air.set(2, 0, 0);
  s.heading.set(0.68, 2.5, -1.1);
  s.p.set(15.3, 40.65, -93.23);
  s.meter.used = 243.731;
  s.meter.usedWh = 1355;
  s.meter.display = 14.8134;
  s.rps.set([67.3, 89, 190, 101]);
  s.acc = [-10, 11, 3];
  ex.distance = 122;
  ex.current = 7.2;
  link(ex, 0.41, 1);
  if (f === "bf") ex.rssi = 42;
  if (k === "osd_rssi_dbm_max") ex.dbm = -40;
  s.satCount = 12;
  s.pdop = 1.23;
  ex.nav.alt = 51;
  ex.nav.fix = {
    north: 30,
    east: 52,
    height: 9,
    accuracy: 0.3,
    up: k === "gps_use_3d_speed" ? 12 : 0.2,
    vn: 4,
    ve: 3,
  };
  lap(ex, 1);
  lap(ex, 3);
  lap(ex, 4.3);
  collect(s);
  const result = [];
  for (const t of [1.1, 4.2, 122]) {
    s.t = t;
    if (t > 100) {
      s.p.y = -23;
      s.heading.x = 0.03;
    }
    const rows = display(s);
    for (const r of rows)
      assert(
        !/undefined|NaN|Infinity/.test(r.text) &&
          Number.isFinite(r.x + r.y + r.angle),
        k + " " + JSON.stringify(r),
      );
    result.push(rows, report(s));
  }
  return result;
}
const special = {
  gps_update_rate_hz: 1,
  osd_arm_screen_display_time: 4900,
  osd_esc_rpm_alarm: 16000,
  osd_cap_alarm: 100,
  osd_alt_alarm: 12,
  osd_distance_alarm: 50,
  osd_esc_temp_alarm: 5,
  osd_esc_current_alarm: 1,
  osd_link_quality_alarm: 20,
  osd_rssi_alarm: 50,
  osd_rssi_dbm_alarm: -90,
  osd_esc_temp_alarm_min: 800,
  osd_esc_temp_alarm_max: 10,
  osd_gforce_axis_alarm_max: 0,
  osd_gforce_axis_alarm_min: 0,
  osd_gforce_alarm: 1,
  osd_current_alarm: 3,
  osd_dist_alarm: 3,
  osd_neg_alt_alarm: 200,
  osd_time_alarm: 1,
  osd_profile: 2,
  osd_ahi_pitch_interval: 10,
  osd_camera_uptilt: 38,
  osd_system_msg_display_time: 4500,
  osd_stats_page_auto_swap_time: 10,
  osd_hud_margin_h: 1,
  osd_rssi_dbm_min: -60,
  osd_rssi_dbm_max: -50,
  osd_ah_max_pit: 7,
  osd_ah_max_rol: 15,
  osd_units: 0,
  osd_sidebar_horizontal_offset: 1,
  osd_tim1: 16,
  osd_tim2: 32,
  osd_warn_bitmask: 0,
  osd_stat_bitmask: 0,
  OSD_W_LQ: 20,
  OSD_W_RSSI: 90,
  OSD_W_AVGCELLV: 5,
  OSD_W_BATVOLT: 16,
  OSD_MSG_TIME: 1,
  OSD_CELL_COUNT: 6,
  OSD_H_OFFSET: 0,
  OSD_V_OFFSET: 0,
  OSD_UNITS: 1,
  blackbox_rate_num: 2,
  blackbox_rate_denom: 4,
  blackbox_arm_control: -1,
  LOG_FILE_RATEMAX: 10,
  LOG_BITMASK: 0,
  LOG_MAX_FILES: 2,
  stats_min_armed_time_s: 100,
  stats_save_move_limit: 2,
  ledstrip_beacon_percent: 10,
  ledstrip_beacon_period_ms: 900,
  ledstrip_brightness: 25,
  ledstrip_rainbow_delta: 30,
  ledstrip_rainbow_freq: 60,
  ledstrip_profile: 1,
  vtx_band: 2,
  vtx_channel: 2,
  vtx_freq: 5300,
  vtx_power: 3,
  vtx_max_power_override: 10,
  vtx_pit_mode_chan: 4,
  vtx_pit_mode_freq: 5600,
  VTX_BAND: 4,
  VTX_CHANNEL: 3,
  VTX_POWER: 500,
  VTX_MAX_POWER: 50,
  gyro_calib_noise_limit: 1,
  gyro_calib_duration: 250,
  rx_min_usec: 1450,
  rx_max_usec: 1550,
  rssi_min: 30,
  rssi_max: 80,
  rssi_scale: 50,
  rssi_smoothing: 0,
  rssi_offset: -20,
  small_angle: 10,
  landing_disarm_threshold: 1,
  "3d_neutral": 1600,
  "3d_deadband_high": 1610,
  "3d_deadband_low": 1300,
  "3d_limit_low": 1100,
  "3d_limit_high": 1900,
  "3d_deadband_throttle": 115,
  antigravity_gain: 5,
  antigravity_accelerator: 5,
  antigravity_cutoff_lpf_hz: 2,
  imu_process_denom: 4,
  imu_dcm_ki: 15000,
  imu_dcm_kp: 15000,
  ahrs_dcm_ki: 5000,
  ahrs_dcm_kp: 5000,
  ahrs_acc_ignore_rate: 30,
  ahrs_acc_ignore_slope: 10,
  thr_corr_angle: 150,
  thr_corr_value: 120,
  throttle_tilt_comp_str: 80,
  airmode_throttle_threshold: 1700,
  airmode_type: 1,
  acc_notch_hz: 50,
  acc_notch_cutoff: 42,
  smith_predictor_delay: 7,
  smith_predictor_lpf_hz: 120,
  smith_predictor_strength: 0.8,
  setpoint_kalman_q: 450,
  dynamic_gyro_notch_3d_q: 50,
  limit_attn_filter_cutoff: 12,
  limit_pi_p: 450,
  limit_pi_i: 200,
  limit_burst_current: 100,
  limit_burst_power: 1250,
  limit_cont_current: 10,
  limit_cont_power: 120,
  limit_burst_current_time: 5,
  limit_burst_power_time: 5,
  limit_burst_current_falldown_time: 1,
  limit_burst_power_falldown_time: 1,
  auto_profile_cell_count: 6,
  vbat_detect_cell_voltage: 1200,
  vbat_cell_detect_voltage: 300,
  vbat_scale: 900,
  bat_cells: 6,
  ibat_lpf_period: 1,
  ibata_scale: 600,
  ibatv_scale: 650,
  ibatv_offset: 30,
  ibata_offset: 500,
  esc_sensor_current_offset: 500,
  current_meter_offset: 100,
  current_meter_scale: 500,
  launch_trigger_throttle_percent: 50,
  launch_angle_limit: 8,
  launch_control_mode: 1,
  launch_control_gain: 120,
  ACRO_BAL_PITCH: 2,
  ACRO_BAL_ROLL: 2,
  ACRO_OPTIONS: 2,
  ATC_SLEW_YAW: 500,
  ATC_ANG_YAW_P: 10,
  ATC_THR_MIX_MIN: 0.24,
  ATC_THR_MIX_MAX: 0.9,
  ATC_THR_MIX_MAN: 0.85,
  MOT_BAT_CURR_TC: 0.04,
  MOT_BAT_CURR_MAX: 3,
  MOT_BAT_VOLT_MIN: 18,
  MOT_BAT_VOLT_MAX: 21,
  MOT_SPOOL_TIME: 1,
  MOT_SPOOL_TIM_DN: 0.08,
  MOT_SPIN_ARM: 0.18,
  MOT_HOVER_LEARN: 1,
  RCMAP_ROLL: 2,
  RCMAP_PITCH: 1,
  RCMAP_YAW: 3,
  RCMAP_THROTTLE: 4,
  SIM_BATT_VOLTAGE: 13,
  SIM_BATT_CAP_AH: 0.45,
  SIM_GPS_LAG_MS: 450,
  SIM_GPS_HZ: 25,
  SIM_WIND_T: 0,
  SIM_WIND_T_ALT: 100,
  SIM_WIND_DIR: 135,
  SIM_WIND_T_COEF: 0.25,
  SIM_WIND_DIR_Z: 30,
  SIM_WIND_SPD: 11,
  SIM_BARO_DELAY: 80,
};
function context(f, k) {
  const b = { overlay: 1 },
    o = {},
    match = k.match(/^FILT(\d)/),
    slot = match?.[1] || 1;
  if (k === "auto_profile_cell_count") {
    const bank = slots(null, current);
    bank.data.PID[1].p_roll = 165;
    o.banks = { [current]: bank };
  }
  if (/^3d_/.test(k)) b.reversible = 1;
  if (k.startsWith("launch")) b.launch = 1;
  if (/^gyro_zero/.test(k)) b.init_gyro_cal = 0;
  if (
    /^(thr_corr|throttle_tilt|imu_|ahrs|MOT_HOVER|ATC_THR_MIX_M|ATC_(SLEW|ANG))/.test(
      k,
    ) &&
    k !== "ATC_THR_MIX_MAN"
  )
    o.assist = true;
  if (k === "battery_continue") b.prior = 200;
  if (k.startsWith("ibatv")) b.meter = 1;
  if (k === "esc_sensor_current_offset") b.meter = 2;
  if (k.includes("thr_corr")) b.thr_corr_value = 70;
  if (k.startsWith("smith")) b.smith_predictor_delay = 3;
  if (k.startsWith("antigravity")) b.antigravity_gain = 3;
  if (k.startsWith("acc_notch"))
    Object.assign(b, { acc_notch_hz: 95, acc_notch_cutoff: 30 });
  if (k.startsWith("dynamic_gyro")) b.dynamic_gyro_notch_mode = 1;
  if (k.startsWith("setpoint_k")) b.setpoint_kalman_enabled = 1;
  if (k === "motorstop_on_low") b.motorStop = 1;
  if (k.startsWith("airmode")) b.airmode_type = 1;
  if (k.startsWith("limit_")) {
    const x = k.includes("power") ? "power" : "current";
    b["limit_cont_" + x] = x === "power" ? 60 : 4;
    if (k.includes("burst"))
      Object.assign(b, {
        ["limit_burst_" + x]: x === "power" ? 500 : 40,
        ["limit_burst_" + x + "_time"]: 1,
        ["limit_burst_" + x + "_falldown_time"]: 4,
      });
  }
  if (k.startsWith("ACRO_BAL")) b.ACRO_TRAINER = 1;
  if (k.startsWith("SIM_WIND")) {
    b.wind = 1;
    b.SIM_WIND_T = 2;
  }
  if (k.startsWith("MOT_S")) b.spool = 1;
  if (k.startsWith("MOT_BAT_VOLT")) b.MOT_BAT_VOLT_MAX = 20;
  if (k === "MOT_BAT_CURR_MAX") b.MOT_BAT_CURR_TC = 0.05;
  if (k === "MOT_BAT_CURR_TC") b.MOT_BAT_CURR_MAX = 4;
  if (match || k.startsWith("ATC_RAT")) {
    b["FILT" + slot + "_TYPE"] = 1;
    if (match) b.ATC_RAT_RLL_NTF = +slot;
  }
  if (k.startsWith("INS_HNT")) {
    const p = k.slice(0, 10);
    b[p + "ENABLE"] = 1;
    if (/MODE|REF|FM_RAT/.test(k)) {
      b[p + "REF"] = 0.6;
      b[p + "MODE"] = 1;
    }
  }
  return [b, o];
}
function measure(f, k, v) {
  const [base, o] = context(f, k);
  const conf = { ...base, [k]: v },
    g = group(k);
  if (k === "gps_update_rate_hz") {
    const s = flight(f, conf, {parts:{frame:"frame-1",gps:"gps-2"}});
    const home = new HomeFlight(s, () => 0);
    s.t = 30;
    home.sample();
    const first = home.fix;
    assert(first);
    s.t += 0.15;
    s.p.x += 1;
    home.sample();
    return { receiver: home.fix.east - first.east };
  }
  if (k === "gps_use_3d_speed" || k === "report_cell_voltage" || /^osd/i.test(k))
    return { screen: screenProbe(f, k, v) };
  if (g === "Video") {
    const s = flight(f, {
      video: 1,
      pit: k.includes("pit") ? 1 : 0,
      vtx_power: 4,
      vtx_band: k === "vtx_freq" ? 0 : 2,
      [k]: v,
    });
    return { transmitter: [s.ext.radio, s.ext.standby] };
  }
  if (g === "LED strip") {
    const c = resolve(f, {
      strip: 1,
      ledstrip_profile: k.includes("beacon")
        ? 1
        : k.includes("rainbow")
          ? 2
          : 0,
      ledstrip_visual_beeper: 1,
      [k]: v,
    });
    return {
      light: [0.11, 0.14, 0.31, 0.49].flatMap((t) => [
        led(c, t, false, false, 2),
        led(c, t, true, true, 3),
        led(c, t, true, false, 1),
      ]),
    };
  }
  if (g === "Logging") {
    const c = resolve(f, { blackbox_rate_denom: 2, [k]: v });
    if (k === "LOG_MAX_FILES")
      return {
        retained: archiveLog(
          { total: 1, view: () => [{}] },
          c,
          Array.from({ length: 12 }, () => ({ rows: [{}] })),
        ),
      };
    return { log: [policy(f, c, true), policy(f, c, false)] };
  }
  const s = flight(f, conf, o),
    ex = s.ext;
  if (g === "Flight records") {
    ex.distance = 198;
    s.t = 22;
    s.sensor = [0.2, 0, 0.1];
    s.meter.used = 30;
    s.meter.usedWh = 70;
    return { records: [totals(s), report(s), display(s)] };
  }
  if (k === "small_angle") {
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), 0.3);
    return { start: canStart(s) };
  }
  if (k === "landing_disarm_threshold") {
    ex.raised = true;
    ex.deflection = 0;
    s.throttle = 0;
    return { landing: ex.landing(0.7, s) };
  }
  if (k.startsWith("rssi")) {
    link(ex, 0.45, 0.075);
    return { receiver: ex.rssi };
  }
  if (/^(acc_high|gyro_high|gyro_over)/.test(k)) {
    const vec = [50, 50, 220];
    inertial(ex, s, vec, k === "acc_high_range");
    return { range: [vec, ex.overflow] };
  }
  const samples = {
    motors: [],
    rotation: [],
    meter: [],
    sensors: [],
    gps: [],
    control: [],
    wind: [],
    battery: [],
  };
  s.v.set(2, 0.1, -1);
  s.q.setFromAxisAngle(new Vector3(0.8, 0, 0.6), 0.24);
  for (let i = 0; i < (k.startsWith("SIM_GPS") ? 220 : 134); i++) {
    const gentle = k === "ATC_THR_MIX_MIN" || k === "MOT_HOVER_LEARN";
    const throttle = k.startsWith("3d_")
      ? i < 38
        ? 0.27
        : i < 70
          ? 0.5
          : 0.73
      : k.startsWith("launch")
        ? i < 35
          ? 0.14
          : i < 61
            ? 0.34
            : 0
        : k.startsWith("airmode")
          ? i < 40
            ? 0.29
            : 0
          : i < 33
            ? 0.39
            : i < 105
              ? 0.83
              : 0;
    s.step(
      {
        roll: gentle ? 0 : i < 42 ? 0.43 : -0.26,
        pitch: gentle ? 0 : -0.22,
        yaw: gentle ? 0 : i < 52 ? 0.61 : 0,
        lift: k.startsWith("ATC_THR_MIX") ? -1 : 0,
        throttle,
      },
      0,
    );
    if (i % 14 !== 0) continue;
    samples.motors.push(...s.outputs);
    samples.rotation.push(...s.w.toArray());
    samples.meter.push(
      s.meter.cells,
      s.meter.display,
      s.meter.used,
      ex.current,
      +!!s.meter.absent,
    );
    samples.sensors.push(...s.acc, ...s.sensor, +!!ex.calibrationRejected);
    samples.gps.push(
      ex.nav.alt,
      ex.nav.sats ?? 0,
      ...Object.values(ex.nav.fix ?? {}),
    );
    samples.control.push(
      ...s.setpoint,
      +ex.airmode,
      ex.ag,
      s.alt?.c.MOT_THST_HOVER ?? 0,
    );
    samples.wind.push(...s.wind.toArray());
    samples.battery.push(s.energy, s.volts);
  }
  for (const [id, x] of Object.entries(samples))
    assert(x.every(Number.isFinite), f + " " + k + " " + id + " " + x);
  return samples;
}
function choices(f, k, row) {
  const [d, l, h] = row;
  if (/_pos$/.test(k)) return [0, pack(9, 7, 1)];
  if (/^OSD\d/.test(k))
    return k.endsWith("_EN") || k.endsWith("_ENABLE")
      ? [0, 1]
      : k.endsWith("CHAN_MIN")
        ? [900, 1700]
        : k.endsWith("CHAN_MAX")
          ? [2100, 1100]
          : [0, 1];
  if (typeof d === "string") return ["", "LAB"];
  if (k === "osd_rssi_dbm_alarm" && f === "inav") return [0, -50];
  if (k === "osd_alt_alarm") return [200, 12];
  if (k === "osd_units") return [1, 0];
  if (k === "osd_stat_bitmask") return [2147483647, 0];
  if (k === "osd_stat_avg_cell_value") return [0, 1];
  if (k === "ATC_THR_MIX_MAX") return [0.5, 0.9];
  if (k === "OSD_W_RSSI") return [0, 95];
  if (/^FILT\d/.test(k))
    return [
      d,
      k.endsWith("TYPE")
        ? 1
        : k.endsWith("FREQ")
          ? 50
          : k.endsWith("_Q")
            ? 8
            : 15,
    ];
  if (k.startsWith("ATC_RAT")) return [0, 1];
  if (k.startsWith("INS_HNT"))
    return [
      d,
      {
        FREQ: 45,
        BW: 12,
        ATT: 10,
        REF: 0.24,
        MODE: 1,
        HMNCS: 1,
        OPTS: 1,
        FM_RAT: 0.98,
        ENABLE: 1,
      }[k.slice(10)],
    ];
  if (k.startsWith("accgain")) return [4096, 5000];
  if (k.startsWith("acczero") || k.startsWith("gyro_zero")) return [0, 50];
  if (k.startsWith("SIM_ACC1_SCAL") || k.startsWith("INS_ACCSCAL"))
    return [d, 1.15];
  if (k.startsWith("INS_")) return [d, 0.3];
  if (k === "vtx_low_power_disarm") return [0, 1];
  if (k === "osd_esc_rpm_precision") return [3, 6];
  if (k === "osd_stats_show_metric_efficiency") return [0, 1];
  if (k === "SIM_WIND_T") return [2, 0];
  if (k in special) return [d, special[k]];
  if (Array.isArray(l)) return [d, d ? 0 : 1];
  return [d, h === d ? l : Math.min(h, d + (h > 30 ? 12 : 1))];
}
export function audit() {
  const results = [],
    missed = [];
  for (const [f, fields] of Object.entries(registry))
    for (const [k, row] of Object.entries(fields)) {
      if (k === "VTX_FREQ") {
        assert.equal(
          resolve(f, { VTX_BAND: 4, VTX_CHANNEL: 7 }).VTX_FREQ,
          5917,
        );
        results.push([f, k, "derived", "RaceBand 8", 5917, "frequency"]);
        continue;
      }
      const [a, b] = choices(f, k, row);
      for (const x of [a, b])
        assert.equal(clean({ [f]: { [k]: x } })[f][k], x, k);
      const before = measure(f, k, a),
        after = measure(f, k, b);
      const changed = Object.keys(before).filter(
        (id) => JSON.stringify(before[id]) !== JSON.stringify(after[id]),
      );
      if (!changed.length) missed.push([f, k, a, b]);
      results.push([f, k, group(k), a, b, changed.join("+") || "unconfirmed"]);
    }
  return { results, missed };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { results, missed } = audit();
  console.log(results.length, "entries", missed.length, "unconfirmed", missed);
  if (process.argv.includes("--write"))
    writeFileSync(
      "docs/virtual-systems-audit.csv",
      "firmware,key,group,from,to,changed_simulation_output\n" +
        results.map((r) => r.join(",")).join("\n") +
        "\n",
    );
  if (missed.length) process.exitCode = 1;
}
