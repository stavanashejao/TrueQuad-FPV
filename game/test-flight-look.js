import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as T from "three";
import sharp from "sharp";
import { worlds } from "./world.js";
import { validated } from "./settings.js";
import { cameraProfile, motionStrength } from "./parks/film-light.js";
import {
  graphics,
  finishPass,
  adaptiveDetail,
  contactDisc,
} from "./parks/graphics.js";
import { compressedSurfaces, unpackSurface } from "./parks/materials.js";

test("All ETC2 albedos have a matching JPEG, a complete mip chain and a smaller Low upload", async () => {
  assert.equal(compressedSurfaces.size, 16);
  for (const name of compressedSurfaces) {
    const path = "public/terrain/" + name;
    const jpg = await sharp(path + ".jpg").metadata();
    assert.equal(jpg.width, 1024);
    assert.equal(jpg.height, 1024);
    const buffer = readFileSync(path + ".ktx.bin");
    const src = buffer.buffer.slice(
      buffer.byteOffset,
      buffer.byteOffset + buffer.byteLength,
    );
    for (const low of [false, true]) {
      const tex = unpackSurface(src, low);
      assert.equal(tex.image.width, low ? 512 : 1024);
      assert.equal(tex.mipmaps.at(-1).width, 1);
      assert.equal(tex.mipmaps.length, low ? 10 : 11);
      assert.equal(
        tex.mipmaps.reduce((n, m) => n + m.data.byteLength, 0),
        low ? 174776 : 699064,
      );
      assert.equal(tex.format, T.RGB_ETC2_Format);
      tex.dispose();
    }
    assert.throws(() => unpackSurface(src.slice(0, -1), false));
  }
});
test("Normal and roughness maps retain three independent varying channels", async () => {
  const names = readdirSync("public/terrain").filter((n) =>
    n.endsWith("-n.jpg"),
  );
  assert.equal(names.length, 10);
  for (const name of names) {
    const src = sharp("public/terrain/" + name);
    const { width, height } = await src.metadata();
    assert.deepEqual([width, height], [512, 512]);
    const { channels } = await src.stats();
    assert.equal(channels.length, 3);
    for (const ch of channels) assert.ok(ch.stdev > 1.5, name);
    assert.ok(
      Math.abs(channels[0].mean - 128) < 12 &&
        Math.abs(channels[1].mean - 128) < 12,
      name,
    );
  }
});
test("The three log panoramas retain above-white radiance and every park has a distinct print balance", async () => {
  for (const { sky } of worlds.slice(0, 3)) {
    const src = sharp("public/terrain/" + sky + "-radiance.png");
    const { width, height } = await src.metadata();
    assert.deepEqual([width, height], [512, 256]);
    const { channels } = await src.stats();
    assert.ok(channels.every((c) => 2 ** ((6 * c.max) / 255) - 1 > 2));
  }
  const seen = new Set();
  for (let i = 0; i < 39; i++) {
    const profile = cameraProfile(i).toArray();
    assert.ok(profile.every((x) => x > 0.88 && x < 1.14));
    seen.add(profile.join());
  }
  assert.equal(seen.size, 39);
});
test("Flight motion threshold, independent bloom control, adaptive shedding and flat-floor contact", () => {
  assert.equal(motionStrength(60 / 3.6, 100), 0);
  assert.ok(motionStrength(61 / 3.6, 100) > 0);
  assert.ok(motionStrength(30, 50) < motionStrength(30, 80));
  assert.equal(motionStrength(100, 0), 0);
  assert.equal(motionStrength(100, 100), 2.65);
  assert.equal(motionStrength(NaN, 100), 0);
  for (let quality = 0; quality <= 3; quality++) {
    const on = graphics(validated({ quality }, 12));
    const off = graphics(validated({ quality, bloom: 0 }, 12));
    assert.equal(on.bloom, quality >= 2);
    assert.equal(off.bloom, false);
    assert.equal(off.post, on.post);
    assert.equal(graphics({ quality, effects: 0 }).bloom, false);
  }
  const select = adaptiveDetail(graphics({ quality: 3 }));
  assert.equal(select(0.74).bloom, false);
  assert.equal(select(0.85).post, false);
  assert.equal(select(0.91).bloom, true);
  const scene = new T.Scene();
  contactDisc(scene, () => 0)({ p: new T.Vector3(0, 0.05, 0), arm: 0.15 });
  assert.ok(scene.children[0].visible);
});
test("HDR and byte fallbacks, bloom size, light projection, replay, memory release and exception recovery", () => {
  const original = {},
    calls = [];
  let current = original,
    floats = true,
    fail = false;
  const renderer = {
    extensions: { has: () => floats },
    getDrawingBufferSize: (v) => v.set(803, 451),
    getRenderTarget: () => current,
    setRenderTarget(t) {
      current = t;
    },
    render(s) {
      if (fail && current.width === 201) throw Error("extract");
      calls.push({ target: current, shader: s.children[0]?.material });
    },
  };
  const lens = finishPass(renderer, cameraProfile(3));
  const world = new T.Scene(),
    eye = new T.PerspectiveCamera(80, 1.7, 0.04, 9900);
  world.userData.solarDirection = new T.Vector3(0, 0, -1);
  world.userData.solarPower = 1;
  const flight = {
    w: new T.Vector3(),
    v: new T.Vector3(1, 0, -28),
    phase: 0,
    vibration: 0,
    o: { blur: 80, cameraVib: 0 },
  };
  function draw(quality, bloom = 1, focus = 0, contact = 1) {
    calls.length = 0;
    lens.draw(world, eye, focus, flight, graphics({ quality, bloom, contact }));
    assert.equal(current, original);
    // Scene, optional bloom, optional contact shading, then the lens.
    assert.equal(calls.length, 2 + bloom + contact);
    return calls.at(-1).shader.uniforms;
  }
  const u = draw(3);
  const [hdr, glow] = calls;
  assert.equal(hdr.target.texture.type, T.HalfFloatType);
  assert.deepEqual([glow.target.width, glow.target.height], [201, 113]);
  assert.ok(glow.target.texture.generateMipmaps);
  assert.equal(glow.shader.uniforms.solar.value.z, 1);
  assert.ok(u.motion.value.w > 0);
  assert.equal(draw(3, 1, 10).motion.value.w, 0);
  assert.equal(hdr.target, calls[0].target);
  world.userData.solarDirection.negate();
  draw(3);
  assert.equal(glow.shader.uniforms.solar.value.z, 0);
  fail = true;
  assert.throws(() => draw(3), /extract/);
  assert.equal(current, original);
  fail = false;
  let freed = 0;
  for (const t of [hdr, glow])
    t.target.addEventListener("dispose", () => freed++);
  draw(2);
  assert.equal(freed, 2);
  assert.equal(calls[0].target.texture.type, T.UnsignedByteType);
  floats = false;
  draw(3);
  assert.equal(calls[0].target.texture.type, T.UnsignedByteType);
  draw(3, 1, 0, 0);
  const sharp = draw(3, 0);
  assert.equal(sharp.halation.value, null);
  assert.ok(sharp.motion.value.w > 0);
  lens.dispose();
  lens.dispose();
});
