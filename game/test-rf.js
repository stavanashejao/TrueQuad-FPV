import test from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { hardware, catalog } from "./garage/parts.js";
import {
  pathSampler,
  videoModels,
  radios,
  evaluate,
  ReceiverLink,
} from "./rf.js";
import { decoder, artifacts } from "./breakup.js";
const point = (x) => ({ x, y: 5, z: 0 });
const flat = () => 0;
const path = (x) => pathSampler(flat, [], [])(point(0), point(x));
const model = (vtx = "vtx-2", rx = "rx-0") => ({
  hw: hardware({ vtx, rx }),
  o: {},
  powertrain: { videoScale: 1 },
});
test("Every store VTX and RX has an independent profile with finite reach", () => {
  assert.deepEqual(
    catalog.vtx.map((v) => v.id),
    Object.keys(videoModels),
  );
  assert.deepEqual(
    catalog.rx.map((v) => v.link),
    Object.keys(radios),
  );
  for (const v of catalog.vtx)
    for (const r of catalog.rx) {
      const s = model(v.id, r.id);
      const close = evaluate(path(2), s),
        far = evaluate(path(30000), s);
      assert.equal(close.video, 1, v.name);
      assert.equal(close.rc, 1, r.name);
      assert.equal(far.video, 0);
      assert.equal(far.rc, 0);
    }
});
test("Intersections use path length, ignore objects above and behind, do not double-count cells", () => {
  const scene = pathSampler(
    flat,
    [
      [150, 5, 0, 60, 4, 8],
      [5, 10, 0, 3, 1, 3],
      [420, 5, 0, 1, 1, 1],
    ],
    [[30, 0, 0, 10]],
  );
  const a = scene(point(0), point(300)),
    b = scene(point(300), point(0));
  for (const p of [a, b]) {
    assert.equal(p.walls, 1);
    assert(Math.abs(p.solid - 120) < 1e-6);
    assert(Math.abs(p.foliage - 4) < 1e-6);
  }
  assert.equal(scene(point(10), point(10)).solid, 0);
});
test("Wet trees, buildings and mountains suppress links independently", () => {
  const s = model();
  const tree = pathSampler(flat, [], [[500, 0, 0, 20]])(point(0), point(1000));
  const dry = evaluate(tree, s);
  s.director = { rain: 1 };
  const wet = evaluate(tree, s);
  assert(wet.video < dry.video && dry.video < 1);
  const building = pathSampler(
    flat,
    [[200, 5, 0, 6, 6, 6]],
    [],
  )(point(0), point(1000));
  assert.equal(evaluate(building, s).video, 0);
  assert(evaluate(building, s).rc > 0);
  const ridge = pathSampler(
    (x) => (x > 200 && x < 500 ? 100 : 0),
    [],
    [],
  )(point(0), point(1000));
  assert.equal(evaluate(ridge, s).video, 0);
  assert.equal(evaluate(ridge, s).rc, 0);
});
test("Radio-only outage, interference, regional profiles, power, damage and incompatible camera", () => {
  const s = model("vtx-3", "rx-3"),
    p = path(2000);
  assert.equal(evaluate(p, s).rc, 0);
  assert.equal(evaluate(p, s).video, 1);
  s.o.videoNoise = 2;
  assert.equal(evaluate(p, s).video, 0);
  s.o = { djiRegion: 1 };
  assert.equal(evaluate(path(9000), s).video, 0);
  s.o = {};
  assert(evaluate(path(9000), s).video > 0);
  s.o.polarization = 2;
  assert.equal(evaluate(p, s).video, 0);
  const a = model("vtx-0");
  assert(
    evaluate(path(500), a, { mw: 1000 }).video >
      evaluate(path(500), a, { mw: 25 }).video,
  );
  assert.equal(evaluate(path(1), a, { mw: 0 }).video, 0);
  a.hw = hardware({ vtx: "vtx-3", camera: "camera-0" });
  assert.equal(evaluate(path(1), a).video, 0);
  assert.equal(evaluate(path(1), a).rc, 1);
  const b = model();
  b.o.radioNoise = 2;
  assert.equal(evaluate(path(1000), b).rc, 0);
  assert.equal(evaluate(path(1000), b).video, 1);
  b.ledger = { camera: [0], vtx: [1] };
  assert.equal(evaluate(path(1), b).video, 0);
});
test("With signal limits off the link is full at any range and setup until the parts break", () => {
  const s = model("vtx-3");
  s.hw = hardware({ vtx: "vtx-3", camera: "camera-0", rx: "rx-0" });
  s.o = { videoFree: 1, radioFree: 1, radioNoise: 2, videoNoise: 2, polarization: 2 };
  const far = evaluate(path(30000), s, { mw: 0 });
  assert.deepEqual([far.video, far.rc, far.telemetry], [1, 1, 1]);
  s.ledger = { camera: [0], vtx: [1], rx: [1] };
  const broken = evaluate(path(1), s, { mw: 25 });
  assert.deepEqual([broken.video, broken.rc], [0, 0]);
  s.ledger = undefined;
  s.o.videoFree = 0;
  assert.deepEqual([evaluate(path(30000), s).video, evaluate(path(30000), s).rc], [0, 1]);
  s.o.videoFree = 1;
  s.o.radioFree = 0;
  assert.deepEqual([evaluate(path(30000), s).video, evaluate(path(30000), s).rc], [1, 0]);
});
test("RC loss holds, times out, recovers and clears on reset", () => {
  const r = new ReceiverLink();
  r.read({ roll: 0.5 }, 0, 1);
  assert.equal(r.read({ roll: 1 }, 0.2, 0).roll, 0.5);
  assert.equal(r.read({ roll: 1 }, 0.26, 0).throttle, 0);
  assert.equal(r.read({ roll: 1 }, 0.27, 1).roll, 1);
  r.reset();
  assert.equal(r.read({ roll: 1 }, 0.28, 0).roll, 0);
});
test("DJI and Avatar hold degraded frames at different cadences, HDZero preserves motion", () => {
  const src = createCanvas(320, 180),
    ctx = src.getContext("2d");
  assert(artifacts("DJI", 10).interval > artifacts("Walksnail", 10).interval);
  for (const type of ["DJI", "Walksnail", "HDZero"]) {
    const out = createCanvas(1, 1),
      render = decoder(out);
    ctx.fillStyle = "red";
    ctx.fillRect(0, 0, 320, 180);
    render(src, type, 10, 100);
    const first = out.toBuffer("image/png");
    ctx.fillStyle = "blue";
    ctx.fillRect(0, 0, 320, 180);
    render(src, type, 10, 150);
    assert.equal(first.equals(out.toBuffer("image/png")), type !== "HDZero");
    render(src, type, 10, 900);
    assert(!first.equals(out.toBuffer("image/png")));
    render(src, type, 100, 910);
    assert(out.hidden);
  }
});

test("Range and partial cover retain a usable picture while hard obstructions still cause loss", () => {
  const analog = model("vtx-0");
  const open = evaluate(path(250), analog);
  assert(open.video > 0.35 && open.video < 0.5);
  const tree = pathSampler(flat, [], [[60, 0, 0, 20]])(point(0), point(100));
  const wall = pathSampler(
    flat,
    [[60, 5, 0, 2, 6, 6]],
    [],
  )(point(0), point(100));
  const clear = evaluate(path(100), analog);
  const leaves = evaluate(tree, analog);
  const thin = evaluate(wall, analog);
  assert(clear.video > leaves.video && leaves.video > 0.25);
  assert(thin.video > 0 && thin.video < leaves.video);
  const hd = model("vtx-6");
  assert(evaluate(path(500), hd).video > 0.5);
  assert(evaluate(wall, hd).video > 0.45);
  const thick = pathSampler(
    flat,
    [[60, 5, 0, 16, 6, 6]],
    [],
  )(point(0), point(100));
  assert.equal(evaluate(thick, hd).video, 0);
  assert.equal(evaluate(thick, hd).rc, evaluate(thick, analog).rc);
  assert.equal(evaluate(path(900), analog).video, 0);
  assert.equal(evaluate(path(200), analog, { mw: 1 }).video, 0);
});

test("20 m from the pilot stays readable during tilts on every normal video system", () => {
  const tree = pathSampler(flat, [], [[10, 0, 0, 16]])(point(0), point(20));
  const concrete = pathSampler(
    flat,
    [[10, 5, 0, 2, 6, 6]],
    [],
  )(point(0), point(20));
  for (const id of Object.keys(videoModels)) {
    const s = model(id);
    const tx = { mw: 25 };
    s.t = 1;
    assert(evaluate(path(20), s, tx).video > 0.98, id);
    s.up = { x: 1, y: 0, z: 0 };
    const q = evaluate(path(20), s, tx);
    assert(q.video > 0.8, id + " " + q.video);
    assert(evaluate(tree, s, tx).video > 0.65, id);
    assert(evaluate(concrete, s, tx).video > 0.42, id);
    assert.equal(q.rc, evaluate(path(20), s, { mw: 0 }).rc);
    assert.equal(evaluate(path(20), s, { mw: 0 }).video, 0);
    s.powertrain.videoHold = 0.2;
    assert.equal(evaluate(path(20), s, tx).video, 0);
  }
});

test("Thin rails near launch are not charged as three thick buildings", () => {
  const at = (half) =>
    pathSampler(
      flat,
      [4, 10, 16].map((x) => [x, 5, 0, half, 3, 3]),
      [],
    )(point(0), point(20));
  const rails = at(0.12),
    walls = at(2);
  for (const id of ["vtx-1", "vtx-6"]) {
    const s = model(id);
    assert.equal(rails.walls, 3);
    assert(evaluate(rails, s, { mw: 25 }).video > 0.75);
    assert(evaluate(walls, s, { mw: 25 }).video < 0.3);
  }
});
