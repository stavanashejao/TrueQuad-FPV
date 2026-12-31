import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import { bevel, boulder, horizonApron, stitch } from "./parks/organic.js";
import { scenery } from "./expansion/scene.js";
import { catalog, compile } from "./expansion/plan.js";
import { graphics } from "./parks/graphics.js";

test("Closed bevels and rock meshes have two triangles per edge, outward winding and unit normals", () => {
  for (const g of [bevel(), boulder(1, 0), boulder(0.51, 2, 19)]) {
    const edge = new Map();
    const point = (i) =>
      new T.Vector3().fromBufferAttribute(g.attributes.position, i);
    const faces = g.index.array;
    for (let i = 0; i < faces.length; i += 3) {
      const [a, b, c] = faces.slice(i, i + 3);
      assert.ok(
        point(b)
          .sub(point(a))
          .cross(point(c).sub(point(a)))
          .dot(point(a)) > 0,
      );
      for (const [x, y] of [
        [a, b],
        [b, c],
        [c, a],
      ]) {
        const key = [x, y].sort().join(",");
        edge.set(key, (edge.get(key) ?? 0) + 1);
      }
    }
    for (const count of edge.values()) assert.equal(count, 2);
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++)
      assert.ok(
        Math.abs(new T.Vector3().fromBufferAttribute(n, i).length() - 1) <
          0.00001,
      );
  }
});
test("Rendered horizon repeats all four edge attributes without changing the physical mesh", () => {
  const g = new T.PlaneGeometry(200, 200, 8, 8).rotateX(-Math.PI / 2);
  const { position: p } = g.attributes;
  for (let i = 0; i < p.count; i++) p.setY(i, 3 * Math.sin(i));
  g.computeVertexNormals();
  g.setAttribute("color", p.clone());
  const before = p.array.slice();
  const out = horizonApron(g, 100, 16, false);
  assert.deepEqual(before, p.array);
  for (let i = 0; i < 32; i++) {
    const k = [i, 8 + (i - 8) * 9, 80 - (i - 16), (32 - i) * 9][i >> 3];
    for (const [key, a] of Object.entries(g.attributes)) {
      const { itemSize: s } = a;
      assert.deepEqual(
        out.attributes[key].array.slice(i * s, i * s + s),
        a.array.slice(k * s, k * s + s),
      );
    }
    assert.ok(out.attributes.normal.getY(32 + i) > 0);
  }
  const column = new T.CylinderGeometry(1, 1, 1, 16, 6);
  column.attributes.position.setX(16, 0.04);
  stitch(column, 16, 7);
  for (const a of [column.attributes.position, column.attributes.normal])
    for (let k = 0; k < 7; k++) {
      const i = k * 17 * 3;
      assert.deepEqual(a.array.slice(i, i + 3), a.array.slice(i + 48, i + 51));
    }
});
test("A moving coastal camera blends weather, falls back to sky reflections and keeps collision heights immutable", () => {
  const m = catalog[20],
    model = compile(m, JSON.parse(readFileSync("map-packs/" + m.id + ".json")));
  const heights = model.ground.heights.slice();
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(87, 16 / 9, 0.03, 4000);
  const { world } = scenery(scene, model, 2, { quality: 3 });
  const sim = {
    p: new T.Vector3(0, 6, model.spec.half * 0.86),
    wind: new T.Vector3(4, 0, -1),
    motor: 0.5,
    arm: 0.15,
    v: new T.Vector3(),
    director: { hour: 12, sun: 1, rain: 0, mist: 0 },
  };
  cam.position.copy(sim.p);
  const u = scene.getObjectByName("Wind sea").material.uniforms;
  const previous = {};
  let current = previous,
    calls = 0;
  const gpu = {
    isWebGLRenderer: true,
    shadowMap: { enabled: false },
    getRenderTarget: () => current,
    setRenderTarget: (t) => (current = t),
    render: () => calls++,
  };
  world.reflect(gpu, cam, 3, true, sim);
  assert.equal(calls, 1);
  assert.equal(current, previous);
  assert.equal(u.strength.value, 1);
  const density = scene.fog.density;
  sim.director.rain = 0.9;
  sim.director.mist = 0.5;
  world.reflect(gpu, cam, 3.01, true, sim);
  assert.equal(calls, 1);
  assert.ok(scene.fog.density > density);
  world.reflect(gpu, cam, 4, true, sim, 0.6);
  assert.equal(u.strength.value, 0);
  world.display(0, 0, graphics({ quality: 0 }));
  world.reflect(gpu, cam, 5, true, sim);
  assert.equal(calls, 1);
  assert.equal(gpu.shadowMap.enabled, false);
  assert.deepEqual(model.ground.heights, heights);
  world.dispose();
});
