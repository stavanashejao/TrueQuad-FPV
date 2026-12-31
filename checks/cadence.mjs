// Synthetic callbacks, isolated from GPU and physics. No FPS measurement.
import { Pacer } from "../pacing.js";
for (const hz of [59.94, 60, 90, 119.88, 120, 144]) {
  for (const jitter of [0, 1.2, 2.8]) {
    const p = new Pacer();
    let drops = 0,
      warmDrops = 0,
      cooldown = 0;
    for (let i = 0; i < hz * 60; i++) {
      if (!p.due((i * 1000) / hz + jitter * Math.cos(i * 2.1))) {
        if (i >= hz) drops++;
        else warmDrops++;
      }
      if (p.cooldown) cooldown++;
    }
    console.log({ hz, jitter, warmDrops, drops, cooldown, scale: p.scale });
  }
}
