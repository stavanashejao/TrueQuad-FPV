import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 as V } from "three";
import {
  WaterField,
  frequency,
  groupSpeed,
  refract,
  windSea,
  shelf,
} from "./parks/water.js";
import { Take, restoreFilm } from "./parks/film.js";
import { rig } from "./checks/flight-study.js";
import { impactDamage } from "./damage.js";
import { impactEnergy } from "./fracture.js";
import { sectionMoment, bladeTable, liftOffset } from "./blade-sections.js";
import { account, checkout, settle, installedWear } from "./garage/store.js";
import { catalog } from "./garage/parts.js";
import { videoDelay } from "./flight-camera.js";
const near = (x, y, eps = 1e-8) => assert(Math.abs(x - y) < eps, x + " ≠ " + y);
test("USACE Homer worked example and calm-water limit", () => {
  const sea = windSea(15.39, 25100);
  near(sea.friction, 0.62, 0.01);
  near(sea.height, 1.3, 0.01);
  near(sea.period, 4.1, 0.02);
  for (const u of [0, -1, 1e-180])
    assert.deepEqual(windSea(u, 100), { friction: 0, height: 0, period: 0 });
});
test("Finite-depth dispersion, capillarity and energy speed are consistent", () => {
  for (const k of [0.1, 1, 4, 60, 400])
    for (const h of [0.12, 1, 25]) {
      const w = frequency(k, h),
        eps = k * 1e-5;
      near(
        groupSpeed(k, h),
        (frequency(k + eps, h) - frequency(k - eps, h)) / (2 * eps),
        1e-6,
      );
      if (k <= 4) near(refract(w, h), k, 1e-6);
    }
  assert(shelf.every(Number.isFinite));
  near(shelf.at(-1), 1);
  near(shelf.at(-3), 0);
  assert(shelf[2] > 1);
});
test("Wind sea redistributes directional energy continuously and keeps offshore swell", () => {
  for (let id = 0; id < 3; id++) {
    const w = new WaterField(id, () => -25);
    const x = 1600,
      z = 1300;
    assert.equal(w.height(x, z, 17) === 0, id !== 2);
    for (const u of [2, 7, 39]) {
      w.setWind(u, 0);
      const a = w.pack(8);
      let sum = 0;
      for (let k = 8; k < a.length; k += 4) {
        sum += a[k + 3] ** 2;
        if (a[k] < 0) near(a[k + 3], 0);
      }
      near(Math.sqrt(8 * sum), w.hs, 1e-6);
      const first = w.height(x, z, 8);
      assert.equal(w.height(x, z, 8), first);
      const q = { alt: 1 };
      for (let i = 0; i <= 750; i++) {
        const y = w.height(x + i, z, 1e4 + i * 0.04, -0.04 * i, q);
        assert(Math.abs(y) <= 0.65 && q.breaker >= 0 && q.breaker <= 1);
        assert(Object.values(q).every(Number.isFinite));
      }
      near(w.height(x, z, 17, 0.14), 0);
    }
    const s = rig({}, {}, "bf", 6);
    w.update(s, true);
    near(w.x, 6);
    s.o.heading = 180;
    s.t = 0.04;
    w.update(s);
    assert(w.x > 0 && w.x < 6);
    s.t = 60;
    w.update(s);
    assert(w.x < 0);
  }
});
test("Water contact surface, offshore air motion and weather opt-out", () => {
  const s = rig({}, {}, "bf", 6);
  const w = (s.water = new WaterField(2, () => -20));
  s.p.set(1600, 0.6, 1400);
  s.step({}, -20);
  near(s.clearance, 0.6 - w.local.height);
  assert(w.active && Math.abs(s.wind.y) > 1e-6);
  s.p.y = 48;
  s.step({}, -20);
  assert(!w.active);
  near(s.wind.y, 0);
  near(s.clearance, 48 - w.local.height);
  s.o.windOn = false;
  s.p.y = 0.7;
  s.step({}, -20);
  assert.equal(s.wind.length(), 0);
  s.p.y = 30;
  s.step({}, 10);
  assert(!w.active && !s.overWater);
});
test("Film round trip retains wave memory and individual arm damage without changing live state", () => {
  const s = rig(),
    take = new Take();
  s.water = new WaterField(2, () => -24);
  s.water.setWind(8, 0);
  take.record(s, 0, 0, 0);
  s.water.setWind(0, -6);
  s.t = 1 / 30;
  s.armDamage[2] = 0.6;
  take.record(s, 0, 0, 1);
  const data = take.toJSON(),
    t = restoreFilm(data, {}).tape;
  assert.deepEqual(t.at(0, s).armDamage, [0, 0, 0, 0]);
  near(t.at(t.last, s).armDamage[2], 0.6);
  const replay = t.at(t.last / 2, s);
  near(replay.water.x, 4);
  near(replay.water.z, -3);
  near(s.water.x, 0);
  assert.throws(
    () =>
      restoreFilm(
        {
          ...data,
          arms: [
            [0, 0, 0, 0],
            [0, 0, 0, 256],
          ],
        },
        {},
      ),
    /arm/,
  );
  assert.throws(
    () =>
      restoreFilm(
        {
          ...data,
          waterWind: [
            [1000, 1000],
            [0, 0],
          ],
        },
        {},
      ),
    /wind/,
  );
  delete data.waterWind;
  delete data.arms;
  assert(restoreFilm(data, {}).tape.at(0, s).p.equals(s.p));
});
test("Blade table recovers direct section integration and symmetric hover", () => {
  near(sectionMoment(0, 0.09, 0.8), 0);
  const m = sectionMoment(0.1, 0.09, 0.8);
  assert(m > 0 && m < 0.25);
  near(liftOffset(bladeTable(0.8), 0.1, 0.09), m, 0.001);
  const s = rig({}, {}, "bf", 8);
  s.step({}, 0);
  assert(s.bladeShift.some((v) => Math.abs(v) > 1e-6));
});
test("Impact depends on lever and material, persists per corner, and repairs with the frame", () => {
  const n = new V(1, 0, 1).normalize();
  near(impactEnergy(2, [1, 1, 1], n, 0, 0, 5, 0), 25);
  near(impactEnergy(2, [1, 1, 1], n, 0, 0, 5, 1), 0);
  const hit = (layup) => {
    const s = rig({ frame: "frame-0" }, { construction: { layup } });
    impactDamage(s, n, n.clone().multiplyScalar(-10), new V());
    assert(s.armDamage[0] > 0 && s.armDamage.slice(1).every((x) => x === 0));
    const saved = settle(checkout(account(), s.o.parts), {
      sim: s,
      time: 1,
      score: 0,
    });
    near(installedWear(saved).arms[0], s.armDamage[0]);
    const fixed = checkout(saved, s.o.parts, [s.o.parts.frame]);
    near(installedWear(fixed).arms[0], 0);
    return s.armDamage[0];
  };
  assert(hit(1) > hit(0) && hit(0) > hit(2));
});
test("O4 Racing latency changes with goggles and HDZero stays independent", () => {
  const a = catalog.vtx;
  assert.deepEqual(
    [
      videoDelay(a[2]),
      videoDelay(a[2], 1),
      videoDelay(a[3]),
      videoDelay(a[3], 1),
    ],
    [20, 24, 15, 19],
  );
  near(videoDelay(a[5], 1), videoDelay(a[5]));
  near(a[5].g, 22.3);
});
