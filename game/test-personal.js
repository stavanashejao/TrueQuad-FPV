import test from "node:test";
import assert from "node:assert/strict";
import { fitDrive, cleanDrive } from "./personal-drive.js";
import { PracticeCoach } from "./intelligence/flight-coach.js";
import { Flight, factory } from "./physics.js";
import { Vector3 } from "three";
const config = { frame: 5, poles: 14, cells: 6, voltage: 3.7 };
test("motor response recovers known parameters and only changes matching loaner", () => {
  let csv =
    "time (us),motor[0],motor[1],motor[2],motor[3],eRPM[0],eRPM[1],eRPM[2],eRPM[3],vbatLatest (V)\n";
  let rpm = 3000;
  for (let t = 0; t < 2500; t++) {
    const m = 900 + 500 * Math.sin(t / 20);
    const u = (m - 48) / 1999;
    csv +=
      [
        t * 1000,
        ...Array(4).fill(m),
        ...Array(4).fill((rpm * 14) / 200),
        23,
      ].join(",") + "\n";
    rpm += ((23 * 900 * u * 1.6) / (1 + 0.6 * u) - rpm) * -Math.expm1(-1 / 32);
  }
  const { drive: d, measuredVoltage } = fitDrive(csv, config);
  assert(measuredVoltage && d.error < 0.01 && d.hold > 10);
  assert.equal(d.lag, 32);
  assert.equal(d.bend, 0.6);
  assert(Math.abs(d.rpmPerVolt - 900) < 0.01);
  assert.equal(cleanDrive(d, 1), null);
  assert.equal(cleanDrive({ ...d, lag: Infinity }, 5), null);
  const sim = new Flight(
    { ...factory(), frame: 5, personalDrive: d, fawkesDrive: true },
    new Vector3(0, 40, 0),
  );
  assert.equal(sim.bend, 0.6);
  assert.equal(sim.o.fawkesDrive, false);
  for (let i = 0; i < 500; i++) sim.step({ throttle: 0.4 });
  assert(Number.isFinite(sim.p.y));
  assert.throws(() => fitDrive(csv, { ...config, poles: 13 }));
  assert.throws(() => fitDrive("time (us)", config));
  assert.throws(() => fitDrive(csv, config, csv), /separate validation/);
});
test("practice excludes returns and separates continuous banks", () => {
  const coach = new PracticeCoach();
  const s = {
    tick: 0,
    q: { x: 0, y: 0, z: 0.25, w: 0.968 },
    up: { y: 0.875 },
    p: { y: 10 },
    fx: { wash: 0.2 },
    clipped: true,
  };
  for (let i = 0; i < 120; i++) {
    s.tick += 8;
    s.p.y -= 0.1;
    coach.observe(s, i < 30 || i >= 90);
  }
  const p = coach.summary();
  assert.equal(p.seconds, 1);
  assert.equal(p.wash, 1);
  assert.equal(p.turns, 2);
  assert(Math.abs(p.loss - 2.9) < 1e-6);
});
