// Reproducible, local educational trials. CSV to stdout, no hardware I/O.
import { factory, frames } from "./physics.js";
import { record, summary } from "./telemetry.js";
import { account, checkout, equip } from "./garage/store.js";
import { starter, alternate } from "./garage/firmware.js";
import { current, profile } from "./tuning/profile.js";
const builds = [
  [current, { bf: profile({ v: current }) }],
  ["4.5.5", { bf: profile({ v: "4.5.5" }) }],
  ["INAV", { altTune: starter("inav") }],
  ["Copter stock", { altTune: alternate("ap") }],
  ["Copter game", { altTune: starter("ap") }],
];
console.log(
  "frame,profile,axis,stick_pct,target_deg_s,rise_ms,overshoot_pct,settling_ms,rms_error_deg_s,residual_deg_s,limited_pct",
);
for (const [i, frame] of frames.entries()) {
  const o = equip(factory(), checkout(account(), { frame: "frame-" + i }));
  for (const [name, model] of builds)
    for (let axis = 0; axis < 3; axis++)
      for (const amplitude of [0.15, 0.48, 0.75]) {
        const rows = record({ ...o, ...model, aid: 0 }, axis, true, amplitude);
        const m = summary(rows, true);
        if (rows.some((r) => r.height < 1))
          throw new Error("Ground proximity in rate trial");
        const target = rows[355].target;
        const values = [
          target,
          m.rise,
          m.overshoot,
          m.settling,
          m.rms,
          m.residual,
          m.clip,
        ];
        if (values.some((x) => x !== null && !Number.isFinite(x)))
          throw new Error("Non-finite response");
        console.log(
          [
            frame.name,
            name,
            ["roll", "pitch", "yaw"][axis],
            100 * amplitude,
            ...values.map((x) => x?.toFixed(2) ?? ""),
          ].join(","),
        );
      }
}
