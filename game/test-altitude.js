import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 as V, Quaternion } from "three";
import {
  windRatio,
  stability,
  shoreRoughness,
  airRatio,
  sensitivity,
} from "./altitude.js";
import { windField, atmosphere } from "./air.js";
import { worlds } from "./world.js";
import { rig } from "./checks/flight-study.js";
import { catalog, hardware } from "./garage/parts.js";
import { siteLoad } from "./garage/site.js";
import { staticBench } from "./garage/bench.js";
import { dt, thrust, frames } from "./physics.js";
import {
  envelope,
  mountOffset,
  selectLens,
  setParkLimit,
  limitClimb,
  stopAtBoundary,
} from "./envelope.js";
const near = (x, y, eps = 1e-7) => assert(Math.abs(x - y) < eps, x + " ≠ " + y);
test("Neutral 10 m reference, continuous gradient, stability, roughness and shelter inputs", () => {
  const day = stability({ sun: 1 }),
    night = stability({ sun: -1 });
  for (const { roughness: z } of worlds) {
    near(windRatio(30, z), Math.log(30 / z) / Math.log(10 / z));
    assert(
      windRatio(60, z, day) < windRatio(60, z) &&
        windRatio(60, z) < windRatio(60, z, night),
    );
    for (const L of [day, night, 0]) {
      near(windRatio(0, z, L), 0);
      near(windRatio(10, z, L), 1);
      near(
        windRatio(100, z, L) * 2,
        windRatio(99.999, z, L) + windRatio(100.001, z, L),
        1e-8,
      );
      assert(windRatio(300, z, L) > windRatio(100, z, L));
      assert(windRatio(2000, z, L) < 3);
    }
  }
  near(shoreRoughness(-2, 0.05, 0.001), 0.001);
  near(shoreRoughness(0, 0.05, 0.001), Math.sqrt(0.05 * 0.001));
  near(shoreRoughness(1.51, 0.05, 0.001), 0.05);
});
test("Wind follows AGL, density follows MSL, manual direction and disabled wind are respected", () => {
  const s = rig({}, { heading: 90 }, "bf", 5);
  const w = () => windField(s, s.p.y - 10, Infinity, 0, 0).clone();
  const q = w();
  near(q.z, 5);
  near(q.x, 0);
  const rho = s.rho;
  s.p.y += 2000;
  s.refreshAir();
  assert(s.rho < rho);
  near(w().distanceTo(q), 0);
  assert(windField(s, 0, Infinity, 0, 0).z > 5);
  s.weather.uniform = true;
  near(windField(s, 0, Infinity, 0, 0).z, 5);
  s.o.shear = 0.1;
  near(w().z, 5.1);
  s.weather.indoor = true;
  near(w().length(), 0);
  s.weather.indoor = false;
  s.o.windOn = false;
  near(w().length(), 0);
});
test("Temperature, pressure and reduced Reynolds number affect the required RPM and static thrust", () => {
  near(airRatio(1.225, 288.15), 1);
  near(sensitivity(0.0254 * 3)[0], 0.053534);
  near(sensitivity(0.0254 * 7)[1], -0.152631);
  assert(atmosphere(0, 20).rho < atmosphere(0).rho);
  assert(atmosphere(0, 0, 90).rho < atmosphere(0).rho);
  assert(atmosphere(0, 0, 0, -50).rho < atmosphere(0).rho);
  for (const [i] of frames.entries()) {
    const s = rig({ frame: "frame-" + i }, {}, "bf", 5);
    let rpm = 0,
      tw = Infinity;
    for (const h of [30, 1000, 2500, 4000, 5500]) {
      s.p.y = h;
      s.refreshAir();
      const load = siteLoad(s.o, s.weather, null, h, 30);
      near(load.rho, s.rho);
      near(load.rpm, 60 * s.hoverSpin);
      near(4 * thrust(s.rho, s.hoverSpin, s.d, s.ct), s.mass * 9.80665);
      const b = staticBench(s.hw, s.rho, s.airState.T);
      assert(b.ratio < tw && load.rpm > rpm);
      rpm = load.rpm;
      tw = b.ratio;
      near(load.levels[1].wind, 5);
      assert(
        load.levels.every((r, j) => !j || r.hover > load.levels[j - 1].hover),
      );
    }
  }
});
test("Wind and aircraft differences repeat in the actual fixed-step solver", () => {
  function drift(frame) {
    const s = rig(
      { frame },
      { assist: false, elevation: 2470, noise: 0 },
      "bf",
      6,
    );
    for (let i = 0; i < 1 / dt; i++) s.step({}, 0);
    return [s.p.x, s.v.length(), s.energy, s.wind.x, s.q.w];
  }
  const small = drift("frame-4");
  assert.deepEqual(small, drift("frame-4"));
  assert(small[0] > drift("frame-6")[0]);
});
test("Every frame size gets an ordered lens and climb limit independent of fitted prop size", () => {
  const variants = [...catalog.frame].sort((a, b) => a.diam - b.diam);
  let last = null;
  for (const frame of variants) {
    const hw = hardware({ frame: frame.id });
    const e = envelope(hw.frame, hw);
    assert(e.fov >= 25 && e.fov <= 120 && e.size === frame.diam);
    if (last && e.size !== last.size)
      assert(e.fov < last.fov && e.climb > last.climb);
    last = e;
    const other = hardware({ frame: frame.id, prop: "prop-0-0" });
    assert.equal(envelope(other.frame, other).climb, e.climb);
  }
  const a = { fov: 71 };
  selectLens(a, frames[4]);
  const first = a.fov;
  selectLens(a, frames[6]);
  assert(a.autoFov && a.fov < first);
  const custom = { fov: 47 };
  selectLens(custom, frames[4]);
  assert.equal(custom.fov, 47);
  const eye = new V();
  mountOffset(eye, new Quaternion(), 0.2);
  near(eye.z, -0.038);
  mountOffset(
    eye,
    new Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.PI / 2),
    0.4,
  );
  near(eye.x, -0.076);
});
test("Limits stay tied to launch, clip at map margins and preserve downward and lateral motion", () => {
  const s = rig({ frame: "frame-4" });
  // No invisible ceiling unless the pilot asks for the beginner limit.
  setParkLimit(s, 1100);
  assert.equal(s.heightLimit, null);
  assert.equal(limitClimb(s, s.mass * 40, 1), s.mass * 40);
  s.o.climbLimit = 1;
  setParkLimit(s, 1100);
  near(s.heightLimit, s.origin.y + 150);
  s.p.y = s.heightLimit - 0.1;
  assert(limitClimb(s, s.mass * 40, 1) < s.mass * 12);
  assert.equal(limitClimb(s, 0, 1), 0);
  assert.equal(limitClimb(s, 50, -1), 50);
  s.p.y += 4;
  s.v.set(4, -7, 18);
  stopAtBoundary(s);
  near(s.p.y, s.heightLimit);
  assert.deepEqual(s.v.toArray(), [4, -7, 18]);
  s.origin.y = 1070;
  setParkLimit(s, 1100);
  near(s.heightLimit, 1098);
  s.p.y = 1100;
  s.v.y = 11;
  stopAtBoundary(s);
  near(s.v.y, 0);
});
test("Full command eases near the ceiling then yields to descent across all mixers", () => {
  for (const mode of ["level", "bf", "inav", "ap"]) {
    const s = rig(
      { frame: "frame-4" },
      { assist: mode === "level", windOn: false, noise: 0, climbLimit: 1 },
      mode === "level" ? "bf" : mode,
    );
    setParkLimit(s, 1100);
    s.p.y = s.heightLimit - 9;
    s.v.y = 6;
    let braked = false;
    for (let j = 0; j < 4 / dt; j++) {
      s.step({ throttle: 1, lift: 1 }, 0);
      braked ||= s.braking;
      assert(s.p.y <= s.heightLimit);
    }
    assert(braked && s.heightLimit - s.p.y < 1 && Math.abs(s.v.y) < 1);
    const y = s.p.y;
    for (let j = 0; j < 0.6 / dt; j++) s.step({ throttle: 0, lift: -1 }, 0);
    assert(s.p.y < y - 0.2);
  }
});
