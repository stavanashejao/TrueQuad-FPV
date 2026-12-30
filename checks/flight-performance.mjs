// Local CPU comparison only. No WebGL, radio or Android timing in this test.
import { rig } from "./flight-study.js";
import { Recorder } from "../telemetry.js";
import { FlightLog, collect } from "../firmware/records.js";
import { AirFeedback, BumpFeedback, MotionFeedback } from "../rumble.js";
import { createHash } from "node:crypto";

const runs = [
  ["hover", {}, 0],
  ["gusts", { eddy: 85, gust: 45 }, 9],
  ["descent", { imbalance: 60 }, 0],
];
for (const [name, options, speed] of runs) {
  const times = [];
  const hash = createHash("sha256");
  for (let run = 0; run < 6; run++) {
    const s = rig({frame:"frame-1"}, options, "bf", speed);
    const log = new FlightLog(), recorder = new Recorder();
    const ride = new MotionFeedback(1 / 480), air = new AirFeedback(), bump = new BumpFeedback();
    const input = name === "descent" ? {lift: -0.55} : {};
    for (let frame = 0; frame < 480; frame++) {
      const t = performance.now();
      for (let i = 0; i < 8; i++) {
        s.step(input);
        ride.sample(s);
        air.sample(s);
        bump.sample(s);
        recorder.push(s);
        collect(s);
        log.push(s, true);
      }
      if (run) times.push(performance.now() - t);
    }
    if (run === 0) {
      hash.update(JSON.stringify(recorder.view()));
      hash.update(JSON.stringify(log.view()));
    }
  }
  times.sort((a,b)=>a-b);
  console.log(name, "ms/8 ticks p50,95,99", ...[.50,.95,.99].map(p=>times[Math.floor(times.length*p)].toFixed(3)), "trace", hash.digest("hex").slice(0,16));
}
