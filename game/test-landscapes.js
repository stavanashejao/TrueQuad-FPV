import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as T from "three";
import { makeLand, course, HALF } from "./world.js";
import { areas, surveyGrid, surveyPath } from "./survey.js";
import { skeleton } from "./botany.js";
import { terrainPatches } from "./terrain-mesh.js";
import { enterPass } from "./routes.js";
const files = (id) => fs.readFileSync("archive/land/area" + id + ".bin");
test("All three survey grids decode, align with the vertices and support 24 unique sights", () => {
  const names = new Set();
  for (let id = 0; id < 3; id++) {
    const b = files(id);
    assert.equal(b.length, 505 * 505 * 2);
    const heights = new Uint16Array(b.buffer, b.byteOffset, b.length / 2);
    const land = makeLand(id, heights);
    for (let j = 62; j < 443; j += 5)
      for (let i = 62; i < 443; i += 7) {
        assert.equal(
          land.ground(land.coords[i], land.coords[j]),
          land.heights[j * 505 + i],
        );
        assert(Number.isFinite(land.heights[j * 505 + i]));
      }
    const { sites, launches } = surveyPath(id, land.ground);
    assert.equal(sites.length, 8);
    assert.equal(launches.length, 4);
    for (let { p, name } of sites.concat(launches)) {
      assert(Math.abs(p.x) < HALF && Math.abs(p.z) < HALF);
      assert(
        p.y > 20 + Math.max(land.ground(p.x, p.z), 0) || name === "Surf line",
      );
      assert(p.y < 910);
    }
    assert(areas[id].width > HALF * 2);
    for (let { name } of sites) names.add(name);
    for (let path of ["area", "horizon"])
      assert(fs.statSync("archive/land/" + path + id + ".jpg").size > 230000);
  }
  assert.equal(names.size, 24);
  assert.throws(() => surveyGrid(0, new Uint16Array(20), 505), /Incomplete/);
});
test("Both sides of a terrain join reference the same attributes and every triangle is rendered once", () => {
  const n = 153,
    src = new T.PlaneGeometry(1, 1, n, n);
  const root = terrainPatches(src, n, new T.MeshBasicMaterial());
  const cells = new Set();
  root.traverse((patch) => {
    const g = patch.geometry;
    assert.equal(g.attributes.position, src.attributes.position);
    assert.equal(g.attributes.normal, src.attributes.normal);
    for (let i = 0; i < g.index.count; i += 3) {
      const face = g.index.array.slice(i, i + 3).join(",");
      assert(!cells.has(face));
      cells.add(face);
    }
  });
  for (let i = 0; i < src.index.count; i += 3)
    assert(cells.has(src.index.array.slice(i, i + 3).join(",")));
  assert.equal(cells.size, 2 * n * n);
});
test("Tapered trunk, radial limbs and secondary shoots have valid indexed cross sections", () => {
  for (const level of [-1, 0, 1, 2]) {
    const g = skeleton(level);
    const { position, section } = g.attributes;
    assert.deepEqual(position.count, section.count);
    for (const idx of g.index.array) assert(idx >= 0 && idx < position.count);
    let x = [],
      y = [];
    for (let n = 0; n < section.count; n++) {
      x.push(section.getX(n));
      y.push(section.getY(n));
    }
    assert(
      Math.max(...x) > 0.5 &&
        Math.min(...x) < -0.4 &&
        Math.max(...y) > 0.5 &&
        Math.min(...y) < -0.4,
    );
  }
});
test("Gap rewards require passing through two faces without exiting sideways or backing out", () => {
  for (let id = 0; id < 3; id++) {
    for (let gap of course(id, makeLand(id).ground).gaps) {
      const at = (k, x = 0) =>
        gap.p.clone().add(new T.Vector3(x, 0, gap.d * k));
      for (let sign of [-1, 1]) {
        let state = enterPass(gap, at(sign * 1.1), at(0.96 * sign), 0);
        assert.equal(state, sign);
        assert.equal(enterPass(gap, at(0.96 * sign), at(sign * 1.1), state), 0);
        assert.equal(
          enterPass(gap, at(0.96 * sign), at(0.6 * sign, gap.w + 0.1), state),
          0,
        );
        assert.equal(enterPass(gap, at(0), at(-1.1 * sign), state), 2);
        assert.equal(enterPass(gap, at(0), at(-1.1 * sign), 0), 0);
      }
    }
  }
});

// Regression heuristic, not a proof that no seam could ever be visible.
// Compare mean per-channel changes across original WMTS joins to ordinary
// adjacent pixels in the same direction on each local ortho mosaic.
test("Photo joins stay within 25% of the map's own average pixel contrast", async () => {
  const { loadImage, createCanvas } = await import("@napi-rs/canvas");
  for (let id = 0; id < 3; id++) {
    const im = await loadImage("archive/land/area" + id + ".jpg");
    assert.equal(im.width, 2048);
    assert.equal(im.height, 2048);
    const ctx = createCanvas(2048, 2048).getContext("2d");
    ctx.drawImage(im, 0, 0);
    const { data } = ctx.getImageData(0, 0, 2048, 2048);
    for (let axis of [0, 1]) {
      let total = 0,
        joints = 0;
      for (let j = 1; j < 2048; j++) {
        const step = axis ? 8192 : 4;
        let delta = 0;
        for (let k = 0; k < 2048; k++) {
          let n = j * step + k * (axis ? 4 : 8192);
          delta +=
            Math.abs(data[n] - data[n - step]) +
            Math.abs(data[n + 1] - data[n + 1 - step]) +
            Math.abs(data[n + 2] - data[n + 2 - step]);
        }
        total += delta;
        if (j % 256 === 0) joints += delta;
      }
      assert((joints * 2047) / (total * 7) < 1.25);
    }
  }
});
