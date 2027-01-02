import {bevel,stitch} from "./parks/organic.js";
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { rng } from "./world.js";
import {softBox} from "./parks/figure.js";
import {districts} from "./parks/districts.js";
const pi = Math.PI;
export function landmarks(scene, id, ground, course) {
  const parts = [],
    rockwork = [],
    boxes = [],
    blades = [],
    rand = rng(123);
  const { pad, sites } = course,
    steel = 0x454e54,
    red = 0xb7452a,
    white = 0xf0e5c7;
  function add(g, x, y, z, col) {
    if (g.index) g = g.toNonIndexed();
    g.translate(x, y, z);
    const color = new T.Color(col),
      rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    g.deleteAttribute("uv");
    parts.push(g);
  }
  function stone(g, x, y, z) {
    g.translate(x, y, z);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute("uv");
    rockwork.push(g);
  }
  function solid(x, y, z, w, h, d) {
    boxes.push([x, y, z, w / 2, h / 2, d / 2]);
  }
  function box(x, y, z, w, h, d, c, hit = true) {
    add(Math.min(w,h,d)>.4 ? bevel(.022).scale(w,h,d):new T.BoxGeometry(w, h, d), x, y, z, c);
    if (hit) solid(x, y, z, w, h, d);
  }
  function cyl(x, y, z, r1, r2, h, col, n = 16, hit = false) {
    add(new T.CylinderGeometry(r1, r2, h, n), x, y, z, col);
    if (hit) solid(x, y, z, r2 * 1.75, h, r2 * 1.75);
  }
  function row(a, b, r, col) {
    let dir = new T.Vector3().subVectors(b, a),
      g = new T.CylinderGeometry(r, r, dir.length(), r > 0.15 ? 14 : 7);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        dir.normalize(),
      ),
    );
    let p = a.clone().lerp(b, 0.5);
    add(g, p.x, p.y, p.z, col);
  }
  function cabin(x, z, s) {
    let y = ground(x, z);
    if (y < 1.1 || Math.abs(ground(x + 4, z + 2) - y) > 3) return;
    box(x, y - 1.8 * s, z, 8.3 * s, 5 * s, 6.4 * s, 0x5c564c);
    box(x, y, z, 8 * s, 9 * s, 6 * s, 0x865031);
    for (let sign of [-1, 1])
      add(
        new T.BoxGeometry(10 * s, 0.45 * s, 4.4 * s).rotateX(sign * 0.54),
        x,
        y + 4.86 * s,
        z + sign * 1.82 * s,
        0x423c38,
      );
    for (let end of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        box(
          x + end * 3.92 * s,
          y + (4.57 + j * 0.29) * s,
          z,
          0.16 * s,
          0.3 * s,
          (5.4 - j * 1.08) * s,
          0x653e29,
          false,
        );
      for (let j of [-1, 1])
        box(
          x + end * 3.95 * s,
          y + 2.5 * s,
          z + j * 2.91 * s,
          0.3 * s,
          4.4 * s,
          0.3 * s,
          0x432d24,
          false,
        );
    }
    box(x + 2 * s, y + 5 * s, z, 1 * s, 3 * s, s, 0x888888);
    for (let side of [-1, 1])
      for (let j = -1; j <= 1; j++)
        box(
          x + j * 2.4 * s,
          y + 2.45 * s,
          z + side * 3.02 * s,
          1.35 * s,
          1.9 * s,
          0.13 * s,
          j === 0 ? 0x352528 : 0xbfb284,
          false,
        );
  }
  function tower(x, z, h) {
    let y = ground(x, z);
    cyl(x, y + h * 0.5, z, 0.9, 2.8, h, white, 16, true);
    cyl(x, y + h, z, 1.52, 1.5, 3, steel);
    let hub = new T.Group();
    hub.position.set(x, y + h, z + 2);
    for (let a = 0; a < 3; a++) {
      let b = new T.Mesh(
        new T.BoxGeometry(1.6, h * 0.39, 0.45).translate(0, h * 0.21, 0),
        new T.MeshLambertMaterial({ color: white }),
      );
      b.rotation.z = (a * 2 * pi) / 3;
      hub.add(b);
    }
    blades.push(hub);
    scene.add(hub);
  }
  function beacon(x, z) {
    let y = ground(x, z);
    cyl(x, y + 11, z, 3, 5, 28, white, 28, true);
    for (let h of [7, 18])
      cyl(x, y + h, z, 4.35 - h * 0.06, 4.7 - h * 0.06, 3, red, 28);
    cyl(x, y + 25, z, 4, 4, 1, steel);
    cyl(x, y + 27, z, 2.65, 2.65, 4, 0xffdc77, 20, true);
    cyl(x, y + 30, z, 0.17, 4, 3, red, 24);
    for (let i = 0; i < 12; i++) {
      let a = (2 * pi * i) / 12;
      cyl(
        x + Math.cos(a) * 2.7,
        y + 27,
        z + Math.sin(a) * 2.7,
        0.115,
        0.115,
        4,
        steel,
        6,
      );
    }
    for (let j = 0; j < 5; j++)
      box(x, y + 4 * j + 2, z + 4.8 - 0.28 * j, 0.85, 1.8, 0.16, steel, false);
    cabin(x + 10, z + 3, 0.78);
  }
  function mesa(x, z, r, h, base = ground(x, z) - 18, lean = 0) {
    const steps = 20,
      coarse = 16,
      S = 48;
    let geo = new T.CylinderGeometry(1, 1, 1, S, steps),
      p = geo.attributes.position;
    let offsets = Array.from({ length: coarse }, () => 0.8 + 0.31 * rand());
    // Buttresses run smoothly from one survey point to the next.
    const around = (list, i) => {
      const a = ((i % S) / S) * coarse,
        k = Math.floor(a),
        f = a - k,
        t = f * f * (3 - 2 * f);
      return list[k % coarse] * (1 - t) + list[(k + 1) % coarse] * t;
    };
    let widest = 0;
    for (let j = 0; j <= steps; j++) {
      const k = j / steps,
        foot = T.MathUtils.smoothstep(k, 0.5, 1);
      const bed = j === 0 ? 0.47 : 0.65 + 0.077 * Math.sin(j * 0.69) + 0.088 * rand() + k * k * 0.5;
      // A harder bed may jut out a little. No cap hangs far over its neck.
      widest = Math.max(widest - 0.02, bed);
      const scale = r * widest;
      const rough = Array.from({ length: coarse + 1 }, () => (j ? 1 + 0.08 * rand() : 1));
      for (let i = 0; i <= S; i++) {
        const n = j * (S + 1) + i,
          // Fallen rock spreads the foot. The legs of an arch spread only
          // away from the opening.
          away = lean ? Math.max(0, p.getX(n) * lean) : 1,
          q = scale * (j ? around(offsets, i) * around(rough, i) : 1) * (1 + 0.55 * foot * away);
        p.setXYZ(
          n,
          p.getX(n) * q,
          h * (1 - k) + (j === 0 ? 0 : 0.023 * h * Math.sin(((i % S) * coarse) / S + 1)),
          p.getZ(n) * q,
        );
      }
    }
    for (let i = (S + 1) * (steps + 1); i < p.count; i++)
      p.setXYZ(
        i,
        p.getX(i) * r * 0.47,
        p.getY(i) > 0 ? h : 0,
        p.getZ(i) * r * 0.47,
      );
    stitch(geo,S,steps+1);
    stone(geo, x, base, z);
    solid(x, base + h / 2, z, r * 1.4, h, r * 1.4);
  }
  function arch(x, z, y) {
    for (let sign of [-1, 1]) mesa(x + sign * 31, z, 14, 42, y - 10, sign);
    const columns = 41,
      R = 21,
      points = [],
      index = [];
    // A single irregular bridge of rock, worn more heavily underneath. The
    // survey gives one radius every few metres. Between them the rock runs on
    // smoothly, with fine beds and pits of its own.
    const jitter = [],
      widths = [];
    for (let i = 0; i <= columns; i++) {
      const angle = (i * pi) / columns;
      widths.push(9 + 1.2 * Math.sin(angle * 7) + rand());
      jitter.push(Array.from({ length: R + 1 }, () => rand()));
      solid(x + Math.cos(angle) * 31, y + 23 + Math.sin(angle) * 22, z, 11, 15, 15);
    }
    const A = 110,
      B = 54,
      ease = (t) => t * t * (3 - 2 * t);
    for (let i = 0; i <= A; i++) {
      const angle = (i * pi) / A,
        u = (i / A) * columns,
        iu = Math.min(columns - 1, Math.floor(u)),
        fu = ease(u - iu),
        centerX = x + Math.cos(angle) * 31,
        centerY = y + 23 + Math.sin(angle) * 22,
        width = widths[iu] * (1 - fu) + widths[iu + 1] * fu;
      for (let j = 0; j <= B; j++) {
        const q = (j * tau) / B,
          w = ((j % B) / B) * R,
          iw = Math.floor(w),
          fw = ease(w - iw),
          row0 = jitter[iu],
          row1 = jitter[iu + 1],
          near = row0[iw] * (1 - fw) + row0[(iw + 1) % R] * fw,
          next = row1[iw] * (1 - fw) + row1[(iw + 1) % R] * fw,
          rough = near * (1 - fu) + next * fu,
          px = centerX + Math.cos(angle) * Math.cos(q) * width,
          py = centerY + Math.sin(angle) * Math.cos(q) * width,
          pz = z + Math.sin(q) * width,
          // Sedimentary beds run level through the whole span.
          bed = 0.016 * Math.sin(py * 1.9 + 0.6 * Math.sin(px * 0.21)) + 0.011 * Math.sin(py * 4.3 + pz * 0.3),
          pit = 0.014 * Math.sin(px * 1.3 + 2 * Math.sin(pz * 0.7)) * Math.cos(pz * 1.1 + py),
          r = width * (0.9 + 0.095 * Math.sin(3 * q + angle * 4) + 0.14 * rough + bed + pit);
        points.push(
          centerX + Math.cos(angle) * Math.cos(q) * r,
          centerY + Math.sin(angle) * Math.cos(q) * r,
          z + Math.sin(q) * r + Math.sin(angle * 3) * 1.6,
        );
        if (i * j > 0) {
          const m = i * (B + 1) + j;
          index.push(m - B - 2, m - B - 1, m, m - B - 2, m, m - 1);
        }
      }
    }
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setIndex(index);
    stitch(g,B,A+1);
    stone(g, 0, 0, 0);
  }
  const tau = Math.PI * 2;
  const [a, b, c] = sites.map((s) => s.p);
  if (id === 0) {
    const { x, z } = a;
    box(x, 29, z, 310, 2, 9, 0x5a6063);
    for(const side of [-1,1]){
      box(x,30.043,z+side*.76,307,.085,.11,0x898985,false);
      box(x,30.021,z+side*3.25,307,.03,.11,white,false);
    }
    for(let i=-100;i<=100;i++)box(x+i*1.51,30.02,z,.2,.04,2.46,0x574436,false);
    // Plate girders with stiffeners carry the deck, tied by cross beams.
    for (const side of [-1, 1]) {
      for (const h of [28.08, 29.92]) add(softBox(308, 0.16, 0.7, 0.04), x, h, z + side * 4.42, 0x6d7478);
      for (let i = -61; i <= 61; i++)
        add(new T.BoxGeometry(0.14, 1.7, 0.16), x + i * 2.5, 29, z + side * 4.56, 0x4f565a);
    }
    for (let i = -30; i <= 30; i++) add(new T.BoxGeometry(0.5, 0.5, 8.6), x + i * 5, 27.8, z, 0x4a5154);
    for (let sign of [-1, 1]) {
      const xx = x + sign * 50;
      for (let side of [-1, 1]) {
        const zz = z + side * 4.7;
        // Riveted legs step in towards the top, on round-nosed piers.
        solid(xx, 33, zz, 3.4, 78, 2.5);
        solid(xx, 9, zz, 5.2, 28, 4.6);
        add(softBox(3.4, 78, 2.5, 0.16), xx, 33, zz, red);
        for (const e of [-1, 1]) {
          add(softBox(0.24, 77, 2.66, 0.05), xx + e * 1.52, 33, zz, 0xa23d25);
          add(softBox(3.5, 1.3, 2.75, 0.1), xx, 33 + e * 38.2, zz, 0xa23d25);
        }
        for (let k = 0; k < 9; k++)
          add(softBox(3.54, 0.3, 2.72, 0.06), xx, 25 + k * 5.2, zz, 0xa23d25);
        add(softBox(5.1, 28, 3.4, 0.5), xx, 9, zz, 0x817c73);
        add(new T.CylinderGeometry(2.2, 2.3, 28, 28), xx, 9, zz, 0x817c73);
        add(softBox(5.9, 1.1, 5.1, 0.3), xx, 22.4, zz, 0x8d887e);
        add(softBox(2.3, 1.6, 1.5, 0.4), xx, 72.4, zz, steel);
      }
      // Diagonal bracing between the legs, above the trains.
      for (const [lo, hi] of [[53.5, 67], [7, 24]])
        for (const e of [-1, 1])
          row(new T.Vector3(xx, lo, z - e * 3.5), new T.Vector3(xx, hi, z + e * 3.5), 0.26, red);
      for (let y of [25, 52, 68]) box(xx, y, z, 3, 2, 9, red);
      for (let j = 0; j < 50; j++) {
        let cable = (idx) => {
          let r = idx * 5 - 125;
          return new T.Vector3(
            x + r,
            34 +
              36 *
                (Math.abs(r) < 50
                  ? (r / 50) ** 2
                  : 1 - (Math.abs(r) - 50) / 75),
            z + sign * 4.7,
          );
        };
        let p = cable(j);
        row(p, cable(j + 1), 0.24, red);
        row(p, new T.Vector3(p.x, 30, p.z), 0.062, steel);
      }
      box(x, 31, z + sign * 4.6, 294, 0.5, 0.35, red);
    }
    for (let i = -2; i <= 2; i++)
      for (let j = -1; j <= 1; j++)
        cabin(b.x + 22 * i, b.z + 19 * j, 0.92 + 0.42 * rand());
  } else if (id === 1) {
    arch(a.x, a.z, 0);
    for (let i = -1; i <= 1; i += 2) mesa(b.x + i * 29, b.z, 22, 110);
    for (let i = 0; i < 57; i++) {
      let x = (rand() > 0.5 ? 1 : -1) * (172 + 700 * rand()),
        z = (rand() - 0.5) * 1550;
      if (Math.hypot(x - c.x, z - c.z) > 94) {
        // Broad buttes only. A tall thin chimney would not stand for long.
        const r = 20 + rand() * 42,
          h = 45 + rand() * 137;
        mesa(x, z, r, Math.min(h, 18 + r * 1.9));
      }
    }
  } else {
    beacon(a.x, a.z);
    arch(b.x, b.z, ground(b.x, b.z));
    for (let i = 0; i < 18; i++) {
      let x = 113 + rand() * 448,
        z = (rand() - 0.5) * 700;
      if (ground(x, z) > 0) continue;
      box(x, 0.9, z, 2, 1.8, 7, white);
      cyl(x, 5.6, z, 0.06, 0.09, 12, steel);
      add(new T.ConeGeometry(2.1, 8, 3).scale(0.12, 1, 1), x, 6, z, white);
    }
  }
  for (let k = -1; k <= 1; k++)
    tower(c.x + 56 * k, c.z + k * 43, 48 + rand() * 12);
  // Optional hangar and river pontoons
  const { x, z } = course.gaps[1].p;
  // Off-course southern crossing. A timber trestle, sandstone window or
  // harbor pier. Only the central opening is part of the gap challenge.
  const south = course.gaps[2].p;
  if (id === 1) arch(south.x, south.z, 0);
  else {
    const deck = id === 2 ? 10 : 26,
      span = id === 2 ? 20 : 34;
    const timber = id === 2 ? 0x584b37 : 0x614536;
    box(south.x, deck, south.z, span * 9, 1, 10, timber);
    for (let j = -4; j <= 4; j++) {
      const a = south.x + j * span;
      for (let k of [-1, 1]) {
        const zz = south.z + k * 4;
        box(a, deck + 1.2, zz, span, 0.2, 0.22, steel, false);
        for (let n = 0; n < 7; n++)
          box(
            a - span * 0.5 + (n * span) / 7,
            deck + 0.87,
            zz,
            0.15,
            0.82,
            0.15,
            steel,
            false,
          );
        box(a + span * 0.5, deck * 0.5 - 2, zz, 1.25, deck + 5, 1.3, timber);
        if (j !== 0) {
          for (let d of [-1, 1])
            row(
              new T.Vector3(a - d * span * 0.5, 1, zz),
              new T.Vector3(a + d * span * 0.5, deck - 0.5, zz),
              0.3,
              timber,
            );
        }
      }
    }
    if (id === 2)
      for (let i of [-3, -1, 2, 4])
        box(
          south.x + span * i,
          deck + 2.25,
          south.z,
          10,
          3.5,
          5,
          i < 0 ? 0x4e6976 : 0x986244,
        );
  }
  for (let side of [-1, 1]) {
    const dock = x + side * 21;
    box(dock, 0.83, z, 8, 1.56, 50, 0x694d37);
    for (let j = -5; j <= 5; j++) {
      cyl(
        dock + side * 3.55,
        1,
        z + j * 4.7,
        0.24,
        0.34,
        3.3,
        0x483829,
        8,
        true,
      );
      box(dock, 1.65, z + j * 4.5, 7.9, 0.15, 0.17, 0x37291e, false);
    }
    for (let j = -3; j <= 3; j++)
      box(x + side * 10, 2.012, z + j * 4, 1.6, 0.023, 0.14, 0xeaba61, false);
  }
  box(x, 1, z, 36, 2, 33, 0x675446);
  box(x, 18, z, 35, 1.2, 31, 0x595f62);
  for (let side of [-1, 1]) {
    box(x + side * 16, 10, z, 1, 16, 31, 0x858681);
    for (let i = -3; i <= 3; i++)
      box(x + side * 15.4, 10, z + 4 * i, 0.6, 16, 0.6, red, false);
  }
  box(x, 17, z + 15, 35, 2, 1, red);
  // Helipad.
  cyl(pad.x, 1, pad.z, 5, 5.2, 2, 0x31373d, 32);
  for (let r of [4.3, 4.62])
    add(
      new T.TorusGeometry(r, 0.13, 5, 40).rotateX(pi * 0.5),
      pad.x,
      2.04,
      pad.z,
      0xff621f,
    );
  for (let sign of [-1, 1])
    box(pad.x + sign * 1.54, 2.03, pad.z, 0.67, 0.07, 4.8, 0xffffff, false);
  box(pad.x, 2.03, pad.z, 3.1, 0.07, 0.74, 0xffffff, false);
  let combined = mergeGeometries(parts);
  scene.add(
    new T.Mesh(combined, new T.MeshLambertMaterial({ vertexColors: true })),
  );
  for (let g of parts) g.dispose();
  let cliffs;
  if (rockwork.length) {
    cliffs = new T.Mesh(
      mergeGeometries(rockwork),
      new T.MeshLambertMaterial({ color: 0x996e53 }),
    );
    const group = new T.Group();
    group.add(cliffs);
    scene.add(group);
    rockwork.forEach((g) => g.dispose());
  }
  const updateDistricts = districts(scene,id,boxes,course);
  return { boxes, blades, cliffs, updateDistricts };
}
export function collisionGrid(boxes, landscape, land, pad) {
  let grid = new Map(),
    size = 38,
    key = (i, j) => i * 1000 + j;
  function put(box) {
    let [x, , z, w, , d] = box;
    for (
      let i = Math.floor((x - w - 8) / size);
      i <= Math.floor((x + w + 8) / size);
      i++
    )
      for (
        let j = Math.floor((z - d - 8) / size);
        j <= Math.floor((z + d + 8) / size);
        j++
      ) {
        let k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(box);
      }
  }
  boxes.forEach(put);
  landscape.items.forEach((tree) => {
    const [x, y, z, h] = tree;
    const spread = (tree.width ?? 0.2) * h;
    put([x, y + h / 2, z, spread, h / 2, spread, tree]);
  });
  // Crowns of the smaller parks. Their trunks are already solid boxes.
  (landscape.crowns ?? []).forEach((tree) => {
    const [x, y, z, h] = tree;
    put([x, y + h / 2, z, tree.width * h, h / 2, tree.width * h, tree]);
  });
  landscape.stones.forEach(([x, y, z, r]) =>
    put([x, y, z, r * 0.78, r * 0.52, r * 0.78]),
  );
  // Trees standing near a point, each once.
  const near = new Set();
  function treesAround(x, z) {
    for (const entry of grid.get(key(Math.floor(x / size), Math.floor(z / size))) || [])
      if (entry[6]) near.add(entry);
  }
  // Shelter behind trees, from 0 to 1. The crown lets part of the wind through,
  // and the slow, broken air behind it recovers over some ten tree heights.
  detect.lee = (p, cs, sn) => {
    near.clear();
    for (const back of [0, 0.5 * size, size, 1.6 * size]) treesAround(p.x - cs * back, p.z - sn * back);
    let shade = 0;
    for (const [bx, by, bz, w, h] of near) {
      const dx = p.x - bx,
        dz = p.z - bz,
        along = dx * cs + dz * sn,
        H = 2 * h;
      if (along < -w * 0.5 || along > 10 * H) continue;
      const side = Math.abs(dx * sn - dz * cs) / (w * 1.1 + 0.1 * Math.max(0, along));
      if (side >= 1) continue;
      const over = (p.y - by + h) / H,
        level = over < 0.95 ? 1 : Math.max(0, 1 - (over - 0.95) / 0.45);
      shade += 0.62 * (1 - side * side) * level * Math.exp(-Math.max(0, along) / (4.5 * H));
    }
    return Math.min(0.8, shade);
  };
  // How close the leaves of the nearest crown are, from 0 to 1.
  detect.leaves = (p) => {
    near.clear();
    treesAround(p.x, p.z);
    let most = 0;
    for (const [bx, by, bz, w, h] of near) {
      const gap = Math.max(0, Math.hypot(p.x - bx, p.z - bz) - w * 0.8),
        above = Math.max(0, p.y - by - h),
        below = Math.max(0, by - 0.4 * h - p.y);
      most = Math.max(most, Math.exp(-gap / 1.3 - above / 3.5 - below / 2));
    }
    return most;
  };
  return detect;
  function detect(p, r) {
    let { x, y, z } = p,
      floor = land.ground(x, z),
      ceiling = Infinity,
      wall = Infinity,
      wx = 0,
      wz = 0,
      hit = false,
      normal,
      depth = 0;
    let foliage,
      density = 0,
      trunk = false;
    let padDist = Math.hypot(pad.x - x, pad.z - z);
    if (padDist < (land.ground.compact ? .65 : 5)) floor = pad.y;
    for (const [bx, by, bz, w, h, d, tree] of grid.get(
      key(Math.floor(x / size), Math.floor(z / size)),
    ) || []) {
      if (tree) {
        const dy = y - by;
        if (
          Math.abs(dy) > h + r ||
          Math.abs(x - bx) > w + r ||
          Math.abs(z - bz) > w + r
        )
          continue;
        const level = Math.max(0, Math.min(1, (dy + h) / (2 * h)));
        const distance = Math.hypot(x - bx, z - bz);
        const core = (0.032 - 0.028 * level) * h;
        const overlap = tree.soft ? -1 : r + core - distance;
        if (overlap > depth && level < 0.96) {
          depth = overlap;
          hit = trunk = true;
          normal = distance
            ? new T.Vector3((x - bx) / distance, 0, (z - bz) / distance)
            : new T.Vector3(1, 0, 0);
        }
        // Porous boughs resist movement. Only solid wood blocks the airframe.
        const low = tree.base ?? 0.095;
        if (level > low && level < 1) {
          // Firs taper to a point. Broadleaf crowns are rounded.
          const extent = tree.round
            ? w * Math.sqrt(Math.max(0, 1 - ((2 * (level - low)) / (1 - low) - 1) ** 2))
            : w * Math.pow(1 - level, 0.66) * Math.min(1, (level - low) * 16);
          const inside = (extent + r - distance) / Math.max(extent, r, 0.001);
          if (inside > density) {
            density = Math.min(1, inside);
            foliage = tree;
          }
        }
        continue;
      }
      let a = Math.abs(bx - x) - w,
        b = Math.abs(by - y) - h,
        c = Math.abs(bz - z) - d;
      const edge = Math.max(a, b, c);
      if (r - edge > depth) {
        trunk = false;
        hit = true;
        depth = r - edge;
        normal =
          edge === a
            ? new T.Vector3(x < bx ? -1 : 1, 0, 0)
            : edge === b
              ? new T.Vector3(0, y < by ? -1 : 1, 0)
              : new T.Vector3(0, 0, z < bz ? -1 : 1);
      }
      if (a <= 0 && c <= 0) {
        if (y > by) floor = Math.max(floor, by + h);
        else ceiling = Math.min(ceiling, by - h);
      }
      if (b < 0 && Math.max(a, c) < wall) {
        wall = Math.max(a, c);
        wx = a > c ? Math.sign(bx - x) : 0;
        wz = c >= a ? Math.sign(bz - z) : 0;
      }
    }
    return {
      floor,
      ceiling,
      wall,
      wx,
      wz,
      hit,
      normal,
      depth,
      padDist,
      foliage,
      density,
      trunk,
    };
  }
}
