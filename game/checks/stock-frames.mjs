// Same stick pulse as response-study.js, using the per-build profiles
// installed by Restore tune. Compare with the generic controller settings.
import { build } from "./preset-study.mjs";
import { frames } from "../physics.js";
import { restoreTune } from "../tuning/presets.js";
import { record, summary } from "../telemetry.js";

console.log(
  "frame,firmware,axis,stick_pct,target_deg_s,rise_ms,overshoot_pct,settling_ms,rms_error_deg_s,residual_deg_s,limited_pct",
);
for (const i of [4, 1, 0, 2, 3, 5, 6]) {
  const model = build(i);
  for (const firmware of ["ap", "bf", "inav"]) {
    const options = { ...restoreTune(model, firmware), aid: 0 };
    for (const [axis, name] of ["roll", "pitch", "yaw"].entries()) {
      for (const amp of [0.15, 0.48, 0.75]) {
        const rows = record(options, axis, true, amp);
        const r = summary(rows, true);
        const fields = [
          rows[355].target,
          r.rise,
          r.overshoot,
          r.settling,
          r.rms,
          r.residual,
          r.clip,
        ];
        if (
          rows.some((p) => p.height < 1) ||
          fields.some((x) => x != null && !Number.isFinite(x))
        )
          throw Error("Invalid trial");
        console.log(
          [
            frames[i].name,
            firmware,
            name,
            100 * amp,
            ...fields.map((x) => x?.toFixed(2) ?? ""),
          ].join(","),
        );
      }
    }
  }
}
