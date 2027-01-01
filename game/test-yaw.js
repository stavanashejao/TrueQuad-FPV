import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, frames, rad } from "./physics.js";
import { restoreTune } from "./tuning/presets.js";
import { build } from "./checks/preset-study.mjs";
import { modeSettings } from "./flight-controls.js";
import { AttitudeAid } from "./tuning/level.js";
import { mixFirmware } from "./tuning/mixer.js";

function model(frame, family, response = 1, mode = 1) {
  const o = restoreTune(build(frame), family);
  return new Flight(
    { ...o, ...modeSettings(mode), response },
    new Vector3(0, 120, 0),
    { alt: 100, speed: 0, az: 0 },
  );
}

test("Earth-referenced yaw follows world up through pitch, bank and heading wrap", () => {
  const s = model(1, "bf");
  for (const heading of [-3.14, 0, 3.14])
    for (const sign of [-1, 1]) {
      const e = s.heading.set(0.4, heading, -0.3, "YXZ");
      const target = [0, sign * 3, 0];
      new AttitudeAid().shape(s, target, 0, 0, e, 1 / 480);
      const world = new Vector3()
        .fromArray(target)
        .applyQuaternion(s.q.setFromEuler(e));
      assert(world.distanceTo(new Vector3(0, sign * 3, 0)) < 1e-9);
    }
});

test("Level mixer preserves hover thrust even when the requested yaw would clip", () => {
  for (const f of ["inav", "bf"])
    for (const sign of [-1, 1]) {
      const s = model(1, f);
      s.throttle = 0.31;
      mixFirmware(s, [0, 0.48 * sign, 0], 1, 1);
      assert.equal(s.yawLimited, sign);
      assert(s.clipped);
      assert(
        Math.abs(s.outputs.reduce((a, x) => a + x * x, 0) / 4 - 0.31 ** 2) <
          1e-8,
      );
      assert((s.outputs[0] - s.outputs[1]) * sign > 0);
    }
});

test("Both directions of a full Level yaw while pitching forward keep all seven Betaflight builds upright", () => {
  for (let i = 0; i < frames.length; i++)
    for (const sign of [-1, 1]) {
      const s = model(i, "bf");
      for (let j = 0; j < 1560; j++) {
        s.step(
          { yaw: j < 240 || j >= 1200 ? 0 : sign, pitch: j < 700 ? 0.55 : 0 },
          0,
        );
        assert(s.up.y > Math.cos(45 * rad), s.f.name);
        assert(Math.abs(s.p.y - 120) < 1, s.f.name);
        if (j === 1199) assert(-sign * s.w.y > 150 * rad, s.f.name);
      }
      // Large props hold their spin longer now that air, not a fixed
      // constant, slows the yaw. The 10 inch still settles within a second.
      assert(Math.abs(s.w.y) < 8 * rad && s.up.y > 0.99, s.f.name);
    }
});

test("Sustained yaw, reversal and release do not induce climb or bank oscillation", () => {
  for (const [i, f] of [
    [1, "bf"],
    [2, "bf"],
    [6, "bf"],
    [4, "inav"],
    [1, "ap"],
    [1, "basic"],
  ]) {
    const s = model(i, f);
    for (let j = 0; j < 2950; j++) {
      const yaw = j < 240 || j >= 2100 ? 0 : j < 1280 ? 1 : -1;
      s.step({ yaw }, 0);
      assert(Math.abs(s.p.y - 120) < 1, s.f.name);
      assert(Math.hypot(s.w.x, s.w.z) < 10 * rad, s.f.name);
      if (j === 1200 || j === 2099) assert(-yaw * s.w.y > 100 * rad, s.f.name);
    }
    assert(Math.abs(s.w.y) < 15 * rad, s.f.name);
  }
});

test("Soft and Balanced ease assisted yaw without rewriting Direct or manual Acro rates", () => {
  for (const mode of [0, 1, 2])
    for (const response of [0, 1, 2]) {
      const s = model(1, "bf", response, mode);
      for (let j = 0; j < 100; j++) s.step({ yaw: 1 }, 0);
      const rate = -s.setpoint[1] / rad;
      const expected =
        mode === 0 || response === 2 ? 670 : response === 0 ? 150 : 220;
      assert(Math.abs(rate - expected) < 3, [mode, response, rate].join(" "));
    }
});
