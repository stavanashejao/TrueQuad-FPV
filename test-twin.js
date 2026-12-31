import test from "node:test";
import assert from "node:assert/strict";
import { observations, compareTwin } from "./twin.js";
import { factory, frames } from "./physics.js";
import { airframe } from "./airframe.js";
import { validated } from "./settings.js";

const config = {
  cells: 4,
  poles: 14,
  diameter: 5,
  mass: 500,
  density: 1.225,
  ct: 0.1,
};
function generate(shift, r) {
  let csv =
    "time (us),vbatLatest (V),amperageLatest (A),accSmooth[2],eRPM[0],eRPM[1],eRPM[2],eRPM[3],gyroADC[0],gyroADC[1],gyroADC[2],setpoint[0],setpoint[1],setpoint[2]\n";
  let polar = 0;
  for (let i = 0; i < 8000; i++) {
    const a = 10 + 6 * Math.sin(i / 130 + shift),
      rpm = 12000 + 100 * a;
    polar += (a - polar) * -Math.expm1(i ? -0.001 / 0.85 : 0);
    const g =
      (1.225 * 0.127 ** 4 * 0.12 * 4 * (rpm / 60) ** 2) / (0.5 * 9.80665);
    csv +=
      [
        i * 1000,
        16 - (4 * r * (a + 0.25 * polar)) / 1000,
        a,
        g * 2048,
        ...Array(4).fill((rpm * 14) / 200),
        10,
        20,
        30,
        0,
        0,
        0,
      ].join(",") + "\n";
  }
  return observations(csv, { ...config, high: true });
}
test("independent flight recovers known thrust, tracking and dynamic sag", () => {
  const a = generate(0, 10),
    b = generate(2, 10);
  const m = compareTwin(a, b, config);
  assert(m.external && m.sag.accepted && m.lift.accepted);
  assert(
    Math.abs(m.sag.value - 10) < 1e-6 && Math.abs(m.lift.factor - 1.2) < 1e-6,
  );
  assert.deepEqual(m.tracking, [1, 2, 3]);
  assert(!compareTwin(a, generate(2, 6), config).sag.accepted);
  assert(compareTwin(a, null, config).lift.accepted);
  const empty = observations("time (us)\n100", config);
  assert.equal(compareTwin(a, empty, config).lift, null);
  assert.equal(compareTwin(a, empty, config).sag, null);
});
test("saved twin scales physical thrust and discards invalid fields", () => {
  const o = { ...factory(), frame: 5 },
    base = airframe(o);
  const personalDrive = {
    frame: 5,
    lag: 22,
    rpmPerVolt: frames[5].rpm / (4.2 * frames[5].cells),
    hold: 5,
    error: 2,
    bend: 0,
    windows: 20,
    liftFactor: 1.18,
    sag: 10,
    restore: { weight: 95, payload: 1 },
  };
  const loaded = validated({ ...o, personalDrive }, frames.length);
  assert.deepEqual(loaded.personalDrive.restore, { weight: 95 });
  assert.equal(airframe(loaded).staticCT, base.ct * 1.18);
  personalDrive.liftFactor = 4;
  assert.equal(
    airframe(validated({ ...o, personalDrive }, frames.length)).ct,
    base.ct,
  );
});
