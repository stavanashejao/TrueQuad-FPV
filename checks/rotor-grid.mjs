import { RotorFlow } from "../rotor-flow.js";
import assert from "node:assert/strict";
console.log(
  "grid,pitch_over_diameter,steps,mean_down_over_tip,divergence_before,divergence_after",
);
for (const size of [24, 36, 48]) {
  const values = [];
  for (const pitchRatio of [0.8, -0.8, 0]) {
    const f = new RotorFlow({ size, pitchRatio });
    let sum = 0;
    for (let t = 0; t < f.steps; t++) {
      f.step();
      if (t >= f.steps / 2) sum += (f.result().mean * 2) / f.steps;
    }
    console.log([size, pitchRatio, f.steps, sum, f.before, f.after].join(","));
    assert(f.after <= 0.01 * f.before);
    values.push(sum);
  }
  assert(values[0] > 0.02 && values[1] < -0.02 && values[2] === 0);
}
