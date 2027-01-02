import { fitting } from "./garage/motion.js";
import { factory as finish } from "./garage/finishes.js";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createCanvas } from "@napi-rs/canvas";
import { Box3, Vector3 } from "three";
import { assembly, partModel, stackModel } from "./garage/models.js";
import { catalog, hardware, sections, stackKits } from "./garage/parts.js";
import { craft, rotorPose } from "./craft.js";
import { account, checkout, installedWear } from "./garage/store.js";
import { displayCraft, displayPose, release } from "./menu-quad.js";
import {
  applyHud,
  bindHud,
  cleanHud,
  hudOptions,
  visible,
} from "./firmware/hud.js";
import { cleanLayout } from "./firmware/layout.js";
import { graph } from "./scope.js";

function checkObject(obj, id) {
  const size = new Box3().setFromObject(obj, true).getSize(new Vector3());
  assert.ok(
    size.toArray().every((v) => Number.isFinite(v) && v > 0),
    id,
  );
  release(obj);
}
test("Every workshop card has a WebP picture and a usable mesh", () => {
  const cards = Object.values(catalog)
    .flat()
    .filter((x) => !x.id.endsWith("-off"));
  stackKits.forEach(({name}, i) => cards.push({ id: "stack-" + i, index: i }));
  const seen = new Set();
  for (const p of cards) {
    const img = readFileSync("public/parts/" + p.id + ".webp");
    const digest = createHash("sha256").update(img).digest("hex");
    assert.ok(!seen.has(digest), "Repeated card image " + p.id);
    seen.add(digest);
    assert.equal(img.toString("latin1", 0, 4) + img.toString("latin1", 8, 15), "RIFFWEBPVP8", p.id);
    // VP8X canvas size, or the key-frame size of a plain VP8 picture.
    const size = img[15] === 88
      ? [img.readUIntLE(24, 3) + 1, img.readUIntLE(27, 3) + 1]
      : [img.readUInt16LE(26) & 0x3fff, img.readUInt16LE(28) & 0x3fff];
    assert.deepEqual(size, [560, 400], p.id);
    checkObject(p.index != null ? stackModel(p.index) : partModel(p), p.id);
  }
  for (const cells of [1, 2, 4, 6]) {
    const packs = catalog.pack.filter((p) => p.cells === cells);
    assert.ok(new Set(packs.map((p) => p.capacity)).size >= 2);
  }
});
test("Fitting hardware only draws the installed parts on every chassis", () => {
  for (const frame of catalog.frame) {
    const hw = hardware({ frame: frame.id });
    const fitted = new Set();
    function check(names) {
      const obj = assembly(hw, fitted);
      assert.deepEqual(
        obj.children.map((c) => c.name),
        names,
        frame.id,
      );
      release(obj);
    }
    check([]);
    fitted.add("frame");
    check(["frame"]);
    fitted.add("fc").add("esc");
    check(["frame", "esc", "fc"]);
    const obj = assembly(hw, new Set(Object.keys(sections)));
    for (const name of ["motor", "prop"])
      assert.equal(obj.children.filter((c) => c.name === name).length, 4);
    for (const name of ["camera", "vtx", "rx", "pack"])
      assert.ok(obj.getObjectByName(name), name);
    assert.ok(
      !obj.getObjectByName("radio"),
      "Handheld radio stays off the aircraft",
    );
    checkObject(obj, frame.id);
  }
});
test("Flight HUD edits round-trip individually, can hide everything and restore defaults", () => {
  const dom = new JSDOM(readFileSync("index.html", "utf8"));
  const doc = dom.window.document,
    play = doc.querySelector("#play");
  const panel = doc.createElement("div"),
    config = {};
  doc.body.append(panel);
  panel.innerHTML = hudOptions(config);
  bindHud(panel, config);
  const boxes = Array.from(panel.querySelectorAll("[data-hud]"));
  assert.ok(boxes.length >= 37);
  for (const box of boxes) {
    const key = box.dataset.hud;
    const old = visible(config, key);
    assert.equal(box.checked, old);
    box.click();
    assert.equal(
      visible({ ...config, osd: cleanLayout(config.osd) }, key),
      !old,
      key,
    );
    box.click();
  }
  assert.deepEqual(cleanHud({ bogus: true, cam: "1", gyroTrace: false }), {
    gyroTrace: false,
  });
  for (const action of ["on", "off", "reset"]) {
    panel.querySelector('[data-preset-hud="' + action + '"]').click();
    applyHud(play, config);
    for (const box of boxes) {
      const key = box.dataset.hud;
      const expected = action === "reset" ? visible({}, key) : action === "on";
      assert.equal(visible(config, key), expected, key);
      assert.equal(box.checked, expected, key);
    }
    for (const id of [
      ".bar",
      "#flightModes",
      "#motorSwitch",
      "#acroButton",
      "#returnHome",
      "#homeAction",
      "#scope",
      "#cam",
      "#crosshair",
      "#link",
      "#throttle",
      "#steer",
    ]) {
      assert.equal(
        play.querySelector(id).classList.contains("hudOff"),
        action === "off",
        id,
      );
    }
  }
  panel.querySelector("[data-hud=returnHome]").click();
  applyHud(play, config);
  assert.ok(play.querySelector("#returnHome").classList.contains("readOnly"));
  assert.ok(!play.querySelector("#homeStatus").classList.contains("hudOff"));
  dom.window.close();
});
test("Tracking graph hides the selected traces without changing the gyro color", () => {
  const canvas = createCanvas(520, 240);
  const draw = (traces) =>
    graph(
      canvas,
      [
        [
          { t: 0, target: 2, gyro: 1 },
          { t: 1, target: 5, gyro: 3 },
        ],
      ],
      "tracking",
      1,
      1,
      traces,
    );
  assert.match(draw([true, false]), /target/);
  assert.doesNotMatch(draw([true, false]), /gyro/);
  assert.match(draw([false, true]), /#c895ff.*gyro/);
  assert.doesNotMatch(draw([false, true]), /target/);
  assert.equal(draw([false, false]), "");
});

// Ignore color batching and triangle order when checking geometry. Every
// variant should have physical design changes, even without its finish.
function geometrySignature(object) {
  const points = [];
  object.updateMatrixWorld(true);
  const pos = new Vector3();
  object.traverse((child) => {
    if (!child.isMesh) return;
    const attr = child.geometry.attributes.position;
    for (let i = 0; i < attr.count; i++) {
      pos.fromBufferAttribute(attr, i).applyMatrix4(child.matrixWorld);
      points.push(
        pos
          .toArray()
          .map((v) => Math.round(v * 1000))
          .join(","),
      );
    }
  });
  return createHash("sha256")
    .update([...new Set(points)].sort().join("/"))
    .digest("hex");
}
test("Workshop variants have independent factory colors and distinct 3D geometry within each family", () => {
  for (const group of Object.values(catalog)) {
    const colors = new Set(),
      shapes = new Map();
    for (const p of group) {
      if (p.id.endsWith("-off")) continue;
      const color = finish(p);
      assert.ok(Number.isInteger(color) && !colors.has(color), p.id);
      colors.add(color);
      const model = partModel(p);
      assert.ok(
        model.children.some((m) => m.material.color.getHex() === color),
        p.id + " missing finish",
      );
      const geometry = geometrySignature(model);
      assert.ok(
        !shapes.has(geometry),
        p.id + " repeats " + shapes.get(geometry),
      );
      shapes.set(geometry, p.id);
      release(model);
    }
  }
});
test("Camera front elements are curved, coated, and mounted on every fitted camera", () => {
  for (const p of catalog.camera) {
    const obj = partModel(p);
    const lens = obj.getObjectByName("Front element");
    assert.ok(lens.material.isMeshPhysicalMaterial);
    assert.equal(lens.material.clearcoat, 1);
    lens.geometry.computeBoundingBox();
    const size = lens.geometry.boundingBox.getSize(new Vector3());
    assert.ok(size.z > size.x * 0.13, p.id);
    assert.ok(lens.position.z > 0);
    assert.ok(lens.geometry.attributes.normal.getZ(0) > 0.99);
    release(obj);
  }
  for (const frame of catalog.frame) {
    const hw = hardware({ frame: frame.id, paint: "paint-6" });
    const obj = assembly(hw, new Set(Object.keys(sections)));
    for (const k of [
      "frame",
      "prop",
      "motor",
      "camera",
      "pack",
      "fc",
      "esc",
      "vtx",
    ]) {
      assert.ok(
        obj
          .getObjectByName(k)
          .children.some(
            (c) => c.material.color.getHex() === hw.frame.visual.colors[k],
          ),
        frame.id + " " + k,
      );
    }
    assert.ok(obj.getObjectByName("Front element"));
    for (const k of ["frame", "prop"])
      assert.ok(
        obj
          .getObjectByName(k)
          .children.some((c) => c.material.color.getHex() === hw.p.paint.color),
        k,
      );
    release(obj);
  }
});

test("Visible wear stays on the impacted part, and one repair preserves the rest", () => {
  const hw = hardware({ frame: "frame-1" });
  const ids = Object.fromEntries(
    Object.entries(hw.p).map(([k, p]) => [k, p.id]),
  );
  const user = checkout(account(), ids);
  for (const k of ["fc", "esc", "vtx", "pack", "camera", "frame"])
    user.wear[ids[k]] = [0.46, 0, 0, 0];
  user.wear[ids.prop] = [0, 0.48, 0, 0];
  user.wear[ids.motor] = [0, 0, 0.35, 0];
  user.wear[ids.frame + "-guards"] = [0, 0, 0, 0.53];
  const wear = installedWear(user);
  const before = assembly(hw, new Set(Object.keys(sections)), wear);
  const pristine = assembly(hw, new Set(Object.keys(sections)));
  for (const k of ["fc", "esc", "vtx", "pack", "camera", "frame"]) {
    const obj = before.getObjectByName(k);
    assert.ok(obj.getObjectByName("Impact debris"), k);
    assert.ok(!pristine.getObjectByName(k).getObjectByName("Impact debris"), k);
    const repeat = partModel(hw.p[k], wear);
    const duplicate = partModel(hw.p[k], wear);
    assert.equal(
      geometrySignature(repeat.getObjectByName("Impact debris")),
      geometrySignature(duplicate.getObjectByName("Impact debris")),
    );
    release(duplicate);
    release(repeat);
  }
  for (const [k, n] of [
    ["prop", 1],
    ["motor", 2],
  ]) {
    for (const obj of before.children.filter((x) => x.name === k)) {
      assert.equal(!!obj.userData.wear, obj.userData.corner === n, k);
      if (obj.userData.corner !== n)
        assert.ok(
          obj.children.every(
            (c) => c.material.customProgramCacheKey() !== "workshop-weathering",
          ),
        );
    }
  }
  const fixed = checkout(user, ids, [ids.pack]);
  const menu = displayCraft(hw.frame, {
    parts: ids,
    wear: installedWear(fixed),
  });
  assert.equal(menu.getObjectByName("pack").userData.wear, undefined);
  assert.equal(menu.getObjectByName("esc").userData.wear, 0.46);
  assert.equal(menu.userData.rotors.length, 4);
  displayPose(menu, 0, 0, 0, true);
  const start = menu.userData.rotors.map((r) => r.rotation.y);
  displayPose(menu, 0.1, 0, 0.4, true);
  menu.userData.rotors.forEach((r, i) =>
    assert.equal(start[i] === r.rotation.y, [1, 2].includes(r.userData.corner)),
  );
  release(menu);
  release(before);
  release(pristine);
});
test("Flight wear follows the active ledger and clears on reset without new meshes", () => {
  const drone = craft({
    ...hardware({ frame: "frame-1" }).frame,
    liveWear: true,
    duct: true,
  });
  const s = {
    damage: [0.12, 0, 0, 0],
    motorDamage: [0, 0.7, 0, 0],
    guardDamage: [0, 0, 0, 0.2],
    ledger: { pack: [0.46], vtx: [0.73] },
    rps: [0, 0, 0, 0],
    rotorPhase: [0, 0, 0, 0],
  };
  const count = drone.children.length;
  rotorPose(drone, s);
  const { levels } = drone.userData.impacts;
  for (const [slot, value] of [
    [4, 0.73],
    [5, 0.46],
    [8, 0.7],
    [14, 0.2],
    [15, 0.12],
  ])
    assert.ok(Math.abs(levels[slot] - value) < 1e-6);
  s.damage.fill(0);
  s.guardDamage.fill(0);
  s.motorDamage.fill(0);
  s.ledger = {};
  rotorPose(drone, s);
  assert.equal(drone.children.length, count);
  assert.ok(!levels.some(Boolean));
  release(drone);
});

test("Every fit animation returns to its exact mount, including rapid swaps", () => {
  const hw = hardware({
    frame: "frame-0",
    led: "led-2",
    gps: "gps-1",
    buzzer: "buzzer-2",
  });
  const root = assembly(hw, new Set(Object.keys(sections)));
  function pose(obj) {
    const out = [];
    obj.traverse((n) =>
      out.push(
        n.name,
        ...n.position.toArray(),
        ...n.rotation.toArray(),
        ...n.scale.toArray(),
      ),
    );
    return out;
  }
  const base = pose(root);
  for (const key of [...Object.keys(sections), "stack"]) {
    const obj = key === "radio" ? partModel(hw.p.radio) : root;
    const before = pose(obj);
    const animation = fitting(obj, key, hw.frame.span);
    animation.sample(0.064);
    assert.notDeepEqual(pose(obj), before, key);
    if (key === "prop" || key === "motor") {
      const rotor = obj.getObjectByName(key);
      const yaw = (t) => {
        animation.sample(t);
        return rotor.rotation.y;
      };
      assert.ok(
        Math.abs(yaw(0.1) - yaw(0.2)) > Math.abs(yaw(1) - yaw(1.1)) * 6,
      );
    }
    if (key === "pack") {
      animation.sample(0.42);
      assert.ok(obj.getObjectByName("Electrical discharge").visible);
    }
    assert.equal(animation.sample(animation.duration), false);
    assert.deepEqual(pose(obj), before, key);
    const swap = fitting(obj, key, hw.frame.span);
    swap.sample(0.1);
    swap.settle();
    assert.deepEqual(pose(root), base);
    if (obj !== root) release(obj);
  }
  release(root);
});
test("Damaged power parts spark at their own position and respect reduced motion", () => {
  const hw = hardware({ frame: "frame-0" });
  const parts = Object.fromEntries(
    Object.entries(hw.p).map(([k, p]) => [k, p.id]),
  );
  const quad = displayCraft(hw.frame, {
    parts,
    wear: { pack: [0.58], fc: [0.45], esc: [0.36], vtx: [0.41] },
  });
  const spark = quad.getObjectByName("Electrical discharge");
  const origins = new Set();
  for (let i = 0; i < 4; i++) {
    for (let t = 0; t < 0.87; t += 0.04) {
      displayPose(quad, 2.13 * i + t, 0, 0, true);
      if (spark.visible) origins.add(spark.position.toArray().join(","));
    }
  }
  assert.equal(origins.size, 4);
  displayPose(quad, 0.34, 0, 0, false);
  assert.ok(!spark.visible);
  const repaired = displayCraft(hw.frame, { parts, wear: {} });
  assert.equal(repaired.getObjectByName("Electrical discharge"), undefined);
  release(quad);
  release(repaired);
});
test("Motor widths follow the catalog stator diameter from micro to cruiser", () => {
  const dims = catalog.motor.map((p) => {
    const m = partModel(p);
    const sz = new Box3().setFromObject(m, true).getSize(new Vector3());
    assert.ok(sz.x > p.statorWidth && sz.y > p.statorHeight, p.id);
    release(m);
    return [p.statorWidth, sz.x];
  });
  const micro = dims.find((x) => x[0] === 8);
  const cruiser = dims.find((x) => x[0] === 32);
  assert.ok(cruiser[1] > micro[1] * 3);
});

test("Battery contacts stay local on a rotated, scaled turntable", () => {
  const hw = hardware({ frame: "frame-0" });
  const quad = assembly(hw, new Set(["frame", "pack"]));
  const sparkAt = () => {
    const motion = fitting(quad, "pack", hw.frame.span);
    motion.sample(0.4);
    const point = quad.getObjectByName("Electrical discharge").position.clone();
    motion.settle();
    return point;
  };
  const home = sparkAt();
  quad.rotation.set(0.4, -0.92, 0.23);
  quad.scale.setScalar(0.013);
  quad.position.set(1.4, 0.5, -1.3);
  assert.ok(home.distanceTo(sparkAt()) < 1e-7);
  release(quad);
});

test("A scuffed PA12 duct stays closed until structural damage opens the rim", () => {
  const frame = hardware({frame:"frame-4"}).p.frame;
  function mesh(wear) {
    const obj = partModel(frame,{guards:[wear,0,0,0]}, {rings:1});
    const hash = createHash("sha256");
    obj.traverse(n => {
      if (n.isMesh) hash.update(n.geometry.attributes.position.array);
    });
    release(obj);
    return hash.digest("hex");
  }
  assert.equal(mesh(0),mesh(0.01));
  assert.notEqual(mesh(0.01),mesh(0.6));
});
