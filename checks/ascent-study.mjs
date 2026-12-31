// Entire Level-mode climbs, starting from the same dry, flat virtual pad.
// Isolate vehicle performance from map obstacles, link range and pilot input.
import { rig } from "./flight-study.js";
import { dt } from "../physics.js";
import { envelope, setParkLimit } from "../envelope.js";
import { mkdirSync, writeFileSync } from "node:fs";
const dir = process.argv[2] ?? "build/air";
mkdirSync(dir, { recursive: true });
const rows = [
  [
    "class",
    "frame",
    "wind10_ms",
    "game_limit_m",
    "highest_m",
    "elapsed_s",
    "final_wind_ms",
    "drift_m",
    "pack_left_pct",
    "end",
    "peak_contact_ms",
  ],
];
for (const frame of [3, 4, 1, 5, 0, 2, 6])
  for (const speed of [0, 6]) {
    const s = rig(
      { frame: "frame-" + frame },
      { assist: true, noise: 0 },
      "bf",
      speed,
    );
    s.p.y = s.origin.y = 0.52 * s.d;
    s.refreshAir();
    s.rps.fill(0);
    s.outputs.fill(0);
    s.powertrain.speeds.fill(0);
    s.motor = s.throttle = s.power = 0;
    s.thrust.fill(0);
    s.powertrain.rotorPower.fill(0);
    s.powertrain.update(s, 0, 0);
    setParkLimit(s, 1100);
    const command = { lift: 1 };
    let highest = 0,
      contact = 0,
      end = "time";
    for (let i = 0; i < 180 / dt; i++) {
      const vy = s.v.y;
      s.step(command, 0);
      if (s.faultEvent) {
        end = s.faultEvent.what;
        break;
      }
      if (s.energy <= 0) {
        end = "empty";
        break;
      }
      if (s.p.y === s.heightLimit) contact = Math.max(contact, vy);
      if (s.p.y < s.origin.y && highest < 0.05) {
        s.p.y = s.origin.y;
        s.v.y = Math.max(0, s.v.y);
      }
      if (s.p.y < 0) {
        end = "ground";
        break;
      }
      highest = Math.max(highest, s.p.y - s.origin.y);
      if (!Number.isFinite(highest) || highest > s.climbLimit + 1e-6)
        throw Error("invalid flight");
      if (s.heightLimit - s.p.y < 0.5 && Math.abs(s.v.y) < 0.6) {
        end = "within 0.5 m";
        break;
      }
    }
    const row = [
      s.f.class,
      frame,
      speed,
      envelope(s.f, s.hw).climb,
      highest,
      s.t,
      s.meanWind,
      Math.hypot(s.p.x, s.p.z),
      s.energy * 100,
      end,
      contact,
    ];
    rows.push(row);
    console.log(
      row.map((n) => (typeof n === "number" ? +n.toFixed(2) : n)).join(" "),
    );
  }
writeFileSync(
  dir + "/ascent.csv",
  rows
    .map((r) =>
      r.map((x) => (typeof x === "number" ? +x.toFixed(5) : x)).join(","),
    )
    .join("\n") + "\n",
);
