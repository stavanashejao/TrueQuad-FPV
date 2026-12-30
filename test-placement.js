import test from "node:test";
import assert from "node:assert/strict";
import { place, reserve } from "./firmware/placement.js";

test("OSD keeps a saved position when possible and restores it after graph closes", () => {
  const area = { left: 10, right: 630, top: 50, bottom: 310 };
  const used = [];
  const layout = () => place(area, used, 245, 70, 150, 18);
  const original = layout();
  assert.equal(original.left, 245);
  assert.equal(original.top, 70);
  reserve(used, { left: 150, right: 450, top: 50, bottom: 135 });
  assert.equal(layout().top, 139);
  assert.equal(place(area, used, 245, 70, 150, 18, true), null);
  used.pop();
  assert.deepEqual(layout(), original);
});
test("Overlapping telemetry stays in bounds with clear space between labels and controls", () => {
  for (const [width, height] of [
    [360, 770],
    [568, 320],
    [800, 360],
    [1280, 720],
  ]) {
    const area = { left: 10, top: 60, right: width - 10, bottom: height - 8 };
    const used = [];
    for (const left of [20, width - 130])
      reserve(used, {
        left,
        right: left + 110,
        top: height - 140,
        bottom: height,
      });
    for (let i = 0; i < 36; i++) {
      const w = 45 + 7 * (i % 8);
      const box = place(area, used, width / 2 - 36, height / 2, w, 18);
      assert.ok(box);
      assert.ok(
        box.top >= area.top &&
          box.bottom <= area.bottom &&
          box.left >= area.left &&
          box.right <= area.right,
      );
      for (const r of used)
        assert.ok(
          box.left >= r.right + 4 ||
            box.right + 4 <= r.left ||
            box.top >= r.bottom + 4 ||
            box.bottom + 4 <= r.top,
        );
      reserve(used, box);
    }
    assert.equal(place(area, used, 0, 0, width, 10), null);
  }
});
