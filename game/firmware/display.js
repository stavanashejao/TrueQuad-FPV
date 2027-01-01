import { arrange } from "./placement.js";
import { flightMode, modeLabels } from "../flight-controls.js";
import { clamp } from "../tuning/profile.js";
import { registry, unpack } from "./registry.js";
const deg = 180 / Math.PI,
  round = Math.round,
  abs = Math.abs;
const widgets = Object.keys(registry.ap)
  .filter((k) => /^OSD1_.*_EN$/.test(k))
  .map((k) => k.slice(5, -3));
const positions = Object.keys(registry.bf).filter((k) => k.endsWith("_pos"));
export function screen(c) {
  // The last matching PWM range wins on initial selection.
  for (let j = 4; j >= 1; j--) {
    const p = "OSD" + j + "_";
    if (
      c[p + "ENABLE"] &&
      c[p + "CHAN_MIN"] <= c.pwm &&
      c.pwm < c[p + "CHAN_MAX"]
    )
      return p;
  }
  return null;
}
export function link(ex, quality, h) {
  const { c, f } = ex;
  let strength = 100 * clamp(quality);
  if (f === "bf") {
    strength =
      ((c.rssi_invert ? 100 - strength : strength) * c.rssi_scale) / 100 +
      c.rssi_offset;
    if (c.rssi_smoothing)
      strength =
        ex.rssi + ((strength - ex.rssi) * h) / (h + c.rssi_smoothing * 0.01);
  } else if (f === "inav") {
    strength = ((strength - c.rssi_min) * 100) / (c.rssi_max - c.rssi_min || 1);
  }
  ex.rssi = clamp(strength, 0, 100);
  ex.link = quality * 100;
  ex.dbm = -120 + quality * 90;
}
const clock = (t) =>
  Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
export function timer(n, s) {
  const source = n & 15,
    precision = (n >> 4) & 15,
    alarm = n >> 8;
  const t =
    [
      s.t + s.powertrain.idleTime,
      s.t + s.ext.c.stats_total_time_s,
      s.t,
      s.tick ? s.t : s.powertrain.idleTime,
      s.ext.launch ? 0 : s.t - (s.ext.launchTime || 0),
    ][source] ?? s.t;
  return {
    text:
      clock(t) +
      (precision === 1 || precision === 2
        ? (t % 1).toFixed(precision === 1 ? 2 : 1).slice(1)
        : ""),
    alarm: alarm > 0 && t >= 60 * alarm,
  };
}
const direction = (n) =>
  ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"][round((n + 720) / 45) % 8];
const digits = (n, count) =>
  n.toFixed(Math.max(0, count - String(Math.floor(abs(n))).length));
const percent = (x) => round(x) + "%";
function readings(s) {
  const { c, f, nav, radio } = s.ext,
    ap = f === "ap",
    fix = s.homeFix !== undefined ? s.homeFix : nav.fix;
  const gps = s.homeFix !== undefined || ap ? !!fix : true;
  const north =
      ap || s.homeFix !== undefined ? (fix?.north ?? 0) : s.origin.z - s.p.z,
    east =
      ap || s.homeFix !== undefined ? (fix?.east ?? 0) : s.p.x - s.origin.x;
  const distance = Math.hypot(east, north),
    heading = (720 - s.heading.y * deg + (s.powertrain.compassError??0)) % 360;
  const unit = ap ? c.OSD_UNITS : c.osd_units;
  const feet = ap
    ? [1, 3].includes(unit)
    : unit === 0 || (f === "inav" && unit === 4);
  const mph = ap ? unit === 1 : unit === 0 || unit === 2 || unit === 3;
  const aviation = ap ? unit === 3 : unit === 4;
  const speed = ap
    ? Math.hypot(fix?.vn ?? 0, fix?.ve ?? 0)
    : f === "bf"
      ? Math.hypot(fix?.vn ?? s.v.z, fix?.ve ?? s.v.x,
          c.gps_use_3d_speed ? (fix?.up ?? s.v.y) : 0)
    : c.osd_speed_source === 1
      ? s.v.length()
      : c.osd_speed_source === 2
        ? s.air.length()
        : Math.hypot(s.v.x, s.v.z);
  const m = feet ? 3.28084 : 1,
    distUnit = feet ? "ft" : "m",
    speedUnit = aviation
      ? "kt"
      : mph
        ? "mph"
        : ap && unit === 2
          ? "m/s"
          : "km/h";
  const speedFactor = aviation
    ? 1.94384
    : mph
      ? 2.23694
      : ap && unit === 2
        ? 1
        : 3.6;
  const alt = m * (ap ? nav.alt : s.p.y - s.origin.y + (s.powertrain.baroError??0)),
    climb = m * s.v.y;
  const voltage = s.meter.display ?? s.volts,
    cell = voltage / (c.OSD_CELL_COUNT || s.meter.cells);
  const a = s.ext.current,
    rpm = round(Math.max(...s.rps) * 60),
    temp = s.powertrain.esc;
  const g = Math.hypot(...s.acc) / 9.80665;
  const u = s.ext.distance,
    pct = 100 * (s.meter.percent ?? s.energy);
  const pitch = s.heading.x * deg,
    roll = -s.heading.z * deg,
    home = (Math.atan2(-east, -north) * deg - heading + 720) % 360;
  const time =
    (s.director?.hour ?? 12 + s.t / 3600) * 3600 + (c.tz_offset || 0) * 60;
  const clockTime = clock(((time + 86400) % 86400) / 60);
  const decimal = (c.osd_coordinate_digits || 9) - 3;
  const lat = gps ? (north / 111320).toFixed(decimal) : "NO FIX",
    lon = gps ? (east / 111320).toFixed(decimal) : "NO FIX";
  const amps = a.toFixed(1) + "A",
    watts = round(a * voltage) + "W";
  const efficiency =
    speed > 0.1
      ? round(((a * 1000) / (speed * 3.6)) * (mph ? 1.60934 : 1)) +
        (mph ? "mAh/mi" : "mAh/km")
      : "—";
  const tx = ((s.armed ?? s.tick) ? radio : s.ext.standby) ?? {
    mhz: s.o.band * 1000,
    mw: s.hw?.p.power.mw || 100,
  };
  const speedText = gps ? round(speed * speedFactor) + speedUnit : "—";
  const status = s.ext.rejected
    ? "RX LOST"
    : s.ext.calibrationRejected
      ? "GYRO MOVEMENT"
      : s.meter.absent
        ? "NO BAT"
        : s.meter.alert
          ? "LOW BAT"
          : s.crashStopped
            ? "STOPPED"
            : s.armed === false ? "DISARMED"
            : s.armed && !s.tick ? "ARMED"
            : s.ext.launch
              ? "LAUNCH"
              : s.tick
                ? "FLYING"
                : "READY";
  return {
    gps,
    heading,
    home,
    lat,
    lon,
    distance: distance * m,
    m,
    distUnit,
    alt,
    climb,
    speed: speed * speedFactor,
    speedText,
    voltage,
    cell,
    a,
    rpm,
    temp,
    g,
    u,
    pct,
    pitch,
    roll,
    clockTime,
    amps,
    watts,
    efficiency,
    tx,
    actualMW: Math.round(1000 * (s.powertrain.rf ?? 0)),
    status,
  };
}
function nativeDisplay(s) {
  const ex = s.ext;
  if (!ex?.c.overlay) return [];
  const { c, f } = ex,
    r = readings(s),
    rows = [];
  const {
    gps,
    heading,
    home,
    lat,
    lon,
    distance,
    m,
    distUnit,
    alt,
    climb,
    speed,
    speedText,
    voltage,
    cell,
    a,
    rpm,
    temp,
    g,
    u,
    pct,
    pitch,
    roll,
    clockTime,
    amps,
    watts,
    efficiency,
    tx,
    actualMW,
    status,
  } = r;
  const rssi = ex.rssi,
    quality = ex.link ?? 100,
    dbm = ex.dbm ?? -30;
  const t = s.t,
    mode = modeLabels[flightMode(s.o)],
    throttle = percent(100 * s.throttle),
    mah = s.meter.used,
    wh = s.meter.usedWh / 1000;
  const hd = round(heading) + "°",
    arrow = gps ? direction(home) : "—",
    headingBar = direction(heading) + " " + hd;
  const add = (key, x, y, text, alarm = false, angle = 0, w = 0, h = 0) =>
    rows.push({ key, x, y, text: String(text), alarm: !!alarm, angle, w, h });
  if (f === "ap") {
    const p = screen(c);
    if (!p) return rows;
    const i = c[p + "ESC_IDX"] - 1;
    const esc = i < 0 ? s.rps.indexOf(Math.max(...s.rps)) : i;
    const high = esc < 4,
      load = high ? s.powertrain.rotorPower[esc] / Math.max(0.1, s.volts) : 0;
    const labels = {
      ALTITUDE: alt.toFixed(1) + distUnit,
      AVGCELLV: cell.toFixed(2) + "V",
      BATTBAR:
        "▰".repeat(clamp(round(pct / 10), 0, 10)) +
        "▱".repeat(clamp(10 - round(pct / 10), 0, 10)),
      BATUSED: round(mah) + "mAh",
      BAT_VOLT: voltage.toFixed(1) + "V",
      BTEMP: round(s.powertrain.pack) + "°C",
      CELLVOLT:
        (s.powertrain.open / (c.OSD_CELL_COUNT || s.meter.cells)).toFixed(2) +
        "V",
      CLIMBEFF: (s.v.y / Math.max(0.01, a)).toFixed(2) + " m/s/A",
      CLK: clockTime,
      COMPASS: headingBar,
      CRSSHAIR: "＋",
      CURRENT: amps,
      DIST: round(u * m) + distUnit,
      EFF: efficiency,
      ESCAMPS: high ? load.toFixed(1) + "A" : "—",
      ESCRPM: high ? round(s.rps[esc] * 60) + "rpm" : "—",
      ESCTEMP: high ? round(temp) + "°C" : "—",
      FLTIME: clock(t),
      FLTMODE: mode,
      GPSLAT: lat,
      GPSLONG: lon,
      GSPEED: speedText,
      HEADING: hd,
      HOMEDIR: arrow,
      HOMEDIST: gps ? round(distance) + distUnit : "—",
      HORIZON: "━━  ━━",
      LINK_Q: "LQ " + percent(quality),
      MESSAGE: t < c.OSD_MSG_TIME || s.meter.alert ? status : "",
      PITCH: round(pitch) + "°",
      POWER: watts,
      ROLL: round(roll) + "°",
      RSSI: c.OSD_W_RSSI < 0 ? round(dbm) + "dBm" : percent(rssi),
      SIDEBARS: "│\n".repeat(c.OSD_SB_V_EXT + 2) + "│",
      STATS: clock(t) + " · " + round(mah) + "mAh",
      THROTTLE: throttle,
      VSPEED: climb.toFixed(1) + distUnit + "/s",
      VTX_PWR: actualMW + "mW",
      WIND:
        direction(Math.atan2(s.wind.x, -s.wind.z) * deg - heading) +
        " " +
        s.wind.length().toFixed(1) +
        "m/s",
    };
    const warn = {
      BAT_VOLT: voltage < c.OSD_W_BATVOLT,
      AVGCELLV: cell < c.OSD_W_AVGCELLV,
      RSSI: (c.OSD_W_RSSI < 0 ? dbm : rssi) < c.OSD_W_RSSI,
      LINK_Q: quality < c.OSD_W_LQ,
    };
    for (const k of widgets) {
      const id = p + k;
      if (!c[id + "_EN"]) continue;
      const x = (c[id + "_X"] + (c.OSD_H_OFFSET - 32) * 0.1) / 60,
        y = (c[id + "_Y"] + (c.OSD_V_OFFSET - 16) * 0.1) / 22;
      if (k === "SIDEBARS")
        for (const d of [-1, 1])
          add(id + d, x + (d * (5 + c.OSD_SB_H_OFS)) / 60, y, labels[k]);
      else
        add(
          id,
          x,
          y + (k === "HORIZON" ? pitch / 180 : 0),
          labels[k],
          warn[k],
          k === "HORIZON" ? -roll : 0,
        );
    }
  } else if (f === "bf") {
    const bf = s.o.bf,
      bank = s.o.banks?.[bf.v];
    const t1 = timer(c.osd_tim1, s),
      t2 = timer(c.osd_tim2, s),
      rc = ex.rc || {};
    const warn = {
      rssi: rssi < c.osd_rssi_alarm,
      link_quality: quality < c.osd_link_quality_alarm,
      rssi_dbm: dbm < c.osd_rssi_dbm_alarm,
      mah_drawn: mah >= c.osd_cap_alarm,
      altitude: alt >= c.osd_alt_alarm,
      home_dist: c.osd_distance_alarm > 0 && distance >= c.osd_distance_alarm,
      esc_rpm: c.osd_esc_rpm_alarm >= 0 && rpm < c.osd_esc_rpm_alarm,
      esc_tmp: c.osd_esc_temp_alarm > 0 && temp >= c.osd_esc_temp_alarm,
      current: c.osd_esc_current_alarm >= 0 && a / 4 > c.osd_esc_current_alarm,
      tim_1: t1.alarm,
      tim_2: t2.alarm,
      vbat: s.meter.alert,
    };
    const alerts = [
      [0, ex.calibrationRejected, "CAL"],
      [2, s.meter.stage === 1, "LOW BAT"],
      [3, s.meter.stage === 2, "CRITICAL"],
      [6, warn.esc_rpm || warn.esc_tmp || warn.current, "ESC"],
      [8, ex.rejected, "RX LOST"],
      [9, ex.launch, "LAUNCH"],
      [12, warn.rssi, "RSSI"],
      [13, warn.link_quality, "LINK"],
      [14, warn.rssi_dbm, "DBM"],
      [15, warn.mah_drawn, "CAPACITY"],
    ]
      .filter(([n, active]) => active && c.osd_warn_bitmask & (1 << n))
      .map((v) => v[2]);
    const pid = (k) => ["p", "i", "d"].map((a) => bf[a + "_" + k]).join("/");
    const stick = (x, y) =>
      "(" + round(100 * (x || 0)) + "," + round(100 * (y || 0)) + ")";
    const labels = {
      ah: "━━  ━━",
      ah_sbar: "┤       ├",
      up_down_reference: s.up.y >= 0 ? "▲" : "▼",
      altitude: alt.toFixed(1) + distUnit,
      anti_gravity: s.tune.anti > 0.01 ? "AG" : "·",
      avg_cell_voltage: cell.toFixed(2) + "V",
      battery_profile_name: c.battery_profile_name || "BAT",
      battery_usage: percent(100 - pct),
      camera_frame: "",
      compass_bar: headingBar,
      craft_name: c.craft_name || s.f.name,
      crosshairs: "＋",
      current: amps,
      efficiency,
      esc_rpm_freq: round(rpm / 60) + "Hz",
      esc_rpm: rpm + "rpm",
      esc_tmp: round(temp) + "°C",
      flight_dist: round(u * m) + distUnit,
      flymode: mode,
      g_force: g.toFixed(1) + "g",
      gps_lap_best3: ex.laps?.best || "—",
      gps_lap_curr: clock(t - (ex.laps?.last || 0)),
      gps_lap_prev: ex.laps?.prev || "—",
      gps_lat: lat,
      gps_lon: lon,
      gps_sats: "SAT " + (s.satCount ?? 0) +
        (c.osd_gps_sats_show_pdop && Number.isFinite(s.pdop) ? " " + s.pdop.toFixed(1) : ""),
      gps_speed: speedText,
      home_dir: arrow,
      home_dist: gps ? round(distance) + distUnit : "NO FIX",
      link_quality: "LQ " + percent(quality),
      log_status: ex.recording ? "REC" : "OFF",
      mah_drawn: round(mah) + "mAh",
      motor_diag: Array.from(s.outputs, (x) => round(x * 9)).join(" "),
      nheading: hd,
      nvario: climb.toFixed(1) + distUnit + "/s",
      pid_pitch: pid("pitch"),
      pid_yaw: pid("yaw"),
      pid_roll: pid("roll"),
      pid_profile_name: c.profile_name || "PID",
      rate_profile_name: c.rateprofile_name || "RATE",
      pilot_name: c.pilot_name || "PILOT",
      pidrate_profile: (bank?.PID || 0) + 1 + "/" + ((bank?.Rates || 0) + 1),
      pit_ang: round(pitch) + "°",
      power: watts,
      profile_name: "OSD " + c.osd_profile,
      remaining_time_estimate:
        mah > 0 && pct < 100
          ? clock((t * pct) / Math.max(0.01, 100 - pct))
          : "—",
      rol_ang: round(roll) + "°",
      rssi_dbm: round(dbm) + "dBm",
      rssi: percent(rssi),
      stick_overlay_left: stick(rc.yaw, rc.throttle ?? rc.lift),
      stick_overlay_right: stick(rc.roll, rc.pitch),
      throttle,
      tim_1: t1.text,
      tim_2: t2.text,
      total_flights: "#" + c.stats_total_flights,
      vbat: s.meter.absent ? "NO BAT" : voltage.toFixed(1) + "V",
      vtx_channel: tx.mhz + "MHz " + actualMW + "mW",
      warnings: alerts.join(" "),
      wh_drawn: wh.toFixed(2) + "Wh",
    };
    for (const k of positions) {
      const [x, y, b] = unpack(c[k]);
      if (!(b & (1 << (c.osd_profile - 1)))) continue;
      const id = k.slice(4, -4),
        ah = id === "ah",
        frame = id === "camera_frame",
        sign = c.osd_ah_invert ? -1 : 1;
      add(
        id,
        x / 64,
        y / 32 +
          (ah
            ? (sign * clamp(pitch, -c.osd_ah_max_pit, c.osd_ah_max_pit)) / 120
            : 0),
        labels[id],
        warn[id] || (id === "warnings" && alerts.length),
        ah ? -sign * clamp(roll, -c.osd_ah_max_rol, c.osd_ah_max_rol) : 0,
        frame ? c.osd_camera_frame_width / 64 : 0,
        frame ? c.osd_camera_frame_height / 32 : 0,
      );
    }
  } else {
    const [nx, ny] = [
      [60, 22],
      [30, 16],
      [30, 13],
      [50, 18],
      [60, 22],
      [53, 20],
      [30, 16],
      [53, 20],
      [60, 22],
    ][c.osd_video_system];
    const grid = c.osd_force_grid;
    const put = (k, x, y, ...rest) =>
      add(
        k,
        grid ? round(x * nx) / nx : x,
        (grid ? round(y * ny) / ny : y) + c.osd_row_shiftdown / ny,
        ...rest,
      );
    const x = (1 + c.osd_hud_margin_h) / nx,
      y = c.osd_hud_margin_v / ny,
      center = 0.5 + c.osd_horizon_offset / ny;
    const tilt =
      pitch + (c.osd_ahi_camera_uptilt_comp ? c.osd_camera_uptilt : 0);
    const bound = c.osd_ahi_max_pitch;
    const axis = s.acc.some(
      (v) =>
        v / 9.80665 > c.osd_gforce_axis_alarm_max ||
        v / 9.80665 < c.osd_gforce_axis_alarm_min,
    );
    put("name", x, y, (c.name || s.f.name) + " · " + c.pilot_name);
    put(
      "pack",
      x,
      y + 1 / ny,
      (c.report_cell_voltage ? cell : voltage).toFixed(
        c.osd_main_voltage_decimals,
      ) +
        "V " +
        digits(mah, c.osd_mah_precision) +
        "mAh",
      s.meter.alert,
    );
    put(
      "esc",
      x,
      y + 2 / ny,
      digits(rpm, c.osd_esc_rpm_precision) + "rpm " + round(temp) + "°C",
      temp * 10 > c.osd_esc_temp_alarm_max ||
        temp * 10 < c.osd_esc_temp_alarm_min,
    );
    put(
      "signal",
      1 - x,
      y,
      percent(rssi) + " LQ " + percent(quality),
      rssi < c.osd_rssi_alarm || quality < c.osd_link_quality_alarm,
    );
    put(
      "dbm",
      1 - x,
      y + 1 / ny,
      round(
        clamp(
          dbm,
          Math.min(c.osd_rssi_dbm_min, c.osd_rssi_dbm_max),
          Math.max(c.osd_rssi_dbm_min, c.osd_rssi_dbm_max),
        ),
      ) + "dBm",
      c.osd_rssi_dbm_alarm && dbm < c.osd_rssi_dbm_alarm,
    );
    put(
      "load",
      1 - x,
      y + 2 / ny,
      amps + " " + g.toFixed(1) + "g",
      axis ||
        g > c.osd_gforce_alarm ||
        (c.osd_current_alarm && a > c.osd_current_alarm),
    );
    put(
      "time",
      0.5,
      y,
      clockTime + " · " + clock(t),
      c.osd_time_alarm && t >= 60 * c.osd_time_alarm,
    );
    put(
      "alt",
      x,
      0.55,
      digits(alt, c.osd_decimals_altitude) + distUnit,
      alt > c.osd_alt_alarm || alt < -c.osd_neg_alt_alarm,
    );
    put(
      "dist",
      x,
      0.63,
      gps ? digits(distance, c.osd_decimals_distance) + distUnit : "NO FIX",
      c.osd_dist_alarm && distance > c.osd_dist_alarm,
    );
    put("speed", 1 - x, 0.55, speedText);
    put("fix", 0.5, 1 - y, lat + " " + lon);
    put(
      "aim",
      0.5,
      0.5,
      ["＋", "╶✈╴", "⊙", "╳", "◉", "┼", "◆", "·"][c.osd_crosshairs_style],
    );
    const tiltAngle = (c.osd_ahi_reverse_roll ? 1 : -1) * roll;
    const horiz =
      center +
      c.osd_ahi_vertical_offset / 360 +
      ((clamp(tilt, -bound, bound) / bound) * c.osd_ahi_height) / 720;
    put(
      "horizon",
      0.5,
      horiz,
      (c.osd_ahi_bordered ? "┃" : "") +
        (c.osd_ahi_style ? "━" : "┄").repeat(round(c.osd_ahi_width / 12)) +
        (c.osd_ahi_bordered ? "┃" : ""),
      false,
      tiltAngle,
    );
    if (c.osd_ahi_pitch_interval)
      for (let a = -bound; a <= bound; a += c.osd_ahi_pitch_interval)
        put(
          "ladder" + a,
          0.5,
          horiz - ((a / bound) * c.osd_ahi_height) / 720,
          "┈ " + a + " ┈",
          false,
          tiltAngle,
        );
    if (c.osd_hud_homepoint && gps) {
      const rel = ((home + 180) % 360) - 180;
      put(
        "home",
        clamp(0.5 + rel / c.osd_camera_fov_h, x, 1 - x),
        clamp(
          center +
            (pitch + c.osd_camera_uptilt + Math.atan2(alt, distance) * deg) /
              c.osd_camera_fov_v,
          y,
          1 - y,
        ),
        "⌂",
      );
    }
    const energy = c.osd_stats_energy_unit
      ? wh.toFixed(2) + "Wh"
      : round(mah) + "mAh";
    if (c.stats) {
      const page = c.osd_stats_page_auto_swap_time
        ? Math.floor(t / c.osd_stats_page_auto_swap_time) % 2
        : 0;
      put(
        "stats",
        0.5,
        1 - y - 1 / ny,
        page
          ? c.stats_flight_count +
              " flights · " +
              c.stats_total_dist +
              "m · " +
              c.stats_total_time +
              "s · " +
              c.stats_total_energy +
              "mWh"
          : energy +
              " · " +
              (c.osd_stats_show_metric_efficiency && speed > 0
                ? round((a * 1000) / (speed * 3.6)) + "mAh/km"
                : efficiency),
      );
    }
    if (c.osd_hud_homing) put("direction", 0.5, 0.73, arrow);
    for (const side of ["left", "right"]) {
      const key = "osd_" + side + "_sidebar_scroll",
        id = c[key],
        n = [0, alt, speed, distance][id];
      const ticks = c[key + "_step"] || 10;
      if (c.osd_sidebar_height)
        put(
          side,
          0.5 +
            (side === "left" ? -1 : 1) *
              (0.2 + c.osd_sidebar_horizontal_offset / nx),
          center,
          (c.osd_sidebar_scroll_arrows ? (n < 0 ? "↓" : "↑") + "\n" : "") +
            Array.from({ length: c.osd_sidebar_height * 2 + 1 }, (_, i) =>
              id
                ? String(
                    (Math.floor(n / ticks) + c.osd_sidebar_height - i) * ticks,
                  )
                : "│",
            ).join("\n"),
        );
    }
    if (t * 1000 < c.osd_arm_screen_display_time)
      put("arm", 0.5, 0.31, mode + " · " + status);
    if (t * 1000 < c.osd_system_msg_display_time || s.meter.alert)
      put("message", 0.5, 0.24, status, s.meter.alert);
  }
  return rows;
}
export function paint(root, s) {
  const rows = display(s).filter((r) => r.w || r.text.trim());
  const reticle = rows.some(
    (r) =>
      r.key === "aim" || r.key === "crosshairs" || r.key.endsWith("_CRSSHAIR"),
  );
  root.classList.toggle("hasReticle", reticle);
  while (root.children.length > rows.length) root.lastElementChild.remove();
  rows.forEach(({ key, text, alarm, w, h }, i) => {
    const node =
      root.children[i] ??
      root.appendChild(root.ownerDocument.createElement("span"));
    if (node.textContent !== text) node.textContent = text;
    const style = w
      ? "frame instrument"
      : alarm
        ? "alarm"
        : /^ah$|horizon|ladder|crosshair|^aim$|CRSSHAIR/i.test(key)
          ? "instrument"
          : "";
    if (node.className !== style) node.className = style;
    node.style.width = w ? 100 * w + "%" : "";
    node.style.height = w ? 100 * h + "%" : "";
  });
  arrange(root, rows);
}

// Additional instruments use the same sampled state as flight, never
// generated values for missing sensors.
function extraReading(key, s) {
  const fix = s.homeFix,
    angle = s.heading.y * deg - (s.powertrain.compassError??0),
    rc = s.sticks ?? {},
    ex = s.ext;
  const bearing = (x, z) => (Math.atan2(x, z) * deg + 360) % 360;
  const hdg = (((360 - angle) % 360) + 360) % 360;
  const temp = (n) => round(n) + "°C";
  const stick = (x, y) =>
    "(" + round((x ?? 0) * 100) + ", " + round((y ?? 0) * 100) + ")";
  const i = Number(key.at(-1)) - 1;
  if (key.startsWith("rpm"))
    return "M" + (i + 1) + " " + round(s.rps[i] * 60) + "rpm";
  if (key.startsWith("motor") && Number.isInteger(i))
    return "M" + (i + 1) + " " + percent(100 * s.outputs[i]);
  if (key.startsWith("heat"))
    return "M" + (i + 1) + " " + temp(s.powertrain.temp[i]);
  switch (key) {
    case "satellites":
      return "SAT " + (s.satCount ?? 0);
    case "hdop":
      return "HDOP " + (Number.isFinite(s.hdop) ? s.hdop.toFixed(2) : "—");
    case "vdop":
      return "VDOP " + (Number.isFinite(s.vdop) ? s.vdop.toFixed(2) : "—");
    case "pdop":
      return "PDOP " + (Number.isFinite(s.pdop) ? s.pdop.toFixed(2) : "—");
    case "gpsAltitude":
      return fix ? "GPS " + fix.height.toFixed(1) + "m" : "NO FIX";
    case "gpsSpeed":
      return fix ? "GPS " + fix.speed.toFixed(1) + "m/s" : "NO FIX";
    case "poiDistance":
      return !fix || !s.pin
        ? "PIN —"
        : "PIN " + round(s.pin.distanceTo(s.p)) + "m";
    case "poiHeight":
      return !fix || !s.pin
        ? "PIN —"
        : "PIN ALT " + round(s.pin.y - s.origin.y) + "m";
    case "poiDirection":
      return !fix || !s.pin
        ? "PIN —"
        : direction(bearing(s.pin.x - s.p.x, s.p.z - s.pin.z) - hdg) + " PIN";
    case "poiETA": {
      if (!fix || !s.pin) return "ETA —";
      const dx = s.pin.x - s.p.x,
        dn = s.p.z - s.pin.z,
        closing = dx * fix.ve + dn * fix.vn;
      return closing > 0
        ? "ETA " + clock(Math.min(35999, (dx * dx + dn * dn) / closing))
        : "ETA —";
    }
    case "rxInputs":
      return (
        "RC " +
        [rc.roll, rc.pitch, rc.throttle ?? rc.lift, rc.yaw]
          .map((x) => round(100 * (x ?? 0)))
          .join(" ")
      );
    case "vtxDelay":
      return (s.displayDelay ?? s.o.video) + "ms";
    case "txDistance":
      return "VTX " + round(s.p.distanceTo(s.origin)) + "m";
    case "vtxWarning":
      if (s.powertrain.videoHold > 0) return "VTX SUPPLY";
      return s.powertrain.videoScale < 1
        ? "VTX HOT"
        : s.videoPct < 30
          ? "VIDEO LOW"
          : "VTX OK";
    case "packOpen":
      return s.powertrain.open.toFixed(2) + "V OCV";
    case "ready":
      return s.crashStopped
        ? "STOPPED"
        : s.armed === false ? "DISARMED"
        : s.armed && !s.tick ? "ARMED"
        : !s.powered
          ? "OFF"
          : s.tick
            ? "FLYING"
            : "READY";
    case "inverted":
      return s.up.y < 0 ? "▼ INVERTED" : "▲";
    case "gpsFix":
      return !s.hw?.p.gps.g ? "GPS OFF" : fix ? "GPS FIX" : "NO FIX";
    case "homeVector":
      return !fix
        ? "NO FIX"
        : (fix.distance < 1
            ? "●"
            : direction(bearing(-fix.east, -fix.north) - hdg)) +
            " HOME " +
            round(fix.distance) +
            "m";
    case "gpsNE":
      return fix
        ? "N " + fix.north.toFixed(1) + " E " + fix.east.toFixed(1) + "m"
        : "NO FIX";
    case "course":
      return fix && fix.speed > 0.2
        ? "COG " + (round(bearing(fix.ve, fix.vn)) % 360) + "°"
        : "COG —";
    case "compassTape": {
      const ticks = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
      const j = round(hdg / 45);
      return (
        ticks[(j + 7) % 8] +
        " · " +
        ticks[j % 8] +
        " " +
        (round(hdg) % 360) +
        "° · " +
        ticks[(j + 1) % 8]
      );
    }
    case "linkDb":
      return round(ex?.dbm ?? -120 + 90 * (s.rxQuality ?? 1)) + "dBm";
    case "linkQuality":
      return "LQ " + percent(ex?.link ?? (s.rxQuality ?? 1) * 100);
    case "videoLink":
      return "VTX " + (s.videoPct == null ? "—" : percent(s.videoPct));
    case "stickL":
      return "L " + stick(rc.yaw, rc.throttle ?? rc.lift);
    case "stickR":
      return "R " + stick(rc.roll, rc.pitch);
    case "flightMode":
      return modeLabels[flightMode(s.o)];
    case "speedAir":
      return "AIR " + s.air.length().toFixed(1) + "m/s";
    case "windVector":
      return (
        direction(bearing(s.wind.x, -s.wind.z) - hdg) +
        " " +
        s.wind.length().toFixed(1) +
        "m/s"
      );
    case "altitudeAGL":
      return s.groundHeight == null
        ? "AGL —"
        : "AGL " + Math.max(0, s.p.y - s.groundHeight).toFixed(1) + "m";
    case "sinkRate":
      return s.v.y.toFixed(1) + "m/s";
    case "airTemp":
      return "AIR " + temp(s.airState.T - 273.15);
    case "tilt":
      return (
        "P " +
        round(s.heading.x * deg) +
        "° R " +
        round(-s.heading.z * deg) +
        "°"
      );
    case "yawRate":
      return "Y " + round(-s.sensor[1] * deg) + "°/s";
    case "rollRate":
      return "R " + round(-s.sensor[2] * deg) + "°/s";
    case "pitchRate":
      return "P " + round(-s.sensor[0] * deg) + "°/s";
    case "gLoad":
      return (Math.hypot(...s.acc) / 9.80665).toFixed(1) + "g";
    case "battery":
      return s.volts.toFixed(2) + "V";
    case "cellV":
      return (s.volts / s.f.cells).toFixed(2) + "V/cell";
    case "remaining":
      return "BAT " + percent(s.energy * 100);
    case "packTemp":
      return "BAT " + temp(s.powertrain.pack);
    case "currentA":
      return s.amps.toFixed(1) + "A";
    case "watts":
      return round(s.volts * s.amps) + "W";
    case "used":
      return round(s.meter.used) + "mAh";
    case "motorTemp":
      return "MOT " + temp(Math.max(...s.powertrain.temp));
    case "escTemp":
      return "ESC " + temp(s.powertrain.esc);
    case "vtxTemp":
      return "VTX " + temp(s.powertrain.vtx);
    case "vtxMw":
      return round(s.powertrain.rf * 1000) + "mW";
    case "damage":
      return "PROP " + percent(Math.max(...s.propWear) * 100);
    case "wash":
      return "WAKE " + percent((s.fx?.wash ?? 0) * 100);
    case "elapsed":
      return clock(s.t);
    case "mass":
      return round(s.mass * 1000) + "g";
    case "powerLimit":
      return s.powertrain.limited
        ? "PACK LIMIT"
        : s.clipped
          ? "MIX LIMIT"
          : "MIX OK";
    default:
      return null;
  }
}
export function display(s) {
  const family = s.ext?.f ?? "basic";
  const layout = s.o.osd?.[family];
  if (!(s.ext ? s.ext.c.overlay : layout?.overlay)) return [];
  const rows = nativeDisplay(s);
  if (!s.hw?.p.gps.compass || s.ledger?.gps?.[0]>=1) {
    for (let i = rows.length - 1; i >= 0; i--)
      if (
        /^(compass_bar|nheading|OSD[1-4]_(COMPASS|HEADING))$/.test(rows[i].key)
      )
        rows.splice(i, 1);
  }
  if (!layout) return rows;
  if (family === "inav") {
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i],
        key = r.key.startsWith("ladder") ? "ladder" : r.key;
      const pos = layout[key];
      if (!pos) continue;
      if (!pos[0]) {
        rows.splice(i, 1);
        continue;
      }
      const dynamic = ["home", "horizon", "ladder"].includes(key);
      r.x = pos[1] / 100 + (key === "home" ? r.x - 0.5 : 0);
      r.y = pos[2] / 100 + (dynamic ? r.y - 0.5 : 0);
    }
  }
  for (const key in layout) {
    if (key === "compassTape" && (!s.hw?.p.gps.compass || s.ledger?.gps?.[0]>=1)) continue;
    const entry = layout[key];
    if (!entry?.[0]) continue;
    const text = extraReading(key, s);
    if (text !== null)
      rows.push({
        key,
        x: entry[1] / 100,
        y: entry[2] / 100,
        text,
        angle: 0,
        alarm: key === "powerLimit" && text !== "MIX OK",
      });
  }
  return rows;
}
