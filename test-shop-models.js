import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createCanvas } from "@napi-rs/canvas";
import { Box3, Vector3 } from "three";
import { assembly, partModel, stackModel } from "./garage/models.js";
import { catalog, hardware, sections, stacks } from "./garage/parts.js";
import { release } from "./menu-quad.js";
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
test("Every workshop card has a PNG and a usable mesh", () => {
  const cards = Object.values(catalog)
    .flat()
    .filter((x) => !x.id.endsWith("-off"));
  stacks.forEach((name, i) => cards.push({ id: "stack-" + i, index: i }));
  const seen = new Set();
  for (const p of cards) {
    const img = readFileSync("public/parts/" + p.id + ".png");
    const digest = createHash("sha256").update(img).digest("hex");
    assert.ok(!seen.has(digest), "Repeated card image " + p.id);
    seen.add(digest);
    assert.equal(img.toString("hex", 0, 8), "89504e470d0a1a0a", p.id);
    assert.deepEqual(
      [img.readUInt32BE(16), img.readUInt32BE(20)],
      [322, 230],
      p.id,
    );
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
