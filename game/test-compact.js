import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { catalog, compile } from "./expansion/plan.js";
import { exportClip } from "./parks/film.js";
import { Attempt } from "./parks/activities.js";
import { scenery, construct } from "./expansion/scene.js";
import { Matrix4, Scene, Vector3 } from "three";

test("36 independent parks keep all objectives finite and actor trajectories rewindable", () => {
  assert.equal(new Set(catalog.map((m) => m.id)).size, 36);
  const ids = new Set();
  for (const [i, m] of catalog.entries()) {
    assert.equal(m.n, i + 1);
    const data = JSON.parse(readFileSync("map-packs/" + m.id + ".json"));
    assert.throws(() => compile(m, { ...data, rev: 0 }));
    assert.throws(() => compile(m, { ...data, id: "unknown" }));
    const model = compile(m, data),
      { spec, path, ground } = model;
    for (const item of construct(model).draw) {
      assert(item.slice(0, 7).every(Number.isFinite), m.id + " " + item);
      assert(
        item.slice(3, 6).every((x) => x > 0 && x <= spec.side * 2),
        m.id + " " + item,
      );
    }
    const scene = new Scene();
    const { life } = scenery(scene, model, m.light);
    const fleet = scene.getObjectByName("Moving fleet");
    assert.ok(fleet.isInstancedMesh);
    assert.equal(fleet.geometry.attributes.lamp.count, fleet.count);
    const matrix = new Matrix4(),
      pos = new Vector3();
    for (const time of [0, 9.8, 37, 9.8]) {
      life.draw(time);
      let i = 0;
      for (const a of life.actors)
        for (const [x, y, z, w, h, d] of a.body) {
          fleet.getMatrixAt(i++, matrix);
          pos.setFromMatrixPosition(matrix);
          assert.ok(fleet.boundingSphere.containsPoint(pos));
          assert.ok(
            pos.distanceTo(
              new Vector3(x, y, z)
                .applyAxisAngle(new Vector3(0, 1, 0), a.angle)
                .add(a.position),
            ) < 0.0001,
          );
          assert.ok(
            pos.setFromMatrixScale(matrix).distanceTo(new Vector3(w, h, d)) <
              0.00001,
          );
        }
      assert.equal(i, fleet.count);
    }
    for (const a of life.actors) {
      const sample = (t) => a.pose(t).position.toArray();
      const first = sample(13.6);
      for (let k = 0; k < 180; k++)
        assert(sample(k * 0.5).every(Number.isFinite), m.id);
      assert.deepEqual(sample(13.6), first);
    }
    for (const task of [...model.tasks, ...model.tricks]) {
      assert(!ids.has(task.id));
      ids.add(task.id);
      const plan = new Attempt(task, path, ground, task.start.p);
      assert(plan.stages.length >= 2);
      while (plan.current) {
        plan.updateTarget(life.subjects);
        const { p } = plan.current;
        assert(
          p.toArray().every(Number.isFinite) &&
            Math.abs(p.x) < spec.half &&
            Math.abs(p.z) < spec.half &&
            p.y < spec.ceiling,
          task.id + " " + p.toArray(),
        );
        plan.advance(plan.index + 1);
      }
    }
  }
});
test("WebM bridge keeps chunks small, preserves bytes and resets on failure", async () => {
  const blob = new Blob([new Uint8Array(147545).map((_, i) => i % 253)]);
  const chunks = [];
  let size;
  const bridge = {
    beginClip: (v) => (size = v),
    appendClip: (c) => chunks.push(Buffer.from(c, "base64")),
    finishClip: () => true,
  };
  await exportClip(bridge, blob);
  assert.equal(size, blob.size);
  assert(chunks.every((c) => c.length <= 49152));
  assert.deepEqual(
    Buffer.concat(chunks),
    Buffer.from(await blob.arrayBuffer()),
  );
  await assert.rejects(
    exportClip({ ...bridge, appendClip: () => false }, blob),
  );
  assert.equal(size, 0);
});
