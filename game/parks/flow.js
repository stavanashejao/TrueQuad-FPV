// Freestyle contracts use actual swept openings. Pitch, yaw and roll are
// body rates, while clearances, heights and gate positions are world metres.
import { parks } from "./catalog.js";
import { Vector3 } from "three";
import { raceLine } from "./race.js";

const names = [
  "Roll",
  "Yaw spin",
  "Split-S",
  "Power loop",
  "Flip",
  "Matty flip",
  "Dive",
  "Orbit",
];
const sequences = [
  [0, 1],
  [2, 0],
  [4, 6],
  [3, 0],
  [7, 1],
  [5, 4],
  [6, 2],
  [1, 3],
  [0, 7],
  [4, 5],
];
const cues = [
  "Roll 360° while moving forward.",
  "Yaw 360° and keep moving.",
  "Roll inverted, then pull through a half pitch loop. Drop at least 4 m.",
  "Pull a full pitch loop over the arch. Cross above its roof and come back down.",
  "Pitch 360° while moving.",
  "After the gap, pitch through a flip while crossing back above the roof. Exit upright.",
  "Descend 8 m at over 4 m/s and pull level.",
  "Circle the opening from 12–38 m away, above the lintel.",
];
export const spots = parks.map((park, k) =>
  park.races.map(({ place }, i) => {
    const pair = sequences[(i + k * 3) % 10];
    return {
      place,
      area: place.name,
      group: "Freestyle",
      park: k,
      id: "flow-" + place.id,
      name: names[pair[0]] + " / " + names[pair[1]],
      limit: 180,
      pair,
      brief:
        "Acro · Enter the wide arch from the pad. " +
        pair.map((n) => cues[n]).join(" ") +
        " Link both within 12 s for a bonus. Exit upright through the offset slot in either direction.",
    };
  }),
);
export function flowStages(task, path) {
  const gate = (small) => {
    const gap = path.gaps.find(
      (g) => g.id === task.place.id + (small ? "-slot" : "-main"),
    );
    return {
      label: small ? "Exit slot" : "Clear main arch",
      gap,
      p: gap.p,
      exit: small,
    };
  };
  const d = task.place;
  return [
    gate(false),
    ...task.pair.map((n, i) => ({
      label: names[n],
      trick: n,
      place: d,
      p: new Vector3(d.x, d.y + d.rise + (d.trickRise ?? 9), d.z + (i ? 1 : -1) * (d.trickReach ?? 18)),
    })),
    gate(true),
  ];
}
export class Motion {
  constructor() {
    this.clear();
  }
  clear() {
    this.pitch = this.roll = this.yaw = this.turn = 0;
    this.high = this.prev = null;
    this.inverted = this.roof = this.dived = this.ready = this.crossed = false;
    this.dwell = this.distance = 0;
    this.hint = "";
  }
  tick(s, from, sim, dt, acro, practice) {
    const { p, v, w, up } = sim,
      d = s.place,
      n = s.trick;
    const x = p.x - d.x,
      z = p.z - d.z,
      h = p.y - d.y,
      r = Math.hypot(x, z);
    if (!acro || r > (practice ? 88 : 65) || h > 95 || h < 0.45) {
      this.clear();
      this.hint = acro ? "Return to arch" : "Use Acro";
      return false;
    }
    if (this.high === null) {
      this.high = h;
      this.began = sim.t;
      this.start = z;
    }
    this.high = Math.max(this.high, h);
    const over = h > d.rise + 1.6 && Math.abs(x) < d.width + 3;
    this.roof ||= over && Math.abs(z) < 4;
    if (Math.abs(this.start) <= 4 && Math.abs(z) > 4) this.start = z;
    this.crossed ||= over && this.start * z < 0 && Math.abs(this.start) > 4;
    if (n === 7) {
      if (r < 12 || r > 38 || h < d.rise + 2) {
        this.clear();
        this.hint = "Above roof · radius 12–38 m";
        return false;
      }
      const angle = Math.atan2(z, x);
      if (this.prev !== null)
        this.turn += Math.atan2(
          Math.sin(angle - this.prev),
          Math.cos(angle - this.prev),
        );
      this.prev = angle;
    }
    // Do not accumulate partial rotations across unrelated attempts.
    if (sim.t - this.began > (practice ? 24 : 14)) {
      this.clear();
      this.hint = "Try one continuous move";
      return false;
    }
    this.distance += from.distanceTo(p);
    if (!this.ready) {
      this.roll += w.z * dt;
      this.yaw += w.y * dt;
      if (n !== 2 || this.inverted) this.pitch += w.x * dt;
      if (up.y < -0.65 && (n !== 2 || Math.abs(this.roll) > 2.45))
        this.inverted = true;
      this.dived ||= v.y < -4 && this.high - h > 8;
      const full = practice ? 5.45 : 5.99;
      const pitch = Math.abs(this.pitch);
      switch (n) {
        case 0:
          this.ready = this.inverted && Math.abs(this.roll) > full;
          break;
        case 1:
          this.ready = Math.abs(this.yaw) > full;
          break;
        case 2:
          this.ready = this.inverted && pitch > 2.45 && this.high - h > 4;
          break;
        case 3:
          this.ready =
            this.inverted &&
            this.roof &&
            this.crossed &&
            pitch > full &&
            this.high - h > 4;
          break;
        case 4:
          this.ready = this.inverted && pitch > full;
          break;
        case 5:
          this.ready =
            this.inverted && this.roof && this.crossed && pitch > full;
          break;
        case 6:
          this.ready = this.dived;
          break;
        case 7:
          this.ready = Math.abs(this.turn) > full;
          break;
      }
      this.hint =
        n === 7
          ? Math.floor((Math.abs(this.turn) * 180) / Math.PI) + "°"
          : n === 2 && !this.inverted
            ? "Roll inverted"
            : (n === 3 || n === 5) && !this.roof
              ? "Over the roof"
              : n === 6
                ? "Dive 8 m"
                : "Keep moving";
    }
    if (this.ready) {
      this.hint = "Level exit";
      this.dwell =
        up.y > 0.77 &&
        Math.abs(v.y) < 4 &&
        Math.hypot(v.x, v.z) > 1.2 &&
        w.length() < 2.5
          ? this.dwell + dt
          : 0;
    }
    return this.distance > 2 && this.dwell > 0.19;
  }
}
export function courseCard(r, best, sectors) {
  const gates = raceLine(r),
    start = new Vector3(r.place.x, r.place.y, r.place.z + 58);
  const pts = [start, ...gates],
    bounds = (key) => Math.min(...pts.map((p) => p[key]));
  const x = bounds("x"),
    z = bounds("z");
  const w = Math.max(...pts.map((p) => p.x)) - x,
    h = Math.max(...pts.map((p) => p.z)) - z;
  const scale = Math.min(302 / w, 210 / h);
  const xy = (p) => [
    171 + (p.x - x - w / 2) * scale,
    125 + (p.z - z - h / 2) * scale,
  ];
  const distance = gates.reduce((sum, p, i) => sum + p.distanceTo(pts[i]), 0);
  const target = Math.ceil(distance / 14 + gates.length * 0.6);
  return (
    '<div class="courseCard"><svg role="img" aria-label="North up gate order" viewBox="0 0 342 250"><polyline fill="none" stroke="#76d5df" stroke-width="3" points="' +
    pts.map((p) => xy(p).join(",")).join(" ") +
    '"/>' +
    pts
      .map((p, i) => {
        const [u, v] = xy(p);
        return (
          '<circle fill="' +
          (!i ? "#60f1c1" : i === gates.length ? "#ff862e" : "#fff") +
          '" cx="' +
          u +
          '" cy="' +
          v +
          '" r="10"/><text x="' +
          u +
          '" y="' +
          (v + 4) +
          '" text-anchor="middle" font-size="12" font-weight="bold">' +
          (i || "S") +
          "</text>"
        );
      })
      .join("") +
    "</svg><div><small>" +
    r.place.name.toUpperCase() +
    "</small><h2>" +
    Math.round(distance) +
    " m</h2><p>" +
    (r.radius === 5 ? "Technical" : r.radius === 6 ? "Intermediate" : "Wide") +
    " · " +
    (r.night ? "Night" : "Day") +
    "<br>Guide pace " +
    target +
    " s" +
    (best ? "<br>Best " + best.toFixed(2) + " s" : "") +
    "</p></div></div>" +
    "<details><summary>Gate heights and fastest sectors</summary>" +
    gates
      .map(
        (p, i) =>
          "<p>G" +
          (i + 1) +
          " · " +
          Math.round(p.y - start.y) +
          " m above start · " +
          (Number.isFinite(sectors?.[i]) ? sectors[i].toFixed(2) + " s" : "—") +
          "</p>",
      )
      .join("") +
    "</details>"
  );
}
export function bestSectors(old, splits) {
  return splits.map((t, i) =>
    Math.min(old?.[i] ?? Infinity, t - (splits[i - 1] ?? 0)),
  );
}
