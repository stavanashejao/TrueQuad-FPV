import { timer } from "./display.js";
import { clean } from "./registry.js";
// Separate from the high-rate lab recorder. Bound allocation in long flights.
const groups = {
  attitude: 3,
  gps: 4,
  alt: 16,
  rc: 64,
  gyro: 128,
  acc: 128,
  gyrounfilt: 1 << 17,
  bat: 512,
  motors: 1024,
  pids: 4096,
  rpm: 32768,
  setpoint: 16,
  rssi: 64,
};
export function policy(f, c, armed, prior = false, elapsed = 0) {
  const channels = Object.keys(groups).filter((k) =>
    f === "ap" ? c.LOG_BITMASK & groups[k] : !c["blackbox_disable_" + k],
  );
  const rate =
    f === "ap"
      ? Math.min(480, c.LOG_FILE_RATEMAX || 480)
      : f === "inav"
        ? 480 * Math.min(1, c.blackbox_rate_num / c.blackbox_rate_denom)
        : 480 / 2 ** c.blackbox_sample_rate;
  const run =
    f === "bf"
      ? c.blackbox_mode === 2 || (armed && c.blackbox_mode === 0)
      : f === "ap"
        ? armed || !!c.LOG_DISARMED
        : armed ||
          c.blackbox_arm_control === -1 ||
          (prior && elapsed < c.blackbox_arm_control);
  return {
    run: run && channels.length > 0,
    channels,
    rate,
    precision: c.blackbox_high_resolution ? 6 : 3,
  };
}
// Only read enabled channels. Copy rounded values straight into each
// snapshot so the flight log never aliases the solver's mutable buffers.
function row(s, channels, precision, armed) {
  const ex = s.ext, rc = ex.rc;
  const sampled = s.homeFix !== undefined;
  const fix = sampled ? s.homeFix : ex.nav.fix;
  const factor = precision === 6 ? 1e6 : 1000;
  const round = (v) => v == null ? null : Math.round(v * factor) / factor;
  const packet = {
    time: Math.round((s.t + s.powertrain.idleTime) * 1e6) / 1e6,
    armed,
  };
  for (const key of channels) {
    switch (key) {
      case "attitude":
        packet.attitude = [round(s.heading.x), round(s.heading.y), round(s.heading.z)];
        break;
      case "gps":
        packet.gps = sampled || ex.f === "ap"
          ? [round(fix?.north), round(fix?.east), round(fix?.height)]
          : [round(s.origin.z - s.p.z), round(s.p.x - s.origin.x), round(s.p.y - s.origin.y)];
        if (ex.f === "bf" && sampled) {
          packet.gpsSpeed = fix ? round(Math.hypot(fix.vn, fix.ve, ex.c.gps_use_3d_speed ? fix.up : 0)) : null;
        }
        break;
      case "alt":
        packet.alt = [round(ex.f === "ap" ? ex.nav.alt : s.p.y - s.origin.y)];
        break;
      case "rc":
        packet.rc = [round(rc?.roll ?? 0), round(rc?.pitch ?? 0),
          round(rc?.yaw ?? 0), round(rc?.throttle ?? s.throttle)];
        break;
      case "bat":
        packet.bat = [round(s.meter.display), round(s.meter.used), round(ex.current)];
        break;
      case "pids":
        packet.pids = [];
        for (const terms of s.terms)
          for (const value of terms) packet.pids.push(round(value));
        break;
      case "rssi":
        packet.rssi = [round(ex.rssi)];
        break;
      default: {
        const values = key === "gyro" ? s.sensor
          : key === "gyrounfilt" ? s.gyroDelay[(s.tick + s.gyroDelay.length - 1) % s.gyroDelay.length]
          : key === "motors" ? s.outputs
          : key === "rpm" ? s.rps
          : s[key];
        const result = packet[key] = [];
        const rotor = key === "rpm" || key === "motors";
        for (let i = 0; i < values.length; i++)
          result.push(rotor && !armed ? 0 : round(key === "rpm" ? 60 * values[i] : values[i]));
      }
    }
  }
  return packet;
}
export class FlightLog {
  constructor(size = 4096) {
    this.size = size;
    this.rows = [];
    this.total = 0;
    this.next = 0;
  }
  push(s, armed) {
    if (!s.ext) return;
    const ex = s.ext,
      now = s.t + s.powertrain.idleTime;
    if (armed) this.last = now;
    if (this.config !== ex.c || this.armed !== armed) {
      this.config = ex.c;
      this.armed = armed;
      this.plan = policy(ex.f, ex.c, armed, this.last != null);
      this.next = now;
    }
    const plan = this.plan;
    ex.recording =
      plan.run &&
      (armed ||
        ex.f !== "inav" ||
        ex.c.blackbox_arm_control < 0 ||
        now - this.last <= ex.c.blackbox_arm_control + 1e-8);
    if (!ex.recording || now + 1e-8 < this.next) return;
    this.rows[this.total++ % this.size] = row(
      s,
      plan.channels,
      plan.precision,
      armed,
    );
    this.next = Math.max(now, this.next + 1 / plan.rate);
  }
  finish(s) {
    if (!s.ext || this.finished) return;
    this.finished = true;
    // A collision can end the run before the usual tick recorder executes.
    if (this.last !== s.t + s.powertrain.idleTime) this.push(s, s.armed ?? true);
    const seconds = s.ext.f === "inav" ? s.ext.c.blackbox_arm_control : 0;
    s.ext.recording = false;
    if (!(seconds > 0)) return;
    // A separate stationary power trace keeps post-flight energy and heat
    // changes out of the frozen replay, wear ledger and pilot statistics.
    const copy = (x) =>
      Object.assign(Object.create(Object.getPrototypeOf(x)), x);
    const powertrain = copy(s.powertrain);
    powertrain.temp = s.powertrain.temp.slice();
    const idle = {
      ...s,
      tick: 0,
      armed: false,
      throttle: 0,
      powertrain,
      meter: copy(s.meter),
      ext: { ...s.ext, rc: {} },
      sensor: [0, 0, 0],
      acc: s.up.clone().multiplyScalar(9.80665).toArray(),
      gyroDelay: [[0, 0, 0]],
      setpoint: [0, 0, 0],
      terms: s.terms.map(() => [0, 0, 0]),
    };
    for (let j = 0; j < seconds * 20 && idle.energy > 0; j++) {
      idle.powertrain.idle(idle, 0.05);
      idle.meter.update(idle, 0.05);
      this.push(idle, false);
    }
  }
  view() {
    const i = this.total % this.size;
    return this.total <= this.size
      ? this.rows.slice()
      : this.rows.slice(i).concat(this.rows.slice(0, i));
  }
}
const archive = [];
export function archiveLog(log, c, store = archive) {
  if (!log.total) return;
  store.unshift({
    rows: log.view(),
    view() {
      return this.rows;
    },
  });
  store.splice(Math.min(c.LOG_MAX_FILES ?? 10, 500));
  // Keep only recent samples under memory pressure on small phones.
  let budget = 16384;
  for (const entry of store) {
    if (!entry) continue;
    if (entry.rows.length > budget) entry.rows = entry.rows.slice(-budget);
    budget -= entry.rows.length;
    if (budget === 0) {
      store.splice(store.indexOf(entry) + 1);
      break;
    }
  }
  return store.length;
}
// Android 1.5 predates the native JSON file picker. WebView also blocks
// blob downloads. Offer an explicit local copy in the current dialog.
export function copyLog(container, json, clipboard) {
  container.querySelector("[data-log-copy]")?.remove();
  const doc = container.ownerDocument;
  const box = doc.createElement("div");
  box.dataset.logCopy = "";
  const field = doc.createElement("textarea");
  field.setAttribute("aria-label", "Synthetic telemetry JSON");
  field.spellcheck = false;
  field.wrap = "off";
  field.readOnly = true;
  field.value = json;
  const copy = doc.createElement("button");
  copy.className = "btn";
  copy.textContent = "Copy JSON";
  const status = doc.createElement("p");
  status.setAttribute("role", "status");
  status.textContent =
    "Android 1.5 supports copying this log. Paste it into a local text file and save as .json.";
  copy.onclick = async () => {
    try {
      await clipboard.writeText(json);
      status.textContent = "Synthetic log copied.";
    } catch {
      field.focus();
      field.select();
      status.textContent =
        "Text selected. Touch and hold the selection, then choose Copy.";
    }
  };
  box.append(status, field, copy);
  container.append(box);
  box.scrollIntoView?.({ block: "nearest" });
}
export function download(log) {
  const json = JSON.stringify({
    synthetic: true,
    units:
      "s, rad, rad/s, m, m/s², V, mAh, A, rpm, normalized commands, RSSI %",
    axes: "body pitch, yaw, roll · RC roll, pitch, yaw, throttle",
    samples: log.view(),
  });
  if (globalThis.ApexPhotos?.saveTelemetry)
    return globalThis.ApexPhotos.saveTelemetry(json);
  if (globalThis.ApexPhotos)
    return copyLog(
      document.querySelector("#popup .body"),
      json,
      navigator.clipboard,
    );
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.href = url;
  a.download = "truequad-virtual-log.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function downloadRecord(log, n) {
  if (n < 0) download(log);
  else if (archive[n]) download(archive[n]);
}
export function totals(s) {
  const { c, f, distance } = s.ext;
  const t = Math.floor(s.t),
    d = Math.floor(distance);
  if (
    f === "bf" &&
    c.stats_min_armed_time_s >= 0 &&
    t >= c.stats_min_armed_time_s &&
    (!c.stats_save_move_limit ||
      (Math.max(...s.sensor.map(Math.abs)) * 180) / Math.PI <
        c.stats_save_move_limit)
  )
    return {
      stats_total_flights: c.stats_total_flights + 1,
      stats_total_time_s: c.stats_total_time_s + t,
      stats_total_dist_m: c.stats_total_dist_m + d,
      stats_mah_used: Math.floor(s.meter.used),
    };
  if (f === "inav" && c.stats)
    return {
      stats_flight_count: c.stats_flight_count + 1,
      stats_total_time: c.stats_total_time + t,
      stats_total_dist: c.stats_total_dist + d,
      stats_total_energy: c.stats_total_energy + Math.floor(s.meter.usedWh),
    };
  return {};
}
export function saveRecords(o, s, log) {
  if (!s.ext) return;
  const { f, c } = s.ext;
  if (f === "ap" && c.MOT_HOVER_LEARN === 2 && o.altTune?.family === "ap")
    o.altTune.values.MOT_THST_HOVER = s.alt.c.MOT_THST_HOVER;
  const delta = totals(s);
  if (Object.keys(delta).length)
    o.extensions = clean({
      ...o.extensions,
      [f]: { ...o.extensions?.[f], ...delta },
    });
  if (log) {
    log.finish(s);
    archiveLog(log, c);
  }
}
export function lap(ex, t) {
  const l = (ex.laps ??= { last: 0, history: [], min: Infinity });
  l.prev = (t - l.last).toFixed(2) + "s";
  l.history.push(t - l.last);
  l.last = t;
  if (l.history.length >= 3) {
    l.min = Math.min(
      l.min,
      l.history.slice(-3).reduce((a, b) => a + b, 0),
    );
    l.best = l.min.toFixed(2) + "s";
  }
}
export function collect(s) {
  const ex = s.ext;
  if (!ex || ex.f !== "bf") return;
  const p = (ex.peak ??= {
    speed: 0,
    dist: 0,
    low: Infinity,
    rssi: 100,
    amps: 0,
    alt: 0,
    g: 0,
    temp: 0,
    rpm: 0,
    lq: 100,
    dbm: 0,
    throttle: 0,
    n: 0,
    full: 0,
    segments: 0,
  });
  p.speed = Math.max(p.speed, s.v.length());
  p.dist = Math.max(p.dist, s.p.distanceTo(s.origin));
  p.alt = Math.max(p.alt, s.p.y - s.origin.y);
  p.low = Math.min(p.low, s.meter.display);
  p.rssi = Math.min(p.rssi, ex.rssi);
  p.amps = Math.max(p.amps, ex.current);
  p.g = Math.max(p.g, Math.hypot(...s.acc) / 9.80665);
  p.temp = Math.max(p.temp, s.powertrain.esc);
  p.rpm = Math.max(p.rpm, 60 * Math.max(...s.rps));
  p.lq = Math.min(p.lq, ex.link ?? 100);
  p.dbm = Math.min(p.dbm, ex.dbm ?? 0);
  p.n++;
  p.throttle += s.throttle;
  if (s.throttle > 0.99) {
    p.full += ex.h;
    if (!p.high) p.segments++;
  }
  p.high = s.throttle > 0.99;
}
export function report(s, page = 0) {
  const { c, f, nav, current, peak: p } = s.ext;
  const base = [
    current.toFixed(2) + " A",
    s.meter.used.toFixed(1) + " mAh",
    s.ext.rssi.toFixed(1) + "% RSSI",
  ];
  if (f === "ap") {
    const fix = nav.fix;
    return base.concat([
      "Baro " + nav.alt.toFixed(2) + " m",
      nav.sats + " satellites",
      fix
        ? "GPS altitude " +
          fix.height.toFixed(2) +
          " m ± " +
          fix.accuracy +
          " m · climb " +
          fix.up.toFixed(2) +
          " m/s"
        : "No fix",
      "Hover " + s.alt.c.MOT_THST_HOVER.toFixed(4),
    ]);
  }
  if (f === "inav") {
    const metric = c.osd_stats_show_metric_efficiency || c.osd_units === 1;
    const energy = c.osd_stats_energy_unit
        ? s.meter.usedWh / 1000
        : s.meter.used,
      unit = c.osd_stats_energy_unit ? "Wh" : "mAh";
    const dist = Math.max(0.001, s.ext.distance / (metric ? 1000 : 1609.344));
    const pages = [
      [
        energy.toFixed(2) + " " + unit,
        (energy / dist).toFixed(2) + " " + unit + (metric ? "/km" : "/mi"),
      ],
      [
        c.stats_flight_count + " flights",
        c.stats_total_time + " s",
        c.stats_total_dist + " m",
        c.stats_total_energy + " mWh",
      ],
    ];
    return base.concat([c.name, c.pilot_name], pages[page], pages[1 - page]);
  }
  const labels = [
    null,
    timer(c.osd_tim1, s).text,
    timer(c.osd_tim2, s).text,
    p?.speed + " m/s",
    p?.dist + " m",
    p?.low,
    s.meter.display,
    s.meter.display,
    p?.rssi + "% RSSI",
    p?.amps + " A",
    s.meter.used + " mAh",
    p?.alt + " m",
    s.ext.recording ? "REC" : "OFF",
    null,
    p?.g + " g",
    p?.temp + "°C",
    p?.rpm + " rpm",
    p?.lq + "% LQ",
    s.ext.distance + " m",
    null,
    c.stats_total_flights + " flights",
    c.stats_total_time_s + " s",
    c.stats_total_dist_m + " m",
    p?.dbm + " dBm",
    s.meter.usedWh / 1000 + " Wh",
    null,
    s.ext.laps?.best,
    s.ext.laps?.prev,
    p?.full + " s full",
    p?.segments + " full throttle entries",
    p?.n ? (100 * p.throttle) / p.n + "% throttle" : null,
  ];
  const names = [
    "",
    "Timer 1",
    "Timer 2",
    "Top speed",
    "Range",
    "Minimum",
    "End",
    "Battery",
    "Minimum",
    "Peak",
    "Used",
    "Peak",
    "Log",
    "",
    "Peak",
    "ESC",
    "Peak",
    "Minimum",
    "Travel",
    "",
    "Total",
    "Total",
    "Total",
    "Minimum",
    "Used",
    "",
    "3 splits",
    "Last split",
    "Time",
    "Count",
    "Average",
  ];
  const stats = labels.map((v, i) => {
    if (
      v == null ||
      !(c.osd_stat_bitmask & (1 << i)) ||
      String(v).includes("undefined")
    )
      return "";
    const value =
      i >= 5 && i <= 7
        ? (v / (c.osd_stat_avg_cell_value ? s.meter.cells : 1)).toFixed(2) +
          " V"
        : String(v).replace(/(\.\d\d)\d+/g, "$1");
    return names[i] + " " + value;
  });
  return base
    .concat(
      [
        c.craft_name,
        c.pilot_name,
        c.profile_name,
        c.rateprofile_name,
        c.battery_profile_name,
        "Last pack " + c.stats_mah_used + " mAh",
      ],
      stats,
    )
    .filter(Boolean);
}
export function instrumentsPanel(s, btn) {
  const ex = s.sim.ext;
  if (!ex) return "";
  const rate = ex.c.osd_stats_page_auto_swap_time;
  const pages = [0, 1].map((i) => report(s.sim, i).join(" · "));
  return (
    "<details><summary>Virtual instruments & logs</summary><p>" +
    pages[0] +
    "</p>" +
    (rate ? "<p>Stats cycle every " + rate + " s during flight</p>" : "") +
    (s.firmwareLog?.total
      ? btn(
          (globalThis.ApexPhotos && !globalThis.ApexPhotos.saveTelemetry
            ? "View synthetic JSON · "
            : "Export synthetic log · ") +
            s.firmwareLog.rows.length +
            " samples",
          "virtualLog:-1",
        )
      : "") +
    (archive.length
      ? "<details><summary>Recent flight logs · this session</summary>" +
        archive
          .slice(0, ex.c.LOG_MAX_FILES ?? 10)
          .map((log, n) =>
            btn(
              "Flight −" + (n + 1) + " · " + log.rows.length + " samples",
              "virtualLog:" + n,
            ),
          )
          .join("") +
        "</details>"
      : "") +
    "</details>"
  );
}
