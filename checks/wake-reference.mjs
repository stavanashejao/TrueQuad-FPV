// Independent uniform-angle numerical reference for the production kernel.
// Nondimensionalized to diameter = 1 m, circulation = 1 m²/s.
import assert from "node:assert/strict";
import { ringAxial } from "../wake.js";
const nodes = (n) =>
  Float64Array.from({ length: n }, (_, i) =>
    Math.cos(((i + 0.5) * 2 * Math.PI) / n),
  );
const old = nodes(12),
  fine = nodes(2048);
function direct(r, z, core, angles) {
  let a = 0,
    b = 0;
  for (let i = 0; i < angles.length; i++) {
    const c = angles[i];
    const q = r * r + 0.25 - r * c + z * z + core * core;
    const w = 0.25 / (q * Math.sqrt(q));
    a += w * (0.5 - r * c);
    b += w * z * c;
  }
  return [a / angles.length, b / angles.length];
}
let count = 0,
  previous = 0,
  current = 0;
for (let i = 0; i <= 75; i++)
  for (let j = -30; j <= 30; j++)
    for (let k = 0; k < 4; k++) {
      const r = i * 0.02,
        z = j * 0.02,
        core = 0.15 + 0.05 * k;
      const ref = direct(r, z, core, fine),
        coarse = direct(r, z, core, old);
      for (const axis of [0, 1]) {
        const got = ringAxial(r, z, 0.5, 1, core, 1 - axis, axis);
        previous = Math.max(previous, Math.abs(ref[axis] - coarse[axis]));
        current = Math.max(current, Math.abs(ref[axis] - got));
        count++;
      }
    }
console.log({ count, previous, current });
assert(current < 0.00017 && current < previous / 700);
