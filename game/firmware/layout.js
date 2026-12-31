import {cleanHud} from "./hud.js";
import { place, reserve } from "./placement.js";
// The editor writes Betaflight's profile bit mask and Copter screen fields
// directly. INAV placement and extra instruments use simulator coordinates.
import {
  familyOf,
  registry,
  pack,
  unpack,
  resolve,
  clean,
} from "./registry.js";
import { receivers } from "../navigation.js";
import { screen } from "./display.js";
const inav = {
  name: "Pilot & craft",
  pack: "Battery",
  esc: "ESC",
  signal: "RSSI & link",
  dbm: "RSSI dBm",
  load: "Current & G",
  time: "Time",
  alt: "Altitude",
  dist: "Home distance",
  speed: "GPS speed",
  fix: "GPS coordinates",
  aim: "Crosshairs",
  horizon: "Artificial horizon",
  home: "Home marker",
  direction: "Home direction",
  stats: "Flight stats",
  left: "Left sidebar",
  right: "Right sidebar",
  arm: "Flight mode at launch",
  message: "System message",
  ladder: "Pitch ladder",
};
const common = {
  hdop: "GPS HDOP",
  vdop: "GPS VDOP",
  pdop: "GPS PDOP",
  satellites: "GPS satellites",
  gpsAltitude: "GPS altitude",
  gpsSpeed: "GPS ground speed",
  poiDistance: "Pin distance",
  poiDirection: "Pin direction",
  poiETA: "Pin ETA",
  poiHeight: "Pin altitude",
  rxInputs: "RC channels",
  vtxDelay: "Video delay",
  txDistance: "Video link distance",
  vtxWarning: "VTX warnings",
  packOpen: "Resting voltage",
  ready: "Flight status",
  inverted: "Inversion indicator",
  gpsFix: "GPS status",
  homeVector: "Home bearing & range",
  gpsNE: "GPS north / east",
  course: "GPS course",
  compassTape: "Compass tape",
  linkDb: "RSSI dBm",
  linkQuality: "Link quality",
  videoLink: "Video signal",
  stickL: "Left stick",
  stickR: "Right stick",
  flightMode: "Flight mode",
  speedAir: "Airspeed",
  windVector: "Wind",
  altitudeAGL: "Height above terrain",
  sinkRate: "Climb rate",
  airTemp: "Air temperature",
  tilt: "Pitch & roll",
  yawRate: "Yaw rate",
  rollRate: "Roll rate",
  pitchRate: "Pitch rate",
  gLoad: "G force",
  battery: "Pack voltage",
  cellV: "Average cell",
  remaining: "Charge left",
  packTemp: "Battery temperature",
  currentA: "Battery current",
  watts: "Power",
  used: "Consumed charge",
  motorTemp: "Hottest motor",
  escTemp: "ESC temperature",
  vtxTemp: "VTX temperature",
  vtxMw: "VTX power",
  damage: "Prop damage",
  wash: "Wake exposure",
  elapsed: "Flight timer",
  mass: "Takeoff mass",
  powerLimit: "Motor saturation",
  ...Object.fromEntries(
    [1, 2, 3, 4].flatMap((i) => [
      ["rpm" + i, "Motor " + i + " RPM"],
      ["motor" + i, "Motor " + i + " output"],
      ["heat" + i, "Motor " + i + " temperature"],
    ]),
  ),
};
const pretty = {
  ah: "Artificial horizon",
  ah_sbar: "Horizon sidebars",
  vbat: "Battery voltage",
  tim_1: "Timer 1",
  tim_2: "Timer 2",
  nheading: "Heading",
  nvario: "Vertical speed",
  rssi_dbm: "RSSI dBm",
  home_dir: "Home direction",
  home_dist: "Home distance",
  pit_ang: "Pitch angle",
  rol_ang: "Roll angle",
  flymode: "Flight mode",
  mah_drawn: "mAh drawn",
  esc_tmp: "ESC temperature",
  gps_sats: "GPS satellites · firmware",
  gps_lat: "GPS latitude",
  gps_lon: "GPS longitude",
  HOMEDIR: "Home direction",
  HOMEDIST: "Home distance",
  GPSLAT: "GPS latitude",
  GPSLONG: "GPS longitude",
  CRSSHAIR: "Crosshairs",
  GSPEED: "Ground speed",
  AVGCELLV: "Average cell voltage",
  FLTMODE: "Flight mode",
};
const name = (k) =>
  pretty[k] ??
  k
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\b(Gps|Rssi|Rpm|Pid|Vtx|Esc)\b/g, (s) => s.toUpperCase());
export const types = {
  bf: Object.fromEntries(
    Object.keys(registry.bf)
      .filter((k) => k.endsWith("_pos"))
      .map((k) => [k.slice(4, -4), name(k.slice(4, -4))]),
  ),
  ap: Object.fromEntries(
    Object.keys(registry.ap)
      .filter((k) => /^OSD1_.*_EN$/.test(k))
      .map((k) => [k.slice(5, -3), name(k.slice(5, -3))]),
  ),
  inav,
  basic: {},
};
const limit = (n, max) => Math.max(0, Math.min(max, Math.round(n)));
export function cleanLayout(raw) {
  const out = {};
  if(raw?.hud) out.hud=cleanHud(raw.hud);
  for (const f of Object.keys(types)) {
    if (!raw?.[f]) continue;
    const data = (out[f] = {});
    if (f === "basic") data.overlay = !!raw[f].overlay;
    for (const [key, row] of Object.entries(raw[f])) {
      if (
        !(
          Object.hasOwn(common, key) ||
          (f === "inav" && Object.hasOwn(inav, key))
        ) ||
        !Array.isArray(row) ||
        !row.every(Number.isFinite) ||
        row.length !== 3
      )
        continue;
      data[key] = [+!!row[0], limit(row[1], 100), limit(row[2], 100)];
    }
  }
  return out;
}
export function layout(config, page) {
  const f = familyOf(config) ?? "basic",
    ext = clean(config.extensions),
    osd = cleanLayout(config.osd);
  const custom = (osd[f] ??= {}),
    values = (ext[f] ??= {}),
    c = f === "basic" ? custom : resolve(f, values);
  const ap = f === "ap",
    bf = f === "bf";
  const prefix = ap ? screen(c) : null;
  const bank = page ?? (ap ? Number(prefix?.[3] ?? 1) : bf ? c.osd_profile : 1);
  const rows = [];
  const compass = receivers[Number(config.parts?.gps?.split("-")[1]) - 1]?.[5];
  const mask = 1 << (bank - 1);
  const prefixKey = "OSD" + bank + "_";
  const offsetX = (c.OSD_H_OFFSET - 32) * 0.1,
    offsetY = (c.OSD_V_OFFSET - 16) * 0.1;
  function entry(id, title, enabled, x, y, store, extra = false) {
    if (
      !compass &&
      ["compass_bar", "COMPASS", "compassTape", "nheading", "HEADING"].includes(
        id,
      )
    )
      return;
    const row = { id, title, on: !!enabled, x, y, extra };
    row.edit = (on, x = row.x, y = row.y) => {
      row.on = !!on;
      row.x = limit(x, 100);
      row.y = limit(y, 100);
      store(+row.on, row.x, row.y);
    };
    rows.push(row);
  }
  for (const [key, title] of Object.entries(types[f])) {
    if (bf) {
      const id = "osd_" + key + "_pos",
        [x, y, bits, variant] = unpack(c[id]);
      entry(
        key,
        title,
        bits & mask,
        (100 * x) / 64,
        (100 * y) / 32,
        (on, x, y) => {
          values[id] = pack(
            limit(0.64 * x, 63),
            limit(0.32 * y, 31),
            on ? bits | mask : bits & ~mask,
            variant,
          );
        },
      );
    } else if (ap) {
      const id = prefixKey + key + "_";
      entry(
        key,
        title,
        c[id + "EN"],
        ((c[id + "X"] + offsetX) * 100) / 60,
        ((c[id + "Y"] + offsetY) * 100) / 22,
        (on, x, y) => {
          values[id + "EN"] = on;
          values[id + "X"] = limit(0.6 * x - offsetX, 59);
          values[id + "Y"] = limit(0.22 * y - offsetY, 21);
        },
      );
    } else {
      const enabled =
        {
          home: c.osd_hud_homepoint,
          direction: c.osd_hud_homing,
          stats: c.stats,
          left: c.osd_sidebar_height,
          right: c.osd_sidebar_height,
          ladder: c.osd_ahi_pitch_interval,
          arm: c.osd_arm_screen_display_time,
        }[key] ?? 1;
      const [on, x, y] = custom[key] ?? [enabled, ...inavPosition(key)];
      entry(key, title, on, x, y, (on, x, y) => {
        custom[key] = [on, x, y];
        if (on) {
          const field = {
            home: "osd_hud_homepoint",
            direction: "osd_hud_homing",
            stats: "stats",
            left: "osd_sidebar_height",
            right: "osd_sidebar_height",
            ladder: "osd_ahi_pitch_interval",
            arm: "osd_arm_screen_display_time",
          }[key];
          if (field && !c[field])
            values[field] =
              field === "osd_arm_screen_display_time"
                ? 2000
                : field === "osd_ahi_pitch_interval"
                  ? 10
                  : 1;
        }
      });
    }
  }
  for (const [key, title] of Object.entries(common)) {
    const [on, x, y] = custom[key] ?? [0, 50, 70];
    entry(key, title, on, x, y, (on, x, y) => (custom[key] = [on, x, y]), true);
  }
  return {
    f,
    bank,
    rows,
    enabled: !!c.overlay,
    active: ap ? prefix === prefixKey : true,
    osd,
    extensions: ext,
    enable(on) {
      if (f === "basic") custom.overlay = !!on;
      else values.overlay = +!!on;
    },
    select(n) {
      if (bf) values.osd_profile = n;
      if (ap && n !== Number(prefix?.[3])) {
        const key = "OSD" + n + "_";
        values[key + "ENABLE"] = 1;
        // Respect the configured PWM ranges. If higher priority screens
        // fully cover this range, disable only the overlapping ones.
        const lo = c[key + "CHAN_MIN"],
          hi = c[key + "CHAN_MAX"];
        if (hi <= lo) return;
        const next = { ...c, ...values };
        for (let i = lo; i < hi; i++) {
          next.pwm = i;
          if (screen(next) === key) {
            values.pwm = i;
            return;
          }
        }
        const pwm = (values.pwm = Math.floor((lo + hi) / 2));
        for (let i = n + 1; i <= 4; i++) {
          const k = "OSD" + i + "_";
          if (
            c[k + "ENABLE"] &&
            c[k + "CHAN_MIN"] <= pwm &&
            pwm < c[k + "CHAN_MAX"]
          )
            values[k + "ENABLE"] = 0;
        }
      }
    },
  };
}
function inavPosition(key) {
  const table = {
    name: [4, 5],
    pack: [4, 10],
    esc: [4, 15],
    signal: [96, 5],
    dbm: [96, 10],
    load: [96, 15],
    time: [50, 5],
    alt: [4, 55],
    dist: [4, 63],
    speed: [96, 55],
    fix: [50, 95],
    direction: [50, 73],
    arm: [50, 31],
    message: [50, 24],
    left: [30, 50],
    right: [70, 50],
    stats: [50, 88],
  };
  return table[key] ?? [50, 50];
}
export function editOSD(config, apply) {
  const el = document.createElement("dialog");
  el.className = "layoutEditor";
  document.body.append(el);
  let observer;
  el.addEventListener(
    "close",
    () => {
      observer?.disconnect();
      el.remove();
    },
    { once: true },
  );
  let model = layout(config),
    chosen = null,
    query = "";
  function draw() {
    const { rows, enabled, bank, f } = model;
    chosen =
      rows.find((r) => r.id === chosen?.id) ??
      rows.find((r) => r.on) ??
      rows[0];
    el.innerHTML = `<header><b>OSD</b><label><input id="showOSD" type="checkbox" ${enabled ? "checked" : ""}> Show in flight</label>
    ${["ap", "bf"].includes(f) ? `<select aria-label="OSD page" id="osdBank">${Array.from({ length: f === "ap" ? 4 : 3 }, (_, i) => `<option value="${i + 1}" ${bank === i + 1 ? "selected" : ""}>${f === "ap" ? "Screen" : "Profile"} ${i + 1}</option>`).join("")}</select>` : ""}
    <button id="cancelOSD">Cancel</button><button id="applyOSD">Apply</button></header>
    <div class="osdWorkspace"><section><input id="findOSD" type="search" placeholder="Find an instrument" aria-label="Search OSD">
    <div class="osdRows"></div></section>
    <section><div class="osdCanvas" aria-label="Instrument positions"></div><div class="osdMove"></div>
    <small>${!model.active ? "Screen inactive. Check the PWM ranges in OSD." : "Drag a label or tap to position. Apply, then save the tune."}</small></section></div>`;
    const get = (id) => el.querySelector("#" + id);
    get("cancelOSD").onclick = () => el.close();
    get("applyOSD").onclick = () => {
      el.close();
      apply(model.osd, clean(model.extensions));
    };
    get("showOSD").onchange = (e) => model.enable(e.target.checked);
    if (get("osdBank"))
      get("osdBank").onchange = (e) => {
        const page = +e.target.value;
        model.select(page);
        model = layout(
          { ...config, osd: model.osd, extensions: model.extensions },
          page,
        );
        draw();
      };
    const list = el.querySelector(".osdRows"),
      canvas = el.querySelector(".osdCanvas"),
      move = el.querySelector(".osdMove");
    function render() {
      const visible = rows.filter((r) =>
        (r.id + " " + r.title).toLowerCase().includes(query.toLowerCase()),
      );
      const scroll = list.scrollTop;
      list.innerHTML =
        visible
          .map(
            (r) =>
              `<div class="${chosen === r ? "selected" : ""}"><input type="checkbox" aria-label="Show ${r.title}" data-on="${r.id}" ${r.on ? "checked" : ""}><button data-row="${r.id}">${r.title}${r.extra ? " · Sim" : ""}</button></div>`,
          )
          .join("") || "<small>No matches</small>";
      list.scrollTop = scroll;
      canvas.innerHTML = rows
        .filter((r) => r.on || chosen === r)
        .map(
          (r) =>
            `<span data-row="${r.id}" class="${chosen === r ? "selected" : ""}">${r.title}</span>`,
        )
        .join("");
      positionLabels();
      move.innerHTML = `<strong>${chosen.title}</strong>${["x", "y"].map((v) => `<label>${v.toUpperCase()} <input type="number" min="0" max="100" aria-label="OSD ${v}" value="${Math.round(chosen[v])}" data-move="${v}">%</label>`).join("")}`;
    }
    function positionLabels() {
      if (drag || !canvas.clientWidth) return;
      const area = {
        left: 0,
        top: 0,
        right: canvas.clientWidth,
        bottom: canvas.clientHeight,
      };
      const used = [];
      const labels = Array.from(canvas.children, (node) => ({
        node,
        row: rows.find((r) => r.id === node.dataset.row),
        w: node.offsetWidth,
        h: node.offsetHeight,
      }));
      labels.sort(
        (a, b) => Number(b.row === chosen) - Number(a.row === chosen),
      );
      for (const { node, row, w, h } of labels) {
        const x =
          (row.x * area.right) / 100 -
          w * (row.x < 28 ? 0 : row.x > 72 ? 1 : 0.5);
        const y = (row.y * area.bottom) / 100 - h / 2;
        const box = place(area, used, x, y, w, h);
        node.hidden = !box;
        if (!box) continue;
        reserve(used, box);
        node.style.left = box.left + "px";
        node.style.top = box.top + "px";
      }
    }
    get("findOSD").value = query;
    get("findOSD").oninput = (e) => {
      query = e.target.value;
      render();
    };
    function change(on, x, y) {
      if (on) {
        model.enable(true);
        get("showOSD").checked = true;
        if (
          !chosen.on &&
          x === undefined &&
          ((!chosen.x && !chosen.y) || chosen.extra)
        ) {
          x = 50;
          y = 70;
          for (
            let i = 0;
            i < 30 &&
            rows.some(
              (r) => r.on && Math.abs(r.x - x) < 18 && Math.abs(r.y - y) < 6,
            );
            i++
          ) {
            x = [6, 50, 94][i % 3];
            y = 8 + 9 * Math.floor(i / 3);
          }
        }
      }
      chosen.edit(on, x, y);
      render();
    }
    list.onchange = (e) => {
      chosen = rows.find((r) => r.id === e.target.dataset.on);
      change(e.target.checked);
      list
        .querySelector('[data-on="' + chosen.id + '"]')
        .focus({ preventScroll: true });
    };
    list.onclick = (e) => {
      if (e.target.dataset.row) {
        chosen = rows.find((r) => r.id === e.target.dataset.row);
        render();
      }
    };
    move.onchange = (e) => {
      if (e.target.value === "") return;
      const k = e.target.dataset.move;
      change(
        true,
        k === "x" ? +e.target.value : chosen.x,
        k === "y" ? +e.target.value : chosen.y,
      );
    };
    let drag = null;
    const point = (e) => {
      const b = canvas.getBoundingClientRect();
      return [
        ((e.clientX - b.left) * 100) / b.width,
        ((e.clientY - b.top) * 100) / b.height,
      ];
    };
    canvas.onpointerdown = (e) => {
      if (drag || e.button !== 0) return;
      const row = rows.find((r) => r.id === e.target.dataset.row);
      if (row) chosen = row;
      const [x, y] = point(e);
      const label = row && e.target.getBoundingClientRect();
      const bounds = canvas.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        x,
        y,
        dx: row
          ? (100 * (label.left + label.width / 2 - e.clientX)) / bounds.width
          : 0,
        dy: row
          ? (100 * (label.top + label.height / 2 - e.clientY)) / bounds.height
          : 0,
        original: row,
      };
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    };
    canvas.onpointermove = (e) => {
      if (e.pointerId !== drag?.id) return;
      const [x, y] = point(e);
      const label = canvas.querySelector('[data-row="' + chosen.id + '"]');
      label.style.transform = "translate(-50%,-50%)";
      label.style.left = limit(x + drag.dx, 100) + "%";
      label.style.top = limit(y + drag.dy, 100) + "%";
    };
    canvas.onpointerup = (e) => {
      if (e.pointerId !== drag?.id) return;
      const [x, y] = point(e),
        { dx, dy, original, x: x0, y: y0 } = drag;
      drag = null;
      if (original && Math.hypot(x - x0, y - y0) < 0.5) {
        render();
        return;
      }
      change(true, x + dx, y + dy);
    };
    canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
      if (e.pointerId === drag?.id) {
        drag = null;
        render();
      }
    };
    render();
    observer?.disconnect();
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        if (!drag) render();
      });
      observer.observe(canvas);
    }
  }
  el.showModal();
  draw();
}
