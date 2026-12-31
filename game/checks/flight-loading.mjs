import { Vector3 } from "three";
import { Flight, dt, factory } from "../physics.js";
import { restoreTune } from "../tuning/presets.js";
import { catalog } from "../garage/parts.js";
import { account, checkout, equip } from "../garage/store.js";
import { staticBench } from "../garage/bench.js";
import { csv } from "./flight-study.js";

export function response(
  frame,
  input,
  seconds,
  assist = false,
  construction = {},
) {
  const user = checkout(account(), { frame });
  const options = restoreTune(
    equip({ ...factory(), construction }, user),
    "bf",
  );
  const s = new Flight(
    { ...options, assist, windOn: false },
    new Vector3(0, 120, 0),
  );
  for (let j = 0; j < Math.round(seconds / dt); j++) {
    s.step(input, 0);
    if (s.faultEvent) throw Error(frame + " " + s.faultEvent.what);
  }
  return s;
}

if (import.meta.main) {
  const rows = [];
  for (const { id, base, name } of catalog.frame) {
    for (const rings of base === 4 ? [0, 1, 2] : [0]) {
      const fly = (...args) => response(id, ...args, { rings });
      const climb = fly({ throttle: 0.5 }, 2, false);
      const bench = staticBench(climb.hw);
      const cut = fly({ throttle: 0 }, 3, false);
      const down = fly({ lift: -1 }, 2, true);
      const forward = fly({ pitch: 1 }, 3, true);
      const metrics = [
        climb.mass * 1e3,
        bench.rpm,
        bench.ratio,
        climb.p.y - 120,
        -cut.v.y,
        -down.v.y,
        Math.hypot(forward.v.x, forward.v.z),
      ];
      if (!metrics.every(Number.isFinite)) throw Error(id);
      rows.push([
        name,
        climb.materials.frame,
        climb.materials.guard?.name ?? "Open",
        ...metrics.map((x) => +x.toFixed(3)),
      ]);
    }
  }
  process.stdout.write(
    csv(
      "frame,material,guards,mass_g,bench_rpm,bench_TW,rise_half_throttle_2s_m,sink_cut_3s_m_s,sink_level_2s_m_s,horizontal_level_3s_m_s",
      rows,
    ),
  );
}
