import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, dt } from "./physics.js";
import { coach, nearest } from "./intelligence/coach.js";
import { alternate } from "./garage/firmware.js";
import { profile, current } from "./tuning/profile.js";
import { record, summary } from "./telemetry.js";
import { windField } from "./air.js";
import { brushTree } from "./damage.js";
import { lagFactor } from "./intelligence/lag.js";
import examples from "./intelligence/examples.json" with { type: "json" };
import { readFileSync } from "node:fs";
const craft = (opt = {}) =>
  new Flight({ ...factory(), frame: 1, ...opt }, new Vector3(0, 5, 0), {
    speed: 6,
    az: 0,
    alt: 0,
  });
test("Bounded learned time constant preserves speed equilibrium and improves held-out RPM", () => {
  for (let i = 0; i <= 1000; i += 20)
    for (let j = 0; j <= 1000; j += 20)
      assert(Math.abs(Math.log(lagFactor(i, j))) <= 0.85);
  const sim = craft({ vxDrive: true, neuralLag: true });
  const b = sim.powertrain;
  const max = sim.maxSpin;
  sim.rps.fill(max);
  assert.equal(b.motor(sim, 0, max, max, dt), max);
  const rows = readFileSync("docs/reality-check.csv", "utf8")
    .trim()
    .split("\n")
    .slice(3);
  assert.equal(rows.length, 6);
  for (const row of rows) {
    const r = row.split(",").map(Number);
    assert(r[13] < r[11]);
  }
  assert.equal(craft({ neuralLag: true }).o.neuralLag, false);
  const input = { throttle: 0.6 };
  const run = (learn) => {
    const s = craft({ vxDrive: true, neuralLag: learn, assist: false });
    for (let i = 0; i < 240; i++) s.step(input);
    return s.rps[0];
  };
  assert.equal(run(true), run(true));
  assert.notEqual(run(false), run(true));
});
test("Coach reads a real synthetic step, leaves profile unchanged and names a manual test", () => {
  const a = { ...factory(), frame: 1, bf: profile({ v: current }) };
  const b = {
    ...a,
    bf: profile({ v: current, simplified_pids_mode: "OFF", p_roll: 10 }),
  };
  const before = JSON.stringify([a, b]);
  const [x, y] = [a, b].map((o) => record(o, 0, true, 0.48));
  const note = coach(
    summary(y, true),
    summary(x, true),
    b,
    0,
    0.48,
    y[355].target,
    x[355].target,
    a,
  ).join(" ");
  assert.match(note, /raise p_roll/);
  assert.equal(JSON.stringify([a, b]), before);
  assert.equal(nearest(examples[1]).change, "lowP");
});
test("Coach distinguishes gain families and defers changes when comparison is confounded", () => {
  const a = {
    rms: 10,
    rise: 20,
    overshoot: 10,
    settling: 110,
    residual: 1,
    clip: 0,
    vibration: 1,
  };
  const b = { ...a, overshoot: 30 };
  for (const [family, key] of [
    ["ap", "ATC_RAT_PIT_P"],
    ["inav", "mc_p_pitch"],
  ]) {
    const o = { altTune: alternate(family) };
    const feedback = (patch, target = 100) =>
      coach({ ...b, ...patch }, a, o, 1, 0.48, target, 100).join(" ");
    assert.ok(feedback({}).includes(key));
    for (const patch of [
      { clip: 20 },
      { propLoss: 1 },
      { motorLoss: 3 },
      { vibration: 20 },
      { overshoot: null },
    ])
      assert(!feedback(patch).includes("Manual experiment"));
    assert(!feedback({}, 140).includes("Manual experiment"));
  }
});
test("Terrain lift, canopy disturbance and foliage severity depend on local conditions", () => {
  const s = craft({ gust: 0, eddy: 0, thermal: 0, draft: 0, wind: 100 });
  s.terrainHeight = (x) => x * 0.45;
  const get = () => windField(s, 0, Infinity, 0, 0).y;
  assert.ok(get() > 0);
  s.weather.az = Math.PI;
  assert.ok(get() < 0);
  s.weather.az = 0;
  s.terrainHeight = () => 0;
  const wear = (density, guardOn) => {
    const f = craft({guardOn});
    f.v.set(5, 0, 0);
    f.rps.fill(200);
    brushTree(f, { foliage: [-1, 0, 0, 8], density }, dt);
    if (guardOn) assert(!f.propWear.some(Boolean));
    return Math.max(...(guardOn ? f.guardDamage : f.propWear));
  };
  for (const guards of [true, false])
    assert.ok(wear(0.9, guards) > wear(0.15, guards));
  const still = get();
  s.v.set(5, 0, 0);
  brushTree(s, { foliage: [-1, 0, 0, 8], density: 0.9 }, dt);
  s.t = 0.12;
  assert.notEqual(get(), still);
  s.t = 1;
  assert.equal(get(), still);
});
test("Response test remembers only measurements and never invokes apply", async () => {
  const { JSDOM } = await import("jsdom");
  const { createCanvas } = await import("@napi-rs/canvas");
  const { laboratory } = await import("./lab.js");
  const dom = new JSDOM("<div id='lab'></div>", {
    url: "https://example.test/",
  });
  const { window } = dom;
  globalThis.document = window.document;
  globalThis.localStorage = window.localStorage;
  globalThis.cancelAnimationFrame = () => {};
  window.HTMLCanvasElement.prototype.getContext = function () {
    this.surface ??= createCanvas(this.width, this.height);
    return this.surface.getContext("2d");
  };
  const root = document.getElementById("lab");
  const o = { ...factory(), frame: 1, bf: profile({ v: current }) };
  const before = JSON.stringify(o);
  const run = async () => {
    const dispose = laboratory(
      root,
      o,
      () => assert.fail("Unexpected apply"),
      null,
      true,
    );
    await new Promise((r) => setTimeout(r, 75));
    assert(
      root.querySelector("#coach button"),
      root.querySelector("#labMsg").textContent,
    );
    return dispose;
  };
  const stop = await run();
  root.querySelector("#coach button").click();
  stop();
  assert.equal(localStorage.length, 1);
  assert.equal(localStorage.key(0), "apex.coachMark");
  const finish = await run();
  assert.match(root.querySelector("#coach").textContent, /Since your saved B/);
  assert.equal(JSON.stringify(o), before);
  finish();
  window.close();
});
