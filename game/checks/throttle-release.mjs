// Still-air stick releases through the workshop presets and live input path.
import { Vector3 } from "three";
import { Flight, dt, factory } from "../physics.js";
import { restoreTune } from "../tuning/presets.js";
import { catalog } from "../garage/parts.js";
import { account, checkout, equip } from "../garage/store.js";
import { StickState } from "../sticks.js";
import { stickLayout } from "../flight-controls.js";
import { csv } from "./flight-study.js";

const neutral = { pitch: 0, roll: 0, yaw: 0, lift: 0 };
export function releaseTrial(frame, family) {
  const build = equip({ ...factory(), stickMode: 0, throttleCenter: 0 }, checkout(account(), { frame }));
  const options = restoreTune(build, family);
  function start(assist) {
    const s = new Flight(
      { ...options, assist, windOn: false },
      new Vector3(0, 100, 0),
    );
    const sticks = new StickState(
      stickLayout(s.o),
      s.trim,
      s.o.throttleCenter,
      assist,
    );
    const fly = (lift, duration) => {
      if (lift) sticks.touch(false, 0, lift);
      else sticks.release(false);
      const input = sticks.read(neutral, neutral, 1 / 60);
      for (let i = 0; i < Math.round(duration / dt); i++) {
        s.step(input, 0);
        if (s.faultEvent) throw Error(frame + " " + s.faultEvent.what);
      }
    };
    return { s, fly };
  }
  const manual = start(false);
  manual.fly(0, 4);
  // Acro has no altitude hold. Measure the extra distance until an
  // explicit recovery command arrests a one-second full cut.
  const cut = start(false);
  cut.fly(-1, 1);
  const startY = cut.s.p.y;
  let steps = 0;
  while (cut.s.v.y < 0 && steps < 2 / dt) {
    cut.fly(0.35, dt);
    steps++;
  }
  if (cut.s.v.y < 0 || !steps)
    throw Error(frame + " " + family + " manual recovery");
  const level = start(true);
  level.fly(-1, 1);
  const y = level.s.p.y,
    initial = level.s.v.y;
  level.fly(0, 2);
  return {
    hoverChange: manual.s.p.y - 100,
    descent: -initial,
    arrestDistance: y - level.s.p.y,
    residual: level.s.v.y,
    upright: level.s.up.y,
    manualTime: steps * dt,
    manualDrop: startY - cut.s.p.y,
  };
}

if (import.meta.main) {
  const rows = [];
  for (const { id, name } of catalog.frame) {
    for (const family of ["bf", "inav", "ap"]) {
      const r = releaseTrial(id, family);
      if (
        !Object.values(r).every(Number.isFinite) ||
        Math.abs(r.hoverChange) > 1.2 ||
        r.descent <= 0 ||
        r.arrestDistance <= 0 ||
        r.upright < 0.99 ||
        Math.abs(r.residual) > 0.05
      )
        throw Error(name + " " + family + " " + JSON.stringify(r));
      rows.push([name, family, ...Object.values(r).map((x) => +x.toFixed(4))]);
    }
  }
  process.stdout.write(
    csv(
      "frame,firmware,acro_hover_delta_y_4s_m,level_sink_1s_m_s,level_drop_after_release_2s_m,level_final_vy_m_s,level_up_y,acro_recovery_s,acro_recovery_drop_m",
      rows,
    ),
  );
}
