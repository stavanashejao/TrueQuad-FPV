// Original workshop meshes. Dimensions in mm, positive Y up, nose toward +Z.
// Mount positions and package shapes are illustrative. Only the main wheelbase,
// arm ratios and rotor swept diameters are tied to the flight model.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hardware, catalog } from "./parts.js";
import { frames } from "../airframe.js";

const tau = 2 * Math.PI;
const dark = 0x101823,
  carbon = 0x323d4b,
  edge = 0x54677b,
  black = 0x050913,
  alloy = 0x9db0c0,
  chrome = 0xdbe6ed,
  copper = 0xd87131,
  gold = 0xffbb42,
  ceramic = 0xf4e6cc,
  red = 0xe22c38,
  blue = 0x188bcf,
  mint = 0x16d8bb,
  orange = 0xff5615;
const trims = [orange, 0x2fcfed, 0xb2ef21, 0xc291fe, 0xfe4063, 0xffbd23];
const sides = [-1, 1];
const index = (p) => Number(p.id.split("-").at(-1)) || 0;
// The additional families have distinct anodized trim and propeller finishes.
function accentFor(p) {
  const part = p.series ? Number(p.series.slice(6)) : Number(p.id.match(/extra(\d+)/)?.[1] ?? index(p));
  const offset = { motor:3, prop:7, pack:1, gps:5, fc:4, esc:2 }[p.k] ?? 0;
  return new T.Color().setHSL(((part * .618034 + offset * .113 + index(p) * .17) % 1), .77, .49).getHex();
}
const chipColors = [0x153637, 0x152442, 0x351a35];
const up = new T.Vector3(0, 1, 0);
function shopMaterial(color) {
  const shiny = [alloy, chrome, copper, gold, edge].includes(color);
  return new T.MeshStandardMaterial({
    color,
    metalness: shiny ? 0.58 : 0.15,
    roughness: shiny ? 0.27 : 0.53,
    side: T.DoubleSide,
  });
}
// Batch all the screws, traces and other details into one draw per finish.
function kit() {
  const bins = new Map();
  function put(g, c, x, y, z, ry = 0, rx = 0, rz = 0) {
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    g.deleteAttribute("uv");
    if (!bins.has(c)) bins.set(c, []);
    bins.get(c).push(g);
  }
  function box(x, y, z, w, h, d, c, ry = 0, r = 0, rx = 0) {
    put(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
      ry,
      rx,
    );
  }
  function cyl(x, y, z, r, h, c, n = 24, front = false) {
    put(
      new T.CylinderGeometry(r, r, h, n),
      c,
      x,
      y,
      z,
      0,
      front ? Math.PI / 2 : 0,
    );
  }
  function ring(x, y, z, r, t, c, arc = tau) {
    put(new T.TorusGeometry(r, t, 6, 48, arc), c, x, y, z, 0, Math.PI / 2);
  }
  function rod(a, b, r, c, n = 8) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const v = end.clone().sub(start),
      m = start.lerp(end, 0.5);
    const g = new T.CylinderGeometry(r, r, v.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v.normalize()));
    put(g, c, m.x, m.y, m.z);
  }
  function cable(points, r, c) {
    put(
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        14,
        r,
        6,
        false,
      ),
      c,
      0,
      0,
      0,
    );
  }
  function screw(x, y, z, r = 1.5) {
    cyl(x, y, z, r, 0.65, alloy, 12);
    cyl(x, y + 0.36, z, r * 0.54, 0.2, black, 6);
  }
  function finish(name) {
    const result = new T.Group();
    result.name = name;
    for (const [c, list] of bins) {
      const batch = list.map((g) => (g.index ? g.toNonIndexed() : g));
      result.add(new T.Mesh(mergeGeometries(batch), shopMaterial(c)));
      for (const g of new Set([...list, ...batch])) g.dispose();
    }
    return result;
  }
  return { put, box, cyl, ring, rod, cable, screw, finish };
}
function chassis(hw, wear) {
  const { box, cyl, ring, rod, screw, put, finish } = kit();
  const { base, p, frame } = hw,
    model = {...frames[base],diam:p.frame.diam},
    v = p.frame.design;
  const L = frame.span / Math.sqrt(8),
    tiny = base === 3,
    light = base === 4,
    small = tiny || light,
    large = base === 6,
    long = large || base === 2,
    duct = model.duct;
  const trim = p.frame.series ? accentFor(p.frame) : v
    ? trims[(base + v) % trims.length]
    : [orange, orange, mint, 0xe0efff, blue, red, gold][base];
  const width = [42, 36, 47, 24, 27, 35, 56][base];
  const length = [116, 94, 151, 38, 51, 78, 192][base] * (v === 2 ? 0.91 : 1);
  const thick = [5, 3, 6, 1.7, 2.4, 5, 8][base],
    deck = [25, 20, 29, 13, 15, 22, 37][base];
  const arm = [16, 11, 18, 3.8, 6.6, 12, 24][base],
    pad = [12, 11, 14, 5.4, 8.4, 12, 18][base];
  const hubs = [];
  const cut = wear.frame?.[0];
  for (const sx of sides)
    for (const sz of sides) {
      const x = L * sx * (frame.aspect + sz * frame.sweep),
        z = L * sz * Math.sqrt(2 - frame.aspect ** 2);
      const i = sz > 0 ? (sx > 0 ? 0 : 1) : sx > 0 ? 3 : 2;
      hubs.push({ x, z, i });
      const a = Math.atan2(x, z),
        d = Math.hypot(x, z);
      const strut = (from, to, off, w, c, h = thick, y = 0) => {
        const f = (from + to) / 2;
        box(
          x * f + off * Math.cos(a),
          y,
          z * f - off * Math.sin(a),
          w,
          h,
          d * (to - from),
          c,
          a,
          Math.min(h * 0.25, 1.3),
        );
      };
      if (v === 2 && large) {
        rod([x * 0.1, 0, z * 0.1], [x, 0, z], arm * 0.36, carbon, 16);
        for (const f of [0.24, 0.79, 0.91])
          strut(f, f + 0.055, 0, arm * 0.91, trim, thick * 2);
      } else if (v === 1 && !duct) {
        for (const side of sides)
          strut(0.08, 1, side * arm * 0.29, arm * 0.38, carbon);
        const n = long ? 5 : 2;
        for (let j = 0; j < n; j++) {
          const f = 0.19 + (j * 0.68) / n,
            g = f + 0.68 / n,
            t = arm * 0.29 * (j % 2 ? 1 : -1);
          rod(
            [x * f + t * Math.cos(a), 0, z * f - t * Math.sin(a)],
            [x * g - t * Math.cos(a), 0, z * g + t * Math.sin(a)],
            thick * 0.4,
            edge,
            5,
          );
        }
      } else {
        strut(0.09, 1, 0, arm, carbon);
        strut(0.33, 0.82, 0, arm * 0.48, black, 0.4, thick * 0.5);
        strut(0.7, 0.81, 0, arm * 0.7, trim, 0.6, thick * 0.5 + 0.2);
      }
      if (cut && i === 0)
        for (const f of [0.38, 0.45, 0.52])
          strut(f, f + 0.03, 0, arm * 1.14, red, thick * 1.27);
      cyl(x, 0, z, pad, thick, carbon, 12);
      cyl(x, thick / 2, z, pad * 0.35, 0.3, black, 18);
      for (const u of sides)
        for (const s of sides) {
          const xx = x + u * pad * 0.47,
            zz = z + s * pad * 0.47;
          cyl(xx, thick / 2 + 0.15, zz, pad * 0.16, 0.4, edge, 12);
          cyl(xx, thick / 2 + 0.4, zz, pad * 0.11, 0.28, black, 12);
        }
      if (duct) {
        const radius = model.diam * 12.7 + (tiny ? 2 : 3.7),
          h = tiny ? 9 : v === 2 ? 20 : 16;
        const arc = wear.guards?.[i] ? 4.6 : tau;
        if (v !== 1) {
          put(
            new T.CylinderGeometry(
              radius,
              radius - 0.7,
              h,
              56,
              1,
              true,
              0,
              arc,
            ),
            tiny ? 0xb8cddc : dark,
            x,
            h * 0.41,
            z,
          );
          if (v === 2) ring(x, h * 0.55, z, radius, 4.2, carbon, arc);
        }
        for (const y of [0, h * 0.9])
          ring(x, y, z, radius, tiny ? 0.92 : 1.76, y ? trim : carbon, arc);
        for (let j = 0; j < 8; j++) {
          const t = (j * tau) / 8,
            dx = radius * Math.cos(t),
            dz = radius * Math.sin(t);
          if (j % 2 === 0)
            rod([x, 0, z], [x + dx, 0, z + dz], tiny ? 0.75 : 1.36, carbon);
          if (v === 1 || j % 2 === 0)
            box(x + dx, h * 0.45, z + dz, 2, h, 4, carbon, -t);
        }
      } else {
        cyl(x, -thick * 0.45, z, pad * 1.04, thick * 0.52, trim, 12);
        if ((v === 2 || base === 5) && sz === 1)
          rod(
            [x, -0.5, z],
            [sx * L * (frame.aspect - frame.sweep), -0.5, -z],
            thick * 0.62,
            carbon,
          );
        if (long) box(x, -thick * 0.96, z, pad * 0.85, thick, pad, black, a, 1);
      }
    }
  // Deck, braces and camera uprights are part of the frame kit.
  const web = width * (small ? 0.84 : 0.78);
  box(0, thick * 0.55, 0, width, thick * 0.62, length, carbon, 0, 2);
  for (const s of sides) {
    const px = s * web * 0.5;
    for (const f of small ? [-0.32, 0.32] : [-0.42, -0.22, 0.34, 0.43]) {
      const z = length * f;
      cyl(px, deck * 0.5, z, small ? 1.3 : 2.4, deck, trim, 10);
      screw(px, deck + 1.3, z, small ? 1 : 1.7);
    }
    if (!tiny) {
      box(px, deck, 0, width * 0.23, 2.2, length * 0.98, carbon, 0, 1);
      box(px, deck + 1.15, -length * 0.12, 1, 0.18, length * 0.42, edge);
      box(
        px,
        deck * 0.56,
        length * 0.42,
        small ? 1.8 : 3,
        deck * 0.8,
        length * 0.15,
        trim,
        0,
        1.2,
      );
    }
    if (long)
      rod([px, 0, -length * 0.42], [px, deck, -length * 0.22], 2.1, edge);
  }
  if (!tiny) {
    for (const f of [-0.43, -0.23, 0, 0.23, 0.44])
      box(0, deck, length * f, web, 2.2, Math.max(3, length * 0.072), carbon);
    if (!light && v !== 1 && !(long && v === 2))
      box(0, deck - 0.2, 0, width * 0.43, 2, length * 0.7, carbon);
    for (const f of [-1, 1])
      box(0, deck + 1.3, f * length * 0.12, web, 0.65, length * 0.035, trim);
  }
  if (base === 5) {
    // Tall racing cage and nose arch.
    for (const s of sides)
      rod(
        [s * width * 0.38, deck, length * 0.39],
        [0, deck + 9, length * 0.19],
        2,
        trim,
      );
  }
  if (light && v === 1) {
    for (const s of sides)
      rod(
        [s * web * 0.5, deck, length * 0.39],
        [s * web * 0.32, deck + 5, 0],
        1.35,
        trim,
      );
  }
  // Long-range platforms have a separate rear navigation shelf and
  // protected nose. The large cruisers also carry outboard landing rails.
  if (long) {
    const rear = -length * 0.49,
      w = large ? 34 : 27;
    box(0, deck, rear, w, 3, w, carbon, 0, 3);
    box(0, deck + 1.6, rear, w * 0.75, 0.5, w * 0.74, black, 0, 1.5);
    for (const s of sides) {
      screw(s * w * 0.39, deck + 1.8, rear, 1.7);
      const x = width * 0.48 * s;
      rod(
        [x, 0, length * 0.23],
        [x, deck, length * 0.39],
        large ? 3.2 : 2,
        edge,
      );
      rod(
        [x, 0, length * 0.43],
        [x, deck, length * 0.39],
        large ? 3.2 : 2,
        trim,
      );
      if (v === 2) {
        rod([x, deck, length * 0.32], [x * 1.35, deck * 0.55, 0], 2.6, carbon);
        rod([x * 1.35, deck * 0.55, 0], [x, deck, -length * 0.4], 2.6, carbon);
      }
    }
    if (large) {
      for (const s of sides)
        for (const t of sides) {
          const x = width * 0.32 * s,
            z = length * 0.3 * t;
          box(x, deck + 2, z, 7, 3, 25, black, 0, 1.5);
          for (const offset of [-8, 8]) screw(x, deck + 3.8, z + offset, 2.1);
        }
    }
  }
  if (long && v === 1)
    for (const s of sides) {
      const x = s * width * 0.57;
      rod([x, 0, -length * 0.45], [x, 0, length * 0.45], 2.8, edge);
      for (const z of sides)
        rod([x, 0, z * length * 0.43], [0, 0, z * length * 0.25], 2.6, carbon);
    }
  if (large && v !== 2)
    for (const s of sides) {
      const x = width * s * 0.6;
      for (const z of sides)
        rod(
          [s * web * 0.46, 0, z * length * 0.21],
          [x, -22, z * length * 0.32],
          2.6,
          carbon,
        );
      rod([x, -22, -length * 0.45], [x, -22, length * 0.45], 3.3, edge);
      rod([x, -22, length * 0.445], [x, -17, length * 0.51], 3.3, trim);
    }
  if (long && v !== 1)
    for (const s of sides)
      box(s * web * 0.32, -4, -length * 0.18, 4, 4, length * 0.62, black);
  return { mesh: finish("frame"), hubs, length, width, deck, thick, arm };
}

function electronics(p) {
  const { box, cyl, screw, ring, rod, cable, finish } = kit();
  const v = index(p),
    isFC = p.k === "fc",
    esc = p.k === "esc",
    rx = p.k === "rx",
    vtx = p.k === "vtx";
  const sz = rx ? 12 : vtx ? (p.g > 10 ? 30 : 22) : 36;
  const d = rx ? 20 : vtx ? sz * 1.16 : sz;
  const color = p.id.includes("extra") ? new T.Color(accentFor(p)).multiplyScalar(.22).getHex() : chipColors[v % 3];
  box(0, 0, 0, sz, 1.7, d, color, 0, 0.75);
  if (!rx)
    for (const x of sides)
      for (const z of sides) {
        cyl(x * (sz / 2 - 3), 1, z * (d / 2 - 3), 2.7, 4, trims[v % 6], 16);
        cyl(x * (sz / 2 - 3), 3.1, z * (d / 2 - 3), 1.5, 0.5, black, 12);
      }
  for (const x of sides) {
    const n = esc ? 6 : rx ? 4 : 9;
    for (let j = 0; j < n; j++) {
      const z = ((j - (n - 1) * 0.5) * (d - 10)) / n;
      box(x * (sz * 0.5 - 1.3), 1, z, 2, 0.42, ((d - 12) / n) * 0.78, gold);
      if (isFC) box(x * (sz * 0.5 - 4), 1, z, 3, 0.26, 0.26, copper);
    }
  }
  if (isFC || esc) {
    const count = esc
      ? Math.ceil(p.current / 12)
      : [5, 4, 6, 2, 3, 5, 7][p.base];
    for (let i = 0; i < count; i++) {
      box(
        (i - (count - 1) / 2) * 2.6,
        1.27,
        esc ? 15.1 : -11.7,
        1.55,
        0.75,
        1.6,
        trims[p.base % 6],
      );
    }
  }
  if (isFC && p.base === 6) {
    // Secondary peripheral header on the cruiser board.
    box(0, 2, 12, 12, 3, 4, black);
    for (let i = -2; i <= 2; i++) cyl(i * 2.25, 4, 12, 0.52, 3, gold, 8);
  }
  if (esc) {
    for (const x of sides)
      for (const z of sides) {
        for (let i = 0; i < 3; i++) {
          const X = x * (4.4 + i * 3.8),
            Z = z * 9;
          box(X, 2, Z, 3.3, 1.9, 7, black, 0, 0.45);
          for (const j of sides) box(X, 1.3, Z + j * 3.8, 2.8, 0.5, 1, alloy);
        }
        box(x * 9, 1.5, z * 2, 4, 1.3, 1.9, ceramic);
      }
    if (v === 2)
      for (let j = -2; j <= 2; j++) box(0, 3.6, 4.1 * j, 26, 0.9, 1.6, edge);
    for (const x of sides) box(x * 5, 1, -16, 6, 0.5, 3, gold);
  } else if (isFC) {
    box(0, 2, 0, 11, 2, 11, dark, Math.PI / 4, 0.4);
    for (let j = -4; j <= 4; j++)
      for (const x of sides) {
        box(x * 6, 1.4, j, 1.5, 0.55, 0.45, chrome);
        box(j, 1.4, x * 6, 0.45, 0.55, 1.5, chrome);
      }
    box(0, 3.2, 0, 9, 1, 9, black, Math.PI / 4);
    for (const x of sides) {
      box(x * 9, 2.4, -9, 5.2, 2.6, 5.2, black, 0, 0.4);
      for (let j = 0; j < 4; j++)
        box(x * 10, 1.65, 4 + j * 2.6, 3.6, 1.3, 1.2, j === 0 ? mint : ceramic);
      box(x * 10, 2, -0.5, 4, 2, 3, v === 2 ? alloy : dark);
    }
    box(0, 2.6, 17, 10, 3.7, 6, chrome, 0, 1);
    box(0, 2.6, 20, 8.5, 2.6, 1, black, 0, 0.35);
    box(0, 2.5, -15, 17, 3.1, 5, ceramic);
    for (let i = -4; i <= 4; i++) box(i * 1.6, 3, -17.6, 0.66, 0.8, 0.7, gold);
    cyl(-10, 3.7, -9, 1.6, 1, red);
  } else if (vtx) {
    const digital = p.type !== "Analog",
      caseColor = [
        carbon,
        0xa53028,
        edge,
        dark,
        0x18445f,
        0x852b27,
        carbon,
        0x216f73,
      ][v];
    box(0, 3, 0, sz * 0.78, 4, d * 0.67, digital ? caseColor : alloy, 0, 1);
    for (let j = -3; j <= 3; j++)
      box(
        j * sz * 0.09,
        5.4,
        0,
        sz * 0.046,
        1.45,
        d * 0.54,
        digital ? edge : carbon,
      );
    box(0, 2, d * 0.46, sz * 0.47, 2.6, 4, ceramic);
    for (const x of v === 3 || v === 4 ? [-1, 1] : [0]) {
      cyl(x * 7, 2.5, -d * 0.43, 2, 3, gold);
      const a = [x * 7, 3, -d * 0.43],
        b = [x * 15, 12, -d * 0.93];
      rod(a, b, 0.86, black);
      cyl(b[0], b[1], b[2], 3.8, 8, caseColor);
      cyl(b[0], b[1] + 3.5, b[2], 4, 1, trims[v % 6]);
    }
  } else if (rx) {
    box(0, 2.1, 1, 6, 2.4, 7, black);
    for (const s of v === 1 ? [-1, 1] : [0]) {
      cyl(s * 3, 2.1, -7, 1.8, 2, gold);
      rod([s * 3, 2, -7], [s * 16, 4, -24], 0.65, carbon);
      rod([s * 16 - 10, 4, -24], [s * 16 + 10, 4, -24], 1, dark);
      rod([s * 16 + 7, 4, -24], [s * 16 + 10, 4, -24], 1.08, trims[v]);
    }
    for (let i = -1; i <= 1; i++)
      box(i * 2, 1.6, 6, 1.2, 1.4, 2, i ? ceramic : mint);
  }
  return finish(p.k);
}
function motor(p) {
  const { cyl, ring, rod, put, finish } = kit(),
    v = index(p),
    c = p.series ? accentFor(p) : (p.cells === 1 ? [mint, gold, 0xce68fa] : [orange, blue, 0xeb3656])[v];
  const r = Number(p.name.slice(0, 2)) * 0.5 + 1.9;
  const h = parseFloat(p.name.slice(2)) * 0.72 + 2;
  cyl(0, 1, 0, r, 2, dark);
  cyl(0, h * 0.48 + 1, 0, r * 0.55, h * .89, carbon);
  for (let j = 0; j < 12; j++) {
    const t = (j * tau) / 12;
    cyl(
      Math.cos(t) * r * 0.74,
      h * 0.5 + 1,
      Math.sin(t) * r * 0.74,
      r * 0.17,
      h * 0.76,
      copper,
      9,
    );
  }
  // Open bell with isolated spoke and winding surfaces. The old closed
  // cylinder placed two coplanar discs across the winding detail.
  const spokeCount = p.series ? 4 + (Number(p.series.slice(6)) + 2*v) % 5 : 5 + v;
  const skirt = h * (v === 1 ? .32 : .42);
  put(new T.CylinderGeometry(r*.96, r*1.01, skirt, 32, 1, true),
    c, 0, 1 + h - skirt * .5, 0);
  ring(0, h*.58 + 1, 0, r*.97, r*.038, c);
  cyl(0, h*.5 + 1, 0, r*.58, h*.86, edge);
  ring(0, h * 0.61 + 1, 0, r, 0.42, dark);
  ring(0, h + 1, 0, r * 0.96, r * 0.08, edge);
  for (let j = 0; j < spokeCount; j++) {
    const a = (j * tau) / spokeCount;
    const b = a + (v === 1 ? -.49 : .27);
    rod(
      [Math.sin(a) * r * 0.96, h + 1, Math.cos(a) * r * 0.96],
      [Math.sin(b) * r * .24, h + 2, Math.cos(b) * r * .24],
      r * (v === 1 ? .085 : .106),
      v === 2 ? dark : c,
      6,
    );
  }
  cyl(0, h + 1, 0, r * 0.34, 3.5, v === 1 ? dark : c);
  ring(0, h + 2.8, 0, r * 0.27, 0.32, trims[p.base % 6]);
  cyl(0, h + 3.1, 0, r * 0.14, 6, alloy);
  return finish("motor");
}
function prop(p, accent, loss = 0) {
  const { put, cyl, finish } = kit(),
    r = p.diam * 12.7,
    v = index(p);
  const c = loss
    ? 0xbf6533
    : (accent ?? (p.series ? accentFor(p) : [0xff5530, 0x27d5bb, 0xca48f0, 0x219aff][v]));
  // A swept, twisted foil with closed rounded leading & trailing edges.
  for (let j = 0; j < p.blades; j++) {
    const length = r * (1 - Math.min(1, Math.max(0, loss * p.blades - j)));
    if (length < 0.16 * r) continue;
    const verts = [],
      faces = [];
    for (let i = 0; i <= 16; i++) {
      const u = i / 16,
        t = 0.07 + 0.925 * u;
      const chord =
        (0.092 + 0.142 * Math.sin(u * Math.PI * 0.88)) *
        (1 - 0.68 * u ** 7) *
        (v === 2 ? 1.15 : 1);
      const twist = (0.66 - 0.48 * u) * p.pitch * 0.01;
      for (let k = 0; k < 10; k++) {
        const a = (k * tau) / 10;
        const x = r * chord * 0.5 * Math.cos(a);
        verts.push(
          x * Math.cos(twist) +
            r * ((p.base === 5 ? 0.205 : 0.13) * u * u - 0.043),
          r * 0.019 * Math.sin(a) + x * Math.sin(twist),
          t * length,
        );
        if (i) {
          const m = i * 10 + k,
            n = i * 10 + ((k + 1) % 10);
          faces.push(m - 10, n - 10, n, n, m, m - 10);
        }
      }
    }
    for (let n = 1; n < 9; n++) faces.push(160, 160 + n, 161 + n);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    put(g, c, 0, 0, 0, (j * tau) / p.blades);
  }
  cyl(0, 0, 0, Math.min(7, r * 0.15), 3.2, c);
  cyl(0, 2.7, 0, Math.min(4, r * 0.09), 2.4, alloy, 6);
  cyl(0, 4, 0, Math.min(2, r * 0.04), 0.6, black, 10);
  return finish("prop");
}
function pack(p) {
  const { box, cable, cyl, finish } = kit(),
    v = index(p),
    n = p.cells,
    ion = p.chemistry === "Li-ion";
  const scale = (p.capacity / 1300) ** 0.34;
  const w = (n === 1 ? 16 : n === 2 ? 24 : 36) * scale,
    l = (n === 1 ? 74 : 77) * scale;
  const h = (n === 1 ? 10 : n * 6.3) * scale,
    c = p.series ? accentFor(p) : [0xff5625, 0x26cceb, 0xf9db35, 0x20bf93][v];
  if (ion) {
    const cols = Math.ceil(n / 2),
      r = w / (2 * cols);
    for (let i = 0; i < n; i++) {
      const x = ((i % cols) - (cols - 1) * 0.5) * r * 2,
        y = n === 1 ? 0 : i < cols ? r : -r;
      cyl(x, y, 0, r, l, mint, 24, true);
      cyl(x, y, l * 0.5, r * 0.81, 1, alloy, 22, true);
    }
  } else {
    box(0, 0, 0, w, h, l, dark, 0, 2);
    for (let i = 0; i < n; i++)
      box(
        0,
        ((i - (n - 1) / 2) * h) / n,
        0,
        w + 0.3,
        (h / n) * 0.88,
        l + 0.5,
        v === 1 ? edge : carbon,
        0,
        0.8,
      );
  }
  const top = ion ? w / (n === 1 ? 2 : Math.ceil(n / 2)) : h * 0.5;
  for (const s of sides) {
    box(0, 0, s * l * 0.414, w + 1, top * 2 + 1, l * 0.15, black, 0, 1);
    box(0, 0, s * l * 0.375, w + 1.2, top * 2 + 1.3, l * 0.05, c);
  }
  box(0, top + 0.6, 0, w * 0.97, 0.76, l * 0.72, dark);
  for (let i = 0; i < 3; i++)
    box(w * (i - 1) * 0.21, top + 1.2, 0, w * 0.13, 0.6, l * 0.29, c, -0.36);
  box(0, top + 1.2, l * 0.25, w * 0.8, 0.5, 1.3, ceramic);
  // Cell-count bars and the class stripe are visible on the wrap.
  for (let j = 0; j < n; j++)
    box(
      (j - (n - 1) / 2) * w * 0.13,
      top + 1.3,
      -l * 0.25,
      w * 0.085,
      0.52,
      l * 0.086,
      ceramic,
    );
  box(w * 0.435, top + 1.3, 0, 0.98, 0.56, l * 0.67, trims[p.base % 6]);
  for (const s of sides)
    cable(
      [
        [s * w * 0.12, 0, -l * 0.48],
        [s * w * 0.12, 0, -l * 0.66],
        [w * 0.46 + s * w * 0.105, top * 0.4, -l * 0.74],
      ],
      1.28 * scale,
      s === 1 ? red : black,
    );
  box(
    w * 0.46,
    top * 0.4,
    -l * 0.78,
    w * 0.44,
    6 * scale,
    10 * scale,
    n === 1 ? chrome : gold,
    0,
    1,
  );
  if (n > 1) {
    for (let i = 0; i <= n; i++)
      cable(
        [
          [-w * 0.3 + i * 1.25, 1, -l * 0.45],
          [-w * 0.4 + i * 1.25, top * 0.6, -l * 0.56],
          [-w * 0.45 + i * 1.25, top * 0.8, -l * 0.62],
        ],
        0.55,
        i === 0 ? red : black,
      );
    box(
      -w * 0.45 + n * 0.6,
      top * 0.8,
      -l * 0.65,
      4 + n * 1.5,
      4,
      6,
      ceramic,
      0,
      0.6,
    );
  }
  return finish("pack");
}
function camera(p) {
  const { box, cyl, finish } = kit(),
    v = index(p),
    r = p.fov / 12;
  const body = [orange, black, red, carbon, edge, 0x236d7a, dark, black, red][
    v
  ];
  box(0, 0, 0, 20, 20, 14, body, 0, 3);
  box(0, 0, 7, 18, 18, 3, dark, 0, 1.8);
  for (const s of sides)
    for (const t of sides) cyl(7 * s, 7 * t, 9, 1, 1, alloy, 8, true);
  for (const [k, z, c] of [
    [1, 10, black],
    [1.06, 12, edge],
    [1, 14, black],
    [0.89, 16, body],
    [0.78, 16.8, 0x071631],
    [0.63, 17.4, 0x105aa4],
    [0.48, 18, 0x10182d],
  ])
    cyl(0, 0, z, r * k, 2.1, c, 28, true);
  cyl(-r * 0.21, r * 0.23, 19.2, r * 0.14, 0.24, 0xbbefff, 12, true);
  box(0, 0, -7, 11, 5, 4, ceramic);
  return finish("camera");
}
function radio(p) {
  const { box, rod, cyl, ring, finish } = kit(),
    v = p.style,
    h = [76, 94, 111][v];
  const c = [0x485880, carbon, 0x27313d][v],
    trim = trims[+p.id.split("-")[1]];
  box(0, 0, 0, 144, 31, h, c, 0, 9);
  if (v === 2) {
    for (const s of sides)
      rod([s * 41, -12, -h * 0.41], [s * 41, -12, -h * 0.66], 3, chrome);
    rod([-41, -12, -h * 0.66], [41, -12, -h * 0.66], 3.5, chrome);
  }
  box(0, 16, 0, 124, 5, h * 0.92, edge, 0, 2.4);
  for (const s of sides) {
    const grip = [0.41, 0.14, 0.04][v];
    box(s * 67, -3, v === 0 ? 16 : 10, 32, 36, h, black, s * grip, 12);
    for (let j = 1; j < 5; j++) {
      const z = j * h * 0.062;
      box(
        s * (67 + z * Math.sin(grip)),
        15,
        z + 15,
        21,
        0.9,
        1.8,
        carbon,
        s * grip,
      );
    }
    if (v > 0) {
      cyl(s * (v === 1 ? 47 : 54), 20, h * 0.29, 8, 4, black);
      if (s === 1) cyl(s * (v === 1 ? 47 : 54), 22, h * 0.29, 6, 2, chrome, 14);
      else
        for (const a of [0, Math.PI / 2])
          box(-1 * (v === 1 ? 47 : 54), 22, h * 0.29, 4, 2, 15, alloy, a, 1);
    }
    cyl(s * 41, 19, -8, 22, 7, black);
    ring(s * 41, 23, -8, 19, 2, trim);
    cyl(s * 41, 22, -8, 14, 4, carbon);
    cyl(s * 41, 31, -8, 3, 20, chrome);
    cyl(s * 41, 42, -8, 4.5, 6, trim);
    for (let i = 0; i < 3; i++) {
      cyl(s * (17 + i * 14), 20, -h * 0.39, 4, 5, black);
      rod(
        [s * (17 + i * 14), 21, -h * 0.39],
        [s * (17 + i * 14), 30, -h * 0.39 - 4],
        1.5,
        chrome,
      );
    }
    for (let i = 0; i < 3; i++) box(s * 14, 21, i * 8 - 10, 4, 4, 5, black);
  }
  const w = [36, 53, 70][v];
  box(0, 20, h * 0.28, w, 5, h * 0.32, black, 0, 1.9);
  box(0, 23, h * 0.28, w - 6, 1, h * 0.32 - 6, 0x178aaf);
  for (let i = 0; i < 4; i++)
    box((i - 1.5) * w * 0.18, 23.7, h * 0.28, 3, 1, 5 + i * 3, chrome);
  cyl(0, 20, -16, 5, 4, trim);
  rod([0, 4, -h / 2], [0, 9, -h / 2 - 33], 4, black);
  return finish("radio");
}
function accessory(p) {
  const { box, cyl, ring, screw, finish } = kit(),
    v = index(p);
  if (p.k === "gps") {
    const w = (p.compass ? 23 : 16) + (v>4?3:0);
    box(0, 0, 0, w, 4, w, v > 4 ? accentFor(p) : v <= 2 ? dark : 0x143655, 0, 1.5);
    box(0, 3, 0, w * 0.84, 4, w * 0.84, ceramic, 0, 1.4);
    box(0, 5, 0, w * 0.7, 0.32, w * 0.7, 0xc48e63);
    cyl(1, 5.4, 1, 1.12, 0.61, chrome);
    box(0, 0, w * 0.5, 10, 4, 3, chrome);
    for (let i = 0; i < 5; i++)
      box(i * 1.6 - 3.2, 0, w * 0.5 + 1.7, 0.7, 2, 0.5, gold);
    if (v > 4) {
      for (let j = 0; j < v - 2; j++) box(-w*.35 + j*w*.14, 5.32, -w*.28, w*.075, .2, 1.4, gold);
      if (v % 2 === 0) box(0, -2.8, 0, w+2, 1.2, w+2, alloy, 0, .45);
    }
    if (p.compass) box(0, -3.3, -2, 10, 4, 9, black);
  } else if (p.k === "buzzer") {
    if (v === 2) {
      box(0, 0, 0, 13, 4, 21, blue, 0, 1.5);
      box(0, 2, 6, 11, 4, 9, gold, 0, 1);
      screw(-4, 4, 6);
    }
    cyl(0, 4, -2, 6, 8, black);
    ring(0, 8, -2, 4, 0.7, edge);
    cyl(0, 8, -2, 1.8, 0.45, carbon);
  } else if (p.k === "led") {
    box(0, 0, 0, 9, 2, 54, carbon);
    for (let j = -3; j <= 3; j++) {
      box(0, 1.4, j * 7, 6, 1, 6, ceramic);
      cyl(0, 2, j * 7, 2.48, 1, p.color, 12);
    }
  } else if (p.k === "paint") {
    cyl(0, 0, 0, 12, 4, dark);
    cyl(0, 3, 0, 11.7, 5, p.color);
    ring(0, 5.53, 0, 9.9, 0.5, chrome);
  } else if (p.k === "power") {
    for (let i = 0; i < 6; i++)
      box(
        i * 5 - 12.5,
        0,
        0,
        3,
        4 + i * 4,
        4,
        p.auto
          ? blue
          : p.mw >= [25, 100, 400, 800, 1000, 1600][i]
            ? mint
            : edge,
      );
  }
  return finish(p.k);
}
export function partModel(p) {
  if (p.id.endsWith("-off")) return new T.Group();
  switch (p.k) {
    case "fc":
    case "esc":
    case "vtx":
    case "rx":
      return electronics(p);
    case "pack":
      return pack(p);
    case "camera":
      return camera(p);
    case "radio":
      return radio(p);
    case "motor":
      return motor(p);
    case "prop":
      return prop(p);
    case "frame":
    case "shape":
      return chassis(hardware({ [p.k]: p.id }), {}).mesh;
    default:
      return accessory(p);
  }
}
export function stackModel(i, base = 0, pair) {
  const g = new T.Group();
  const slot = base * 3 + i;
  pair ??= { fc: catalog.fc[slot], esc: catalog.esc[slot] };
  for (const [key, y] of [
    ["fc", 11],
    ["esc", 0],
  ]) {
    const board = electronics(pair[key]);
    board.scale.setScalar((pair?.[key]?.mount ?? 30) / 30);
    board.position.y = y;
    g.add(board);
  }
  const { cyl, screw, finish } = kit();
  const offset = (pair?.fc?.mount ?? 30) / 2;
  for (const x of [-offset, offset])
    for (const z of [-offset, offset]) {
      cyl(x, 6, z, 1.4, 14, alloy);
      screw(x, 15, z, 2);
    }
  const stripe = (catalog.fc.indexOf(pair.fc) % 7) + 1;
  for (let i = 0; i < stripe; i++)
    cyl(-offset * .75 + i*offset*.24, 7, -offset*.85, .78, 3.8, trims[stripe % 6]);
  g.add(finish("mounts"));
  return g;
}
export function assembly(hw, installed, wear = {}) {
  const root = new T.Group(),
    { p, frame, base } = hw;
  root.name = "Assembly";
  if (!installed.has("frame")) return root;
  const { mesh, hubs, width, deck, length, thick, arm } = chassis(hw, wear);
  root.add(mesh);
  const finish = installed.has("paint") ? p.paint.color : null;
  if (finish) {
    for (const part of mesh.children)
      if (
        [...trims, 0xe0efff, red, mint, blue, gold].includes(
          part.material.color.getHex(),
        )
      )
        part.material.color.setHex(finish);
  }
  const top = thick * 0.5,
    small = base === 3 || base === 4;
  const size = base === 3 ? 0.54 : base === 4 ? 0.64 : base === 1 ? 0.78 : 0.96;
  function add(obj, x, y, z, s = 1) {
    obj.position.set(x, y, z);
    obj.scale.setScalar(s);
    root.add(obj);
    return obj;
  }
  const leads = kit(),
    lamps = [];
  if (installed.has("esc")) add(electronics(p.esc), 0, top + 2, 0, size);
  if (installed.has("fc"))
    add(electronics(p.fc), 0, top + 2 + size * 9, 0, size);
  if (installed.has("vtx"))
    add(
      electronics(p.vtx),
      0,
      top + 2,
      -length * 0.315,
      Math.min(size, (length * 0.25) / 32),
    );
  if (installed.has("rx"))
    add(electronics(p.rx), 0, deck * 0.64, -length * 0.31, small ? 0.48 : 1);
  if (installed.has("camera")) {
    const cam = add(
      camera(p.camera),
      0,
      deck * 0.56,
      length * 0.458,
      Math.min(deck / 23, 1.22),
    );
    cam.rotation.x = -0.25;
  }
  if (installed.has("gps") && p.gps.g)
    add(accessory(p.gps), 0, deck + 4, -length * 0.44, small ? 0.48 : 0.87);
  if (installed.has("buzzer") && p.buzzer.g)
    add(
      accessory(p.buzzer),
      width * 0.24,
      top + 2,
      length * 0.258,
      small ? 0.4 : 0.77,
    );
  if (installed.has("pack")) {
    const obj = pack(p.pack),
      bounds = new T.Box3().setFromObject(obj);
    const s = Math.min(1, (length * 0.81) / (bounds.max.z * 2)),
      bottom = small || base === 5;
    const h = bounds.max.y * s;
    const y = bottom ? -top - h - 2 : deck + h + 2;
    add(obj, 0, y, hw.build.shift, s);
    for (const z of [-1, 1]) {
      const w = (bounds.max.x - bounds.min.x) * s;
      leads.box(
        0,
        y + (bottom ? -1 : 1) * h,
        hw.build.shift + z * length * 0.174,
        w + 2,
        1.6,
        Math.min(length * 0.078, 9),
        black,
      );
      for (const side of sides)
        leads.box(
          (side * w) / 2,
          y,
          hw.build.shift + z * length * 0.174,
          2,
          2 * h,
          Math.min(length * 0.078, 9),
          black,
        );
    }
  }
  const parts = installed.has("motor") ? motor(p.motor) : null;
  for (const { x, z, i } of hubs) {
    const a = Math.atan2(x, z),
      d = Math.hypot(x, z);
    if (parts) {
      const obj = add(parts.clone(), x, top, z);
      if (wear.motor?.[i]) obj.rotation.z = 0.26;
      if (installed.has("esc"))
        for (const t of [-1, 0, 1]) {
          const offset = arm * t * 0.18;
          leads.rod(
            [x + offset, top + 1, z],
            [x * 0.12 + offset, top + 2, z * 0.12],
            Math.min(arm * 0.073, 0.78),
            t ? black : red,
          );
        }
    }
    if (installed.has("prop")) {
      const y =
        top + (parts ? parseFloat(p.motor.name.slice(2)) * 0.72 + 7 : 2);
      const obj = add(prop(p.prop, finish, wear.prop?.[i]), x, y, z);
      obj.rotation.y = i * 1.8 + 0.4;
      // Adjacent propellers have opposite handedness on a quad.
      if (i === 0 || i === 2) obj.scale.x *= -1;
    }
    if (installed.has("led") && p.led.color) {
      const strip = add(
        accessory(p.led),
        x * 0.58,
        top + 2,
        z * 0.58,
        Math.min((d * 0.45) / 54, arm / 9),
      );
      strip.rotation.y = a;
      const lamp = strip.children.find(
        (m) => m.material.color.getHex() === p.led.color,
      );
      if (lamp) lamps.push(lamp.material);
    }
  }
  if ((installed.has("motor") && installed.has("esc")) || installed.has("pack"))
    root.add(leads.finish("loom"));
  if (lamps.length)
    root.userData.lights = (mode, t) => {
      lamps.forEach((m, i) => {
        m.emissive.setHex(p.led.color);
        if (mode === 3) m.emissive.setHSL((t * 0.45 + i * 0.2) % 1, 1, 0.5);
        const lit =
          mode === 1
            ? t % 1 < 0.5
            : mode === 2
              ? Math.floor(t * 7) % 4 === i
              : true;
        m.emissiveIntensity = lit ? 1.6 : 0;
        m.color.setHex(lit ? p.led.color : dark);
      });
    };
  // Color damage on affected components without changing the catalog assets.
  for (const obj of root.children) {
    if (
      !["fc", "esc", "camera", "pack", "vtx"].includes(obj.name) ||
      !wear[obj.name]?.[0]
    )
      continue;
    for (const child of obj.children)
      child.material.color.lerp(new T.Color(0x301717), 0.62);
  }
  return root;
}
