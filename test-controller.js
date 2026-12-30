import test from "node:test";
import assert from "node:assert/strict";
import {
  Controller,
  Calibration,
  normalizeAxis,
  inputs,
  assign,
  assignAxis,
  defaults,
  devices,
  controllerPanel,
} from "./controller.js";
import { JSDOM } from "jsdom";
const pad = () => ({
  index: 3,
  id: "Test wireless",
  mapping: "standard",
  connected: true,
  axes: [0, 0, 0, 0],
  buttons: Array(16).fill(0),
});
test("Center, asymmetric sweep, partial calibration rejection, linear dead zone and inversion", () => {
  const p = pad(),
    config = defaults(p),
    cal = new Calibration();
  assert.throws(() => cal.center(config.axes));
  for (let i = 0; i < 20; i++) cal.sampleRest([0.05, -0.1, 0, 0]);
  cal.center(config.axes);
  assert.throws(() => cal.finish(config));
  cal.sampleSweep([-0.8, -0.9, -1, -1]);
  cal.sampleSweep([0.72, 0.71, 1, 1]);
  cal.finish(config);
  assert.equal(normalizeAxis(0.05, config.ranges[0], 0.09), 0);
  assert.equal(normalizeAxis(-0.8, config.ranges[0], 0.09), -1);
  p.axes = [0.72, -0.9, 0.07, -1];
  assert.deepEqual(inputs(p, config), { lift: 1, yaw: 1, roll: 0, pitch: 1 });
  assignAxis(config, 0, 2);
  config.inverted[2] = true;
  assert.equal(inputs(p, config).roll, -1);
  assert.equal(new Set(config.axes).size, 4);
});
test("Held buttons, conflict resolution, neutral safety, unplug and reconnect", () => {
  const c = new Controller(),
    p = pad();
  p.buttons[9] = 1;
  p.axes[1] = -1;
  assert.deepEqual(c.poll([p]).actions, []);
  assert.equal(c.poll([p]).data.lift, 0);
  p.axes[1] = 0;
  p.buttons[9] = 0;
  c.poll([p]);
  p.buttons[9] = 1;
  p.axes[1] = -1;
  assert.deepEqual(c.poll([p]).actions, ["pause"]);
  assert.equal(c.poll([p]).data.lift, 1);
  assert.deepEqual(c.poll([p]).actions, []);
  assign(c.profile, "photo", 3);
  assert.equal(c.profile.buttons.camera, -1);
  p.buttons[3] = 1;
  assert.deepEqual(c.poll([p]).actions, ["photo"]);
  assert(c.poll([]).lost);
  assert(!c.poll([]).lost);
  assert.equal(c.poll([p]).data.lift, 0);
});
test("Native snapshots, calibration UI, mapping persistence and no stuck inputs after loss", () => {
  const dom = new JSDOM("<main></main>", {
    url: "https://appassets.androidplatform.net",
  });
  const p = pad(),
    doc = dom.window.document;
  let tick;
  Object.assign(globalThis, {
    document: doc,
    apexControllers: { 3: p },
    localStorage: dom.window.localStorage,
    requestAnimationFrame: (f) => {
      tick = f;
      return 1;
    },
    cancelAnimationFrame: () => {},
  });
  const c = new Controller(),
    stop = controllerPanel(doc.querySelector("main"), c);
  const el = (id) => doc.getElementById(id);
  assert.equal(devices()[0], p);
  el("calibrate").click();
  const t = performance.now();
  for (let j = 0; j < 20; j++) tick(t + j * 50);
  p.axes.fill(0.8);
  tick(t + 1100);
  p.axes.fill(-0.95);
  tick(t + 1150);
  p.axes.fill(0);
  el("calibrate").click();
  assert.equal(c.profile.ranges[1][0], -0.95);
  el("bindphoto").click();
  p.buttons[4] = 1;
  tick(t + 1200);
  assert.equal(c.profile.buttons.photo, 4);
  const fresh = new Controller();
  fresh.poll([p]);
  assert.equal(fresh.profile.buttons.photo, 4);
  globalThis.apexControllers = {};
  tick(t + 1300);
  assert(el("padStatus").textContent.includes("Waiting"));
  stop();
});

test("Directional mappings hold, cancel and release, discrete commands fire once", () => {
  const c = new Controller(),
    p = pad();
  c.poll([p]);
  for (const [index, action] of [
    "up",
    "down",
    "left",
    "right",
    "acro",
    "level",
    "horizon",
    "turtle",
    "reset",
  ].entries())
    assign(c.profile, action, index);
  p.buttons[0] = p.buttons[3] = 1;
  assert.equal(c.poll([p]).directions.pitch, 1);
  assert.equal(c.poll([p]).directions.roll, 1);
  p.buttons[1] = p.buttons[2] = 1;
  assert.equal(c.poll([p]).directions.pitch, 0);
  assert.equal(c.poll([p]).directions.roll, 0);
  p.buttons.fill(0);
  c.poll([p]);
  for (const [index, name] of [
    "acro",
    "level",
    "horizon",
    "turtle",
    "reset",
  ].entries()) {
    p.buttons[index + 4] = 1;
    assert.deepEqual(c.poll([p]).actions, [name]);
    assert.deepEqual(c.poll([p]).actions, []);
  }
});
