import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Receiver, skyMask, dilution, navigation } from "./navigation.js";
import { HomeFlight } from "./home.js";
import { hardware, fit } from "./garage/parts.js";
import { layout } from "./firmware/layout.js";
import { pilotModel } from "./launch.js";
import { skyFlock } from "./flock.js";

function rig(gps) {
  const hw = hardware(fit({ frame: "frame-1", gps }));
  return {
    hw,
    p: new Vector3(0, 0.1, 0),
    origin: new Vector3(0, 0.1, 0),
    v: new Vector3(),
    weather: {},
    o: { bf: {}, navigation: { bf: { require: true, min: 8 } } },
    powertrain: { idleTime: 0 },
    t: 0,
  };
}
const ground = () => 0;
test("Each virtual receiver has its own cold start and compass eligibility", () => {
  for (const [id, delay, compass] of [
    [1, 23, false],
    [2, 23, true],
    [3, 26, false],
    [4, 26, true],
    [5,23,false], [6,23,true], [7,26,false], [8,26,true],
  ]) {
    const gps = "gps-" + id,
      s = rig(gps),
      h = new HomeFlight(s, ground);
    assert(h.blocked);
    for (let i = 1; i < delay * 4; i++) {
      s.powertrain.idleTime = i / 4;
      h.sample();
      assert(!h.ready);
    }
    s.powertrain.idleTime = delay;
    h.sample();
    assert(h.ready);
    assert(!h.blocked);
    for (const family of ["bf", "inav", "ap", "basic"]) {
      const o = {
        parts: { gps },
        ...(family === "bf"
          ? { bf: {} }
          : family === "basic"
            ? {}
            : { altTune: { family } }),
      };
      assert.equal(
        layout(o).rows.some((r) => r.id === "compassTape"),
        compass,
      );
    }
  }
});
test("Blocked sky drops a fix, hot recovery takes a second, indoor GPS is unavailable", () => {
  const mask = skyMask(ground, [[0, 4, 0, 40, 0.1, 40]]),
    s = rig("gps-3");
  s.p.x = 100;
  const rx = new Receiver(mask);
  rx.sample(s, 26);
  assert(rx.locked);
  s.p.x = 0;
  rx.sample(s, 26.25);
  assert.equal(rx.sats, 0);
  assert(!rx.locked);
  s.p.x = 100;
  rx.sample(s, 27);
  assert(!rx.locked);
  rx.sample(s, 27.25);
  assert(rx.locked);
  s.weather.indoor = true;
  rx.sample(s, 28);
  assert(!rx.locked);
  assert.equal(dilution(Array(8).fill([1, 0, 0, 1])), Infinity);
  assert(skyMask(ground, [], [[100, 0, 0, 10]])(s.p, 3, 24).length < 24);
  assert(skyMask((x) => (x > 1 ? 150 : 0))(new Vector3(), 0, 24).length < 24);
});
test("The launch gate honors each profile, HDOP, bypass and disabled sensors", () => {
  const s = rig("gps-1"),
    h = new HomeFlight(s, ground);
  s.o.navigation = navigation({
    bf: { min: 81, require: true },
    inav: { min: 33 },
    ap: { min: 6, hdop: 140, require: true },
  });
  assert.equal(s.o.navigation.bf.min, 50);
  assert.equal(s.o.navigation.inav.min, 10);
  s.t = 25;
  h.sample();
  assert(h.fix);
  assert(h.blocked);
  s.o.navigation.bf.require = false;
  assert(!h.blocked);
  delete s.o.bf;
  s.o.altTune = { family: "ap" };
  h.rx.hdop = 1.41;
  assert(h.blocked);
  h.rx.hdop = 1.39;
  assert(!h.blocked);
  s.ext = { f: "ap", c: { SIM_GPS_DISABLE: 1 }, nav: {} };
  s.t++;
  h.sample();
  assert(h.blocked);
  assert(!h.fix);
  assert(!new HomeFlight(rig("gps-off"), ground).blocked);
});
test("Pilot wears system-specific gear and carries each radio style", () => {
  const models = new Set();
  for (const vtx of ["DJI", "HDZero", "Walksnail", "Analog"])
    for (const radio of [0, 1, 2]) {
      const pilot = pilotModel(vtx, radio);
      models.add(pilot.name);
      pilot.geometry.computeBoundingBox();
      assert(pilot.geometry.boundingBox.max.y > 1.7);
      pilot.geometry.dispose();
      pilot.material.dispose();
    }
  assert.equal(models.size, 12);
});
test("Menu flocks stop drawing during flight or reduced motion and resume with new flocks", () => {
  const reduce = { matches: false };
  globalThis.window = { matchMedia: () => reduce };
  try {
    let birds = 0;
    const context = {
      clearRect() {},
      scale() {},
      beginPath() {},
      moveTo() {},
      quadraticCurveTo() {},
      fill() {
        birds++;
      },
    };
    const render = skyFlock(
      { clientWidth: 800, clientHeight: 144, getContext: () => context },
      () => 0.5,
    );
    render(0, true);
    render(40, true);
    assert.equal(birds, 6);
    render(80, false);
    assert.equal(birds, 6);
    reduce.matches = true;
    render(120, true);
    assert.equal(birds, 6);
    reduce.matches = false;
    render(160, true);
    render(200, true);
    assert.equal(birds, 12);
  } finally {
    delete globalThis.window;
  }
});
