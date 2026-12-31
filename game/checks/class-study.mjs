// Free 6-DOF trials. Identical synthetic weather, controller family and controls.
import { Vector3 } from "three";
import { Flight, frames, dt, rad } from "../physics.js";
import { restoreTune } from "../tuning/presets.js";
import { build } from "./preset-study.mjs";
export function classTrial(i, family = "bf") {
  const b = build(i);
  const source = {
    ...b,
    assist: false,
    aid: 0,
    wind: 100,
    gust: 0,
    shear: 0,
    draft: 0,
    squall: 0,
    eddy: 0,
    thermal: 0,
    heading: 0,
  };
  const opt = restoreTune(source, family);
  const start = (speed = 0, opts = {}) =>
    new Flight({ ...opt, ...opts }, new Vector3(0, 100, 0), {
      alt: 0,
      az: 0,
      speed,
    });
  const windy = start(6),
    still = start(),
    bank = start(),
    coast = start(),
    power = start(),
    thin = start(0, { elevation: 2000, temp: 15 });
  coast.v.x = 12;
  let peak = 0;
  for (let j = 0; j < 480; j++) {
    windy.step();
    still.step();
    coast.step();
    if (j < 120) {
      power.step({ throttle: 0.7 });
      thin.step({ throttle: 0.7 });
    }
    if (j < 48) {
      bank.step({ roll: 0.5 });
      peak = Math.max(peak, Math.abs(bank.angularAcceleration.z) / rad);
    }
  }
  return {
    g: 1000 * still.mass,
    Jroll_gm2: 1000 * still.J[2],
    lag_ms: 1000 * still.tau,
    wind_drift_m: windy.p.x - still.p.x,
    coast_m_s: coast.v.x,
    roll100_deg_s: Math.abs(bank.w.z) / rad,
    peak_deg_s2: peak,
    climb250_m_s: power.v.y,
    hotHigh250_m_s: thin.v.y,
  };
}
if (import.meta.main) {
  let header = true;
  for (const f of ["bf", "inav", "ap", "basic"])
    for (let i = 0; i < frames.length; i++) {
      const data = classTrial(i, f);
      if (header)
        console.log(["family", "frame", ...Object.keys(data)].join(","));
      header = false;
      console.log(
        [f, i, ...Object.values(data).map((x) => x.toFixed(4))].join(","),
      );
    }
}
