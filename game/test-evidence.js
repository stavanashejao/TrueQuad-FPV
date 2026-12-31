import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { flight } from "./checks/extension-audit.mjs";
import { rig } from "./checks/flight-study.js";
import { crossflowRatio, dynamicInflow } from "./blade-sections.js";
import { impactDamage } from "./damage.js";
import { collidePieces } from "./fragments.js";
import { ionResistanceFactor, ionVoltage } from "./service-life.js";
import { polarizationWatts } from "./systems.js";
import { pathSampler, terrainLoss, diffraction } from "./rf.js";
import {
  inavExpo,
  copterExpo,
  RateLoop,
  alternate,
} from "./garage/firmware.js";
import { HomeFlight } from "./home.js";
import { geometryDop } from "./navigation.js";
import { display } from "./firmware/display.js";
import { pack } from "./firmware/registry.js";
import { FlightLog } from "./firmware/records.js";
import { waterVisibility } from "./water-visibility.js";
import { terrainDetail, terrainPatches } from "./terrain-mesh.js";

const V = T.Vector3;
function near(x, y, tol = 1e-8) {
  assert(Math.abs(x - y) < tol, x + " != " + y);
}
test("Edgewise momentum solution closes the disc flux balance at fixed thrust", () => {
  for (const vi of [0.1, 1, 5, 50])
    for (const x of [0, 0.5, 10, 100, 1e5]) {
      const v = vi * crossflowRatio(x, vi);
      near(v * Math.hypot(v, x), vi ** 2);
      assert(v > 0 && v <= vi);
    }
  const step = (r, h) => dynamicInflow(r, 4, 2, 0.12, h);
  near(step(step(1, 0.001), 0.001), step(1, 0.002));
  assert(step(1, 0.002) < 1 && step(1, 0.002) > crossflowRatio(4, 2));
  assert.equal(dynamicInflow(0.1, 2, 0, 0.12, 1), 1);
});
test("Four hubs respond to crossflow, with independent yaw velocities and bypass", () => {
  const a = rig({}, {}, "bf", 7),
    b = rig({}, { translationOn: false }, "bf", 7);
  for (const s of [a, b]) {
    s.w.y = 5;
    s.step({}, 0);
  }
  assert(a.inflowRatio.every((x) => x > 0 && x < 1));
  assert(Math.max(...a.inflowRatio) > Math.min(...a.inflowRatio));
  assert(b.inflowRatio.every((x) => x === 1));
  assert(a.thrust.some((v, i) => v > b.thrust[i]));
});
test("Repeated corner loading releases one failed arm and its attached motor below the global breakup threshold", () => {
  const s = rig({ frame: "frame-0" }),
    n = new V(1, 0, 1).normalize();
  const hit = () => impactDamage(s, n, n.clone().multiplyScalar(-13), new V());
  hit();
  assert(!s.detached && s.armDamage[0] > 0);
  for (let i = 0; i < 6 && !s.detached; i++) hit();
  assert(s.detached[19] && s.detached[7] && s.detached[15]);
  assert(!s.detached[5] && !s.detached[4] && !s.detached[20]);
  assert.equal(s.powered, false);
  assert.equal(s.armDamage[0], 1);
});
test("Swept fragment contact conserves momentum, dissipates energy and wakes the stationary assembly", () => {
  const make = (x, u, mass) => ({
    p: new V(x, 0, 0),
    v: new V(u, 0, 0),
    mass,
    radius: 0.05,
    rest: !u,
  });
  const a = make(0.2, 6, 1),
    b = make(0, 0, 2);
  assert(collidePieces(a, b, 0.1));
  assert(!b.rest);
  near(a.v.x + 2 * b.v.x, 6);
  near(b.v.x - a.v.x, 0.24 * 6);
  assert(a.v.lengthSq() + 2 * b.v.lengthSq() < 36);
  assert(b.p.x - a.p.x >= 0.1);
  assert(!collidePieces(a, b, 0));
  const c = make(0, 4, 1),
    d = make(0, 1, 2);
  assert(collidePieces(c, d, 0));
  near(c.p.distanceTo(d.p), 0.1);
});
test("Knife edge diffraction accounts for partial clearance and wavelength on reciprocal paths", () => {
  const a = new V(0, 8, 0),
    b = new V(600, 8, 0);
  const trace = (y) =>
    pathSampler((x) => (Math.abs(x - 300) < 1 ? y : 0), [], []);
  near(diffraction(0), 6.032852208, 1e-6);
  assert.equal(diffraction(-0.78), 0);
  for (const height of [0, 7, 8, 9]) {
    const path = trace(height)(a, b);
    near(path.edge, trace(height)(b, a).edge);
    const low = terrainLoss(path, 0.9),
      high = terrainLoss(path, 5.8);
    if (height === 0) near(low + high, 0);
    if (height === 7) assert(low > high && high > 0);
    if (height === 8) near(low, high);
    if (height === 9) assert(high > low);
  }
  near(terrainLoss(trace(9)(a, a), 2.4), 0);
});
test("Li-ion discharge knots are monotone and active under the pack, age and sag switches", () => {
  near(ionVoltage(-1), 3);
  near(ionVoltage(2), 4.2);
  for (let i = 1; i <= 500; i++)
    assert(ionVoltage(i / 500) > ionVoltage((i - 1) / 500));
  near(ionResistanceFactor(1e6), ionResistanceFactor(132));
  const s = rig({ frame: "frame-1", pack: "pack-1-3" }, { packCycles: 50 });
  const d = s.powertrain;
  assert(d.battery.ion);
  s.energy = 0.5;
  d.polar = 0.14;
  d.pack = 25;
  d.supply(s);
  near(d.open, s.f.cells * 3.759 - 0.14);
  const warm = d.resistance;
  d.pack = -10;
  d.supply(s);
  assert(d.resistance > warm);
  s.o.sagOn = false;
  d.supply(s);
  near(d.open, s.f.cells * 3.759);
  near(d.resistance, 0);
});
test("RC polarization heat at rest equals the energy lost from stored charge", () => {
  const rp = 0.1,
    tau = 0.85,
    current = 12;
  for (const h of [1 / 480, 0.1, 1, 100]) {
    const alpha = -Math.expm1(-h / tau);
    near(
      polarizationWatts(current * rp, current, rp, h, alpha),
      current ** 2 * rp,
    );
    const watts = polarizationWatts(0.7, 0, rp, h, alpha);
    near(
      watts * h,
      ((0.5 * tau) / rp) * 0.7 ** 2 * (1 - Math.exp((-2 * h) / tau)),
    );
    near(polarizationWatts(0, current, 0, h, alpha), 0);
  }
});
test("Copter expo threshold, INAV stick increments and active Copter yaw setpoint", () => {
  near(copterExpo(0.5, 0.3), 0.35 / 0.85, 1e-7);
  assert(copterExpo(0.5, 0.95) < 0.06);
  near(copterExpo(0.5, 0.96), 0.5);
  for (let j = 0; j <= 500; j++) {
    const v = inavExpo(j / 500, 67);
    near(v, -inavExpo(-j / 500, 67));
    near(500 * v, Math.round(500 * v));
  }
  const loop = new RateLoop(alternate("ap", { ACRO_Y_EXPO: 0.3 }), 1 / 480);
  near(
    loop.rates(0, 0.5, 0, false, 0)[1],
    -loop.axes[1].rate * copterExpo(0.5, 0.3),
  );
});
test("Geometry dilution matches six orthogonal rays and rejects singular skies", () => {
  const rays = [];
  for (let i = 0; i < 3; i++)
    for (const sign of [-1, 1]) {
      const row = [0, 0, 0, 1];
      row[i] = sign;
      rays.push(row);
    }
  const { hdop, vdop, pdop } = geometryDop(rays);
  near(hdop, 1);
  near(vdop, Math.SQRT1_2);
  near(pdop, Math.sqrt(1.5));
  assert.equal(geometryDop(rays.slice(0, 4)).pdop, Infinity);
});
test("Receiver speed and PDOP appear on the OSD and stale positions disappear after losing lock", () => {
  for (const mode of [0, 1]) {
    const s = flight("bf", {
      overlay: 1,
      gps_use_3d_speed: mode,
      osd_gps_sats_pos: pack(1, 1, 7),
      osd_gps_sats_show_pdop: 1,
    });
    s.homeFix = { ve: 3, vn: 4, up: 12, east: 3, north: 4, height: 0 };
    s.satCount = 15;
    s.pdop = 1.234;
    const log = new FlightLog();
    log.push(s, true);
    assert.equal(log.rows[0].gpsSpeed, mode ? 13 : 5);
    assert.deepEqual(log.rows[0].gps, [4, 3, 0]);
    const lines = display(s).map((x) => x.text);
    assert(lines.includes(mode ? "47km/h" : "18km/h"));
    assert(lines.includes("SAT 15 1.2"));
    s.homeFix = null;
    s.t += 1;
    log.push(s, true);
    assert.equal(log.rows[1].gpsSpeed, null);
    assert.deepEqual(log.rows[1].gps, [null, null, null]);
    assert(!display(s).some((x) => x.text.includes("km/h")));
  }
});
test("GPS fix cadence is capped by the fitted receiver, tracks fractional ticks and clears all dilution on loss", () => {
  for (const [id, rate, hz] of [
    ["gps-3", 20, 5],
    ["gps-1", 7, 7],
    ["gps-2", 1, 1],
  ]) {
    const s = flight(
      "bf",
      { gps_update_rate_hz: rate },
      { parts: { frame: "frame-1", gps: id } },
    );
    const home = new HomeFlight(s, () => 0);
    let count = 0;
    for (let j = 0; j < 480; j++) {
      const before = home.fix;
      s.t = 30 + j / 480;
      home.sample();
      if (before !== home.fix) count++;
    }
    assert.equal(count, hz);
    assert(Number.isFinite(s.pdop + s.vdop));
    s.weather.indoor = true;
    home.sample();
    assert.equal(s.homeFix, null);
    assert.equal(s.vdop, Infinity);
    assert.equal(s.pdop, Infinity);
  }
});
test("Sea blocks preserve all visible displaced vertices, including non-multiple grids", () => {
  const n = 37,
    g = new T.PlaneGeometry(40, 40, n, n).rotateX(-Math.PI / 2),
    idx = g.index;
  const update = waterVisibility(g, n),
    cam = new T.PerspectiveCamera(78, 1.4, 0.1, 100);
  const origin = new T.Vector2(100, -50);
  for (const x of [-1, 0, 1]) {
    cam.position.set(100, 1, -50);
    cam.lookAt(100 + x, 0, -53);
    cam.updateMatrixWorld();
    update(cam, origin);
    const v = idx.version;
    update(cam, origin);
    assert.equal(v, idx.version);
    const count = g.drawRange.count;
    assert(count > 0 && count < idx.count);
    const visible = new Set(idx.array.slice(0, count));
    for (let i = 0; i < g.attributes.position.count; i++)
      for (const y of [-0.65, 0, 0.65]) {
        const p = new V()
          .fromBufferAttribute(g.attributes.position, i)
          .add(new V(100, y, -50))
          .project(cam);
        if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) <= 1)
          assert(visible.has(i));
      }
  }
  cam.lookAt(100, 50, -50);
  cam.updateMatrixWorld();
  update(cam, origin);
  assert.equal(g.drawRange.count, 0);
});
test("Mirror terrain combines matching far patches, reuses the upload and restores independent shadow masks", () => {
  const n = 144,
    src = new T.PlaneGeometry(1440, 1440, n, n).rotateX(-Math.PI / 2);
  const scene = new T.Scene(),
    mat = new T.MeshBasicMaterial(),
    root = terrainPatches(src, n, mat);
  scene.add(root);
  const lod = terrainDetail(root, n, mat, scene);
  const camera = new T.PerspectiveCamera(75, 1.5, 0.1, 6000);
  camera.position.set(0, 2200, 1200);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  lod.update(camera, 3);
  const tiles = [root, ...root.children].sort(
    (a, b) => a.renderOrder - b.renderOrder,
  );
  lod.coarse(true, mat, camera);
  const m = scene.getObjectByName("Reflected terrain"),
    g = m.geometry;
  assert(m.visible && tiles.every((t) => t.layers.mask === 0));
  const v = g.index.version;
  lod.coarse(true, mat, camera);
  assert.equal(g.index.version, v);
  lod.coarse(false);
  lod.coarse(true);
  assert(!m.visible && tiles.every((t) => t.layers.mask === 1));
  let pos = 0;
  for (const t of tiles) {
    const a = t.geometry.index.array;
    assert.deepEqual(g.index.array.slice(pos, pos + a.length), a);
    pos += a.length;
  }
  assert.equal(pos, g.drawRange.count);
  lod.coarse(false);
  lod.dispose();
  assert(!m.parent);
});

import { sample } from "./telemetry.js";
import { MotionFeedback } from "./rumble.js";
test("Rotor ratio and pack heating graphs read the same sample as the flight solver", () => {
  const s = rig({}, {}, "bf", 8);
  for (let i = 0; i < 50; i++) s.step({});
  const row = sample(s);
  for (let i = 0; i < 4; i++)
    near(row["ratio" + (i + 1)], 100 * s.inflowRatio[i]);
  near(row.polarHeat, s.powertrain.polarHeat);
  near(row.seriesHeat, s.amps ** 2 * s.powertrain.resistance);
  assert(row.seriesHeat > 0 && row.polarHeat > 0);
  s.retune({ translationOn: false });
  assert(s.inflowRatio.every((x) => x === 1));
});
test("Brief gusts survive the haptic window even when the endpoint returns to calm", () => {
  function burst(speed) {
    const s = rig({}, { vibrationOn: false, windOn: true });
    const motion = new MotionFeedback(1 / 480);
    let cue;
    for (let i = 0; i < 24; i++) {
      s.t = i / 480;
      s.wind.set(0, i === 4 ? speed : 0, 0);
      cue = motion.sample(s);
    }
    return cue;
  }
  assert.equal(burst(0), null);
  assert(burst(0.1).strong < burst(0.4).strong);
  near(burst(2).strong, 1);
});
