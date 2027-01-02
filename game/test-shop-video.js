import test from "node:test";
import assert from "node:assert/strict";
import { Group, Quaternion } from "three";
import { catalog, fit, hardware, groups } from "./garage/parts.js";
import { account, checkout, quote } from "./garage/store.js";
import { benchIdle } from "./garage/motion.js";
import { outputMW } from "./video-supply.js";

test("Every transmitter accepts only its own steps, including saved builds", () => {
  assert.deepEqual(groups.Video, ["vtx", "camera", "antenna", "ground", "action"]);
  for (const tx of catalog.vtx) {
    for (const choice of catalog.power) {
      const valid = !choice.auto && tx.powers?.includes(choice.mw);
      const parts = fit({ vtx: tx.id, power: choice.id });
      assert.equal(parts.power, valid ? choice.id : "power-auto");
      const user = checkout(account(), parts);
      const saved = account(JSON.parse(JSON.stringify(user)));
      assert(!saved.owned.includes(parts.power));
      assert(!quote(account(), parts).cart.some((item) => item.k === "power"));
      assert.equal(saved.parts.power, parts.power);
      const { p, build } = hardware(saved.parts);
      assert(build.videoOK);
      assert.equal(outputMW(p), valid ? choice.mw : (tx.powers?.[0] ?? 100));
    }
  }
  assert(!hardware({ vtx: "vtx-2", camera: "camera-1" }).build.videoOK);
});

test("Shop sway respects manual rotation, blade direction, fitting and damage", () => {
  const root = new Group(),
    quad = new Group();
  root.add(quad);
  const rotors = Array.from({ length: 4 }, (_, corner) => {
    const part = new Group();
    part.name = "prop";
    part.userData = { corner, bent: corner === 2, loss: corner === 3 };
    quad.add(part);
    return part;
  });
  const orientation = new Quaternion().setFromAxisAngle(
    { x: 1, y: 0, z: 0 },
    0.6,
  );
  const pose = benchIdle(root, 220, [1, -1, 1, -1]);
  const angles = () => rotors.map((r) => r.rotation.y);
  pose(orientation, 1, 0.25, 1, true);
  assert.deepEqual(angles(), [0, 0, 0, 0]);
  pose(orientation, 1, 0.25, 1, false);
  assert.deepEqual(angles(), [-0.25, 0.25, 0, 0]);
  assert(root.position.y > 0 && root.quaternion.angleTo(orientation) > 0.01);
  pose(orientation, 2, 0.5, 0, false);
  assert.deepEqual(angles(), [-0.5, 0.5, 0, 0]);
  assert(root.quaternion.angleTo(orientation) < 1e-6);
  assert(Math.abs(root.position.y) < 1e-9);
});
