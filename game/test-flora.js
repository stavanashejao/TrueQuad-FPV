import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Scene, Vector3, MeshBasicMaterial } from "three";
import { plantGeometry, speciesNames, stand, tuftGeometry } from "./parks/flora.js";
import { validated } from "./settings.js";

test("Every plant is finite, rooted, one unit tall and lighter with distance", () => {
  for (const name of speciesNames) {
    let triangles = Infinity;
    for (const level of [0, 1, 2]) {
      const g = plantGeometry(name, level);
      for (const key of ["position", "normal", "uv"])
        assert(g.attributes[key].array.every(Number.isFinite), name + key);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      if (!["hedge", "petals"].includes(name)) {
        assert(min.y < 0 && min.y > -0.2, name + " foot " + min.y);
        assert(max.y > 0.9 && max.y < 1.25, name + " top " + max.y);
      }
      assert(g.index.count / 3 < triangles);
      triangles = g.index.count / 3;
    }
    assert(triangles <= 130, name + " far " + triangles);
  }
  assert(tuftGeometry().index.count === 36);
});
test("Plants choose a shape by distance, leave the view and all reach the sun pass once", () => {
  const plants = [5, 120, 900, -60].map((d) => ({ kind: "oak", x: 0, y: 0, z: -d, h: 12, w: 12, turn: 0 }));
  const look = new MeshBasicMaterial(), cutout = new MeshBasicMaterial();
  const forest = stand(new Scene(), plants, look);
  const cam = new PerspectiveCamera(70, 2, 0.1, 3000);
  cam.position.set(0, 3, 0);
  cam.updateMatrixWorld();
  forest.update(cam, 2, 1350);
  const counts = () => forest.group.children.map((m) => m.count);
  assert.deepEqual(counts(), [1, 1, 1]);
  forest.depth(true, cutout);
  assert.deepEqual(counts(), [0, 0, 4]);
  assert(forest.group.children.every((m) => m.material === cutout));
  forest.depth(false);
  assert.deepEqual(counts(), [1, 1, 1]);
  assert(forest.group.children.every((m) => m.material === look));
  forest.dispose();
});
test("The picture choice and the video delay are separate settings", () => {
  const o = validated({ footage: 1, video: 24, videoFree: 7, radioFree: 1 }, 6);
  assert.deepEqual([o.footage, o.video, o.videoFree, o.radioFree], [1, 24, 0, 1]);
});
