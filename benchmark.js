import { performance } from "node:perf_hooks";
import { Flight, factory, frames, dt } from "./physics.js";
import { Vector3 } from "three";
import { Recorder, record } from "./telemetry.js";
const rows = [];
for (let frame = 0; frame < frames.length; frame++) {
  const s = new Flight(
    { ...factory(), frame, wind: 150 },
    new Vector3(0, 35, 0),
    { alt: 100, speed: 3, az: 0.2 },
  );
  const recorder = new Recorder();
  for (let i = 0; i < 480; i++) s.step({});
  let start = performance.now();
  const n = 5 / dt;
  for (let i = 0; i < n; i++) {
    s.step({
      pitch: 0.6 * Math.sin(i * dt * 6),
      roll: 0.3 * Math.cos(i * dt * 3),
      yaw: 0.5,
      lift: 0.2,
    });
    recorder.push(s);
  }
  rows.push([s.f.name, (performance.now() - start) / 5]);
}
console.log("| Synthetic profile | Elapsed ms / simulated s |\n|---|---:|");
for (let [name, ms] of rows)
  console.log("| " + name + " | " + ms.toFixed(1) + " |");
let start = performance.now();
for (let frame of [0, 1]) record({ ...factory(), frame }, 5);
console.log(
  "\nOne 2.5 s descent pair took " +
    (performance.now() - start).toFixed(1) +
    " ms before serialization.",
);
