// Reproducible virtual flights through the actual motor, controller, air
// and battery solvers. A new full pack is used at each starting height.
import { writeFileSync, mkdirSync } from "node:fs";
import { Flight, factory, dt, frames } from "../physics.js";
import { Vector3 } from "three";
import { equip, checkout, account } from "../garage/store.js";
import { current, profile } from "../tuning/profile.js";
import { staticBench } from "../garage/bench.js";
import { siteLoad } from "../garage/site.js";
import { worlds } from "../world.js";
import { catalog, hardware } from "../garage/parts.js";
import { atmosphere } from "../air.js";
import { WaterField } from "../parks/water.js";
import { meanAt } from "../altitude.js";
import { scenario } from "../director.js";
const dir = process.argv[2] || "build/air";
mkdirSync(dir, { recursive: true });
function save(file, rows) {
  if (
    !rows.every((row) =>
      row.every((x) => typeof x !== "number" || Number.isFinite(x)),
    )
  )
    throw Error("Invalid flight data");
  writeFileSync(
    dir + "/" + file + ".csv",
    rows
      .map((row) =>
        row.map((x) => (typeof x === "number" ? +x.toFixed(6) : x)).join(","),
      )
      .join("\n") + "\n",
  );
  console.log(file, rows.length - 1);
}
const runs = [
  [
    "class",
    "frame",
    "start_msl_m",
    "mass_g",
    "density_kg_m3",
    "hover_rpm",
    "still_shaft_W",
    "steady_full_command_TW_before_protection",
    "hover_electric_W",
    "hover_pack_used_pct_5s",
    "climb_m_2s",
    "drift_m_2s",
    "peak_climb_ms",
    "final_wind_ms",
    "fault",
  ],
];
for (const frame of [3, 4, 1, 5, 0, 2, 6]) {
  const o = {
    ...equip(factory(), checkout(account(), { frame: "frame-" + frame })),
    gust: 0,
    eddy: 0,
    noise: 0,
    seed: 411,
    bf: profile({ v: current }),
  };
  for (const msl of [0, 1000, 2500, 4000, 5500]) {
    const base = { speed: 0, az: 0, alt: msl - 30, roughness: 0.03 };
    const flight = (assist, speed) =>
      new Flight({ ...o, assist }, new Vector3(0, 30, 0), { ...base, speed });
    const s = flight(true, 0),
      rise = flight(false, 0),
      wind = flight(false, 6);
    const estimate = siteLoad(o, base, null, 30, 30);
    const ratio = staticBench(s.hw, s.rho, s.airState.T).ratio;
    const rpm = s.hoverSpin * 60;
    let power = 0,
      peak = 0;
    const faults = new Set();
    for (let j = 0; j < 5 / dt; j++) {
      s.step({}, 0);
      power += (s.volts * s.amps * dt) / 5;
      if (j < 2 / dt) {
        rise.step({ throttle: 0.55 }, 0);
        wind.step({}, 0);
        peak = Math.max(peak, rise.v.y);
      }
      for (const craft of [s, rise, wind])
        if (craft.faultEvent) faults.add(craft.faultEvent.what);
    }
    runs.push([
      frames[frame].class,
      frame,
      msl,
      s.mass * 1000,
      estimate.rho,
      rpm,
      estimate.power,
      ratio,
      power,
      (1 - s.energy) * 100,
      rise.p.y - 30,
      Math.hypot(wind.p.x, wind.p.z),
      peak,
      wind.meanWind,
      [...faults].join("/"),
    ]);
  }
}
save("classes", runs);
const grid = [
  [
    "frame",
    "prop",
    "msl_m",
    "mass_g",
    "rho",
    "static_TW",
    "rpm",
    "obstruction",
  ],
];
for (const { id: frame } of catalog.frame)
  for (const { id: prop } of catalog.prop) {
    const hw = hardware({ frame, prop });
    for (const h of [0, 2500, 5500]) {
      const air = atmosphere(h);
      const b = staticBench(hw, air.rho, air.T);
      grid.push([frame, prop, h, hw.mass, air.rho, b.ratio, b.rpm, b.blocked]);
    }
  }
save("inventory", grid);
const table = [
  [
    "park",
    "weather",
    "surface",
    "height_m",
    "msl_m",
    "wind_ms",
    "density_kg_m3",
  ],
];
for (const [i, base] of worlds.entries()) {
  for (const front of [
    "map",
    "breeze",
    "shower",
    "squall",
    "thermal",
    "mist",
    "cross",
  ]) {
    const sky =
      front === "map"
        ? null
        : scenario(
            { mode: "fixed", hour: 13, start: front, seed: 411, strength: 100 },
            i,
            false,
          );
    const water = new WaterField(i, () => -25),
      o = factory();
    water.update({ t: 0, weather: base, o, director: sky }, true);
    for (const surface of ["water", "land"]) {
      for (const h of [1, 2, 5, 10, 20, 50, 100, 150, 300, 600, 1000]) {
        const air = atmosphere(
          base.alt + h,
          sky?.temp,
          sky?.humidity,
          sky?.pressure,
        );
        table.push([
          base.name,
          front,
          surface,
          h,
          base.alt + h,
          meanAt(
            base,
            o,
            sky,
            h,
            surface === "water" ? water.z0 : base.roughness,
          ),
          air.rho,
        ]);
      }
    }
  }
}
save("wind", table);
