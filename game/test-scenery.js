import {
  rotorEffect,
  liftFraction,
  surfacePlume,
} from "./parks/interaction.js";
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

function hoverState() {
  return {
    p: new T.Vector3(2, 0.2, 0),
    v: new T.Vector3(),
    wind: new T.Vector3(),
    arm: 0.15,
    motor: 0.55,
    up: new T.Vector3(0, 1, 0),
    mass: 1,
    tick: 1,
    thrust: new Float64Array(4).fill(9.80665 / 4),
    director: { rain: 0, sun: 0.8 },
  };
}

test("Wash scales with normal thrust, size and clearance and respects replay motor activity", () => {
  const s = hoverState();
  const pressure = () => rotorEffect(new T.Vector4(), s, 0).z;
  assert.equal(liftFraction(s), 1);
  const low = pressure();
  s.p.y = 3;
  const high = pressure();
  assert.ok(high > 0 && high < low);
  // Wider propellers carry the same weight with slower air near the rotors.
  s.p.y = 0.2;
  s.arm = 0.24;
  assert.ok(pressure() < low);
  s.arm = 0.15;
  s.p.y = 3;
  s.mass = 2;
  s.thrust.fill((2 * 9.80665) / 4);
  assert.ok(pressure() > high);
  s.mass = 1;
  s.thrust.fill(9.80665 / 4);
  s.p.y = 12;
  assert.equal(pressure(), 0);
  const replay = Object.create(s);
  replay.motor = 0;
  assert.equal(liftFraction(replay), 0);
  s.up.y = -1;
  assert.equal(liftFraction(s), 0);
  assert.equal(s.thrust[0], 9.80665 / 4);
});

test("Wet sand suppresses dust, unpowered impacts throw spray and cheaper profiles bound the draw", () => {
  const scene = new T.Scene();
  const update = surfacePlume(scene, {}, "sand");
  const cloud = scene.children[0];
  const u = cloud.material.uniforms;
  const s = hoverState();
  const tier = { quality: 3, effects: true };
  update(s, tier, 1, 0);
  assert.ok(cloud.visible);
  const dry = u.density.value;
  assert.equal(u.spray.value, 0);
  assert.equal(
    cloud.geometry.drawRange.count,
    cloud.geometry.attributes.position.count,
  );
  s.director.rain = 0.7;
  update(s, tier, 1, 0);
  assert.ok(u.density.value > 0 && u.density.value < dry);
  s.thrust.fill(0);
  update(s, tier, -1, 0);
  assert.equal(cloud.visible, false);
  s.v.y = -5;
  tier.quality = 1;
  update(s, tier, -1, 0);
  assert.ok(cloud.visible);
  assert.equal(u.spray.value, 1);
  assert.ok(cloud.geometry.drawRange.count < 100);
  tier.effects = false;
  update(s, tier, -1, 0);
  assert.equal(cloud.visible, false);
  tier.effects = true;
  tier.quality = 0;
  update(s, tier, -1, 0);
  assert.equal(cloud.visible, false);
});
