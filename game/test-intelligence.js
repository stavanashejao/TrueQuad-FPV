import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { command } from "./intelligence/panel.js";
import { predict, FrameForecast, fault } from "./intelligence/models.js";
import { factory, Flight } from "./physics.js";
import { Vector3 } from "three";
import cases from "./intelligence/examples.json" with { type: "json" };
test("Voice navigation allowlist never applies a tune", () => {
  assert.equal(command(" Show tracking! "), "tracking");
  assert.equal(command("Explain feed forward."), "ff");
  for (const x of [
    "apply",
    "change PID",
    "set throttle",
    "constructor",
    "raise roll P",
    "arm",
  ])
    assert.equal(command(x), undefined);
  for (const line of [
    "p",
    "i",
    "d",
    "ff",
    "damage",
    "clip",
    "settle",
    "steady",
    "peak",
    "rise",
  ])
    assert.equal(
      readFileSync("public/audio/instructor/" + line + ".ogg")
        .subarray(0, 4)
        .toString(),
      "OggS",
    );
});
test("Fitted regressors distinguish local weather, loading and simulated symptoms", () => {
  assert(predict("mist", [0, 1, 0, 0]) > predict("mist", [1, 0, 0, 0]));
  assert(
    predict("impact", [1, 0.8, 1, 0.5]) >
      predict("impact", [0.2, 0.2, 0.3, 0.5]),
  );
  assert(predict("flow", [1, 0.5, 1]) > predict("flow", [1, 0, 1]));
  assert(cases.some((r) => fault(r).length > 0));
});
test("Frame predictor learns overload and recovers on a regular cadence", () => {
  const f = new FrameForecast();
  for (let i = 0; i < 60; i++) f.observe(30, 16.7);
  assert(f.stressed());
  for (let i = 0; i < 180; i++) f.observe(16.7, 16.7);
  assert(!f.stressed());
});
test("Experimental drag dissipates energy and is isolated from other frames", () => {
  const run = (frame, learnedFlow) => {
    const s = new Flight(
      { ...factory(), frame, learnedFlow, windOn: false },
      new Vector3(0, 100, 0),
      { speed: 0, az: 0, alt: 0 },
    );
    s.v.set(14, -10, 0);
    s.step({});
    return s;
  };
  const a = run(1, false),
    b = run(1, true);
  assert(b.flowGain > 0 && b.flowGain <= 1);
  assert(b.dragForce.dot(b.v) < a.dragForce.dot(a.v));
  assert.equal(run(0, true).o.learnedFlow, false);
});
