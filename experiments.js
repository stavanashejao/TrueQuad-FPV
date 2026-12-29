import { Flight, dt, factory, density, g, signal, aero } from "./physics.js";
import { Vector3 } from "three";
const model = (cfg = {}, speed = 0, h = 500) =>
  new Flight(
    { ...factory(), frame: 1, noise: 0, gust: 0, flex: 0, ...cfg },
    new Vector3(0, 20, 0),
    { alt: h, speed, az: 0 },
  );
const run = (s, t, u = {}) => {
  for (let i = 0; i < Math.round(t / dt); i++) s.step(u);
  return s;
};
const show = (name, metric, a, b) =>
  console.log(
    "| " +
      [
        name,
        metric,
        a.toFixed(3).replace("-0.000", "0.000"),
        b.toFixed(3).replace("-0.000", "0.000"),
      ].join(" | ") +
      " |",
  );
console.log(
  "| Experiment, A then B | Virtual measurement | A | B |\n| --- | --- | ---: | ---: |",
);
for (let [what, a, b] of [
  ["315 g and 378 g", model(), model({ weight: 120 })],
  ["20 m and 2,020 m above sea level", model({}, 0, 0), model({}, 0, 2000)],
  ["Standard temperature and 20 °C warmer", model(), model({ temp: 20 })],
])
  show(what, "Hover RPM per rotor", 60 * a.rps[0], 60 * b.rps[0]);
const spinUp = (opt, t = 0.083) =>
  run(model({ assist: false, ...opt }), t, { roll: 0.5 }).w.z;
show(
  "Normal lag and 60% more lag",
  "Absolute roll rate at 25 ms, rad/s",
  Math.abs(spinUp({}, 0.025)),
  Math.abs(spinUp({ lag: 160 }, 0.025)),
);
show(
  "Normal lag and 60% more lag",
  "Absolute roll rate at 83 ms, rad/s",
  Math.abs(spinUp({})),
  Math.abs(spinUp({ lag: 160 })),
);
show(
  "Still air and 5 m/s crosswind, Acro",
  "Downwind drift after 2 s, m",
  run(model({ assist: false }), 2).p.x,
  run(model({ assist: false }, 5), 2).p.x,
);
show(
  "Hover and full climb",
  "Voltage after 0.3 s, V",
  run(model(), 0.3).volts,
  run(model(), 0.3, { lift: 1 }).volts,
);
function wakeTrial(across) {
  const s = model({ assist: false });
  s.v.set(across, -6, 0);
  let sum = 0;
  for (let i = 0; i < 96; i++) {
    s.step({});
    sum += s.fx.wash;
  }
  return (100 * sum) / 96;
}
show(
  "Vertical and moving at 8 m/s laterally",
  "Mean wake exposure in first 0.2 s, %",
  wakeTrial(0),
  wakeTrial(8),
);
show(
  "Open view and ridge at 400 m",
  "Video indicator at 5.8 GHz, %",
  100 * signal(400, 5.8, false),
  100 * signal(400, 5.8, true),
);
const flight = (u, t) => run(model({ assist: false }), t, u);
show(
  "Idle descent and full power, Acro",
  "Vertical speed after 1 s, m/s",
  flight({ throttle: 0 }, 1).v.y,
  flight({ throttle: 1 }, 1).v.y,
);
show(
  "Half roll and half pitch sticks",
  "Absolute rate at 250 ms, °/s",
  (-flight({ roll: 0.5 }, 0.25).w.z * 180) / Math.PI,
  (-flight({ pitch: 0.5 }, 0.25).w.x * 180) / Math.PI,
);
show(
  "Half roll and half yaw sticks",
  "Absolute rate at 250 ms, °/s",
  (-flight({ roll: 0.5 }, 0.25).w.z * 180) / Math.PI,
  (-flight({ yaw: 0.5 }, 0.25).w.y * 180) / Math.PI,
);
