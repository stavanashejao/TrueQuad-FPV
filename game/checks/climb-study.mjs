import { rig } from "./flight-study.js";
import { dt } from "../physics.js";
import { envelope, setParkLimit } from "../envelope.js";
import { catalog } from "../garage/parts.js";
import { mkdirSync, writeFileSync } from "node:fs";
const dir = process.argv[2] ?? "build/air";
mkdirSync(dir, { recursive: true });
const rows = [
  [
    "frame",
    "mode",
    "size_in",
    "auto_vertical_deg",
    "limit_m",
    "min_gap_m",
    "peak_vertical_approach_ms",
    "peak_vertical_final_1m_ms",
    "boundary_speed_ms",
    "drop_1s_m",
    "braked",
    "fault",
  ],
];
for (const { id: frame } of catalog.frame)
  for (const mode of ["level", "bf", "inav", "ap"]) {
    const s = rig(
      { frame },
      { assist: mode === "level", windOn: false, noise: 0 },
      mode === "level" ? "bf" : mode,
    );
    const { size, fov } = envelope(s.f, s.hw);
    setParkLimit(s, 1100);
    s.p.y = s.heightLimit - 15;
    s.v.y = 7;
    s.refreshAir();
    let gap = 15,
      peak = 0,
      tail = 0,
      b = false,
      contact = 0;
    for (let j = 0; j < 5 / dt; j++) {
      const vy = s.v.y;
      s.step({ throttle: 1, lift: 1 }, 0);
      if (s.p.y === s.heightLimit) contact = Math.max(contact, vy);
      gap = Math.min(gap, s.heightLimit - s.p.y);
      peak = Math.max(peak, s.v.y);
      if (s.heightLimit - s.p.y <= 1) tail = Math.max(tail, s.v.y);
      if (s.braking) b = true;
    }
    const y = s.p.y;
    for (let j = 0; j < 1 / dt; j++) s.step({ throttle: 0, lift: -1 }, 0);
    if (
      gap < 0 ||
      gap > 1 ||
      !b ||
      tail > 2 ||
      contact > 0.25 ||
      !(y - s.p.y > 1) ||
      s.faultEvent
    )
      throw Error("Unexpected approach: " + frame + " " + mode);
    rows.push([
      frame,
      mode,
      size,
      fov,
      s.climbLimit,
      gap,
      peak,
      tail,
      contact,
      y - s.p.y,
      +b,
      s.faultEvent?.what ?? "",
    ]);
  }
writeFileSync(
  dir + "/ceilings.csv",
  rows
    .map((row) =>
      row.map((x) => (typeof x === "number" ? +x.toFixed(4) : x)).join(","),
    )
    .join("\n") + "\n",
);
console.log(rows.length - 1, "approaches tested");
