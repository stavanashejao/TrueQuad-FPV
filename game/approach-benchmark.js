// Measure the CPU cost of moving low across a virtual field. No GPU or FPS claim.
import { Group, Vector3 } from "three";
import { grass } from "./grass.js";
import { makeLand } from "./world.js";
const { ground } = makeLand(0);
for (let quality = 0; quality <= 2; quality++) {
  let lookups = 0;
  const scene = new Group(),
    step = grass(
      scene,
      0,
      (x, z) => {
        lookups++;
        return ground(x, z);
      },
      quality,
      {},
      () => 0.75,
    );
  const times = [],
    p = new Vector3();
  for (let i = -120; i < 1200; i++) {
    const x = i * 0.42,
      z = 235 + Math.sin(i * 0.018) * 8;
    p.set(x, ground(x, z) + 2.5, z);
    if (!i) lookups = 0;
    const start = performance.now();
    step(p);
    if (i >= 0) times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  console.log({
    quality,
    lookups,
    p95_ms: +times[1140].toFixed(3),
    p99_ms: +times[1188].toFixed(3),
    total_ms: +times.reduce((a, b) => a + b).toFixed(1),
  });
}
