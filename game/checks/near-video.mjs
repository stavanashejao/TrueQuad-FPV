// Sweep level bearings from the default pilot at 1.6 m above the mat.
// This samples the path, not a reachable flight or a measured RF link.
import * as T from "three";
import { createCanvas } from "@napi-rs/canvas";
import fs from "node:fs";
import { construct } from "../expansion/scene.js";
import { catalog, compile } from "../expansion/plan.js";
import { landscape } from "../landscape.js";
import { makeLand, course, worlds } from "../world.js";
import { landmarks, collisionGrid } from "../landmarks.js";
import { launchSite } from "../launch.js";
import { evaluate, pathSampler, videoModels } from "../rf.js";
import { hardware } from "../garage/parts.js";
import { csv } from "./flight-study.js";
globalThis.document = { createElement: () => createCanvas(384, 768) };
T.TextureLoader.prototype.loadAsync = async () => new T.Texture();
const rows = [],
  radios = Object.keys(videoModels).map((vtx) => ({
    hw: hardware({ vtx }),
    o: {},
    up: { x: 0, y: 1, z: 0 },
    t: 1,
    powertrain: { videoScale: 1 },
  }));
function run(name, ground, boxes, { items, stones }, pad) {
  const sample = pathSampler(ground, boxes, items, stones);
  const a = new T.Vector3(pad.x, pad.y + 1.6, pad.z);
  for (let j = 0; j < 16; j++) {
    const theta = (2 * Math.PI * j) / 16;
    const b = a
      .clone()
      .add(new T.Vector3(20 * Math.sin(theta), 0, -20 * Math.cos(theta)));
    if (ground(b.x, b.z) > b.y) continue;
    const p = sample(a, b);
    const percent = radios.map((s) =>
      Math.round(100 * evaluate(p, s, { mw: 25 }).video),
    );
    if (!percent.every(Number.isFinite)) throw Error(name);
    if (
      !p.walls &&
      !p.foliage &&
      (p.edge == null || p.edge < -0.2) &&
      Math.min(...percent) < 95
    )
      throw Error(name + " open view");
    rows.push([
      name,
      j * 22.5,
      +p.foliage.toFixed(3),
      p.walls,
      +p.solid.toFixed(3),
      +p.ridge.toFixed(3),
      ...percent,
    ]);
  }
}
for (let id = 0; id < 3; id++) {
  const scene = new T.Scene(),
    land = makeLand(id),
    route = course(id, land.ground);
  const world = await landscape(scene, id, land, 1, route);
  const stuff = landmarks(scene, id, land.ground, route);
  world.prepare(stuff);
  const detect = collisionGrid(stuff.boxes, world, land, route.pad);
  const site = launchSite(route.start, land.ground, detect, 0);
  run(worlds[id].name, land.ground, stuff.boxes, world, site);
  world.dispose();
}
for (const meta of catalog) {
  const model = compile(
    meta,
    JSON.parse(fs.readFileSync("map-packs/" + meta.id + ".json")),
  );
  const { boxes } = construct(model);
  const p = model.path.start;
  run(
    meta.name,
    model.ground,
    boxes,
    { items: [], stones: [] },
    { x: p.x, y: p.y + 0.025, z: p.z },
  );
}
process.stdout.write(
  csv(
    "park,bearing_deg,foliage_m,walls,solid_m,ridge_m," +
      radios.map((s) => s.hw.p.vtx.id).join(","),
    rows,
  ),
);
