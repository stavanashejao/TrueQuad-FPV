import assert from "node:assert/strict";
import { test } from "node:test";
import * as T from "three";
import { airDetails, groundDetails } from "./parks/atmosphere.js";
import {
  graphics,
  skyProbe,
  contactMap,
  contactDisc,
  finishPass,
} from "./parks/graphics.js";
import { FrameLog } from "./parks/metrics.js";
import { validated } from "./settings.js";
import { vehicles, traffic } from "./parks/traffic.js";
import { worlds } from "./world.js";
import sharp from "sharp";

test("All four presets load, retain independent overrides and reject impossible options", () => {
  for (let i = 0; i < 4; i++) {
    const options = validated({ quality: i }, 12),
      g = graphics(options);
    assert.equal(g.quality, i);
    assert.equal(g.water, Math.min(i, 2));
    assert.equal(g.vegetation, Math.min(i, 2));
    assert.equal(g.shadow, Math.min(i, 2));
    assert.equal(g.post, i >= 2);
    assert(Number.isFinite(g.pixels + g.dpr));
    const override = graphics(
      validated(
        { quality: i, shadows: 1, foliage: 2, reflections: 3, effects: 0 },
        12,
      ),
    );
    assert.deepEqual(
      [override.shadow, override.vegetation, override.water, override.post],
      [0, 1, 2, false],
    );
  }
  const clean = validated(
    { quality: 8, shadows: -1, reflections: NaN, foliage: Infinity },
    12,
  );
  assert.deepEqual(
    [clean.quality, clean.shadows, clean.reflections, clean.foliage],
    [1, 0, 1, 0],
  );
});
test("Packed terrain normals and roughness have a real signal for all three parks", async () => {
  for (const name of new Set(worlds.flatMap((p) => [p.ground, p.rock]))) {
    const src = sharp("public/terrain/" + name + "_surface.jpg");
    assert.equal((await src.metadata()).width, 512);
    const stats = await src.stats();
    assert.equal(stats.channels.length, 3);
    for (const c of stats.channels)
      assert(c.stdev > 3, name + " channel " + c.stdev);
  }
});
test("HDR coefficients illuminate the hemisphere at sunrise, daylight, sunset, overcast and night", () => {
  const scene = new T.Scene(),
    apply = skyProbe(scene, 0);
  const values = [];
  const sample = (sky) => {
    const l = apply(sky);
    assert(l.isHemisphereLight);
    const rgb = l.color
      .toArray()
      .map((c) => Math.round(c * l.intensity * 1000));
    assert(rgb.every((c) => Number.isFinite(c) && c > 0));
    values.push(rgb.join("/"));
  };
  for (const [hour, sun, rain, mist] of [
    [6, 0.1, 0, 0],
    [12, 1, 0, 0],
    [18, 0.1, 0, 0],
    [9, 0.37, 0.73, 0.41],
    [0, -1, 0, 0],
  ])
    sample({ hour, sun, rain, mist });
  assert.equal(new Set(values).size, 5);
  assert.equal(scene.children.length, 1);
});
test("Contact footprints ground props on both sides of world origin and fade under a climbing aircraft", () => {
  const t = contactMap(
    2000,
    { items: [[150, 0, 10, 20]], stones: [[-60, 0, 100, 2]], ground: () => 0 },
    [[0, 1, 0, 8, 1, 9]],
  );
  const sample = (x, z) =>
    t.image.data[
      Math.floor((z / 4000 + 0.5) * 1024) * 1024 +
        Math.floor((x / 4000 + 0.5) * 1024)
    ];
  assert(sample(150, 10) > 20 && sample(-60, 100) > 20 && sample(0, 0) > 20);
  assert.equal(sample(-1000, -1000), 0);
  const scene = new T.Scene(),
    draw = contactDisc(scene, () => 3);
  const quad = { p: new T.Vector3(0, 3.1, 0), arm: 0.2 };
  draw(quad);
  const disc = scene.children[0],
    opacity = disc.material.uniforms.opacity.value;
  quad.p.y = 4;
  draw(quad);
  assert(disc.material.uniforms.opacity.value < opacity);
  quad.p.y = 12;
  draw(quad);
  assert(!disc.visible);
});
test("Understory uploads two cells at a time, reuses a bounded pool and reproduces every revisited slot", () => {
  const scene = new T.Scene(),
    terrain = groundDetails(scene, 0, () => 12),
    p = new T.Vector3(0, 13, 0);
  const high = graphics({ quality: 3 }),
    group = scene.children[0];
  terrain.update(p, high);
  assert.equal(terrain.size(), 2);
  const data = () =>
    group.children
      .filter((x) => x.count)
      .map((x) => Array.from(x.instanceMatrix.array.slice(0, x.count * 16)));
  for (let i = 0; i < 26; i++) terrain.update(p, high);
  const before = data(),
    pool = new Set(group.children);
  assert.equal(terrain.size(), 49);
  assert.equal(before.length, 1);
  assert.ok(before[0].length >= 49 * 28 * 16);
  const instances = group.children[0],
    version = instances.instanceMatrix.version;
  terrain.update(p, high);
  assert.equal(instances.instanceMatrix.version, version);
  const camera = new T.PerspectiveCamera(80, 1.7, 0.1, 100);
  camera.position.copy(p);
  camera.updateMatrixWorld();
  terrain.update(p, high, camera);
  assert.ok(instances.count > 0 && instances.count * 16 < before[0].length);
  assert.equal(
    instances.instanceMatrix.updateRanges[0].count,
    instances.count * 16,
  );
  for (let j = 0; j < 600; j++) {
    p.x = Math.sin(j * 0.11) * 1750;
    p.z = Math.cos(j * 0.11) * 1770;
    terrain.update(p, high);
    assert(group.children.every((b) => pool.has(b)));
    assert(terrain.size() <= 49);
  }
  p.set(0, 13, 0);
  for (let i = 0; i < 26; i++) terrain.update(p, high);
  assert.deepEqual(data(), before);
  terrain.update(p, graphics({ quality: 0 }));
  assert.equal(terrain.size(), 0);
  terrain.dispose();
  assert.equal(group.children.length, 0);
});
test("Air detail respects effects, ground, biome, swell, waterfall locations and altitude", () => {
  for (let id = 0; id < 3; id++) {
    const scene = new T.Scene(),
      s = {
        p: new T.Vector3(300, 5, 0),
        v: new T.Vector3(8, 0, 0),
        wind: new T.Vector3(3, 0, 1),
        motor: 0.6,
      };
    let h = 4;
    const update = airDetails(scene, id, () => h, {});
    const sprites = scene.getObjectByName("Wind particles");
    update(s, graphics({ quality: 2 }));
    assert(sprites.visible);
    assert.equal(sprites.material.uniforms.kind.value, id === 1 ? 1 : 0);
    update(s, graphics({ quality: 2, effects: 0 }));
    assert(!sprites.visible);
    s.p.y = 1;
    h = -5;
    update(s, graphics({ quality: 1 }));
    assert.equal(sprites.material.uniforms.kind.value, 2);
    if (id === 0) {
      h = 420;
      s.p.y = h + 2;
      s.director = { rain: 1 };
      update(s, graphics({ quality: 2 }));
      assert.equal(sprites.material.uniforms.kind.value, 3);
    }
  }
});
test("Mobile finish pass separates scene, still focus and normal sharp flight and recycles targets", () => {
  const r = {
    getDrawingBufferSize: (v) => v.set(320, 180),
    setRenderTarget(t) {
      this.t = t;
    },
    render(s) {
      this.rendered = s;
    },
  };
  const lens = finishPass(r),
    cam = new T.PerspectiveCamera();
  lens.draw(new T.Scene(), cam, 20);
  const material = r.rendered.children[0].material;
  assert.equal(material.uniforms.lens.value.z, 20);
  assert.equal(r.t, null);
  const texture = material.uniforms.photo.value;
  lens.draw(new T.Scene(), cam);
  assert.equal(material.uniforms.lens.value.z, 0);
  assert.equal(texture, r.rendered.children[0].material.uniforms.photo.value);
  lens.dispose();
  lens.dispose();
});
test("Boat draws use coated PBR materials and the pose of the corresponding collision actor", () => {
  const scene = new T.Scene(),
    fleet = traffic(scene, 2, {});
  for (const t of [0, 30.2, 83.6]) {
    fleet.draw(t);
    for (const [i, a] of fleet.actors.entries()) {
      assert(a.group.children.some((x) => x.material.clearcoat > 0.3));
      assert.deepEqual(a.group.position, vehicles(2)[i].pose(t).position);
    }
  }
});
test("Frame diagnostics keep stalls in the distribution, skip pause intervals and bound storage", () => {
  const log = new FrameLog(5);
  assert.equal(log.report(), null);
  for (const t of [0, 16, 32, 48, 161, 177])
    log.add(t, 7, 8, { render: { calls: 5, triangles: 20 } }, 9);
  let r = log.report();
  assert.equal(r.stalls, 1);
  assert.equal(r.p99, 113);
  assert.equal(r.p50, 16);
  log.last = null;
  log.add(10400, 2, 3);
  log.add(10416, 2, 3);
  r = log.report();
  assert.equal(r.draws, 6);
  assert.equal(r.stalls, 1);
  assert.equal(r.tiles, 9);
});

import { adaptiveDetail } from "./parks/graphics.js";
import { terrainPatches, terrainDetail } from "./terrain-mesh.js";
import { parks } from "./parks/catalog.js";
import { makeLand, course } from "./world.js";
import { rig } from "./checks/flight-study.js";
import { vehicleContact, swell } from "./parks/traffic.js";
import { districts } from "./parks/districts.js";

test("Pressure hysteresis skips the mirror, keeps manual overrides and recovers on budget", () => {
  const tier = graphics({ quality: 3 }),
    choose = adaptiveDetail(tier);
  assert.equal(choose(0.8), tier);
  assert.equal(choose(0.7).water, 0);
  assert.equal(choose(0.8).vegetation, 0);
  assert.equal(choose(0.8, true), tier);
  assert.equal(choose(0.9).water, 2);
  const custom = adaptiveDetail(
    graphics({ quality: 2, reflections: 3, foliage: 2 }),
  );
  assert.equal(custom(0.6).water, 2);
  assert.equal(custom(0.6).vegetation, 1);
});
test("Water culling rejects a dry view and distant or behind-camera wet cells", () => {
  const n = 144,
    src = new T.PlaneGeometry(1728, 1728, n, n).rotateX(-Math.PI / 2);
  const p = src.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getZ(i) < -600 ? -2 : 12);
  const root = terrainPatches(src, n, new T.MeshBasicMaterial()),
    detail = terrainDetail(root, n);
  const camera = new T.PerspectiveCamera(65, 1, 0.1, 4000);
  const aim = (z, dir, tier = 2) => {
    camera.position.set(0, 20, z);
    camera.lookAt(0, 0, z + dir * 150);
    camera.updateMatrixWorld();
    return detail.update(camera, 2, tier);
  };
  assert(aim(-545, -1));
  assert(!aim(-545, -1, 0));
  assert(!aim(-200, 1));
  assert(!aim(690, -1));
  detail.dispose();
});
test("Reversing hundreds of times over terrain seams never grows the tile pool, reuploads match source winding", () => {
  const n = 487,
    src = new T.PlaneGeometry(2922, 2922, n, n).rotateX(-Math.PI / 2);
  const root = terrainPatches(src, n, new T.MeshBasicMaterial()),
    detail = terrainDetail(root, n);
  const camera = new T.PerspectiveCamera();
  for (let i = 0; i < 380; i++) {
    camera.position.set(
      Math.cos(i * 0.81) * 1440,
      4,
      Math.sin(i * 0.93) * 1440,
    );
    detail.update(camera, i % 4, 0);
    const count = detail.allocated();
    assert(count > 0 && count <= 36);
    detail.coarse(true);
    detail.coarse(false);
    root.traverse((m) => {
      const g = m.geometry;
      if (!Number.isFinite(g.drawRange.count) || !g.drawRange.count) return;
      for (const offset of [0, g.drawRange.count - 6]) {
        const a = g.index.array[offset];
        const j = (a - Math.floor(a / (n + 1))) * 6;
        for (let k = 0; k < 6; k++)
          assert.equal(g.index.array[offset + k], src.index.array[j + k]);
      }
    });
  }
  detail.dispose();
});
test("Rally loop has road clearance, consistent moving collider and a bounded dust plume that can be disabled", () => {
  const scene = new T.Scene(),
    land = makeLand(1),
    path = course(1, land.ground);
  const fleet = traffic(scene, 1, path),
    car = fleet.actors.find((a) => a.id === "dust-bowl-rally");
  const boxes = [],
    update = districts(scene, 1, boxes, path);
  assert(scene.getObjectByName("Dust Bowl tyre marks"));
  const point = new T.Vector3();
  for (let i = 0; i < 720; i++) {
    const t = i / 24;
    car.pose(t);
    assert(
      Math.abs(land.ground(car.position.x, car.position.z) - car.y) < 0.02,
    );
    for (const [x, y, z, w, h, d] of boxes)
      assert(
        Math.abs(car.position.x - x) > w + 2.6 ||
          Math.abs(car.position.z - z) > d + 2.6 ||
          y - h > car.y + 1.6,
      );
    point.copy(car.position);
    point.y += 1.6;
    const contact = vehicleContact(fleet.actors, point, 0.17, t, {
      floor: car.y,
    });
    assert.equal(contact.actor, car.id);
    assert(contact.surfaceVelocity.length() > 10);
  }
  const cloud = scene.children.find((m) => m.isPoints);
  fleet.draw(0, point, true, new T.Vector3(1, 0, 0));
  assert(cloud.visible);
  const first = cloud.geometry.attributes.position.array.slice();
  fleet.draw(0, point, true, new T.Vector3(5, 0, 0));
  assert.notDeepEqual(cloud.geometry.attributes.position.array, first);
  fleet.draw(0, point, false);
  assert(!cloud.visible);
  fleet.draw(1, new T.Vector3());
  assert(!cloud.visible);
  const initial = scene.children.length;
  for (const p of parks[1].districts) update(p, 3, 14);
  update({ x: 0, z: 0 }, 0, 1);
  assert.equal(scene.children.length, initial);
  update.dispose();
});
test("A recorded input stream at 30, 60, 90 and 120 draw schedules yields identical fixed-step poses and battery", () => {
  const command = Array.from({ length: 1440 }, (_, i) => ({
    pitch: 0.15 * Math.cos(i * 0.014),
    roll: 0.22 * Math.sin(i * 0.026),
    yaw: 0.11,
    lift: i < 260 ? 0.28 : 0,
  }));
  const results = [];
  for (const hz of [30, 60, 90, 120]) {
    const s = rig(
      { frame: "frame-1" },
      { eddy: 35, gust: 25 },
      "bf",
      6,
      "shower",
    );
    const samples = [];
    let tick = 0;
    for (let frame = 1; frame <= 3 * hz; frame++) {
      while (tick < Math.floor((frame * 480) / hz)) {
        s.step(command[tick++], 0);
        if (tick % 120 === 0)
          samples.push([
            ...s.p.toArray(),
            ...s.q.toArray(),
            s.energy,
            s.volts,
            s.t,
          ]);
      }
    }
    assert(samples.flat().every(Number.isFinite));
    assert.equal(tick, 1440);
    results.push(samples);
  }
  for (const samples of results) assert.deepEqual(samples, results[0]);
});

test("Sea Organ Caves has a continuous tidal channel and a high dry departure mat", () => {
  const land = makeLand(2);
  const site = parks[2].districts.find((d) => d.name === "Sea Organ Caves");
  for (let dz = -120; dz <= 20; dz += 0.5) {
    const z = site.z + dz;
    assert(land.ground(site.x, z) < -1);
    for (const t of [0, 30, 80, 125])
      assert(land.ground(site.x, z) < swell(site.x, z, t));
  }
  assert(land.ground(site.x, site.z + 58) > 2);
});
test("Cascade mist follows geographic visibility, effects and approach altitude", () => {
  const scene = new T.Scene(),
    update = airDetails(scene, 0, () => 79, {});
  const fall = scene.getObjectByName("Cascade"),
    plume = fall.children[0];
  const body = {
    p: fall.position.clone(),
    wind: new T.Vector3(3, 0, 1),
    v: new T.Vector3(),
    motor: 0,
  };
  update(body, graphics({ quality: 2 }));
  assert(fall.visible && plume.visible);
  assert.equal(plume.geometry.attributes.position.count, 216);
  body.p.z += 6;
  body.p.y = 83;
  update(body, graphics({ quality: 2 }));
  assert.equal(
    scene.getObjectByName("Wind particles").material.uniforms.kind.value,
    2,
  );
  update(body, graphics({ quality: 0 }));
  assert(fall.visible && !plume.visible);
  body.p.x -= 1500;
  update(body, graphics({ quality: 2 }));
  assert(!fall.visible);
});

test("Frame export preserves chronological intervals across pauses and ring wraps",()=>{
  const log=new FrameLog(3);
  for(const t of [0,16,31,48,67])log.add(t,3,7);
  log.last=null;
  for(const t of [5000,5020])log.add(t,5,6);
  const data=log.exportSample({park:"alpine"});
  assert.equal(data.totalDrawIntervals,5);
  assert.deepEqual(data.frameMs,[17,19,20]);
  assert.deepEqual(data.submitMs,[3,3,5]);
  assert(JSON.stringify(data).startsWith('{"synthetic":true,'));
});
