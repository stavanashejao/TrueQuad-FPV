import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { parks, project, unproject, inside } from "./parks/catalog.js";
import { loadPark } from "./parks/load.js";
import { vehicles, swell, vehicleContact, deckDwell } from "./parks/traffic.js";
import { crossed } from "./parks/race.js";
import { makeLand, course } from "./world.js";
import { cell, coordinate } from "./parks/terrain.js";
import { terrainDetail, terrainPatches } from "./terrain-mesh.js";
import { survey } from "./checks/park-audit.mjs";
import { Pacer } from "./pacing.js";
import { validated } from "./settings.js";

for (let id = 0; id < 3; id++)
  test(
    parks[id].id +
      " sides, partial cells, diagonal continuity, reload and static route inspection",
    async () => {
      const land = makeLand(id),
        h = land.ground.half;
      assert.equal(h, 2000 + 500 * id);
      assert.deepEqual(land.heights, (await loadPark(id)).heights);
      assert.equal(project(id, 0, 462), 231);
      for (const x of [-h, 0, h])
        for (const z of [-h, 0, h]) {
          assert(inside(id, x, z));
          assert(inside(id, x * 0.99999, z * 0.99999));
          if (x || z) assert(!inside(id, x * 1.0001, z * 1.0001));
          assert(Number.isFinite(land.ground(x, z)));
        }
      assert(!inside(id, 0, 0, land.ground.ceiling + 1));
      for (let i = -h; i <= h; i++) {
        assert(Math.abs(i - unproject(id, project(id, i, 371), 371)) < 1e-9);
        assert(Math.abs(i - coordinate(cell(i), id)) < 1e-9);
        for (const k of [-1, 1]) {
          const y = land.ground(i, k * i);
          assert(y < land.ground.ceiling - 50);
          assert(Math.abs(y - land.ground(i + 0.001, k * i)) < 0.1);
        }
      }
      const data = survey(id, land);
      assert.deepEqual(data.issues, []);
      assert.equal(data.starts.length, 15);
      assert.equal(data.races.length, 10);
      assert(data.gaps.length >= 33);
      assert.equal(data.secrets.length, 20);
      assert.equal(data.landmarks.length, [33, 33, 34][id]);
      assert.equal(
        new Set(data.races.map((s) => s.metres.toFixed(3))).size,
        10,
      );
      if (id === 2) {
        const fleet = vehicles(id, course(id, land.ground));
        for (let t = 0; t < 190; t += 0.25)
          for (const a of fleet) {
            const p = a.pose(t).position;
            for (let x of [-20, 0, 20])
              for (let z of [-20, 0, 20])
                assert(
                  land.ground(p.x + x, p.z + z) < -3,
                  "keel clearance " + a.id,
                );
          }
      }
    },
  );
test("Moving deck angular velocity, speed, dwell, dry edge, reset and tide", () => {
  const fleet = vehicles(2),
    a = fleet[0];
  const pad = (t) => a.pose(t).pad.clone();
  let seconds = 0;
  for (let i = 0; i <= 720; i++) {
    const t = i / 480,
      p = pad(t);
    const vel = pad(t + 0.001)
      .sub(pad(t - 0.001))
      .multiplyScalar(500);
    p.y += 0.052;
    const info = vehicleContact(fleet, p, 0.18, t, { floor: -10 });
    assert(info.deck);
    assert(info.surfaceVelocity.distanceTo(vel) < 0.0001);
    const sim = { p, v: vel, d: 0.1, up: { y: 1 } };
    seconds = deckDwell(seconds, info, sim, 1 / 480);
    assert.equal(
      deckDwell(seconds, info, { ...sim, v: new T.Vector3() }, 1 / 480),
      0,
    );
    assert.equal(
      deckDwell(seconds, info, { ...sim, up: { y: 0.8 } }, 1 / 480),
      0,
    );
    assert(
      !vehicleContact(fleet, p.clone().addScalar(30), 0.18, t, { floor: -10 })
        .deck,
    );
    assert.equal(Math.abs(swell(1099, 1100, t)), 0);
  }
  assert(seconds > 1.5);
  assert.deepEqual(pad(0), vehicles(2)[0].pad);
});
test("Terrain detail stitching preserves perimeter and winding on partial patches", () => {
  const n = 158,
    src = new T.PlaneGeometry(100, 100, n, n).rotateX(-Math.PI / 2);
  const root = terrainPatches(src, n, new T.MeshBasicMaterial());
  const detail = terrainDetail(root, n),
    cam = new T.PerspectiveCamera();
  cam.position.set(0, 1000, 0);
  detail.update(cam, 0);
  let total = 0,
    area = 0;
  root.traverse(({ geometry: g }) => {
    const ix = g.index.array,
      edges = new Set();
    for (let k = 0; k < ix.length; k += 3) {
      const [a, b, c] = ix.subarray(k, k + 3);
      const x = (i) => i % (n + 1),
        z = (i) => Math.floor(i / (n + 1));
      const signed =
        (x(c) - x(a)) * (z(b) - z(a)) - (x(b) - x(a)) * (z(c) - z(a));
      assert(signed > 0);
      area += signed / 2;
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        if (!edges.delete(v + ":" + u)) edges.add(u + ":" + v);
      }
    }
    for (const pair of edges) {
      const [a, b] = pair.split(":").map(Number);
      assert([1, n + 1].includes(Math.abs(a - b)));
    }
    total += ix.length;
  });
  assert.equal(area, n * n);
  assert(total < 0.15 * src.index.count);
  cam.position.set(0, 0, 0);
  detail.update(cam, 0);
  assert.equal(root.geometry.index.count, 72 * 72 * 6);
  detail.dispose();
});
test("Thirty Hz draw cap is persisted, resettable and stable at 30/60/90/120 Hz", () => {
  assert.equal(validated({ refresh: 3 }, 1).refresh, 3);
  for (const hz of [30, 60, 90, 120]) {
    const p = new Pacer(3);
    for (let cycle = 0; cycle < 2; cycle++) {
      let n = 0;
      for (let i = 0; i < hz * 8; i++)
        if (p.due((i * 1000) / hz + 0.45 * Math.sin(i * 2.1))) n++;
      assert.equal(n, 240);
      assert.equal(p.scale, 1);
      p.reset();
    }
  }
});
test("Gate rejects reverse, outside and teleport", () => {
  const a = new T.Vector3(0, 0, -0.2),
    b = a.clone().negate(),
    c = new T.Vector3(),
    n = b.clone().normalize();
  assert(crossed(a, b, c, n, 3));
  assert(!crossed(b, a, c, n, 3));
  assert(!crossed(a, b, new T.Vector3(3, 0, 0), n, 3));
  assert(!crossed(a, b.multiplyScalar(20), c, n, 3));
});
