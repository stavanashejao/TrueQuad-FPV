import { Flight, factory, frames, rad } from "../physics.js";
import { record, summary } from "../telemetry.js";
import { restoreTune } from "../tuning/presets.js";
import { Vector3 } from "three";
import { profile, current } from "../tuning/profile.js";
import { starter } from "../garage/firmware.js";
import { equip, account, checkout } from "../garage/store.js";
export function build(frame, mod = 0) {
  const parts = { frame: "frame-" + frame };
  if (mod === 1)
    Object.assign(parts, {
      prop: "prop-" + frame + "-2",
      motor: "motor-" + frame + "-2",
      pack: "pack-" + frame + "-1",
      shape: "shape-1",
    });
  if (mod === 2)
    Object.assign(parts, {
      prop: "prop-" + frame + "-1",
      motor: "motor-" + frame + "-1",
      pack: "pack-" + frame + "-2",
      shape: "shape-2",
      esc: "esc-" + frame + "-2",
    });
  if (mod === -1) return { ...factory(), frame };
  if (mod === 5) parts.pack = "pack-" + frame + "-3";
  if (mod === 3 || mod === 4)
    Object.assign(parts, {
      prop: "prop-" + frame + "-3",
      motor: "motor-" + frame + "-2",
      pack: "pack-" + frame + "-1",
      shape: "shape-3",
      fc: "fc-" + frame + "-2",
      esc: "esc-" + frame + "-2",
    });
  const o = equip(factory(), checkout(account(), parts));
  if (mod === 4) Object.assign(o, { weight: 80, spread: 80, kv: 117 });
  return o;
}
export function trial(o, amp = 0.48) {
  const s = new Flight(
    { ...o, assist: false, aid: 0 },
    new Vector3(0, 120, 0),
    { alt: 100, indoor: false, speed: 0, az: 0 },
  );
  const r = [0, 1, 2].map(() => ({ e: 0, peak: 0, tail: 0, rate: 0, osc: 0 }));
  let clips = 0;
  for (let j = 0; j < 440; j++) {
    s.step(
      j < 60 || j >= 228 ? {} : { pitch: amp * 0.9, roll: amp, yaw: amp },
      0,
      Infinity,
      Infinity,
      -1,
      0,
    );
    if (s.clipped) clips++;
    for (let i = 0; i < 3; i++) {
      const a = r[i],
        y = -s.w.getComponent(i) / rad,
        t = -s.setpoint[i] / rad;
      if (j === 227) a.rate = t;
      if (j < 235) a.peak = Math.max(a.peak, y);
      a.e += (t - y) ** 2;
      if (j >= 366) a.tail += y * y;
      if (j >= 168 && j < 228) a.osc += (t - y) ** 2;
    }
  }
  return r.map(({ e, peak, tail, rate, osc }) => {
    const err = Math.sqrt(e / 440) / rate,
      over = Math.max(0, peak / rate - 1),
      left = Math.sqrt(tail / 74) / rate,
      hold = Math.sqrt(osc / 60) / rate;
    return [
      err * 100,
      over * 100,
      left * 100,
      hold * 100,
      clips / 4.4,
      100 *
        (err + 0.24 * over + 0.8 * left + 0.35 * hold + (0.03 * clips) / 440),
    ];
  });
}

// Paired agreement tests use the same input curve for the original starter
// and the fitted profile. Include high-demand trials separately.
if (import.meta.main) {
  const families = process.argv[2]
    ? [process.argv[2]]
    : ["bf", "inav", "ap", "basic"];
  console.log(
    "family,build,frame,stick,axis,tune,target_deg_s,overshoot_pct,rms_deg_s,tail_deg_s,limited_pct,settling_ms",
  );
  for (const f of families)
    for (const [i] of frames.entries())
      for (const mod of [-1, 0, 1, 2, 3, 4, 5]) {
        const base = build(i, mod),
          preset = restoreTune(base, f);
        const old =
          f === "bf"
            ? { ...base, bf: profile({ v: current }) }
            : { ...base, altTune: starter(f) };
        const amp = mod === 3 || mod === 4 ? 0.72 : 0.48;
        for (let axis = 0; axis < 3; axis++) {
          let target;
          for (const [name, options] of [
            ["starter", old],
            ["preset", preset],
          ]) {
            const rows = record({ ...options, aid: 0 }, axis, true, amp);
            const metrics = summary(rows, true);
            const rate = rows[355].target;
            // Copter adds a small attitude correction to the same stick command.
            const same = f === "ap" ? 3 + 0.3 * Math.abs(target ?? 0) : 1e-5;
            if (target !== undefined && Math.abs(rate - target) > same)
              throw Error("Rate command changed");
            target = rate;
            const data = [
              rate,
              metrics.overshoot,
              metrics.rms,
              metrics.residual,
              metrics.clip,
            ];
            if (!data.every(Number.isFinite) || rows.some((r) => r.height < 1))
              throw Error("Invalid flight");
            console.log(
              [
                f,
                [
                  "loaner",
                  "shop",
                  "sprint",
                  "cruise",
                  "four",
                  "light",
                  "li-ion",
                ][mod + 1],
                i,
                amp,
                ["roll", "pitch", "yaw"][axis],
                name,
                ...data.map((x) => x.toFixed(3)),
                metrics.settling?.toFixed(3) ?? "",
              ].join(","),
            );
          }
        }
      }
}
