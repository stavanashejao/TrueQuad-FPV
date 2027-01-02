// Pictures for the firmware editors. Every drawing reads the same draft values
// that Save writes, so a graph always shows what the quad will fly with.
import bands from "../firmware/bands.json" with { type: "json" };
import { activeRotors } from "../garage/rotors.js";
import { layout } from "../firmware/layout.js";
import { modesFor, flightMode, flightModes } from "../flight-controls.js";
import { policy, receivers } from "../navigation.js";
import { frames } from "../physics.js";
import { byId } from "../garage/parts.js";
import { axes, rate, throttleCurve } from "./profile.js";
export const tones = {
  bf: { accent: "#ffbb00", text: "#e8e8ea", grid: "#4a4a50", panel: "#1b1b1d", dark: true },
  inav: { accent: "#37a8db", text: "#444", grid: "#d5d5d5", panel: "#fbfbfb", dark: false },
  ap: { accent: "#94c11f", text: "#eee", grid: "#555", panel: "#1f2021", dark: true },
};
const axisColors = { bf: ["#e24761", "#49c747", "#477ac7"], inav: ["#d6373c", "#3ea43e", "#2f79c4"], ap: ["#f0605a", "#7fd24a", "#5b9cff"] };
const channelNames = ["Roll", "Pitch", "Yaw", "Throttle", "AUX 1", "AUX 2", "AUX 3", "AUX 4"];
const channelColors = ["#f1453d", "#673fb4", "#2b98f0", "#1fbcd2", "#159588", "#50ae55", "#cdda49", "#fdc02f"];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const f1 = (x) => (+x).toFixed(1);
export const slot = (kind, extra = "", tag = "div") =>
  `<${tag} class="viz viz-${kind}" data-viz="${kind}" ${extra}></${tag}>`;
const live = (kind, label) => `<canvas class="viz viz-${kind}" data-live="${kind}" role="img" aria-label="${label}"></canvas>`;

// --- maths shared by the graphs ---------------------------------------
function rateAt(ctx, axis, u) {
  const { family, c } = ctx;
  if (family === "bf") return c.rates_type ? rate(c, axis, u) : 0;
  const yaw = axis === "yaw";
  const top = family === "ap" ? c[yaw ? "ACRO_Y_RATE" : "ACRO_RP_RATE"] : 10 * c[axis + "_rate"];
  const e = family === "ap" ? c[yaw ? "ACRO_Y_EXPO" : "ACRO_RP_EXPO"] : c[yaw ? "rc_yaw_expo" : "rc_expo"] / 100;
  return top * u * (1 - e + e * u * u);
}
const pole = (f, fc, n = 1) => (fc > 0 ? (1 + (f / fc) ** 2) ** (-n / 2) : 1);
const order = { PT1: 1, PT2: 2, PT3: 3, BIQUAD: 2, LULU: 1 };
function dip(f, centre, cutoff) {
  if (!centre) return 1;
  const q = cutoff && cutoff < centre ? (centre * cutoff) / (centre ** 2 - cutoff ** 2) : 3;
  const x = f / centre, a = (1 - x * x) ** 2;
  return Math.sqrt(a / (a + (x / q) ** 2));
}
const dynamic = (a, b) => (a > 0 ? (a + b) / 2 : 0);
export function filterGain(ctx, f) {
  const { c, family } = ctx;
  if (family === "ap") {
    const gyro = pole(f, c.INS_GYRO_FILTER, 2);
    return [gyro, gyro * pole(f, c.ATC_RAT_RLL_FLTD)];
  }
  if (family === "inav") {
    const gyro = pole(f, c.gyro_main_lpf_hz);
    const type = ["PT1", "BIQUAD", "PT2", "PT3", "LULU"][c.dterm_lpf_type];
    return [gyro, gyro * pole(f, c.dterm_lpf_hz, order[type] ?? 1)];
  }
  const low = (p) =>
    pole(f, dynamic(c[p + "_lpf1_dyn_min_hz"], c[p + "_lpf1_dyn_max_hz"]) || c[p + "_lpf1_static_hz"], order[c[p + "_lpf1_type"]] ?? 1) *
    pole(f, c[p + "_lpf2_static_hz"], order[c[p + "_lpf2_type"]] ?? 1);
  const gyro = low("gyro") * dip(f, c.gyro_notch1_hz, c.gyro_notch1_cutoff) * dip(f, c.gyro_notch2_hz, c.gyro_notch2_cutoff);
  return [gyro, gyro * low("dterm") * dip(f, c.dterm_notch_hz, c.dterm_notch_cutoff)];
}

// --- graphs -------------------------------------------------------------
const W = 320, H = 150;
const frame = (t, inside, label, w = W) =>
  `<svg viewBox="0 0 ${w} ${H}" role="img" aria-label="${label}"><rect width="${w}" height="${H}" fill="${t.panel}"/>${inside}</svg>`;
const poly = (points, color, width = 2.2, extra = "") =>
  `<polyline fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" ${extra} points="${points.map((p) => f1(p[0]) + "," + f1(p[1])).join(" ")}"/>`;
const say = (x, y, text, t, extra = "") => `<text x="${x}" y="${y}" font-size="9" fill="${t.text}" ${extra}>${text}</text>`;
const grid = (t, xs, ys, W = 320) =>
  `<path d="${xs.map((x) => `M${x} 0V${H}`).join("")}${ys.map((y) => `M0 ${y}H${W}`).join("")}" stroke="${t.grid}" stroke-width=".7" fill="none"/>`;
const charts = {
  rates(ctx, t) {
    const colors = axisColors[ctx.family];
    const top = Math.max(1, ...axes.map((x) => Math.abs(rateAt(ctx, x, 1))));
    const u = ctx.sticks ?? [0, 0, 0];
    return frame(t, grid(t, [80, 160, 240], [37, 75, 112]) +
      axes.map((x, i) => poly(Array.from({ length: 61 }, (_, j) => {
        const v = j / 30 - 1;
        return [(W * j) / 60, 75 - (68 * rateAt(ctx, x, v)) / top];
      }), colors[i], 2.4, i === 2 ? 'stroke-dasharray="6 4"' : "") +
        `<circle cx="${f1(160 + 160 * u[i])}" cy="${f1(75 - (68 * rateAt(ctx, x, u[i])) / top)}" r="4" fill="${colors[i]}"/>` +
        say(6, 12 + i * 11, `● ${Math.round(Math.abs(rateAt(ctx, x, 1)))}°/s`, { text: colors[i] }, 'font-weight="700"')).join(""), "Rate curves");
  },
  throttle(ctx, t) {
    const { c, family } = ctx;
    const mid = family === "ap" ? c.ACRO_THR_MID || 0.5 : (c.thr_mid ?? 50) / 100, e = (c.thr_expo ?? 0) / 100;
    const at = (x) => {
      if (family === "bf") return throttleCurve(c, x);
      if (family === "ap") { const g = (0.5 - mid) / 0.375; return x * (1 - g) + g * x ** 3; }
      const d = x - mid, y = d > 0 ? 1 - mid : mid;
      return mid + d * (1 - e + (e * d * d) / (y * y || 1));
    };
    return frame(t, grid(t, [80, 160, 240], [37, 75, 112]) + poly(Array.from({ length: 41 }, (_, j) => [8 * j, 146 - 142 * at(j / 40)]), t.accent, 2.6), "Throttle curve");
  },
  filters(ctx, t) {
    const W = 640;
    const x = (f) => (W * Math.log10(f / 10)) / 2, y = (g) => clamp(-20 * Math.log10(Math.max(g, 1e-4)) / 40) * 124 + 6;
    const c = ctx.c, fs = Array.from({ length: 81 }, (_, i) => 10 * 10 ** (i / 40));
    const gains = fs.map((f) => filterGain(ctx, f));
    const lo = ctx.family === "bf" ? c.dyn_notch_count > 0 && c.dyn_notch_min_hz : ctx.family === "inav" && c.dynamic_gyro_notch_enabled && c.dynamic_gyro_notch_min_hz;
    const hi = ctx.family === "bf" ? c.dyn_notch_max_hz : 600;
    const band = lo ? `<rect x="${f1(x(lo))}" width="${f1(x(Math.min(1000, hi)) - x(lo))}" height="130" fill="${t.accent}" opacity=".16"/>` + say(f1(x(lo) + 4), 12, "Dynamic notch", t) : "";
    return frame(t, grid(t, [20, 50, 100, 200, 500].map((f) => f1(x(f))), [6, 37, 68, 99, 130], W) + band +
      poly(fs.map((f, i) => [x(f), y(gains[i][0])]), "#3fa7ff", 2.6) + poly(fs.map((f, i) => [x(f), y(gains[i][1])]), "#ff8a3c", 2.6) +
      [20, 50, 100, 200, 500].map((f) => say(f1(x(f)), 144, f, t, 'text-anchor="middle"')).join("") + say(W - 4, 144, "Hz", t, 'text-anchor="end"') +
      say(6, 108, "● Gyro", { text: "#3fa7ff" }, 'font-weight="700"') + say(6, 121, "● D term", { text: "#ff8a3c" }, 'font-weight="700"'), "Filter response", W);
  },
  pid(ctx, t) {
    const { c, family } = ctx, colors = ["#e24761", "#f2a33a", "#49a7ff", "#9a77f0"];
    const key = family === "bf" ? (k, a) => `${k}_${a}` : family === "inav" ? (k, a) => `mc_${k}_${a}` : (k, a) => `ATC_RAT_${{ roll: "RLL", pitch: "PIT", yaw: "YAW" }[a]}_${k.toUpperCase()}`;
    const terms = family === "bf" ? ["p", "i", "d", "f"] : family === "inav" ? ["p", "i", "d", "cd"] : ["p", "i", "d", "ff"];
    const top = family === "ap" ? [0.4, 0.4, 0.02, 0.2] : family === "inav" ? [120, 120, 80, 120] : [120, 160, 80, 200];
    return frame(t, axes.map((a, i) => {
      const x0 = 14 + i * 104;
      return terms.map((k, j) => {
        const v = c[key(k, a)] ?? 0, h = clamp(v / top[j]) * 104;
        return `<rect x="${x0 + j * 22}" y="16" width="16" height="104" rx="3" fill="${t.grid}" opacity=".45"/><rect x="${x0 + j * 22}" y="${f1(120 - h)}" width="16" height="${f1(h)}" rx="3" fill="${colors[j]}"/>` +
          say(x0 + j * 22 + 8, 12, family === "ap" ? String(+(+v).toFixed(3)).replace(/^0/, "") : v, t, 'text-anchor="middle" style="font-size:8px"') + say(x0 + j * 22 + 8, 131, k.toUpperCase(), t, 'text-anchor="middle"');
      }).join("") + say(x0 + 41, 145, a.toUpperCase(), { text: axisColors[family][i] }, 'text-anchor="middle" font-weight="700"');
    }).join(""), "Gains by axis");
  },
  battery(ctx, t) {
    const { c, family, o } = ctx;
    const n = byId.get(o.parts?.pack)?.cells ?? frames[o.frame]?.cells ?? 4, ap = family === "ap";
    const full = ap ? 4.2 : c.vbat_max_cell_voltage / 100, warn = ap ? c.BATT_LOW_VOLT / n : c.vbat_warning_cell_voltage / 100, low = ap ? c.BATT_CRT_VOLT / n : c.vbat_min_cell_voltage / 100;
    const y = (v) => 132 - 112 * clamp((v - 2.8) / (4.45 - 2.8)), charge = 3.0 + 1.2 * clamp((o.charge ?? 100) / 100) ** 0.5;
    const width = Math.min(34, 190 / n);
    const cells = Array.from({ length: n }, (_, i) => {
      const x = 14 + i * (width + 6), color = charge <= low ? "#e5483d" : charge <= warn ? "#f2a33a" : "#59aa29";
      return `<rect x="${x + width / 2 - 6}" y="12" width="12" height="6" fill="${t.grid}"/><rect x="${x}" y="17" width="${width}" height="118" rx="4" fill="none" stroke="${t.text}" stroke-width="1.5"/><rect x="${x + 3}" y="${f1(y(charge))}" width="${width - 6}" height="${f1(133 - y(charge))}" rx="2" fill="${color}"/>`;
    }).join("");
    const end = 14 + n * (width + 6);
    const line = (v, color, name) => v > 0 ? `<path d="M8 ${f1(y(v))}H${end + 8}" stroke="${color}" stroke-width="1.6" stroke-dasharray="5 3"/>` + say(end + 12, f1(y(v) + 3), `${name} ${v.toFixed(2)} V`, { text: color }, 'font-weight="700"') : "";
    return frame(t, cells + line(full, "#59aa29", "Full") + line(warn, "#f2a33a", "Warn") + line(low, "#e5483d", "Land"), "Battery limits");
  },
  failsafe(ctx, t) {
    const c = ctx.c, wait = (c.failsafe_delay ?? 10) / 10, k = ctx.family === "ap" ? c.FS_THR_ENABLE : c.failsafe_procedure;
    const action = { bf: ["Land", "Drop", "Rescue"], inav: ["Land", "Drop", "Return", "None"], ap: ["Off", "Return", "Return", "Land"] }[ctx.family][k];
    const shape = { Land: "M232 34C240 90 256 108 262 124", Drop: "M232 34V124", Rescue: "M232 34C200 20 110 20 60 34V124", Return: "M232 34C200 20 110 20 60 34V124" }[action] ?? "M232 34H312";
    return frame(t, `<path d="M0 126H320" stroke="${t.grid}" stroke-width="3"/><path d="M60 126C64 60 120 34 232 34" fill="none" stroke="${t.text}" stroke-width="2"/><path d="${shape}" fill="none" stroke="#ff6a55" stroke-width="2.4" stroke-dasharray="5 4"/>` +
      `<g transform="translate(232 34)" stroke="${t.accent}" stroke-width="3" stroke-linecap="round"><path d="M-12 0H12"/><path d="M-16-4h8M8-4h8" stroke-width="2"/></g><circle cx="60" cy="126" r="5" fill="${t.accent}"/>` +
      say(60, 143, "Launch", t, 'text-anchor="middle"') + `<path d="M222 8 242 24M242 8 222 24" stroke="#ff6a55" stroke-width="2"/>` + say(250, 20, ctx.family === "ap" ? "RC lost" : `RC lost ${wait.toFixed(1)} s`, t) + say(250, 78, action, { text: "#ff6a55" }, 'font-weight="700" style="font-size:12px"'), "Failsafe path");
  },
  fence(ctx, t) {
    const c = ctx.c, ap = ctx.family === "ap", inav = ctx.family === "inav";
    const on = ap ? c.FENCE_ENABLE : inav ? c.nav_max_altitude : c.ap_max_distance_from_home;
    const top = ap ? c.FENCE_ALT_MAX : inav ? c.nav_max_altitude / 100 : 0, far = ap ? c.FENCE_RADIUS : inav ? 0 : c.ap_max_distance_from_home;
    const color = on ? t.accent : t.grid;
    return frame(t, `<ellipse cx="160" cy="118" rx="130" ry="22" fill="${color}" opacity=".18"/><path d="M30 118V34M290 118V34" stroke="${color}" stroke-dasharray="5 4"/><ellipse cx="160" cy="118" rx="130" ry="22" fill="none" stroke="${color}" stroke-width="2"/><ellipse cx="160" cy="34" rx="130" ry="22" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="5 4"/>` +
      `<circle cx="160" cy="118" r="4" fill="${t.text}"/><path d="M164 118H288" stroke="${t.text}"/>` + say(225, 113, far ? far + " m" : "No limit", t, 'text-anchor="middle"') + say(36, 80, top ? "↕ " + Math.round(top) + " m" : "↕ No limit", t), "Fence");
  },
  gps(ctx, t) {
    const gate = policy(ctx.o), fitted = receivers[Number(ctx.o.parts?.gps?.split("-")[1]) - 1];
    const dots = Array.from({ length: 14 }, (_, i) => {
      const a = i * 2.4, r = 14 + ((i * 37) % 48), need = i < gate.min;
      return `<circle cx="${f1(80 + r * Math.cos(a))}" cy="${f1(75 + r * Math.sin(a))}" r="${need ? 5 : 3.5}" fill="${fitted ? (need ? t.accent : "#59aa29") : t.grid}"/>`;
    }).join("");
    return frame(t, [66, 44, 22].map((r) => `<circle cx="80" cy="75" r="${r}" fill="none" stroke="${t.grid}"/>`).join("") + `<path d="M80 9V141M14 75H146" stroke="${t.grid}"/>` + say(80, 8, "N", t, 'text-anchor="middle"') + dots +
      say(172, 48, fitted ? fitted[0] : "No GPS fitted", t, 'font-weight="700" style="font-size:12px"') + (fitted ? say(172, 68, `● ${gate.min} satellites to launch`, { text: t.accent }) + say(172, 84, `${fitted[6]} Hz · ${fitted[5] ? "compass" : "no compass"}`, t) : ""), "GPS sky view");
  },
  vtx(ctx) {
    const c = ctx.c, ap = ctx.family === "ap", b = ap ? c.VTX_BAND : c.vtx_band - 1, ch = ap ? c.VTX_CHANNEL : c.vtx_channel - 1;
    const names = ["A", "B", "E", "F", "R"];
    return `<table class="vtxGrid"><tbody>${names.map((n, i) => `<tr><th>${n}</th>${bands[i].map((mhz, j) => `<td><button type="button" data-set='${JSON.stringify(ap ? { VTX_BAND: i, VTX_CHANNEL: j } : { vtx_band: i + 1, vtx_channel: j + 1 })}' aria-pressed="${i === b && j === ch}">${mhz}</button></td>`).join("")}</tr>`).join("")}</tbody></table>`;
  },
  modes(ctx, t) {
    const now = ctx.mode ?? flightMode(ctx.o), list = modesFor(ctx.o), size = 1200 / list.length;
    const row = (name, lo, hi, on, attr, aux) => `<button type="button" class="modeRow" ${attr} aria-pressed="${on}"><b>${name}</b><i>${aux}</i><span><u style="left:${((lo - 900) / 12).toFixed(1)}%;width:${((hi - lo) / 12).toFixed(1)}%"></u><em style="left:${aux === "AUX 1" ? 8.3 : ((list.indexOf(now) + 0.5) * 100) / list.length}%"></em></span></button>`;
    return (ctx.family === "ap" ? "" : row("ARM", 1700, 2100, false, "disabled", "AUX 1")) +
      list.map((m, i) => row(flightModes[m].toUpperCase(), 900 + i * size, 900 + (i + 1) * size, m === now, `data-mode="${m}"`, ctx.family === "ap" ? Math.round(900 + i * size) + "–" + Math.round(900 + (i + 1) * size) : "AUX 2")).join("");
  },
  osd(ctx) {
    const model = layout(ctx.draft ?? ctx.o);
    const shown = model.rows.filter((r) => r.on);
    const list = [...shown, ...model.rows.filter((r) => !r.on)];
    return `<div class="osdList">${list.map((r) => `<label><input type="checkbox" role="switch" data-osd="${r.id}" ${r.on ? "checked" : ""}><span>${r.title}</span></label>`).join("")}</div>
    <button type="button" class="osdScreen ${model.enabled ? "" : "off"}" data-press="editOSD" aria-label="Arrange OSD elements">${shown.map((r) => `<span style="left:${clamp(r.x, 4, 96)}%;top:${clamp(r.y, 5, 95)}%;transform:translate(${r.x < 28 ? 0 : r.x > 72 ? -100 : -50}%,-50%)">${sample(r)}</span>`).join("")}</button>`;
  },
};
// Readings as they look in the goggles.
const samples = [
  [/cross|^aim/i, "–◇–"], [/sidebar|sbar|^left$|^right$/i, "│"], [/horizon|^ah$|ladder/i, "– – – – – –"], [/avg.*cell|cellV/i, "3.95V"], [/volt|vbat|battery$|^pack$/i, "▮15.8V"], [/current|load/i, "12.4A"], [/mah|used/i, "420mAh"],
  [/rssi|link|lq|signal/i, "▂▄▆ 99"], [/alt/i, "▲24m"], [/speed/i, "54km/h"], [/sats|satell/i, "⌖ 14"], [/latitude/i, "47.3769"], [/longitude/i, "8.5417"], [/home.*dist|^dist/i, "⌂ 82m"], [/home/i, "⌂↑"], [/timer|time/i, "01:24"],
  [/mode|arm/i, "ACRO"], [/throttle/i, "42%"], [/craft|pilot|name/i, "TRUEQUAD"], [/temp|tmp/i, "48°C"], [/rpm/i, "18200"], [/compass|heading/i, "N | NE"], [/warn|message/i, "LAND NOW"], [/power|watt/i, "196W"], [/vario|vertical/i, "↑1.2"], [/vtx/i, "R:7:400"], [/pitch|roll|ang/i, "-12°"], [/g.force|^g/i, "1.4G"],
];
const sample = (r) => samples.find(([k]) => k.test(r.id) || k.test(r.title))?.[1] ?? r.title.slice(0, 9).toUpperCase();

// --- moving pictures ------------------------------------------------------
function draw2d(canvas) {
  const g = canvas.getContext?.("2d");
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!g || !w || !h) return null;
  const s = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * s) || canvas.height !== Math.round(h * s)) {
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(h * s);
  }
  g.setTransform(s, 0, 0, s, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
function turnPoint([x, y, z], { roll, pitch, yaw }) {
  let c = Math.cos(roll), s = Math.sin(roll);
  [x, z] = [x * c + z * s, z * c - x * s];
  c = Math.cos(pitch); s = Math.sin(pitch);
  [y, z] = [y * c - z * s, z * c + y * s];
  c = Math.cos(yaw); s = Math.sin(yaw);
  return [x * c + y * s, y * c - x * s, z];
}
const painters = {
  // x right, y forward, z up. Seen from behind and above, like the apps.
  model({ g, w, h }, bench, t) {
    const size = Math.min(w, h * 1.5) * 0.42, tilt = 0.5, ct = Math.cos(tilt), st = Math.sin(tilt);
    const see = ([x, y, z]) => {
      const d = 4 + y * ct - z * st;
      return [w / 2 + (x * size * 4) / d, h * 0.52 - ((z * ct + y * st) * size * 4) / d, d];
    };
    g.strokeStyle = t.grid;
    g.lineWidth = 0.7;
    for (let i = -5; i <= 5; i++)
      for (const [a, b] of [[[i * 0.5, -2, -0.75], [i * 0.5, 3, -0.75]], [[-2.5, i * 0.5 + 0.5, -0.75], [2.5, i * 0.5 + 0.5, -0.75]]]) {
        const p = see(a), q = see(b);
        g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
      }
    const faces = [];
    const face = (points, color) => {
      const p = points.map((v) => turnPoint(v, bench)), [a, b, c] = p, u = sub(b, a), v = sub(c, a);
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1, shade = 0.62 + 0.38 * Math.abs((n[2] * 0.9 + n[0] * 0.3) / l);
      const q = p.map(see);
      faces.push([q.reduce((s, x) => s + x[2], 0) / q.length, q, color, shade]);
    };
    const bar = (a, b, wide, z, high, color) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * wide, ny = (dx / l) * wide;
      const c = [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
      face(c.map((p) => [...p, z + high]), color);
      face(c.map((p) => [...p, z]), color);
      for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; face([[...p, z], [...q, z], [...q, z + high], [...p, z + high]], color); }
    };
    const body = t.dark ? [92, 96, 104] : [58, 62, 70];
    bar([-0.72, -0.72], [0.72, 0.72], 0.065, -0.03, 0.05, body);
    bar([0.72, -0.72], [-0.72, 0.72], 0.065, -0.03, 0.05, body);
    bar([0, -0.42], [0, 0.44], 0.15, 0.03, 0.15, [38, 40, 46]);
    bar([0, -0.34], [0, 0.26], 0.11, 0.18, 0.13, [196, 136, 30]);
    bar([0, 0.44], [0, 0.55], 0.09, 0.05, 0.12, [190, 52, 46]);
    [[-0.72, 0.72], [0.72, 0.72], [0.72, -0.72], [-0.72, -0.72]].forEach(([x, y], i) => {
      bar([x - 0.075, y], [x + 0.075, y], 0.075, 0.02, 0.1, [130, 134, 142]);
      const a = bench.phase[i], n = 0.43;
      const color = i < 2 ? [220, 70, 60] : [70, 165, 80];
      for (const k of [0, Math.PI]) {
        const q = a + k, d = [Math.cos(q), Math.sin(q)], e = [-d[1], d[0]];
        face([[x, y, 0.15], [x + d[0] * n * 0.4 + e[0] * 0.07, y + d[1] * n * 0.4 + e[1] * 0.07, 0.17], [x + d[0] * n, y + d[1] * n, 0.15], [x + d[0] * n * 0.4 - e[0] * 0.05, y + d[1] * n * 0.4 - e[1] * 0.05, 0.13]], color);
      }
    });
    faces.sort((a, b) => b[0] - a[0]);
    for (const [, p, color, shade] of faces) {
      g.beginPath();
      p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
      g.fillStyle = `rgb(${color.map((x) => Math.round(x * shade)).join()})`;
      g.fill();
    }
  },
  horizon({ g, w, h }, bench) {
    const r = Math.min(w, h) / 2 - 3, deg = 180 / Math.PI;
    g.translate(w / 2, h / 2);
    g.save();
    g.beginPath(); g.arc(0, 0, r * 0.86, 0, 7); g.clip();
    g.rotate(-bench.roll);
    const y = (bench.pitch * deg * r) / 40;
    g.fillStyle = "#2c86d6"; g.fillRect(-2 * r, -4 * r + y, 4 * r, 4 * r);
    g.fillStyle = "#8a5a2b"; g.fillRect(-2 * r, y, 4 * r, 4 * r);
    g.strokeStyle = "white"; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-2 * r, y); g.lineTo(2 * r, y);
    for (const p of [-20, -10, 10, 20]) { const l = p % 20 ? 0.18 : 0.3; g.moveTo(-l * r, y - (p * r) / 40); g.lineTo(l * r, y - (p * r) / 40); }
    g.stroke(); g.restore();
    g.strokeStyle = "#24262a"; g.lineWidth = r * 0.14;
    g.beginPath(); g.arc(0, 0, r * 0.93, 0, 7); g.stroke();
    g.strokeStyle = "#ffb000"; g.lineWidth = 3;
    g.beginPath(); g.moveTo(-r * 0.5, 0); g.lineTo(-r * 0.18, 0); g.lineTo(0, r * 0.12); g.lineTo(r * 0.18, 0); g.lineTo(r * 0.5, 0); g.stroke();
  },
  hud({ g, w, h }, bench) {
    const deg = 180 / Math.PI, k = h / 60;
    g.save();
    g.translate(w / 2, h / 2); g.rotate(-bench.roll);
    const y = bench.pitch * deg * k, big = w + h, sky = g.createLinearGradient(0, y - h, 0, y), land = g.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, "#0a3fd8"); sky.addColorStop(1, "#9cc3ff");
    land.addColorStop(0, "#a3d44a"); land.addColorStop(1, "#3c6b12");
    g.fillStyle = sky; g.fillRect(-big, y - 3 * h, 2 * big, 3 * h);
    g.fillStyle = land; g.fillRect(-big, y, 2 * big, 3 * h);
    g.strokeStyle = g.fillStyle = "white"; g.lineWidth = 1.5; g.font = `${Math.round(h / 20)}px sans-serif`; g.textBaseline = "middle"; g.textAlign = "right";
    g.beginPath();
    for (let p = -40; p <= 40; p += 10) { const l = p ? 26 : w; g.moveTo(-l, y - p * k); g.lineTo(l, y - p * k); if (p) g.fillText(p, -l - 4, y - p * k); }
    g.stroke(); g.restore();
    g.save(); g.translate(w / 2, h / 2);
    g.strokeStyle = "white"; g.beginPath(); g.arc(0, 0, h * 0.4, -2.36, -0.78); g.stroke();
    for (const a of [-45, -30, -20, -10, 0, 10, 20, 30, 45]) { g.save(); g.rotate(a / deg); g.beginPath(); g.moveTo(0, -h * 0.4); g.lineTo(0, -h * 0.43); g.stroke(); g.restore(); }
    g.save(); g.rotate(-bench.roll); g.fillStyle = "#f33"; g.beginPath(); g.moveTo(0, -h * 0.39); g.lineTo(6, -h * 0.34); g.lineTo(-6, -h * 0.34); g.fill(); g.restore();
    g.strokeStyle = "#f22"; g.lineWidth = 3; g.beginPath(); g.moveTo(-46, 0); g.lineTo(-18, 0); g.lineTo(0, 10); g.lineTo(18, 0); g.lineTo(46, 0); g.stroke();
    g.restore();
    const tape = (x, label) => { g.fillStyle = "#0006"; g.fillRect(x, h * 0.2, 34, h * 0.6); g.strokeStyle = "#fffc"; g.lineWidth = 1; g.strokeRect(x, h * 0.2, 34, h * 0.6); g.fillStyle = "#111"; g.fillRect(x, h / 2 - 8, 34, 16); g.fillStyle = "white"; g.textAlign = "center"; g.font = "700 11px sans-serif"; g.fillText("0.0", x + 17, h / 2 + 1); g.fillText(label, x + 17, h * 0.2 - 7); };
    tape(4, "m/s"); tape(w - 38, "m");
    g.fillStyle = "#0008"; g.fillRect(0, 0, w, 15); g.fillStyle = "white"; g.font = "700 11px sans-serif"; g.textAlign = "center";
    const heading = (((bench.yaw * deg) % 360) + 360) % 360;
    for (let a = -60; a <= 60; a += 15) { const v = Math.round((heading + a) / 15) * 15, x = w / 2 + ((v - heading) * w) / 130, n = ((v % 360) + 360) % 360; g.fillText({ 0: "N", 90: "E", 180: "S", 270: "W" }[n] ?? n, x, 8); }
    g.fillStyle = "#ff2a1e"; g.font = `800 ${Math.round(h / 11)}px sans-serif`; g.fillText("DISARMED", w / 2, h * 0.3);
  },
  compass({ g, w, h }, bench) {
    const r = Math.min(w, h) / 2 - 3;
    g.translate(w / 2, h / 2);
    g.fillStyle = "#17191c"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.strokeStyle = "#3a3d43"; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, 0, r * 0.94, 0, 7); g.stroke();
    g.fillStyle = "#eee"; g.font = `700 ${Math.round(r * 0.24)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let i = 0; i < 12; i++) {
      g.save(); g.rotate((i * Math.PI) / 6 - bench.yaw);
      g.fillText(["N", "", "", "E", "", "", "S", "", "", "W", "", ""][i] || "·", 0, -r * 0.7); g.restore();
    }
    g.fillStyle = "#ffb000"; g.beginPath(); g.moveTo(0, -r * 0.45); g.lineTo(r * 0.16, r * 0.3); g.lineTo(0, r * 0.18); g.lineTo(-r * 0.16, r * 0.3); g.fill();
  },
  channels({ g, w, h }, bench, t) {
    const n = bench.channels.length, row = h / n, left = Math.min(72, w * 0.26);
    g.font = `600 ${Math.min(12, row * 0.66)}px sans-serif`; g.textBaseline = "middle";
    bench.channels.forEach((v, i) => {
      const y = i * row + 2, hh = row - 4, full = w - left - 4;
      g.fillStyle = t.dark ? "#2d2d31" : "#ededed"; g.fillRect(left, y, full, hh);
      g.fillStyle = channelColors[i]; g.fillRect(left, y, full * clamp((v - 880) / 1240), hh);
      g.fillStyle = t.text; g.textAlign = "right"; g.fillText(channelNames[i], left - 6, y + hh / 2);
      g.textAlign = "center"; g.fillStyle = t.dark ? "#fff" : "#333"; g.fillText(Math.round(v), left + full / 2, y + hh / 2);
    });
  },
  trace({ g, w, h }, bench, t) { scroll(g, w, h, bench.history, 4, channelColors, (v) => (v - 1000) / 1000, t); },
  gyro({ g, w, h }, bench, t) { scroll(g, w, h, bench.shake, 3, axisColors.bf, (v) => 0.5 + v / 30, t); },
  motors({ g, w, h }, bench, t) {
    const s = Math.min(w, h), r = s * 0.17, a = s * 0.27;
    g.translate(w / 2, h / 2);
    g.strokeStyle = t.dark ? "#8b8b90" : "#a8a8a8"; g.lineWidth = s * 0.075; g.lineCap = "round";
    g.beginPath(); g.moveTo(-a, -a); g.lineTo(a, a); g.moveTo(a, -a); g.lineTo(-a, a); g.stroke();
    g.strokeStyle = g.fillStyle = "#e5352b"; g.lineWidth = s * 0.035;
    g.beginPath(); g.moveTo(0, a * 0.35); g.lineTo(0, -a * 0.35); g.stroke();
    g.beginPath(); g.moveTo(0, -a * 0.75); g.lineTo(a * 0.3, -a * 0.25); g.lineTo(-a * 0.3, -a * 0.25); g.fill();
    g.font = `700 ${Math.round(s * 0.085)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    [[-a, -a], [a, -a], [a, a], [-a, a]].forEach(([x, y], i) => {
      const n = bench.order[i], v = bench.motors[n - 1], way = bench.spin[i];
      g.fillStyle = t.dark ? "#26282c" : "#fff"; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = v > 0.01 ? t.accent : "#37a8db"; g.lineWidth = 2.5;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
      g.save(); g.translate(x, y); g.rotate(bench.phase[i] * way); g.fillStyle = v > 0.01 ? t.accent + "aa" : "#9997";
      for (const k of [0, Math.PI]) { g.rotate(k); g.beginPath(); g.ellipse(r * 0.46, 0, r * 0.42, r * 0.1, 0, 0, 7); g.fill(); }
      g.restore();
      const q = way > 0 ? 0.9 : Math.PI - 0.9;
      g.save(); g.translate(x + r * Math.cos(q - Math.PI), y + r * Math.sin(q - Math.PI)); g.rotate(q + (way > 0 ? 0 : Math.PI) + Math.PI / 2 + Math.PI); g.fillStyle = v > 0.01 ? t.accent : "#37a8db";
      g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -5); g.lineTo(-4, 5); g.fill(); g.restore();
      g.fillStyle = t.dark ? "#101113" : "#fff"; g.beginPath(); g.arc(x, y, r * 0.36, 0, 7); g.fill();
      g.fillStyle = t.text; g.fillText(n, x, y + 1);
    });
  },
};
function scroll(g, w, h, data, count, colors, at, t) {
  g.strokeStyle = t.grid; g.lineWidth = 0.7;
  g.beginPath();
  for (let i = 1; i < 4; i++) { g.moveTo(0, (h * i) / 4); g.lineTo(w, (h * i) / 4); }
  g.stroke();
  g.lineWidth = 1.8;
  for (let i = 0; i < count; i++) {
    g.strokeStyle = colors[i];
    g.beginPath();
    data.forEach((row, j) => g.lineTo((w * j) / 180, h - 3 - (h - 6) * clamp(at(row[i]))));
    g.stroke();
  }
}

// --- page pieces -----------------------------------------------------------
const pad = (side, label) => `<div class="vizPad" data-pad="${side}" role="slider" aria-label="${label}" aria-valuenow="0" tabindex="0"><i></i></div>`;
export const sticks = `<div class="vizPads">${pad("left", "Throttle and yaw")}${pad("right", "Pitch and roll")}</div>`;
export const pieces = {
  model: live("model", "3D view of the quad"),
  instruments: `<div class="vizPair">${live("horizon", "Attitude")}${live("compass", "Heading")}</div>`,
  hud: live("hud", "Flight display"),
  channels: live("channels", "Channel values"),
  trace: live("trace", "Stick history"),
  motors: live("motors", "Motor order and spin"),
  gyro: live("gyro", "Gyro vibration"),
  sliders: `<div class="motorSliders">${[1, 2, 3, 4, "Master"].map((n, i) => `<label><u><s data-bar="${i}"></s><b data-rpm="${i}">0</b></u><input type="range" min="0" max="100" value="0" data-spin="${i}" aria-label="${i < 4 ? "Motor " + n : n}"><span>${n}</span></label>`).join("")}</div>`,
};
// Friendly names where the real app shows words instead of identifiers.
export function wording(k) {
  return k
    .replace(/^(osd|vtx|nav_mc|nav|mc|ap|ledstrip|blackbox|failsafe|stats|alt_hold|pos_hold)_/, "")
    .replaceAll("_", " ")
    .replace(/\b(rssi|vtx|esc|gps|osd|rc|rx|hz|lpf|ahi|rpm|pid|led|imu|pdop|tpa|ms|usec|ibat|vbat|bat|acc|3d)\b/g, (s) => ({ usec: "µs", ms: "ms", hz: "Hz", acc: "accelerometer", bat: "battery" })[s] ?? s.toUpperCase())
    .replace(/^./, (s) => s.toUpperCase());
}
// A thin bar below each number shows where it sits in its range.
export function gauge(root) {
  for (const n of root.querySelectorAll('input[type="number"]')) {
    if (n.min === "" || n.max === "") continue;
    const x = clamp((+n.value - +n.min) / (+n.max - +n.min || 1));
    n.style.setProperty("--level", (100 * x).toFixed(1) + "%");
  }
}
// On / off lists are switches in the real apps. The list stays the input.
function flips(root) {
  for (const list of root.querySelectorAll("select")) {
    const names = [...list.options].map((x) => x.textContent.trim().toLowerCase()).join();
    if (names !== "off,on") continue;
    let flip = list.nextElementSibling;
    if (!flip?.classList.contains("flip")) {
      list.insertAdjacentHTML("afterend", '<button type="button" role="switch" class="flip" data-flip></button>');
      flip = list.nextElementSibling;
      flip.setAttribute("aria-label", list.getAttribute("aria-label") ?? "Switch");
      list.classList.add("flipped");
      list.tabIndex = -1;
    }
    flip.disabled = list.disabled;
    flip.setAttribute("aria-checked", String(list.selectedIndex === 1));
  }
}
export function visualize(root, getContext, hooks = {}) {
  const first = getContext(), t = tones[first.family] ?? tones.bf;
  const rotors = activeRotors(first.o);
  const bench = {
    roll: 0, pitch: 0, yaw: 0, phase: [0.4, 1.2, 2, 2.8], motors: [0, 0, 0, 0], target: [0, 0, 0, 0],
    order: rotors.order, spin: rotors.spin.map((s, i) => (i % 2 === 0 ? 1 : -1) * s),
    channels: [1500, 1500, 1500, 1000, 1000, 1000 + 1000 * ((first.mode ?? flightMode(first.o)) / 9), 1500, 1500],
    sticks: { left: [0, -1], right: [0, 0] }, history: [], shake: [],
  };
  function refresh() {
    const ctx = getContext();
    ctx.sticks = [bench.sticks.right[0], bench.sticks.right[1], bench.sticks.left[0]];
    for (const el of root.querySelectorAll("[data-viz]")) {
      const list = el.querySelector(".osdList"), y = list?.scrollTop;
      const html = charts[el.dataset.viz](ctx, t);
      if (el.drawn !== html) {
        el.drawn = html;
        el.innerHTML = html;
        if (y) el.querySelector(".osdList").scrollTop = y;
      }
    }
    for (const el of root.querySelectorAll("[data-pick]")) {
      const [k, v] = el.dataset.pick.split(":");
      el.setAttribute("aria-pressed", String(ctx.c[k] === +v));
    }
    gauge(root);
    flips(root);
  }
  function put(key, value) {
    const el = root.querySelector(`[data-option="${key}"],[data-gain="${key}"],[data-bf="${key}"]`);
    if (!el) return;
    el.value = value;
    for (const type of ["input", "change"]) el.dispatchEvent(new window.Event(type, { bubbles: true }));
  }
  const canvases = [...root.querySelectorAll("canvas[data-live]")];
  const bound = [];
  let stopped = false;
  const on = (type, run) => {
    root.addEventListener(type, run);
    bound.push([type, run]);
  };
  on("input", (e) => {
    if (e.target.dataset.spin) {
      const i = +e.target.dataset.spin, v = e.target.value / 100;
      if (i === 4) { bench.target.fill(v); for (const n of root.querySelectorAll("[data-spin]")) n.value = e.target.value; }
      else bench.target[i] = v;
      return;
    }
    queueMicrotask(refresh);
  });
  on("change", (e) => {
    const id = e.target.dataset.osd;
    if (!id) return queueMicrotask(refresh);
    const model = layout(getContext().draft ?? getContext().o), row = model.rows.find((r) => r.id === id);
    if (e.target.checked) model.enable(true);
    row.edit(e.target.checked, row.extra && e.target.checked && row.x === 50 && row.y === 70 ? 50 : row.x, row.y);
    hooks.osd?.(model.osd, model.extensions);
    queueMicrotask(refresh);
  });
  on("click", (e) => {
    const b = e.target.closest("[data-set],[data-press],[data-mode],[data-flip]");
    if (!b || !root.contains(b)) return;
    if ("flip" in b.dataset) {
      const list = b.previousElementSibling;
      list.selectedIndex = 1 - list.selectedIndex;
      for (const type of ["input", "change"]) list.dispatchEvent(new window.Event(type, { bubbles: true }));
    }
    if (b.dataset.press) root.querySelector("#" + b.dataset.press)?.click();
    if (b.dataset.mode) { hooks.mode?.(+b.dataset.mode); bench.channels[5] = 1000 + (1000 * b.dataset.mode) / 9; refresh(); }
    if (b.dataset.set) { for (const [k, v] of Object.entries(JSON.parse(b.dataset.set))) put(k, v); refresh(); }
  });
  for (const el of root.querySelectorAll("[data-pad]")) {
    const side = el.dataset.pad, knob = el.firstElementChild;
    const show = () => {
      const [x, y] = bench.sticks[side];
      knob.style.transform = `translate(${f1(x * 110)}%,${f1(-y * 110)}%)`;
      const other = bench.sticks;
      bench.channels.splice(0, 4, 1500 + 500 * other.right[0], 1500 + 500 * other.right[1], 1500 + 500 * other.left[0], 1500 + 500 * other.left[1]);
    };
    const move = (e) => {
      const b = el.getBoundingClientRect();
      bench.sticks[side] = [clamp((2.5 * (e.clientX - b.left - b.width / 2)) / b.width, -1, 1), clamp((-2.5 * (e.clientY - b.top - b.height / 2)) / b.height, -1, 1)];
      show();
      if (root.querySelector('[data-viz="rates"]')) refresh();
    };
    el.onpointerdown = (e) => { el.setPointerCapture?.(e.pointerId); move(e); e.preventDefault(); };
    el.onpointermove = (e) => { if (el.hasPointerCapture?.(e.pointerId)) move(e); };
    el.onpointerup = el.onpointercancel = () => { bench.sticks[side] = side === "left" ? [0, bench.sticks.left[1]] : [0, 0]; show(); };
    show();
  }
  for (const c of canvases.filter((c) => c.dataset.live === "model")) {
    let last;
    c.onpointerdown = (e) => { last = e; bench.held = true; c.setPointerCapture?.(e.pointerId); };
    c.onpointermove = (e) => { if (!last) return; bench.yaw += (e.clientX - last.clientX) / 90; bench.pitch = clamp(bench.pitch + (e.clientY - last.clientY) / 120, -1.2, 1.2); last = e; };
    c.onpointerup = c.onpointercancel = () => { last = null; bench.held = false; };
  }
  refresh();
  const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  let job = 0, before = 0;
  const bars = [...root.querySelectorAll("[data-bar]")], rpm = [...root.querySelectorAll("[data-rpm]")];
  function frameLoop(now) {
    if (stopped || !canvases[0].isConnected) return;
    job = requestAnimationFrame(frameLoop);
    const dt = Math.min(0.05, (now - before) / 1000);
    if (dt < 0.028) return;
    before = now;
    const ctx = getContext(), { left, right } = bench.sticks, rad = Math.PI / 180;
    const active = right[0] || right[1] || left[0];
    bench.roll += rateAt(ctx, "roll", right[0]) * rad * dt;
    bench.pitch -= rateAt(ctx, "pitch", right[1]) * rad * dt;
    bench.yaw += rateAt(ctx, "yaw", left[0]) * rad * dt;
    if (!active && !bench.held) {
      const level = Math.exp(-3 * dt), wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
      bench.roll = wrap(bench.roll) * level;
      bench.pitch = wrap(bench.pitch) * level;
      if (!still) bench.yaw += dt * 0.12;
    }
    const top = Math.max(...bench.motors);
    bench.motors = bench.motors.map((v, i) => v + (bench.target[i] - v) * (1 - Math.exp(-dt * 9)));
    bench.phase = bench.phase.map((p, i) => p + dt * ((still ? 0 : 1.5) + 34 * (bench.motors[bench.order[i] - 1] + 0.5 * (left[1] + 1))));
    bench.history.push(bench.channels.slice(0, 4));
    const noise = () => (Math.random() - 0.5) * (0.5 + 11 * top * top);
    bench.shake.push([noise(), noise(), noise() * 0.6]);
    if (bench.history.length > 181) bench.history.shift();
    if (bench.shake.length > 181) bench.shake.shift();
    bars.forEach((b, i) => { b.style.height = 100 * (i < 4 ? bench.motors[i] : top) + "%"; });
    rpm.forEach((b, i) => { const v = Math.round((i < 4 ? bench.motors[i] : top) * 100) + "%"; if (b.textContent !== v) b.textContent = v; });
    for (const canvas of canvases) {
      const view = draw2d(canvas);
      if (view) painters[canvas.dataset.live](view, bench, t);
    }
  }
  if (canvases.length && typeof requestAnimationFrame !== "undefined") job = requestAnimationFrame(frameLoop);
  return { refresh, stop() {
    stopped = true;
    for (const [type, run] of bound) root.removeEventListener(type, run);
    if (job) cancelAnimationFrame(job);
  } };
}
