// Repeat a gusty approach using the same fixed clock for all three controllers.
// Include grid costs and heap snapshots. Run with node --expose-gc.
import { ParkFlow } from "../park-flow.js";
import { rig } from "./flight-study.js";
import { dt } from "../physics.js";
import assert from "node:assert/strict";
const boxes = Array.from({ length: 1200 }, (_, i) => [
  4 + 30 * (i % 40),
  30,
  30 * Math.floor(i / 40),
  2,
  30,
  9,
]);
for (const family of ["bf", "inav", "ap"]) {
  const s = rig(
    { frame: "frame-1" },
    { windOn: true, shelterOn: true },
    family,
    3,
  );
  s.parkFlow = new ParkFlow(boxes);
  s.parkAir = true;
  const p = s.p.clone(),
    times = [],
    loads = [];
  const input = { lift: 0, pitch: 0, roll: 0, yaw: 0 };
  const frames = 60 * 60;
  for (let frame = 0; frame < frames; frame++) {
    if (frame % 600 === 0) {
      global.gc?.();
      loads.push(process.memoryUsage().heapUsed);
    }
    input.pitch = 0.06 * Math.sin(frame / 60);
    const t = performance.now();
    for (let i = 0; i < 8; i++) s.step(input);
    times.push(performance.now() - t);
    assert(
      Number.isFinite(s.p.length() + s.v.length() + s.w.length() + s.volts),
    );
    assert(!s.faultEvent);
    assert(Math.abs(s.q.length() - 1) < 1e-7);
  }
  assert(Math.abs(s.t - frames * 8 * dt) < 1e-6);
  times.sort((a, b) => a - b);
  console.log(
    JSON.stringify({
      family,
      seconds: s.t,
      heapBytesEvery10s: loads,
      p95ms: times[Math.floor(0.95 * frames)],
      p99ms: times[Math.floor(0.99 * frames)],
      maxMs: times.at(-1),
      displacement: s.p.distanceTo(p),
      volts: s.volts,
    }),
  );
}
