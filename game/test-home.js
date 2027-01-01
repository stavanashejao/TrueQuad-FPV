import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, dt } from "./physics.js";
import { HomeFlight } from "./home.js";
import { equip, checkout, account } from "./garage/store.js";
import { catalog, fit, hardware } from "./garage/parts.js";
import { profile, current } from "./tuning/profile.js";
import { starter } from "./garage/firmware.js";
import { Controller } from "./controller.js";

const air = { floor: 0, ceiling: Infinity, wall: Infinity, wx: 0, wz: 0 };
function fly(fam = "bf", parts = {}, extra = {}, indoor = false) {
  const cfg = equip(
    factory(),
    checkout(account(), { frame: "frame-1", gps: "gps-1", ...parts }),
  );
  return new Flight(
    {
      ...cfg,
      assist: false,
      bf: fam === "bf" ? profile({ v: current }) : null,
      altTune: starter(fam),
      ...extra,
    },
    new Vector3(7, 19, 240),
    { speed: 4, az: 0.23, alt: 1200, indoor },
  );
}
test("Every digital link resolves stored auto power with a live RF output and correct camera", () => {
  for (const vtx of catalog.vtx) {
    const parts = fit({ frame: "frame-0", vtx: vtx.id, power: vtx.powers ? undefined : "power-auto" });
    const { p } = hardware(parts);
    assert.equal(p.camera.type, vtx.type);
    assert.equal(p.power.auto, true);
    if (vtx.powers) assert.equal(p.power.mw, Math.min(...vtx.powers));
    assert(p.power.mw > 0);
    const s = fly("bf", parts);
    s.powertrain.idle(s, 0.05, 0);
    assert(s.powertrain.rf > 0);
    if (!vtx.powers) assert.equal(s.powertrain.videoWatts, vtx.id==="vtx-5" ? 6.3 : vtx.id==="vtx-6" ? 5 : 4.8);
    s.step();
    assert(s.powertrain.rf > 0);
  }
  const off = fly(
    "ap",
    { vtx: "vtx-2" },
    { extensions: { ap: { video: 1, VTX_ENABLE: 0 } } },
  );
  off.step();
  assert.equal(off.powertrain.rf, 0);
});
test("GPS home is horizontal, relative to yaw, and only available with a receiver outdoors", () => {
  for (const s of [fly("bf", { gps: "gps-off" }), fly("bf", {}, {}, true)]) {
    const h = new HomeFlight(s, () => 0);
    assert.equal(h.fix, null);
    assert(!h.start());
  }
  const s = fly("bf", { gps: "gps-2" });
  s.p.z += 10;
  s.p.y += 20;
  s.v.x = 5;
  const h = new HomeFlight(s, () => 0);
  s.t=24; h.sample();
  assert.match(h.label(), /↑ 10 m · 5.0 m\/s/);
  s.heading.y = Math.PI / 2;
  assert.match(h.label(), /→/);
  s.p.x += 50;
  h.sample();
  assert.equal(h.fix.distance, 10);
  s.t += 0.11;
  h.sample();
  assert(h.fix.distance > 50);
});
test("Copter delayed fix and signal loss gate the game assist", () => {
  const s = fly(
    "ap",
    {},
    { extensions: { ap: { SIM_GPS_LOCKTIME: 0.3, SIM_GPS_LAG_MS: 100 } } },
  );
  const h = new HomeFlight(s, () => 0);
  assert(!h.start());
  s.powertrain.idleTime=24;
  for (let i = 0; i < 300; i++) h.step({}, air);
  assert(h.start());
  s.ext.c.SIM_GPS_DISABLE = 1;
  h.step({}, air);
  h.step({}, air);
  assert.equal(h.phase, "");
  assert.equal(h.fix, null);
  assert(!s.o.assist);
});
for (const f of ["bf", "ap", "inav"])
  test(
    f +
      " returns from 78 m in wind with an offset heading and holds over launch",
    () => {
      const s = fly(f);
      s.p.x += 29;
      s.p.y = 12;
      s.p.z -= 72;
      s.v.x = 4;
      s.q.setFromAxisAngle(new Vector3(0, 1, 0), 1.7);
      const h = new HomeFlight(s, (_, z) => (z > 190 && z < 200 ? 16 : 0));
      const before = s.p.clone(),
        energy = s.energy;
      s.powertrain.idleTime=27;h.sample();
      assert(h.start());
      assert(s.p.equals(before));
      assert(h.top >= 28);
      const phases = new Set();
      for (let i = 0; i < 65 / dt; i++) {
        h.step({}, air);
        phases.add(h.phase);
        assert(s.up.y > 0);
        if(s.p.z>190 && s.p.z<200) assert(s.p.y > 16,"ridge clearance");
        assert(!s.faultEvent);
      }
      assert.deepEqual([...phases], ["Climb", "Return", "Descend", "Home"]);
      // Random gusts push the quad around the pad like a real GPS hold.
      assert(s.p.distanceTo(s.origin) < 2.4);
      assert(s.energy < energy && !s.o.assist);
      h.stop();
      assert(!h.phase && !s.receiver.samples.length);
    },
  );
test("Gamepad D-pad up triggers one return action per press", () => {
  const c = new Controller(),
    p = {
      index: 0,
      id: "virtual",
      mapping: "standard",
      buttons: Array(16).fill(0),
      axes: [0, 0, 0, 0],
    };
  c.poll([p]);
  p.buttons[12] = 1;
  assert.deepEqual(c.poll([p]).actions, ["home"]);
  assert.deepEqual(c.poll([p]).actions, []);
});
import { blankFrame } from "./backup-view.js";
test("The first-frame probe distinguishes black, visible and lost buffers", () => {
  const gl = {
    drawingBufferWidth: 640,
    drawingBufferHeight: 360,
    isContextLost: () => false,
    readPixels: (x, y, w, h, fmt, type, p) => p.set([0, 0, 0, 255]),
  };
  assert(blankFrame(gl));
  gl.readPixels = (x, y, w, h, fmt, type, p) => p.set([5, 30, 45, 255]);
  assert(!blankFrame(gl));
  gl.isContextLost = () => true;
  assert(blankFrame(gl));
});
