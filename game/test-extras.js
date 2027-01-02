// Every add-on part must change the flight, the link or the picture.
import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, dt } from "./physics.js";
import { catalog, fit, hardware, options, byId } from "./garage/parts.js";
import { account, checkout, equip, snapshot } from "./garage/store.js";
import { restoreTune } from "./tuning/presets.js";
import { staticBench, mismatches } from "./garage/bench.js";
import { airframe } from "./airframe.js";
import { evaluate } from "./rf.js";
import { modesFor } from "./flight-controls.js";

const build = (parts) => equip(factory(), checkout(account(), { frame: "frame-0", ...parts }));
const ship = (parts) => {
  const s = new Flight({ ...restoreTune(build(parts), "ap"), windOn: false }, new Vector3(0, 40, 0), { speed: 0, az: 0, alt: 0 });
  s.armed = true;
  s.up = new Vector3(0, 1, 0);
  s.powertrain.idleTime = 40;
  return s;
};
const path = (x) => ({ distance: 450, foliage: 0, walls: 0, solid: 0, ridge: 0, edge: null, pair: null, dx: 0, dy: 0, dz: -1, ...x });
const picture = (parts, x = {}, turn = 0) => { const s = ship(parts); s.armYaw = turn; return evaluate(path(x), s).video; };

test("Old saves get nothing extra and keep their numbers", () => {
  const old = fit({ frame: "frame-0", gps: "gps-2" });
  for (const k of ["guard", "cap", "action", "flow"]) assert.equal(old[k], k + "-off");
  const hw = hardware({ frame: "frame-0" });
  assert.equal(hw.cda, 0);
  assert.equal(hw.range, 0);
  assert.equal(hw.settings.noise, 23);
  assert.equal(hw.settings.video, 3);
});
test("Each add-on fits its frames only", () => {
  for (const frame of catalog.frame)
    for (const k of ["guard", "cap", "action"])
      for (const x of options(k, { frame: frame.id }))
        assert(!x.bases || x.bases.includes(frame.base));
  assert(options("guard", { frame: "frame-3" }).some((x) => x.name === "Canopy"));
});
test("An action camera adds weight, drag and a heavy nose", () => {
  const a = ship({}), b = ship({ action: "action-4" }), c = ship({ action: "action-1" });
  assert(Math.abs(b.mass - a.mass - 0.159) < 1e-9);
  assert(b.dragArea > a.dragArea + 0.0037 && c.dragArea < b.dragArea);
  assert(b.cgZ < a.cgZ - 0.004, "nose " + b.cgZ);
  const back = airframe({ ...b.o }, hardware(b.o.parts, { battery: 2 }));
  assert(Math.abs(back.cgZ) < Math.abs(b.cgZ), "moving the pack back helps");
  assert(staticBench(b.hw).ratio < staticBench(a.hw).ratio * 0.9);
});
test("Antennas and goggles change the picture at range", () => {
  const stock = picture({}), dipole = picture({ antenna: "antenna-1" }), axial = picture({ antenna: "antenna-4" });
  assert(dipole < stock && stock < axial, [dipole, stock, axial].join());
  const over = { dz: -0.2, dy: 0.98 };
  const drop = (id) => picture({ antenna: id }) - picture({ antenna: id }, over);
  assert(drop("antenna-4") > drop("antenna-3"), "blind spot overhead");
  assert(picture({ ground: "ground-4" }) > picture({ ground: "ground-3" }));
  assert(picture({ ground: "ground-4" }, {}, Math.PI) < picture({ ground: "ground-4" }), "narrow beam");
  assert(picture({ ground: "ground-4" }, {}, Math.PI) >= stock - 1e-9, "omni behind");
  assert(picture({ ground: "ground-1" }) < stock);
  assert.equal(build({ ground: "ground-1" }).video, build({}).video + 12);
});
test("A capacitor calms the gyro and the analog picture", () => {
  assert(build({ cap: "cap-3" }).noise < build({ cap: "cap-2" }).noise);
  assert(build({ cap: "cap-2" }).noise < build({}).noise);
  const loaded = (cap) => { const s = ship({ cap }); s.amps = 80; return evaluate(path(), s).video; };
  assert(loaded("cap-3") > loaded("cap-off"));
});
test("Bumpers, skids and guards trade drag for softer hits", () => {
  const bare = hardware({ frame: "frame-0" }).build;
  for (const x of options("guard", { frame: "frame-0" }).slice(1)) {
    const b = hardware({ frame: "frame-0", guard: x.id }).build;
    assert(b.impact < bare.impact && b.drag > bare.drag, x.name);
  }
  assert(hardware({ frame: "frame-0", guard: "guard-3" }).build.wear < 0.5);
});
test("Flow and lidar report their range, and flow unlocks position modes", () => {
  const o = restoreTune(build({ flow: "flow-2" }), "ap");
  assert.equal(hardware(o.parts).flow, true);
  assert.equal(hardware(o.parts).range, 8);
  assert(modesFor(o).includes(6));
  assert(!modesFor(restoreTune(build({ flow: "flow-4" }), "ap")).includes(5));
  assert(!modesFor(restoreTune(build({}), "bf")).includes(5));
  assert(modesFor(restoreTune(build({ gps: "gps-1" }), "bf")).includes(5));
});
test("LiHV packs start higher, pull harder and end at the same voltage", () => {
  const bench = (pack) => staticBench(hardware({ frame: "frame-0", pack }));
  const po = ship({ pack: "pack-0-0" }), hv = ship({ pack: "pack-0-hv-0" });
  for (const s of [po, hv]) s.powertrain.idle(s, 0.01);
  assert(hv.powertrain.open - po.powertrain.open > 0.7, "6 × 0.15 V");
  hv.energy = po.energy = 0.05;
  for (const s of [po, hv]) s.powertrain.supply(s);
  assert(hv.powertrain.open - po.powertrain.open < 0.02);
  assert(bench("pack-0-hv-0").thrust > bench("pack-0-0").thrust * 1.02);
  assert(bench("pack-0-four-0").thrust < bench("pack-0-0").thrust * 0.75, "4S on 6S motors is slow");
});
test("Every motor, prop and pack in the catalog lifts its own class", () => {
  const weak = [];
  for (const k of ["motor", "prop", "pack"])
    for (const x of catalog[k]) {
      const frame = catalog.frame.find((f) => x.series ? f.series === x.series : f.base === x.base && !f.series && (!x.cells || f.cells === x.cells))
        ?? catalog.frame.find((f) => f.base === x.base);
      const parts = { frame: frame.id, [k]: x.id };
      // Four-cell motors go with four-cell packs.
      if (k === "motor" && x.cells !== frame.cells) {
        const p = catalog.pack.find((q) => q.base === x.base && q.cells === x.cells && !q.series);
        if (p) parts.pack = p.id;
      }
      const r = staticBench(hardware(parts));
      if (r.blocked || !(r.ratio > 1.5)) weak.push(x.id + " " + r.ratio.toFixed(2) + " " + r.blocked);
      assert(byId.get(x.id) === x);
    }
  assert.deepEqual(weak, []);
});
test("DJI O3 pairs with its own camera", () => {
  const hw = hardware({ frame: "frame-0", vtx: "vtx-8" });
  assert.equal(hw.p.camera.id, "camera-9");
  assert(hw.build.videoOK);
  assert.equal(hw.settings.video, 30);
  assert(ship({ vtx: "vtx-8" }).powertrain);
});
test("A hold of Loiter survives in the saved tune", () => {
  assert.equal(snapshot({ ...restoreTune(build({ gps: "gps-2" }), "ap"), assist: true, aid: 0, hold: 4 }).hold, 4);
});
test("The fit warning stays quiet for every matched kit and speaks for mixed ones", () => {
  for (const f of catalog.frame) {
    const { parts, faults } = mismatches(hardware({ frame: f.id }));
    assert.deepEqual([f.name, parts.map((x) => x.id), faults], [f.name, [], []]);
  }
  // A 4S motor is wrong on a 6S pack and right on a 4S one.
  const motor = "motor-0-four-0", four = catalog.pack.find((x) => x.base === 0 && x.cells === 4).id;
  const odd = (parts) => { const m = mismatches(hardware({ frame: "frame-0", ...parts })); return m.parts.length + m.faults.length; };
  assert(odd({ motor }) && odd({ pack: four }));
  assert.equal(odd({ motor, pack: four }), 0);
  const names = (parts) => mismatches(hardware({ frame: "frame-0", ...parts })).parts.map((x) => x.k);
  assert(names({ prop: "prop-6-0" }).includes("prop"));
  assert(names({ pack: "pack-3-0" }).includes("pack"));
  const camera = catalog.camera.find((x) => x.type !== hardware({ frame: "frame-0" }).p.vtx.type);
  const mixed = mismatches(hardware({ frame: "frame-0", camera: camera.id }));
  assert(mixed.parts.length || mixed.faults.length);
});
