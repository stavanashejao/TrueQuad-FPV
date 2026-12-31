import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { rig } from "./checks/flight-study.js";
import { Pacer } from "./pacing.js";
import { ParkFlow } from "./park-flow.js";
import { terrainPatches, terrainDetail } from "./terrain-mesh.js";
import { impactDamage } from "./damage.js";
import { craft, rotorPose } from "./craft.js";
import { stepFragments, fragmentView } from "./fragments.js";
import { checkout, account, settle, quote } from "./garage/store.js";
import { videoSupply, outputMW } from "./video-supply.js";
import { evaluate } from "./rf.js";

test("Fractional and jittery refresh preserves steady draws and respects the 120 cap", () => {
  for (const hz of [59.94, 60, 90, 119.88, 120, 144])
    for (const jitter of [0, 1.2, 2.8]) {
      const p = new Pacer();
      let drops = 0;
      for (let i = 0; i < 60 * hz; i++) {
        if (!p.due((i * 1000) / hz + jitter * Math.cos(i * 2.1)) && i >= hz)
          drops++;
        assert.equal(p.cooldown, 0);
      }
      assert.equal(drops, Math.max(0, hz - 120) * 59);
      assert.equal(p.scale, 1);
    }
});
test("Terrain draw range includes the visible surface and reuses unchanged indices", () => {
  const n = 72,
    source = new T.PlaneGeometry(72, 72, n, n).rotateX(-Math.PI / 2);
  const root = terrainPatches(source, n, new T.MeshBasicMaterial());
  const lod = terrainDetail(root, n);
  const cam = new T.PerspectiveCamera(60, 1, 0.1, 40);
  const pos = source.attributes.position;
  for (const x of [0, 12, -25]) {
    cam.position.set(x, 12, 12);
    cam.lookAt(5, 0, -14);
    cam.updateMatrixWorld();
    lod.update(cam, 3);
    const fine = root.geometry;
    assert(
      fine.drawRange.count > 0 && fine.drawRange.count < source.index.count,
    );
    const set = new Set();
    const dst = fine.index.array;
    for (let i = 0; i < fine.drawRange.count; i += 3)
      set.add(dst.slice(i, i + 3).join());
    const idx = source.index.array;
    const center = new T.Vector3(),
      point = new T.Vector3();
    let visible = 0;
    for (let i = 0; i < idx.length; i += 3) {
      center.set(0, 0, 0);
      for (let j = i; j < i + 3; j++)
        center.add(point.fromBufferAttribute(pos, idx[j]));
      center.divideScalar(3).project(cam);
      if (Math.max(...center.toArray().map(Math.abs)) <= 1) {
        assert(set.has(idx.slice(i, i + 3).join()));
        visible++;
      }
    }
    assert(visible > 100);
    const version = fine.index.version;
    lod.coarse(true, null, cam);
    assert.notEqual(root.geometry, fine);
    lod.coarse(false);
    lod.update(cam, 3);
    assert.equal(root.geometry, fine);
    assert.equal(fine.index.version, version);
  }
});
test("Wind projection removes normal flow at solid boundaries and preserves symmetry", () => {
  const g = new ParkFlow([[4, 0, 0, 2, 4, 8]]),
    p = new T.Vector3(0, 3, 0);
  let first;
  for (let i = 0; i < 40; i++) {
    g.solve(p, i / 15, 1, 0, 5);
    assert(g.after < g.before * 0.1);
    assert.equal(g.z, 0);
    assert(g.y > 0 && g.x < 0);
    if (!i) first = g.x;
    for (let j = 0; j < g.solid.length; j++)
      if (g.solid[j]) {
        for (let k = 0; k < 3; k++) {
          assert.equal(g.u[k][j], 0);
          assert.equal(g.u[k][j - [1, 225, 15][k]], 0);
        }
      }
  }
  assert(Math.abs(first - g.x) > 0.001);
  const left = { ...g.at(new T.Vector3(-0.1, 3, 0)) };
  assert.notEqual(left.x, g.at(new T.Vector3(0.1, 3, 0)).x);
  g.solve(p, 0, 1, 0, 5);
  assert.equal(g.x, first);
  g.solve(p, 1, 1, 0, 0);
  assert.deepEqual(g.at(p), { x: 0, y: 0, z: 0 });
});
test("The flight model samples a distinct 3D flow at each hub", () => {
  const s = rig(
    { frame: "frame-6" },
    { windOn: true, shelterOn: true },
    "bf",
    5,
  );
  s.parkAir = true;
  s.parkFlow = new ParkFlow([[4, 27, 0, 2, 4, 8]]);
  s.step({}, 0);
  assert(s.parkFlow.active);
  assert(s.hubWinds[0].distanceTo(s.hubWinds[1]) > 0.001);
});
const gear = { gps: "gps-1", buzzer: "buzzer-1", led: "led-1" };
function crash(frame) {
  const s = rig({ frame, ...gear });
  s.q.setFromAxisAngle(new T.Vector3(0, 1, 0), 0.29);
  s.v.set(-40, 0, 0);
  impactDamage(s, new T.Vector3(1, 0, 0), s.v, s.w);
  return s;
}
test("Terminal impacts move fitted parts about independent pivots on all frame classes", () => {
  for (let i = 0; i < 7; i++) {
    const s = crash("frame-" + i);
    const drone = craft({ ...s.f, liveWear: true });
    drone.scale.setScalar(s.arm / (s.f.duct ? 0.99 : 1.08));
    drone.position.copy(s.p);
    drone.quaternion.copy(s.q).multiply(new T.Quaternion(0, 1, 0, 0));
    for (let j = 0; j < 40; j++) stepFragments(s, 1 / 480, 0);
    rotorPose(drone, s);
    drone.updateMatrixWorld();
    const pieces = s.fragments.filter((a) => a.slot);
    const scene = new T.Scene();
    fragmentView(scene)(s.fragments, true);
    assert.equal(scene.children[0].count, s.fragments.length - pieces.length);
    for (const kind of [
      "camera",
      "pack",
      "vtx",
      "esc",
      "fc",
      "rx",
      "buzzer",
      "gps",
      "canopy",
      "motor",
      "arm",
    ])
      assert(
        pieces.some((a) => a.kind === kind),
        kind,
      );
    assert.equal(
      pieces.some((a) => a.kind === "guards"),
      s.f.duct,
    );
    assert.equal(new Set(pieces.map((a) => a.slot)).size, pieces.length);
    const slots = new Set();
    drone.traverse((m) => {
      const attr = m.geometry?.attributes?.wearSlot;
      if (attr) for (const id of attr.array) slots.add(id);
    });
    for (const a of pieces) {
      assert(slots.has(a.slot), a.kind);
      assert(a.mass > 0 && a.drag > 0 && a.p.distanceTo(a.origin) > 0.01);
      const point = drone
        .worldToLocal(a.origin.clone())
        .applyMatrix4(drone.userData.impacts.motion[a.slot]);
      assert(drone.localToWorld(point).distanceTo(a.p) < 1e-6);
      assert(s.impactNormal.dot(a.p) >= s.debrisPlane);
    }
  }
});
test("Missing accessories do not eject. Repairing GPS leaves receiver damage intact", () => {
  const s = crash("frame-1");
  const initial = checkout(account(), s.o.parts);
  const worn = settle(initial, { sim: s, time: 1, score: 0 });
  const repaired = checkout(worn, worn.parts, [worn.parts.gps]);
  const damage = (user) => quote(user, user.parts).damage.map((x) => x.item.k);
  for (const k of ["gps", "buzzer", "rx", "led"])
    assert(damage(worn).includes(k), k);
  assert(!damage(repaired).includes("gps") && damage(repaired).includes("rx"));
  const bare = rig({ frame: "frame-0", gps: "gps-0", buzzer: "buzzer-0" });
  bare.v.set(-40, 0, 0);
  impactDamage(bare, new T.Vector3(1, 0, 0), bare.v, bare.w);
  assert(!bare.fragments.some((a) => ["gps", "buzzer"].includes(a.kind)));
});
test("Each model admits its endpoints and rejects both sides of the specified supply range", () => {
  const ranges = [
    [6, 36],
    [7, 36],
    [3.7, 13.2],
    [7.4, 26.4],
    [6, 25.2],
    [7, 25],
    [2.8, 13],
    [3.1, 13],
  ];
  for (const [i, [lo, hi]] of ranges.entries()) {
    const s = {
      hw: { p: { vtx: { id: "vtx-" + i } }, build: { cfg: { videoRail: 1 } } },
    };
    const d = {};
    for (const [volts, label] of [
      [lo, "online"],
      [hi, "online"],
      [lo - 0.001, "undervoltage"],
      [lo, "restarting"],
      [hi + 0.001, "overvoltage"],
      [hi, "restarting"],
    ]) {
      s.volts = volts;
      videoSupply(s, d, 0.01);
      assert.equal(d.videoState, label);
    }
    videoSupply(s, d, 0.38);
    assert.equal(d.videoHold, 0);
  }
  for (const i of [5, 6])
    for (const [mw, expected] of [
      [0, 0],
      [1, 1],
      [100, 25],
      [200, 200],
      [800, 200],
    ])
      assert.equal(outputMW({ vtx: { id: "vtx-" + i } }, { mw }), expected);
  assert.equal(outputMW({ vtx: { id: "vtx-7" } }, { mw: 800 }), 500);
});
test("Changing a virtual supply interrupts O4 Pro video independently of RC", () => {
  const s = rig(
    { frame: "frame-0", vtx: "vtx-3", camera: "camera-4" },
    { construction: { videoRail: 2 } },
  );
  const link = () =>
    evaluate(
      { distance: 1, foliage: 0, walls: 0, solid: 0, ridge: 0, buried: 0 },
      s,
    );
  s.powertrain.idle(s, 0.05);
  assert.equal(s.powertrain.videoState, "undervoltage");
  assert.equal(link().video, 0);
  assert(link().rc > 0.9);
  s.hw.build.cfg.videoRail = 3;
  for (let i = 0; i < 9; i++) s.powertrain.idle(s, 0.05);
  assert.equal(s.powertrain.videoState, "online");
  assert(link().video > 0.9);
});

test("Distant batches preserve the original indices and stay out of the sun and mirror passes", () => {
  const n = 144,
    source = new T.PlaneGeometry(1440, 1440, n, n).rotateX(-Math.PI / 2);
  const scene = new T.Scene(),
    mat = new T.MeshBasicMaterial();
  const root = terrainPatches(source, n, mat);
  scene.add(root);
  const lod = terrainDetail(root, n, new T.MeshBasicMaterial(), scene);
  const horizon = scene.getObjectByName("Distant terrain");
  const camera = new T.PerspectiveCamera(75, 1.5, 0.1, 6000);
  camera.position.set(0, 2200, 1200);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  lod.update(camera, 3);
  const tiles = [root, ...root.children].sort(
    (a, b) => a.renderOrder - b.renderOrder,
  );
  const g = horizon.geometry;
  assert(horizon.visible);
  let pos = 0;
  for (const t of tiles) {
    const src = t.geometry.index.array;
    assert.equal(t.layers.mask, 0);
    assert.deepEqual(g.index.array.slice(pos, pos + src.length), src);
    pos += src.length;
  }
  assert.equal(pos, g.drawRange.count);
  const v = g.index.version;
  lod.coarse(true);
  assert(!horizon.visible && tiles.every((t) => t.layers.mask === 1));
  lod.coarse(false);
  assert(horizon.visible && tiles.every((t) => t.layers.mask === 0));
  lod.update(camera, 3);
  assert.equal(g.index.version, v);
  camera.lookAt(0, 5000, 1200);
  camera.updateMatrixWorld();
  lod.update(camera, 3);
  assert(!horizon.visible);
  assert.equal(g.drawRange.count, 0);
  lod.dispose();
  assert(!horizon.parent);
});

import { FrameLog, GPUClock } from "./parks/metrics.js";
import { display } from "./firmware/display.js";
import { pack } from "./firmware/registry.js";
test("GPU timing is optional, bounded, asynchronous and clears disjoint results", () => {
  const log = new FrameLog(40),
    clock = new GPUClock();
  let created = 0,
    deleted = 0,
    reads = 0,
    ready = false,
    disjoint = false;
  const gl = {
    QUERY_RESULT_AVAILABLE: 1,
    QUERY_RESULT: 2,
    getExtension: () => ({ GPU_DISJOINT_EXT: 3, TIME_ELAPSED_EXT: 4 }),
    createQuery: () => ({ q: ++created }),
    deleteQuery: () => deleted++,
    getParameter: () => disjoint,
    isContextLost: () => false,
    getQueryParameter(q, code) {
      if (code === 1) return ready;
      assert(ready);
      reads++;
      return 7.5e6;
    },
    beginQuery() {},
    endQuery() {},
  };
  const frame = (i) => {
    clock.begin({ getContext: () => gl }, log);
    clock.end();
    log.add(i * 16, 2, 3, null, 0, i % 2 ? 0.75 : 1);
  };
  for (let i = 0; i <= 32; i++) frame(i);
  assert.equal(created, 3);
  assert.equal(reads, 0);
  disjoint = true;
  for (let i = 33; i <= 40; i++) frame(i);
  assert.equal(deleted, 3);
  disjoint = false;
  ready = true;
  for (let i = 41; i <= 64; i++) frame(i);
  const sample = log.exportSample({});
  assert.equal(sample.summary.minScale, 0.75);
  assert.equal(sample.summary.maxScale, 1);
  assert.equal(sample.summary.gpuSamples, 2);
  assert.equal(sample.summary.gpu95, 7.5);
  assert.equal(sample.gpuMs.filter((x) => x !== null).length, 2);
  assert.equal(sample.gpuMs[48 - 25], 7.5);
  clock.dispose();
  assert.equal(deleted, created);
  clock.begin({}, log);
  clock.end();
  assert(clock.disabled);
  log.reset();
  log.add(10);
  log.add(20);
  assert.deepEqual(log.exportSample({}).gpuMs, [null]);
});
test("Betaflight and Copter power widgets follow actual video dropout and recovery", () => {
  for (const f of ["bf", "ap"]) {
    const raw = {
      overlay: 1,
      video: 1,
      VTX_ENABLE: 1,
      VTX_POWER: 200,
      vtx_power: 4,
      OSD1_VTX_PWR_EN: 1,
      osd_vtx_channel_pos: pack(8, 10, 1),
    };
    const s = rig(
      { frame: "frame-0", vtx: "vtx-3", camera: "camera-4" },
      { construction: { videoRail: 2 }, extensions: { [f]: raw } },
      f,
    );
    const reading = () => display(s).find((r) => /vtx/i.test(r.key)).text;
    s.powertrain.idle(s, 0.05);
    assert.match(reading(), /\b0mW$/);
    s.hw.build.cfg.videoRail = 3;
    for (let i = 0; i < 12; i++) s.powertrain.idle(s, 0.05);
    assert.match(reading(), f === "bf" ? /400mW$/ : /200mW$/);
  }
});
