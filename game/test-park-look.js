import { test } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { worlds } from "./world.js";
import { validated } from "./settings.js";
import { mood } from "./expansion/moods.js";
import { ridged, mountains } from "./expansion/mountains.js";
import { crag, boulder } from "./parks/organic.js";
import { graphics, adaptiveDetail } from "./parks/graphics.js";
import { puddleGLSL } from "./parks/occlusion.js";
import { mirrorGLSL } from "./parks/sky-mirror.js";

test("Every park has its own mild colour treatment with neutral brightness", () => {
  const seen = new Set();
  for (let id = 0; id < worlds.length; id++) {
    const m = mood(id);
    for (const tint of [m.shade, m.glow]) {
      const y = tint.x * 0.2126 + tint.y * 0.7152 + tint.z * 0.0722;
      assert.ok(Math.abs(y - 1) < 1e-6);
      for (const c of tint.toArray()) assert.ok(c > 0.6 && c < 1.5);
    }
    assert.ok(m.contrast >= 1 && m.contrast <= 1.12);
    assert.ok(m.haze > 0 && m.haze <= 2);
    assert.ok(m.damp >= 0 && m.damp < 0.7);
    seen.add([...m.shade, ...m.glow, m.contrast, m.haze, m.colour.getHex()].join());
  }
  assert.equal(seen.size, worlds.length);
});

test("Contact shading and wet reflections follow presets, switches and frame-rate shedding", () => {
  for (let quality = 0; quality <= 3; quality++) {
    const tier = graphics(validated({ quality }, 12));
    assert.equal(tier.contact, [0, 0, 6, 9][quality]);
    assert.equal(tier.mirror, quality === 3);
    for (const off of [{ contact: 0 }, { effects: 0 }])
      assert.equal(graphics(validated({ quality, ...off }, 12)).contact, 0);
    assert.equal(graphics(validated({ quality, effects: 0 }, 12)).mirror, false);
    assert.equal(graphics(validated({ quality, reflections: 0 }, 12)).mirror, false);
    assert.equal(graphics(validated({ quality, reflections: 3 }, 12)).mirror, quality >= 2);
    const select = adaptiveDetail(tier);
    assert.equal(select(0.7).contact, 0);
    assert.equal(select(0.7).mirror, false);
    assert.equal(select(0.95), tier);
  }
  assert.equal(validated({ contact: 7 }, 12).contact, 1);
  assert.equal(validated({ contact: 0 }, 12).contact, 0);
  assert.equal(validated({}, 12).contact, 1);
});

test("Fractured rocks are closed and keep the size that collisions expect", () => {
  const size = (g) => {
    const p = g.attributes.position,
      v = new T.Vector3();
    let low = Infinity,
      high = 0,
      sum = 0;
    for (let i = 0; i < p.count; i++) {
      const r = v.fromBufferAttribute(p, i).length();
      low = Math.min(low, r);
      high = Math.max(high, r);
      sum += r / p.count;
    }
    return [low, sum, high];
  };
  for (let seed = 0; seed < 36; seed++)
    for (const layered of [false, true]) {
      const g = crag(1, 4, seed, layered);
      const [low, mean, high] = size(g);
      const plain = size(boulder(1, 2, seed));
      assert.ok(Math.abs(mean - plain[1]) < 0.025);
      assert.ok(low > plain[0] - 0.03 && high < plain[2] + 0.03);
      const edges = new Map(),
        at = g.index.array;
      for (let i = 0; i < at.length; i += 3)
        for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
          const e = [at[i + a], at[i + b]].sort((x, y) => x - y).join();
          edges.set(e, (edges.get(e) || 0) + 1);
        }
      assert.ok([...edges.values()].every((n) => n === 2));
    }
});

test("Mountain ranges close at the seam, stay finite and remain outside the flying area", () => {
  for (let i = 0; i < 200; i++) {
    const h = ridged(i * 0.37, i * 0.11, -i * 0.73);
    assert.ok(Number.isFinite(h) && h >= 0 && h < 1.5);
  }
  for (const [n, kind] of [[19, "snow"], [22, "dunes"], [24, "hills"]])
    for (const quality of [0, 1, 3]) {
      const scene = new T.Scene(),
        H = 500;
      mountains(scene, H, n, kind, quality, () => new T.Texture(), 0);
      const p = scene.children.at(-1).geometry.attributes.position;
      const N = [256, 320, 512, 512][quality];
      for (let j = 0; j * (N + 1) < p.count; j++)
        for (const axis of ["getX", "getY", "getZ"])
          assert.ok(
            Math.abs(p[axis](j * (N + 1)) - p[axis](j * (N + 1) + N)) < 0.01,
          );
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.hypot(p.getX(i), p.getZ(i)) > H * 1.4);
        assert.ok(Math.abs(p.getY(i)) < H * 2);
      }
    }
});

test("Shared shader blocks guard against a second include", () => {
  for (const text of [puddleGLSL, mirrorGLSL]) {
    const [, name] = text.match(/#ifndef (\w+)/);
    assert.ok(text.includes("#define " + name));
    assert.ok(text.trimEnd().endsWith("#endif"));
  }
});
