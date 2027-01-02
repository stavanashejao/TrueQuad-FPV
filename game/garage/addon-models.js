// Shapes of the add-on parts. Millimetres, nose toward +Z.
import { factory } from "./finishes.js";
import * as T from "three";
import { glass } from "./optics.js";
const tau = Math.PI * 2, sides = [-1, 1];
const black = 0x08090b, grey = 0x23272c, steel = 0xaeb4ba, white = 0xe9ecef, gold = 0xffbb42, sleeve = 0x3a3f45;
function lensOn(obj, x, y, z, r, turn = 0) {
  const lens = glass(r, 3);
  lens.name = "Action lens";
  lens.position.set(x, y, z);
  lens.rotation.y = turn;
  obj.add(lens);
}
const shapes = {
  action(p, { box, cyl, rod, finish }, c, v) {
    const [w, h, d] = [[24, 48, 21], [50, 34, 16], [52, 39, 29], [71, 50, 30], [46, 62, 30]][v - 1];
    box(0, 0, 0, w, h, d, c, 0, 3.2);
    const put = (x, y, r, back = false) => {
      const z = (back ? -1 : 1) * d / 2;
      box(x, y, z * 1.02, r * 2.5, r * 2.5, 3.2, black, 0, 1.4);
      cyl(x, y, z + (back ? -2 : 2), r * 1.1, 2.4, grey, 36, true);
    };
    const spots = [[0, h * 0.24, 8], [-9, 2, 7.5], [11, 4, 9], [19, 7, 10.5], [0, 15, 11]][v - 1];
    put(...spots);
    if (v === 5) put(...spots, true);
    if (v === 2) {
      // Bare board behind the lens, heat spreader and ribbon.
      for (let i = 0; i < 6; i++) box(13, -12 + i * 4.8, d / 2 + 0.6, 17, 1.6, 1.6, steel);
      box(0, -h / 2 - 1, 0, 22, 2.4, 9, 0x8a6a2c);
    } else {
      box(-w * 0.24, h / 2 + 0.7, 0, 9, 1.6, 7, 0xd33a2c, 0, 0.6);
      if (v > 2) box(-w * 0.28, 2, d / 2 + 0.5, w * 0.3, h * 0.42, 1, 0x10161d, 0, 0.4);
      // Printed mount with its two screws.
      box(0, -h / 2 - 3, 0, w * 0.8, 6, d * 0.92, grey, 0, 1.5);
      for (const s of sides) box(s * (w / 2 + 1.2), -h * 0.2, 0, 2.4, h * 0.55, d * 0.8, grey, 0, 0.9);
      rod([-w / 2 - 4, -h / 2 - 2, 0], [w / 2 + 4, -h / 2 - 2, 0], 1.3, steel, 10);
    }
    const obj = finish("action");
    lensOn(obj, spots[0], spots[1], d / 2 + 3, spots[2] * 0.9);
    if (v === 5) lensOn(obj, spots[0], spots[1], -d / 2 - 3, spots[2] * 0.9, Math.PI);
    return obj;
  },
  cap(p, { cyl, rod, ring, finish }, c, v) {
    const [r, l, n] = [[3.2, 12, 1], [4, 16, 1], [6.3, 21, 1], [6.3, 26, 2]][v - 1];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * r * 2.1;
      cyl(x, 0, 0, r, l, c, 30, true);
      cyl(x, 0, l / 2, r * 0.9, 0.5, steel, 30, true);
      for (const a of [0, Math.PI / 2]) {
        const dx = Math.cos(a) * r * 0.7, dy = Math.sin(a) * r * 0.7;
        rod([x - dx, -dy, l / 2 + 0.3], [x + dx, dy, l / 2 + 0.3], 0.12, grey, 5);
      }
      // Minus stripe.
      for (let k = -2; k <= 2; k++) rod([x + r * 0.86, r * 0.52, k * l * 0.16 - 0.8], [x + r * 0.86, r * 0.52, k * l * 0.16 + 0.8], 0.42, white, 6);
      for (const s of sides) rod([x + s * r * 0.45, 0, -l / 2], [x + s * r * 0.5, -1, -l / 2 - 9 - s], 0.42, steel, 8);
    }
    return finish("cap");
  },
  antenna(p, { cyl, rod, box, put, finish }, c, v) {
    const tall = [26, 34, 22, 74, 46][v];
    cyl(0, 2, 0, 3.1, 4, gold, 6);
    if (v === 1 || v === 0) {
      rod([0, 3, 0], [0, tall, 0], 0.9, black, 10);
      cyl(0, tall + 5, 0, v ? 1.7 : 2.2, v ? 15 : 12, c, 14);
      if (v) cyl(0, tall - 4, 0, 1.5, 7, gold, 14);
    } else {
      rod([0, 3, 0], [0, tall, 0], v === 3 ? 3.4 : 1.9, v === 3 ? sleeve : black, 16);
      if (v === 4) {
        put(new T.CylinderGeometry(6, 11.5, 15, 36), c, 0, tall + 6, 0);
        cyl(0, tall - 2, 0, 11.5, 1.6, black, 36);
      } else {
        cyl(0, tall + 6, 0, 8.2, 13, c, 36);
        cyl(0, tall + 13, 0, 7.4, 1.6, c, 36);
        cyl(0, tall + 13.9, 0, 4.2, 0.3, white, 24);
      }
    }
    box(0, 0, 0, 6, 1, 6, steel, 0, 0.3);
    return finish("antenna");
  },
  ground(p, { box, cyl, rod, put, finish }, c, v) {
    if (v === 5) {
      // Tripod with patch panels and a screen.
      box(0, 74, 0, 74, 46, 18, c, 0, 4);
      box(0, 74, 9.6, 62, 36, 1, 0x1f6d86, 0, 1);
      for (const s of sides) {
        box(s * 56, 78, 2, 30, 30, 7, white, 0, 2.5);
        rod([s * 30, 97, 0], [s * 30, 122, 0], 1.6, black);
        cyl(s * 30, 128, 0, 6, 11, 0xff6a2c, 28);
      }
      rod([0, 50, 0], [0, 28, 0], 4, steel, 16);
      for (let i = 0; i < 3; i++) rod([0, 30, 0], [40 * Math.sin(i * tau / 3), -38, 40 * Math.cos(i * tau / 3)], 2.6, grey, 12);
      return finish("ground");
    }
    const boxy = v === 1, w = boxy ? 92 : 84, h = boxy ? 62 : 44, d = boxy ? 58 : 34;
    box(0, 0, 0, w, h, d, c, 0, boxy ? 7 : 12);
    box(0, 0, -d / 2 - 4, w * 0.9, h * 0.86, 10, black, 0, 5);
    box(0, -h * 0.05, d / 2 + 0.8, w * 0.72, h * 0.5, 2.2, 0x14181d, 0, 1);
    for (const s of sides) {
      box(s * (w / 2 + 6), 0, -d * 0.4, 16, h * 0.42, 5, 0x30343a, 0, 1.8);
      cyl(s * w * 0.28, -h / 2, 3, 4.4, 4, steel, 20);
    }
    // A plug-in receiver module sits proud of the face.
    if (v === 2) {
      box(w * 0.3, h * 0.2, d / 2 + 5, 24, 21, 9, 0x1c222a, 0, 2);
      for (let i = -1; i < 2; i++) box(w * 0.3, h * 0.2 + i * 5, d / 2 + 9.8, 15, 1.6, 0.8, 0x2d6fd0, 0, 0.3);
    }
    if (boxy) rod([w * 0.32, h / 2, 0], [w * 0.32, h / 2 + 34, 0], 1.8, black);
    else {
      box(w * 0.3, h * 0.2, d / 2 + 2, 19, 15, 4, v === 2 ? 0x2d6fd0 : grey, 0, 1.5);
      for (const s of sides) {
        const x = s * w * 0.34;
        cyl(x, h / 2 + 2, 0, 3, 5, gold, 6);
        if (s < 0 && v === 3) box(x, h / 2 + 18, 5, 32, 32, 7, white, 0, 3);
        else if (s < 0 && v === 4) {
          put(new T.CylinderGeometry(11, 11, 40, 30, 1), 0xd5dade, x, h / 2 + 12, 24, 0, Math.PI / 2);
          cyl(x, h / 2 + 12, 3, 15, 1.6, steel, 32, true);
        } else {
          rod([x, h / 2 + 3, 0], [x, h / 2 + 18, 0], 1.7, black);
          cyl(x, h / 2 + 25, 0, 6.6, 12, v === 2 ? 0xff6a2c : 0x23272c, 30);
        }
      }
    }
    return finish("ground");
  },
  flow(p, { box, cyl, screw, finish }, c, v) {
    const w = [17, 24, 26, 34][v - 1], d = [14, 20, 18, 24][v - 1];
    box(0, 0, 0, w, 1.5, d, c, 0, 0.5);
    if (p.flow) {
      box(-w * 0.2, 2.4, 0, 8, 4, 8, black, 0, 0.8);
      cyl(-w * 0.2, 5.6, 0, 3, 3, grey, 24);
      cyl(-w * 0.2, 7.2, 0, 2, 0.3, 0x2b4f8a, 24);
      box(w * 0.27, 1.9, 0, 4.6, 2.2, 6, grey, 0, 0.5);
    } else {
      box(0, 4.5, 0, w * 0.88, 8, d * 0.72, grey, 0, 1.6);
      for (const s of sides) {
        cyl(s * w * 0.21, 9, 0, w * 0.15, 2, black, 28);
        cyl(s * w * 0.21, 10.1, 0, w * 0.12, 0.3, s > 0 ? 0x5a1f2e : 0x2b3c6a, 28);
      }
    }
    for (const s of sides) screw(s * (w / 2 - 1.5), 1, d / 2 - 1.6, 0.9);
    box(0, 1.6, -d / 2 + 1.5, 7, 2.6, 3, white, 0, 0.4);
    return finish("flow");
  },
  guard(p, tools) {
    const radius = 24;
    return protection(p, tools, [{ x: 0, z: 0, i: 0 }], { top: 2.5, deck: 20, length: 70, width: 30, radius, sample: true });
  },
};
export function addOn(p, tools) {
  return shapes[p.k](p, tools, factory(p), Number(p.id.split("-").at(-1)));
}
// Bumpers, feet and guards sit at the motor mounts of any frame.
export function protection(p, { box, cyl, rod, ring, put, finish }, hubs, { top, deck, length, width, radius, sample }) {
  const c = factory(p), v = Number(p.id.at(-1));
  for (const { x, z } of hubs) {
    const out = sample ? 0 : Math.atan2(x, z);
    if (v === 1) {
      const r = Math.max(8, radius * 0.24);
      put(new T.CylinderGeometry(r * 1.2, r * 1.1, top * 2.6, 32, 1, true, -1.9, 3.8), c, x, -top * 0.3, z, out);
      cyl(x, -top * 1.5, z, r * 1.12, top * 0.7, c, 32);
    } else if (v === 2) {
      const r = Math.max(4, radius * 0.1), drop = radius * 0.36;
      cyl(x, -top - drop * 0.5, z, r * 0.62, drop, c, 18);
      cyl(x, -top - drop, z, r, r * 0.8, c, 24);
      ring(x, -top, z, r * 0.9, r * 0.25, c);
    } else if (v === 3 || v === 4) {
      const R = radius * 1.07, tube = v === 3 ? 1.9 : 1.1, up = top + (v === 3 ? 15 : 8);
      const n = 14, at = (a) => [x + R * Math.sin(out + a), up, z + R * Math.cos(out + a)];
      for (let i = 0; i < n; i++) {
        const a = -1.75 + (3.5 * i) / n, b = -1.75 + (3.5 * (i + 1)) / n;
        rod(at(a), at(b), tube, c, 10);
      }
      for (const a of [-1.3, 0, 1.3]) {
        const [px, , pz] = at(a);
        rod([x, -top, z], [x + (px - x) * 0.55, -top, z + (pz - z) * 0.55], tube * 0.9, c, 8);
        rod([x + (px - x) * 0.55, -top, z + (pz - z) * 0.55], at(a), tube * 0.9, c, 8);
      }
    }
  }
  if (v === 5) {
    const dome = new T.SphereGeometry(1, 36, 18, 0, tau, 0, Math.PI * 0.5);
    dome.scale(width * (sample ? 0.62 : 0.94), deck * (sample ? 1.1 : 1.75), length * (sample ? 0.5 : 0.64));
    put(dome, c, 0, top, 0);
    for (let i = -1; i <= 1; i++) box(i * 5, top + deck * (sample ? 1.1 : 1.74) - 1, -length * 0.06, 1.6, 1.6, length * 0.24, black, 0, 0.6);
  }
  const obj = finish("guard");
  return obj;
}
