import { grass } from "./grass.js";
import * as T from "three";
import { rng } from "./world.js";
import { stand, wildMaterial } from "./parks/flora.js";

export function vegetation(
  scene,
  id,
  land,
  course,
  photo,
  extent,
  quality,
  uniforms,
) {
  const { ground } = land,
    random = rng(2673 + id),
    items = [],
    shrubs = [],
    stones = [];
  let pixels;
  if (photo?.image) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.drawImage(photo.image, 0, 0, 512, 512);
    pixels = ctx.getImageData(0, 0, 512, 512).data;
  }
  // Enforce a small exclusion zone between trunks. Do this before
  // creating the buffers so all graphics tiers get identical collisions.
  const trunks = new Map();
  function clearTrunk(x, z) {
    const a = Math.floor(x / 3),
      b = Math.floor(z / 3);
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const q = trunks.get(i * 1024 + j);
        if (q && (q[0] - x) ** 2 + (q[1] - z) ** 2 < 9) return false;
      }
    if (trunks.has(a * 1024 + b)) return false;
    trunks.set(a * 1024 + b, [x, z]);
    return true;
  }
  // Broken rock collects where a cliff meets gentler ground. These stones are
  // ordinary stones, so the quad collides with them like all the others. Their
  // own random stream leaves every existing tree and stone in place.
  function talus() {
    const roll = rng(9127 + id);
    const reach = [5, 11],
      around = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785)]);
    const keep = [...clear, ...course.launches, ...course.gaps, ...(course.markers ?? []).map((p) => ({ p }))];
    for (let i = 0, added = 0; i < 26000 && added < 1900; i++) {
      const x = (roll() - 0.5) * 2200,
        z = (roll() - 0.5) * 2200,
        y = ground(x, z),
        size = roll(),
        chance = roll();
      if (y < 0.5 || y > 620) continue;
      if (Math.hypot(ground(x + 2, z) - y, ground(x, z + 2) - y) / 2 > 0.85) continue;
      let wall = 0;
      for (const [a, b] of around)
        for (const r of reach) wall = Math.max(wall, (ground(x + a * r, z + b * r) - y) / r);
      if (wall < 1.15 || chance > (wall - 0.9) * 1.4) continue;
      if (keep.some((s) => Math.abs(s.p.x - x) < 16 && Math.abs(s.p.z - z) < 16)) continue;
      // Many small pieces, few large blocks.
      const r = 0.22 + 1.9 * size ** 4;
      stones.push([x, y, z, r]);
      added++;
      for (let k = 0; k < 3; k++) {
        const a = roll() * 6.283,
          d = r * (1.1 + roll() * 2.4),
          sx = x + d * Math.cos(a),
          sz = z + d * Math.sin(a);
        stones.push([sx, ground(sx, sz), sz, r * (0.16 + 0.3 * roll())]);
      }
    }
  }
  const clear = [
    ...course.sites,
    ...course.launches.slice(0, 4),
    ...course.gaps.slice(0, 3),
  ];
  for (let i = 0; i < (land.real && id !== 1 ? 103000 : 66000); i++) {
    const x = (random() - 0.5) * 2230,
      z = (random() - 0.5) * 2230,
      y = ground(x, z);
    if (y < 0.32 || y > 720 || (!land.real && Math.abs(z - 109) < 8)) continue;
    if (clear.some((s) => Math.abs(s.p.x - x) < 16 && Math.abs(s.p.z - z) < 16))
      continue;
    let slope = Math.hypot(ground(x - 2, z) - y, ground(x, z + 2) - y) / 2;
    if (i < 5800 || (y < 4 && i < 23800)) {
      if (slope < 2.4)
        stones.push([x, y, z, 0.14 + random() ** 2 * (id === 2 ? 3.3 : 1.9)]);
      continue;
    }
    if (slope > 1.55) continue;
    let dense =
      0.51 +
      0.32 * Math.cos(x * 0.037 + z * 0.027) +
      0.27 * Math.sin(z * 0.06) +
      0.18 * Math.sin(x * 0.13 + z * 0.13);
    if (pixels) {
      let j =
        4 *
        (Math.floor((z / extent + 0.5) * 512) * 512 +
          Math.floor((x / extent + 0.5) * 512));
      let r = pixels[j],
        g = pixels[j + 1],
        b = pixels[j + 2];
      dense =
        g > r * 0.98 && g > b * 0.89 && g < 145 && g > 15
          ? g < 97
            ? 0.98
            : 0.39
          : 0.012;
      if (id === 1)
        dense = g > r * 0.87 && g > b * 1.16 && g < 139 ? 0.45 : 0.14;
    }
    if (random() > dense) continue;
    if (id === 1 || y < 3 || random() < 0.29) {
      shrubs.push([
        x,
        y - 0.11,
        z,
        0.33 + random() ** 1.45 * (id === 1 ? 1.17 : 2.48),
      ]);
    } else if (y < 380 && slope < 1.23) {
      const h =
        (4.5 + random() * random() * 18 + random() * 6) *
        (id === 2 ? 1.32 : 1) *
        (1 - Math.min(0.56, y * 0.0014));
      if (clearTrunk(x, z)) items.push([x, y - 0.43, z, h]);
    }
  }
  talus();
  if (!land.real) {
    const edge = rng(573 + id);
    // Frame the outer landmarks without filling the flight line or pads.
    for (const d of course.destinations) {
      if (
        ![
          "falls",
          "forest",
          "ridge",
          "village",
          "camp",
          "lake",
          "cave",
          "arch",
          "mill",
        ].includes(d.style)
      )
        continue;
      for (let j = 0; j < 90; j++) {
        const angle = edge() * Math.PI * 2,
          r = 58 + edge() * 35;
        const x = d.x + Math.cos(angle) * r,
          z = d.z + Math.sin(angle) * r;
        if (
          Math.abs(x - d.x) < 32 ||
          Math.abs(z - d.z) < 20 ||
          (d.style === "falls" && z < d.z)
        )
          continue;
        const y = ground(x, z);
        if (y < 0.6 || y > 375 || Math.abs(ground(x + 2, z) - y) > 1.9)
          continue;
        if (id === 1 || edge() < 0.4)
          shrubs.push([x, y - 0.06, z, 0.37 + edge() * 1.42]);
        else if (clearTrunk(x, z))
          items.push([x, y - 0.3, z, 3.6 + edge() * 9.1]);
      }
    }
    const outer = rng(2256 + id);
    for (let j = 0; j < 1700; j++) {
      const a = (outer() * 2 - 1) * ground.half,
        b = (outer() * 2 - 1) * ground.half;
      if (Math.max(Math.abs(a), Math.abs(b)) < 1165) continue;
      for (let k = 0; k < 11; k++) {
        const x = a + outer() * 86 - 43,
          z = b + outer() * 86 - 43,
          y = ground(x, z);
        if (y < 1 || y > 455 || Math.abs(ground(x + 2, z) - y) > 2.5) continue;
        if (
          course.destinations.some(
            (p) => Math.abs(p.x - x) < 105 && Math.abs(p.z - z) < 105,
          )
        )
          continue;
        if (id === 1 || outer() < 0.28)
          shrubs.push([x, y - 0.11, z, 0.42 + outer() * 1.3]);
        else if (clearTrunk(x, z))
          items.push([x, y - 0.43, z, 4 + outer() ** 2 * 17]);
      }
    }
  }
  const group = new T.Group();
  scene.add(group);
  const fine = new T.Group();
  group.add(fine);
  let mat;
  function cover(x, z) {
    if (mat && (x - mat.x) ** 2 + (z - mat.z) ** 2 < 1.35 ** 2) return 0;
    if (id === 1) return 0.075;
    if (!pixels) return 0.75;
    const j =
      4 *
      (Math.floor((z / extent + 0.5) * 512) * 512 +
        Math.floor((x / extent + 0.5) * 512));
    return pixels[j + 1] > pixels[j] * 0.98 &&
      pixels[j + 1] > pixels[j + 2] * 1.02
      ? 0.92
      : 0.075;
  }
  let groundPlants = grass(fine, id, ground, quality, uniforms, cover);
  const visibility = [520, 900, 1350];
  // Mixed forest: broadleaf trees and bushes on the warm low ground, pines on
  // dry crowns, firs in the valleys and up to the tree line.
  const grow = rng(6173 + id),
    plants = [];
  const shade = (warm = 1) => {
    const v = 0.72 + grow() * 0.38, w = grow() * 0.24;
    const c = (k) => Math.min(255, Math.round(255 * v * k));
    return (c((0.84 + w) * warm) << 16) | (c(0.98) << 8) | c(0.84);
  };
  const drift = (x, z) => 0.5 + 0.28 * Math.sin(x * 0.011 + z * 0.006) + 0.22 * Math.sin(z * 0.017 - x * 0.007);
  for (const item of items) {
    const [x, y, z, h] = item;
    const patch = drift(x, z) + (grow() - 0.5) * 0.5,
      low = y < (id === 2 ? 60 : 95);
    const kind = low && patch > 0.56
      ? ["beech", "oak", "ash"][Math.floor(grow() * 3)]
      : patch < 0.2 ? "pine" : "fir";
    const conifer = kind === "fir" || kind === "pine",
      tall = conifer ? h : Math.min(h, 7 + 0.42 * h);
    const spread = kind === "fir" ? 0.74 + 0.3 * grow() : 0.9 + 0.25 * grow();
    // Contact uses the height and crown radius that are drawn.
    item[3] = tall;
    item.width = spread * (kind === "fir" ? 0.27 : kind === "pine" ? 0.3 : 0.4);
    plants.push({
      kind, x, y, z, h: tall,
      w: tall * spread,
      turn: grow() * 6.283,
      color: shade(conifer ? 0.94 : 1),
    });
  }
  const bush = (x, y, z, h) =>
    plants.push({
      kind: id === 1 || grow() < 0.2 ? "heath" : "bush",
      x, y, z, h, w: h * (1 + 0.5 * grow()), turn: grow() * 6.283, color: shade(id === 1 ? 1.1 : 1),
    });
  for (const [x, y, z, h] of shrubs) bush(x, y, z, Math.min(h, 2.2));
  // Undergrowth gathers at the forest edge and thins out on open meadows.
  for (let i = 0; i < 5200 && items.length; i++) {
    const t = items[Math.floor(grow() * items.length)],
      a = grow() * 6.283, q = 1.5 + 9 * grow(),
      x = t[0] + q * Math.cos(a), z = t[2] + q * Math.sin(a), y = ground(x, z);
    if (y < 1 || y > 420 || Math.abs(ground(x + 1, z) - y) > 0.9) continue;
    if (clear.some((s) => Math.abs(s.p.x - x) < 9 && Math.abs(s.p.z - z) < 9)) continue;
    bush(x, y - 0.03, z, 0.5 + 1.3 * grow() ** 2);
  }
  const { mat: leaf, cutout } = wildMaterial(uniforms, quality >= 2);
  const forest = stand(group, plants, leaf);
  let cutoff = visibility[quality],
    baking = null;
  return {
    items,
    stones,
    group,
    fine,
    // The mirrored view reuses the main selection. Only the sun pass needs
    // plants from outside the view.
    secondary(on, depth = false) {
      if (on && depth) forest.depth(true, (baking = cutout));
      else if (baking) forest.depth(false, (baking = null));
    },
    clearLaunch(site) {
      mat = site;
    },
    setQuality(next) {
      // Keep trunk placement and collision data identical. Only resize
      // camera-local grass and change the reach of the existing meshes.
      quality = next;
      groundPlants.dispose();
      groundPlants = grass(fine, id, ground, next, uniforms, cover);
      cutoff = visibility[next];
    },
    update(camera, level = quality) {
      cutoff = visibility[level];
      groundPlants(camera.position, level, camera);
      forest.update(camera, level, cutoff);
    },
    dispose() {
      groundPlants.dispose();
      forest.dispose();
      leaf.dispose();
      cutout.dispose();
    },
  };
}
