// Original workshop meshes. Dimensions in mm, positive Y up, nose toward +Z.
// Mount positions and package shapes are illustrative. Only the main wheelbase,
// arm ratios and rotor swept diameters are tied to the flight model.
import { weather } from "./weathering.js";
import { led as firmwareLED } from "../firmware/lights.js";
import { glass } from "./optics.js";
import { factory, family } from "./finishes.js";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { hardware, stackKits } from "./parts.js";
import { frames } from "../airframe.js";
import { surface, carbonTone, darkTone } from "./surfaces.js";
import { addOn, protection } from "./addon-models.js";

const tau = 2 * Math.PI;
const dark = darkTone,
  carbon = carbonTone,
  edge = 0x7d858c,
  black = 0x08090b,
  alloy = 0xaeb4ba,
  chrome = 0xdfe3e6,
  copper = 0xc8692f,
  film = 0x1b1d20,
  plug = 0xe9b21c,
  gold = 0xffbb42,
  ceramic = 0xf4e6cc,
  red = 0xe22c38,
  blue = 0x188bcf,
  mint = 0x16d8bb,
  orange = 0xff5615;
const trims = [orange, 0x2fcfed, 0xb2ef21, 0xc291fe, 0xfe4063, 0xffbd23];
const sides = [-1, 1];
const index = (p) => Number(p.id.split("-").at(-1)) || 0;

const up = new T.Vector3(0, 1, 0);
const metals = [alloy, chrome, copper, gold, edge];
const boards = ["fc", "esc", "vtx", "rx", "gps"];
function shopMaterial(color, name) {
  const role = metals.includes(color) ? "metal"
    : name === "frame" ? [carbon, dark].includes(color) ? "carbon" : color === black ? "rubber" : "plastic"
    : color === black || color === dark || color === carbon || color === ceramic ? "plastic"
    : name === "prop" ? "blade" : name === "motor" ? "anodised" : name === "pack" ? color === plug ? "plastic" : "wrap"
    : boards.includes(name) ? "board" : "plastic";
  return surface(color, role);
}
// Batch all the screws, traces and other details into one draw per finish.
export function kit() {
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
  // Flat-cut stock with a custom plan outline in the XZ plane.
  function plate(points, y, h, c, slots = []) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
    for (const slot of slots) shape.holes.push(new T.Path(slot.map(([x, z]) => new T.Vector2(x, -z))));
    // Milled plates have a fine chamfer that catches the light.
    const cut = Math.min(0.45, h * 0.14);
    put(
      new T.ExtrudeGeometry(shape, { depth: h - 2 * cut, bevelEnabled: true, bevelSize: cut, bevelThickness: cut, bevelOffset: -cut, bevelSegments: 1 }),
      c,
      0,
      y - h * 0.5 + cut,
      0,
      0,
      -Math.PI / 2,
    );
  }
  function finish(name) {
    const result = new T.Group();
    result.name = name;
    for (const [c, list] of bins) {
      const batch = list.map((g) => (g.index ? g.toNonIndexed() : g));
      result.add(new T.Mesh(mergeGeometries(batch), shopMaterial(c, name)));
      for (const g of new Set([...list, ...batch])) g.dispose();
    }
    return result;
  }
  return { plate, put, box, cyl, ring, rod, cable, screw, finish };
}
function chassis(hw, wear, paint = null, swatch = null) {
  const { box, cyl, ring, rod, screw, put, plate, finish } = kit();
  const { base, p, frame } = hw,
    model = frames[base],
    v = p.frame.design;
  const L = frame.span / Math.sqrt(8),
    tiny = base === 3,
    light = base === 4,
    small = tiny || light,
    large = base === 6,
    long = large || base === 2,
    duct = frame.duct ?? model.duct;
  const trim = swatch ?? factory(p.frame),
    livery = paint ?? trim;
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
      const above = thick * 0.5;
      const tooth = base === 4,
        race = base === 5;
      // Arm-local coordinates: u is the fraction of the distance from
      // the centre to the hub, t is an offset measured in arm widths.
      function point(u, t, y = 0) {
        const shift = arm * t * sx * sz;
        return [x * u + shift * Math.cos(a), y, z * u - shift * Math.sin(a)];
      }
      const flatten = (path) => path.map(([u, t]) => point(u, t)).map(([xx, , zz]) => [xx, zz]);
      const plank = (path, h, c, y = 0, slots = []) =>
        plate(flatten(path), y, h, c, slots.map(flatten));
      if (v === 2 && large) {
        rod(point(0.08, 0), point(1, 0), arm * 0.36, carbon, 18);
        for (const f of [0.22, 0.76, 0.88]) {
          rod(point(f, 0), point(f + 0.072, 0), arm * 0.453, trim, 14);
          strut(f, f + 0.068, 0, arm * 0.96, dark, thick * 2.25);
          screw(...point(f + 0.034, 0, thick * 1.18), 2.5);
        }
        for (const side of sides)
          rod(
            point(0.22, side * 0.32, 6),
            point(0.86, side * 0.32, 6),
            1.36,
            alloy,
          );
      } else if (v === 1 && !duct) {
        // Gapped fork rails, with alternating gussets on heavier classes.
        const spread = tooth ? 0.78 : large ? 0.7 : base === 0 ? 0.83 : 0.53;
        for (const side of sides) {
          const offset = side * spread;
          plank(
            [
              [0.075, 0],
              [0.29, offset * 1.28],
              [0.76, offset * 0.96],
              [1, side * 0.22],
              [0.93, 0],
              [0.74, offset * 0.49],
              [0.32, offset * 0.82],
            ],
            thick,
            side === 1 ? carbon : dark,
          );
          rod(
            point(0.31, offset, above),
            point(0.74, offset * 0.78, above),
            thick * 0.21,
            side === 1 ? trim : alloy,
          );
        }
        if (!tooth) {
          const n = large ? 5 : long ? 2 : 3;
          for (let j = 0; j < n; j++) {
            const f = 0.3 + (0.46 * j) / n,
              g = f + 0.46 / n;
            const t = spread * (j % 2 ? 1 : -1);
            rod(
              point(f, t * (1.14 - 0.52 * f)),
              point(g, -t * (1.14 - 0.52 * g)),
              thick * 0.45,
              large ? trim : edge,
              5,
            );
          }
        }
        plank(
          [
            [0.75, -spread * 0.82],
            [0.89, -0.42],
            [1, 0],
            [0.89, 0.42],
            [0.75, spread * 0.82],
            [0.82, 0],
          ],
          thick * 1.11,
          trim,
        );
      } else if (v === 2 && !duct) {
        // Dogleg arms with a high-contrast inlay and side impact rail.
        plank(
          [
            [0.04, -0.6],
            [0.44, -1.15],
            [0.99, -0.39],
            [1.04, 0.36],
            [0.51, -0.04],
            [0.08, 0.36],
          ],
          thick,
          carbon,
        );
        plank(
          [
            [0.22, -0.53],
            [0.46, -0.85],
            [0.92, -0.14],
            [0.82, 0.07],
            [0.48, -0.4],
          ],
          0.6,
          dark,
          above,
        );
        if (tooth) {
          rod(point(0.51, -0.52), point(0.83, 0.19), 1.2, edge);
          if (sx === 1) rod([x, 0, z], [-x, 0, z], 1.32, trim);
        }
      } else if (race || tooth) {
        plank(
          [
            [0.06, -0.76],
            [0.42, -0.42],
            [0.94, -0.21],
            [1.02, 0.28],
            [0.49, 0.38],
            [0.12, 0.8],
          ],
          thick,
          dark,
        );
        strut(0.2, 0.92, 0, arm * 0.34, trim, 0.56, above);
        if (race) {
          for (let j = 0; j < 3; j++)
            strut(
              0.61 + j * 0.086,
              0.65 + j * 0.086,
              0,
              arm * 0.81,
              black,
              0.58,
              above + 0.24,
            );
          rod(point(0.22, 0.52), point(0.82, 0.57), 1.6, trim);
        }
      } else if (long) {
        // Deep root plates and two-piece hinged tips.
        plank(
          [
            [0.06, -0.82],
            [0.34, -0.95],
            [0.54, -0.39],
            [0.96, -0.47],
            [1.05, 0.39],
            [0.39, 0.59],
            [0.06, 0.93],
          ],
          thick,
          carbon,
        );
        plank(
          [
            [0.15, -0.65],
            [0.37, -0.65],
            [0.64, -0.15],
            [0.21, 0.22],
          ],
          0.9,
          dark,
          above,
        );
        strut(0.48, 0.92, 0, arm * 0.41, black, 1, above);
        const hinge = large ? 0.46 : 0.64;
        cyl(...point(hinge, 0, above), arm * 0.59, thick * 0.49, trim, 8);
        screw(...point(hinge, 0, above * 1.6), arm * 0.27);
        for (const t of sides)
          strut(
            0.71,
            0.914,
            t * arm * 0.37,
            arm * 0.12,
            large ? trim : edge,
            thick * 1.03,
          );
      } else {
        // A waisted arm, wide at the root, with a weight-saving slot.
        plank(
          [[0.05, -0.74], [0.24, -0.6], [0.5, -0.41], [0.82, -0.37], [0.95, -0.5], [1.02, -0.3],
            [1.02, 0.3], [0.95, 0.5], [0.82, 0.37], [0.5, 0.41], [0.24, 0.6], [0.05, 0.74]],
          thick, carbon, 0,
          duct ? [] : [[[0.33, 0], [0.37, 0.15], [0.66, 0.11], [0.7, 0], [0.66, -0.11], [0.37, -0.15]]],
        );
        if (!duct) for (const f of [0.28, 0.76]) strut(f, f + 0.035, 0, arm * 0.92, black, thick * 1.12);
      }
      if (!duct) {
        // Injection-moulded motor guards, different for the race and long arms.
        const guard = new T.CylinderGeometry(
          pad * 1.126,
          pad * 1.105,
          thick * 1.39,
          20,
          1,
          true,
          -1.52,
          3.04,
        );
        put(guard, trim, x, 0, z, a);
        if (long || v === 1)
          for (const side of sides) {
            const offset = side * pad * 0.87;
            strut(0.905, 1, offset, pad * 0.29, trim, thick * 1.35);
          }
        if (v === 0 && base === 0)
          cyl(x, -thick * 1.3, z, pad * 0.73, thick * 1.29, dark, 8);
      }
      const corner = wear.arms?.some(Boolean) ? wear.arms[i] : i===0 ? cut : 0;
      if (corner > 0.04) {
        const cut = corner;
        for (const [n, f] of [0.47, 0.52, 0.552].entries())
          strut(
            f,
            f + 0.024,
            0,
            arm * 1.06,
            n === 1 ? alloy : black,
            thick * (1.08 + cut * 0.25),
          );
        if (cut > 0.16)
          for (const s of sides)
            rod(
              point(0.46, s * 0.42, above),
              point(0.66, s * (0.5 + cut * 0.45), above + cut * thick),
              thick * 0.13,
              s === 1 ? edge : copper,
            );
      }
      cyl(x, 0, z, pad, thick, carbon, 32);
      cyl(x, thick / 2, z, pad * 0.35, 0.3, black, 18);
      for (const u of sides)
        for (const s of sides) {
          const xx = x + u * pad * 0.47,
            zz = z + s * pad * 0.47;
          cyl(xx, thick / 2 + 0.15, zz, pad * 0.16, 0.4, edge, 12);
          cyl(xx, thick / 2 + 0.4, zz, pad * 0.11, 0.28, black, 12);
        }
      if (duct) {
        const radius = (p.frame.diam??model.diam) * 12.7 + (tiny ? 2 : 3.7),
          h = tiny ? 9 : light ? 11 : v === 2 ? 20 : 16;
        const guard = wear.guards?.[i] || 0;
        // A scuffed duct still encloses the prop. Open the mesh only
        // once enough material has been lost to leave a visible gap.
        const gap = Math.max(0, guard - 0.12) / 0.88;
        const arc = tau - 2.53 * gap;
        if (light ? hw.build.cfg.rings === 1 : v !== 1) {
          put(
            new T.CylinderGeometry(
              radius,
              radius - 0.7,
              h,
              56,
              1,
              true,
              gap ? Math.PI * 0.5 - arc : 0,
              arc,
            ),
            tiny ? trim : v === 2 ? trim : dark,
            x,
            h * 0.41,
            z,
          );
          if (!light && v === 2) ring(x, h * 0.55, z, radius, 5.1, dark, arc);
        }
        for (const y of [0, h * 0.9])
          ring(
            x,
            y,
            z,
            radius,
            tiny ? 1.14 : v === 1 ? 2.18 : 1.76,
            y ? (v === 2 ? dark : trim) : livery,
            arc,
          );
        if (gap) {
          for (const t of [0, arc]) {
            const rx = x + Math.cos(t) * radius,
              rz = z + Math.sin(t) * radius;
            for (let n = 0; n < 4; n++) {
              const y = n * h * 0.23;
              rod(
                [rx, y, rz],
                [
                  rx + Math.cos(t + n) * 2,
                  y + h * 0.28,
                  rz + Math.sin(t + n) * 2,
                ],
                tiny ? 0.7 : 1.28,
                n === 1 ? 0x985523 : n % 2 ? 0x603d22 : alloy,
                6,
              );
            }
          }
        }
        for (let j = 0; j < 8; j++) {
          const t = (j * tau) / 8,
            dx = radius * Math.cos(t),
            dz = radius * Math.sin(t);
          if (t > arc) continue;
          if (j % 2 === 0)
            rod([x, 0, z], [x + dx, 0, z + dz], tiny ? 0.75 : 1.36, carbon);
          if (v === 1 && j % 2 === 0 && t + tau / 8 <= arc) {
            const t1 = t + tau / 8;
            rod(
              [x + dx, 0, z + dz],
              [x + radius * Math.cos(t1), h * 0.9, z + radius * Math.sin(t1)],
              tiny ? 0.71 : 1.21,
              trim,
            );
          }
          if (v === 1 || j % 2 === 0)
            box(x + dx, h * 0.45, z + dz, 2, h, 4, carbon, -t);
        }
      } else {
        cyl(x, -thick * 0.45, z, pad * 1.0, thick * 0.4, livery, 28);
        if ((v === 2 || base === 5) && sz === 1)
          rod(
            [x, -0.5, z],
            [sx * L * (frame.aspect - frame.sweep), -0.5, -z],
            thick * 0.62,
            v === 2 || race ? trim : carbon,
          );
        if (long) box(x, -thick * 0.96, z, pad * 0.85, thick, pad, black, a, 1);
      }
    }
  // Deck, braces and camera uprights are part of the frame kit.
  const web = width * (small ? 0.84 : 0.78);
  if (long && v === 2) {
    for (const s of sides)
      box(
        s * width * 0.34,
        thick * 0.55,
        0,
        width * 0.34,
        thick * 0.65,
        length,
        carbon,
        0,
        2,
      );
    for (const t of [-0.34, 0, 0.34])
      box(
        0,
        thick * 0.55,
        length * t,
        width * 0.62,
        thick * 0.62,
        width * 0.47,
        dark,
      );
  } else box(0, thick * 0.55, 0, width, thick * 0.62, length, carbon, 0, 2);
  for (const s of sides) {
    const px = s * web * 0.5;
    for (const f of small ? [-0.32, 0.32] : [-0.42, -0.22, 0.34, 0.43]) {
      const z = length * f;
      cyl(px, deck * 0.5, z, small ? 1.1 : 2, deck, livery, 16);
      for (const e of [0.12, 0.88]) cyl(px, deck * e, z, small ? 1.3 : 2.4, deck * 0.08, livery, 6);
      screw(px, deck + 1.3, z, small ? 1 : 1.7);
    }
    if (!tiny) {
      box(px, deck, 0, width * 0.23, 2.2, length * 0.98, carbon, 0, 1);
      box(px, deck + 1.15, -length * 0.12, 1, 0.18, length * 0.42, edge);
      box(
        px,
        deck * 0.56,
        length * 0.42,
        small ? 1.2 : 1.9,
        deck * 0.86,
        length * 0.15,
        dark,
        0,
        0.5,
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
      box(0, deck + 1.3, f * length * 0.12, web, 0.65, length * 0.035, black);
  }
  if (large && v === 0) {
    for (const s of sides) {
      // Twin outrigger rails with four shoe blocks on the heavy Atlas.
      const x = s * width * 1.36;
      rod([x, -22, -length * 0.44], [x, -22, length * 0.44], 5.2, carbon);
      for (const t of sides) {
        rod(
          [x, -22, length * 0.34 * t],
          [s * width * 0.4, 0, length * 0.28 * t],
          4.5,
          edge,
        );
        box(x, -22, length * 0.36 * t, 13, 13, 24, trim, 0, 3);
      }
    }
  }
  if (tiny && v === 0) {
    for (const s of sides) {
      rod([s * L, 0, L], [s * L, 0, -L], 1.3, trim);
      rod([L, 0, s * L], [-L, 0, s * L], 1.3, trim);
    }
  }
  // Distinct deck outlines, camera cheeks and matching skid geometry.
  if (duct) {
    if (tiny) {
      for (const s of sides) {
        rod([s * 10, 0, -14], [s * 5, deck + 3, 0], 1.4, trim);
        rod([s * 5, deck + 3, 0], [s * 10, 0, 14], 1.4, trim);
        if (v === 1) rod([s * 5, deck + 3, 0], [0, deck + 5, 9], 1.1, chrome);
      }
      rod([-5, deck + 3, 0], [5, deck + 3, 0], 1.6, v ? dark : trim);
    } else if (v === 2) {
      for (const s of sides)
        for (const sign of sides) {
          box(
            s * width * 0.58,
            deck * 0.35,
            sign * length * 0.23,
            6,
            deck * 0.74,
            24,
            trim,
            0,
            2,
          );
          for (let j = -1; j <= 1; j++)
            box(
              s * width * 0.58,
              deck * 0.74,
              sign * length * 0.23 + j * 6,
              5,
              1,
              2,
              black,
            );
        }
    } else if (v === 1) {
      for (const s of sides) {
        rod([s * L * 0.86, 0, -L], [s * L * 0.86, 0, L], 2, trim);
        rod([s * web * 0.54, deck, 30], [s * L * 0.69, 0, 14], 2.1, trim);
      }
    }
  } else if (long && v === 2) {
    // Split longitudinal saddle with the electronics visible between rails.
    for (const s of sides) {
      rod(
        [s * width * 0.58, 0, -length * 0.41],
        [s * width * 0.58, 0, length * 0.4],
        3.3,
        trim,
      );
      for (const end of sides) {
        const x = s * width * 0.57,
          z = end * length * 0.35;
        rod([x, 0, z], [x * 1.65, -deck * 0.81, z * 1.11], 3, edge);
        rod(
          [x * 1.65, -deck * 0.81, z * 1.19],
          [x * 1.65, -deck * 0.81, z * 0.84],
          4.6,
          trim,
        );
      }
    }
  } else if (v === 1 || base === 5) {
    for (const s of sides) {
      const x = s * width * 0.47;
      rod(
        [x, deck, length * 0.42],
        [x * 1.36, deck * 0.48, 0],
        small ? 1.52 : 2.9,
        trim,
      );
      rod(
        [x * 1.36, deck * 0.48, 0],
        [x, deck, -length * 0.43],
        small ? 1.52 : 2.9,
        trim,
      );
      if (long)
        box(
          x * 1.18,
          deck * 0.3,
          0,
          6,
          deck * 0.6,
          length * 0.23,
          edge,
          0,
          1.3,
        );
    }
  } else if (!small) {
    for (const sign of sides) {
      const w = width * 0.5,
        l = length * sign;
      plate(
        [
          [-0.94 * w, 0.27 * l],
          [-1.02 * w, 0.43 * l],
          [-0.48 * w, 0.5 * l],
          [0.48 * w, 0.5 * l],
          [1.02 * w, 0.43 * l],
          [0.94 * w, 0.27 * l],
          [0.51 * w, 0.35 * l],
          [-0.51 * w, 0.35 * l],
        ],
        deck + 1.4,
        1.9,
        carbon,
      );
      for (const s of sides) screw(s * 0.79 * w, deck + 2.35, l * 0.407);
    }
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
  if (large && v === 1)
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
  const mesh = finish("frame");
  if (cut) weather(mesh, p.frame, cut);
  return { mesh, hubs, length, width, deck, thick, arm };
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
  const color = factory(p);
  const board = isFC || esc;
  const shape = board ? (v + p.base) % 3 : 0;
  if (shape === 0) box(0, 0, 0, sz, 1.7, d, color, 0, 0.75);
  else {
    box(0, 0, 0, 32, 1.7, 36, color, 0, 0.8);
    box(0, 0, 0, 36, 1.68, shape === 1 ? 22 : 27, color, 0, 0.65);
    for (const s of sides)
      for (const t of sides) {
        cyl(
          s * 15,
          0,
          t * 15,
          shape === 1 ? 4.35 : 3.7,
          1.76,
          color,
          shape === 1 ? 18 : 8,
        );
      }
  }
  if (!rx)
    for (const x of sides)
      for (const z of sides) {
        cyl(
          x * (sz / 2 - 3),
          1,
          z * (d / 2 - 3),
          2.7,
          4,
          board ? [gold, black, ceramic][v] : black,
          16,
        );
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
  if (board && p.id.includes("extra")) {
    // Connector blocks on the perimeter, clear of the solder pads.
    const pins = 3 + Number(p.id.match(/extra(\d+)/)[1]);
    const z = esc ? -15.5 : 15.5;
    box(0, 2, z, pins * 1.6 + 1, 2.4, 3, ceramic);
    for (let j=0; j<pins; j++)
      box((j-(pins-1)/2)*1.6, 3.3, z, .75, .28, 2.1, gold);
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
    const fins = [4, 3, 6, 2, 3, 5, 7][p.base];
    if (v === 2) {
      box(0, 3.51, 0, 26, 1, 24, carbon, 0, 0.44);
      for (let j = -fins; j <= fins; j++) {
        const a = (j * 10) / fins;
        if (p.base % 2) box(0, 4.5, a, 22, 1.28, 1.3, j ? edge : color);
        else box(a, 4.5, 0, 1.17, 1.25, 19, j ? edge : color, 0.08);
      }
      for (const s of sides)
        for (const t of sides) screw(11.6 * s, 4.12, 10.6 * t, 0.89);
    } else if (v === 1) {
      for (const s of sides) {
        box(0, 3.2, s * 9, 26, 0.7, 7, alloy, 0, 0.3);
        for (let i = 0; i < fins; i++)
          box(
            ((i - (fins - 1) * 0.5) * 21) / fins,
            3.74,
            s * 9,
            1.42,
            0.42,
            6.8,
            color,
            0.25,
          );
      }
      box(0, 2, 0, 6, 2.4, 6, black, 0.785, 0.4);
    } else {
      box(0, 2, 0, 5.5, 2, 6, dark, 0, 0.5);
      for (let j = 0; j < fins; j++)
        box(0, 3, -10 + j * 1.07, 4, 0.6, 0.7, chrome);
    }
    for (const x of sides) box(x * 5, 1, -16, 6, 0.5, 3, gold);
  } else if (isFC) {
    const angle = [0, 0.785, 0][v];
    box(0, 2, 0, 11, 2, 11, dark, angle, 0.4);
    for (let j = -4; j <= 4; j++)
      for (const x of sides) {
        for (const [a, b, w, h] of [
          [x * 6, j, 1.5, 0.45],
          [j, x * 6, 0.45, 1.5],
        ]) {
          box(
            a * Math.cos(angle) + b * Math.sin(angle),
            1.4,
            b * Math.cos(angle) - a * Math.sin(angle),
            w,
            0.55,
            h,
            chrome,
            angle,
          );
        }
      }
    box(0, 3.2, 0, 9, 1, 9, v === 2 ? alloy : black, angle);
    if (v === 1) ring(0, 3.88, 0, 3.2, 0.29, chrome);
    else
      for (const s of sides)
        box(s * 1.8, 3.84, 0, 1.12, 0.35, 5, v === 2 ? dark : color, 0.4);
    if (v === 2)
      for (const s of sides) {
        box(s * 11.2, 2.5, 7.3, 4, 3.2, 8, carbon, 0, 0.45);
        for (let j = 0; j < 3; j++)
          box(s * 11.2, 4.36, 4.7 + j * 2.6, 1.9, 1, 1, gold);
      }
    for (const x of sides) {
      box(x * 9, 2.4, -9, 5.2, 2.6, 5.2, black, 0, 0.4);
      if (v !== 2)
        for (let j = 0; j < 4; j++)
          box(
            x * 10,
            1.65,
            4 + j * 2.6,
            3.6,
            1.3,
            1.2,
            j === 0 ? mint : ceramic,
          );
      box(x * 10, 2, -0.5, 4, 2, 3, v === 2 ? alloy : dark);
    }
    const plug = [0, 4.3, -3.5, 0, -4.2, 3.4, 0][p.base];
    box(plug, 2.6, 17, 10, 3.7, 6, chrome, 0, 1);
    box(plug, 2.6, 20, 8.5, 2.6, 1, black, 0, 0.35);
    box(0, 2.5, -15, 17, 3.1, 5, ceramic);
    for (let i = -4; i <= 4; i++) box(i * 1.6, 3, -17.6, 0.66, 0.8, 0.7, gold);
    cyl(-10, 3.7, -9, 1.6, 1, red);
  } else if (vtx) {
    // Analog boards expose the shield and filter cans. Digital chassis
    // range from a ventilated lid to a miniature fan and separate heat rails.
    if (v === 0 || v === 6) {
      box(
        0,
        2.6,
        -1,
        sz * 0.53,
        3.5,
        d * 0.39,
        v === 0 ? alloy : dark,
        0,
        0.65,
      );
      if (v === 6) box(0, 4.52, -1, 7, 0.4, 7, edge, 0.785);
      for (const sign of sides) {
        box(sign * sz * 0.34, 1.48, -2, 2, 1.45, 5, black);
        for (let i = 0; i < 4; i++)
          box(
            sign * (2.2 + i * 1.7),
            1.63,
            d * 0.25,
            1,
            1.65,
            2.4,
            i ? ceramic : red,
          );
      }
    } else {
      const h = [0, 4, 3, 7, 5, 4.5, 0, 3, 8][v];
      box(
        0,
        1 + h * 0.5,
        0,
        sz * 0.8,
        h,
        d * 0.69,
        v === 4 ? dark : color,
        0,
        1.1,
      );
      if (v === 4) {
        cyl(0, h + 1.2, 0, sz * 0.346, 1.7, color);
        cyl(0, h + 2, 0, sz * 0.307, 1, black);
        for (let j = 0; j < 9; j++) {
          const a = (j * tau) / 9;
          box(
            Math.sin(a) * sz * 0.18,
            h + 2.75,
            Math.cos(a) * sz * 0.18,
            1.6,
            0.64,
            sz * 0.205,
            edge,
            a + 0.41,
          );
        }
        cyl(0, h + 3, 0, sz * 0.104, 1.32, chrome);
      } else if (v === 2) {
        box(0, h + 1, 0, sz * 0.65, 0.6, d * 0.58, carbon, 0, 0.3);
        for (const s of sides)
          for (let j = 0; j < 4; j++)
            box(
              s * sz * 0.16,
              h + 1.41,
              d * (0.15 - j * 0.1),
              sz * 0.23,
              0.3,
              1.1,
              color,
              -s * 0.37,
            );
      } else {
        const n = [0, 3, 0, 5, 0, 4, 0, 2, 6][v];
        for (let j = -n; j <= n; j++) {
          if (v === 1 || v === 5)
            box(
              0,
              h + 1.36,
              (j * d * 0.25) / n,
              sz * (j % 2 ? 0.51 : 0.69),
              1.48,
              1.36,
              j ? dark : chrome,
              0,
              0.38,
            );
          else
            box(
              (j * sz * 0.31) / n,
              h + 1.55,
              0,
              1.2,
              1.7,
              d * (v === 3 ? 0.54 : 0.41),
              j % 2 ? edge : carbon,
              v === 7 ? 0.36 : 0,
            );
        }
      }
    }
    box(0, 2, d * 0.46, sz * 0.47, 2.6, 4, ceramic);
    for (const x of v === 3 || v === 4 ? [-1, 1] : [0]) {
      cyl(x * 7, 2.5, -d * 0.43, 2, 3, gold);
      const a = [x * 7, 3, -d * 0.43],
        b = [x * 15, 12, -d * (v === 0 ? 1.18 : 0.93)];
      cable([a, [x * 12, 5, -d * 0.77], b], 0.85, black);
      if (v === 6 || v === 0) {
        rod(b, [0, 14, b[2] - 9], 1.56, color, 12);
      } else if (v === 2 || v === 7) {
        rod([-10, 12, b[2]], [10, 12, b[2]], 1.57, dark);
        for (const sx of sides)
          box(8 * sx, 12, b[2], 3, 3.4, 3.4, color, 0, 0.66);
      } else {
        cyl(...b, v === 3 ? 4.6 : 3.8, 8, color, v === 1 ? 6 : 24);
        cyl(b[0], b[1] + 3.5, b[2], v === 3 ? 4.7 : 4, 1, chrome);
        if (v === 4 || v === 5) cyl(b[0], b[1] + 4.25, b[2], 3, 1, dark);
      }
    }
  } else if (rx) {
    box(
      0,
      2.1,
      1,
      6,
      2.4,
      7,
      v === 2 ? alloy : black,
      v === 3 ? 0.78 : 0,
      0.54,
    );
    for (const s of sides) {
      for (let j = -2; j <= 2; j++)
        box(s * 3.4, 1.48, j * 1.15 + 1, 1.25, 0.54, 0.58, chrome);
    }
    for (const s of v === 1 ? [-1, 1] : [0]) {
      cyl(s * 3, 2.1, -7, 1.8, 2, gold);
      const length = [18, 25, 29, 23][v];
      const end = [s * 16, 4, -length];
      if (v === 3) {
        cable(
          [
            [0, 2, -7],
            [0, 6, -14],
            [6, 5, -length],
            [11, 6, -length - 6],
          ],
          0.65,
          dark,
        );
        rod([11, 6, -length - 6], [15, 6, -length - 10], 0.76, color);
      } else {
        rod([s * 3, 2, -7], end, 0.65, carbon);
        const tip = v === 2 ? 16 : v === 1 ? 12 : 8;
        for (const side of sides) {
          const x = s * 16 + side * tip;
          rod(end, [x, 4, -length], v === 2 ? 1.5 : 1, dark);
          rod(
            [x - 3 * side, 4, -length],
            [x, 4, -length],
            v === 2 ? 1.6 : 1.1,
            color,
          );
        }
        if (v === 2) box(0, 4, -length, 8, 3.7, 4, color, 0, 1);
      }
    }
    for (let i = -1; i <= 1; i++)
      box(i * 2, 1.6, 6, 1.2, 1.4, 2, i ? ceramic : mint);
  }
  if(p.revision){
    for(let j=0;j<p.revision;j++)box(-10+j*2.6,1.42,13,1.35,.94,2,j%2?gold:ceramic);
    box(0,1.15,-14,6+.7*p.revision,.55,1.4,color);
  }
  return finish(p.k);
}
function motor(p) {
  const { box, cyl, ring, rod, put, screw, finish } = kit(),
    v = index(p),
    f = family(p),
    c = factory(p);
  const r = p.statorWidth * 0.5 + (p.statorWidth < 14 ? 1.23 : 1.98),
    h = p.statorHeight + 2;
  const top = h + 1,
    foot = Math.min(1.85, h * 0.3);
  const spokes = [
    [5, 6, 9],
    [6, 4, 8],
    [7, 6, 5],
    [4, 5, 6],
    [5, 3, 7],
    [6, 5, 8],
    [8, 7, 6],
    [3, 4, 5],
  ][f][v] + (p.id.split("-").length > 3 ? 1 : 0);
  const style = [
    [0, 1, 2],
    [2, 3, 4],
    [3, 4, 0],
    [4, 0, 1],
    [1, 3, 0],
    [4, 2, 3],
    [0, 1, 4],
    [2, 1, 3],
  ][f][v];
  const rim = [edge, chrome, black, gold, carbon][style];
  // Class-specific can profiles. Recessed lips on the race bells,
  // stepped outrunners on cruisers, exposed stator on the micro cans.
  const waist = [1, 0.94, 1.018, 0.85, 0.89, 0.98, 1.045, 0.81][f];
  const lip = [0.91, 0.98, 0.9, 0.88, 0.91, 0.86, 1.01, 0.94][f];
  const weave = f === 7 || f === 3 ? 9 : 12;
  const rotor = (s, a, y) => [r * s * Math.sin(a), y, r * s * Math.cos(a)];
  // Open bell, recessed magnets and separate copper teeth under the crown.
  cyl(0, foot * 0.5, 0, r * 0.94, foot, dark, f === 4 ? 8 : 28);
  cyl(0, h * 0.48, 0, r * 0.44, h * 0.87, carbon, 16);
  for (let j = 0; j < weave; j++) {
    const t = (j * tau) / weave;
    box(...rotor(0.65, t, top * 0.47), r * 0.28, top * 0.82, r * 0.5, black, t);
    box(
      ...rotor(0.653, t, top * 0.52),
      r * (weave === 9 ? 0.345 : 0.267),
      top * 0.79,
      r * 0.384,
      copper,
      t,
      r * 0.1,
    );
    for (const s of sides)
      box(
        ...rotor(0.65 + s * 0.077, t, top * 0.9),
        r * 0.21,
        r * 0.025,
        r * 0.037,
        gold,
        t,
      );
  }
  const profile = [
    [0.88, 0.31],
    [Math.max(0.89, waist), 0.31],
    [Math.max(0.91, waist), 0.39],
    [1.018, f === 6 ? 0.59 : 0.78],
    [1.018, 0.87],
    [lip, 1],
    [0.866, 1],
    [0.866, 0.32],
    [0.88, 0.31],
  ];
  put(
    new T.LatheGeometry(
      profile.map(([x, y]) => new T.Vector2(x * r, y * top)),
      style === 4 ? spokes * 2 : 40,
    ),
    style === 1 ? dark : c,
    0,
    0,
    0,
  );
  ring(
    0,
    top * 0.36,
    0,
    r * Math.max(0.91, waist),
    r * 0.028,
    style === 1 ? c : rim,
  );
  if (f === 6 || f === 2) {
    for (let i = 0; i < 4; i++) {
      const a = (i * tau) / 4 + Math.PI / 4;
      box(
        ...rotor(0.84, a, foot * 0.5),
        r * 0.42,
        foot,
        r * 0.64,
        dark,
        a,
        0.52,
      );
      screw(...rotor(1.05, a, foot), r * 0.097);
    }
    if (f === 6)
      for (const height of [0.46, 0.52, 0.58])
        ring(0, top * height, 0, r * 1.04, r * 0.026, edge);
  } else if (f === 7 || f === 3) {
    for (const s of sides)
      box(
        s * r * 0.65,
        foot * 0.61,
        0,
        r * 1.02,
        foot * 0.69,
        r * 0.49,
        c,
        0,
        0.3,
      );
  } else if (f === 5) ring(0, foot, 0, r * 0.96, r * 0.056, chrome);
  ring(0, top * 0.91, 0, r * 0.99, r * 0.024, rim);
  if (style === 1 || style === 3)
    for (const y of [0.46, 0.73])
      ring(0, top * y, 0, r * 1.014, r * 0.031, style === 1 ? c : dark);
  for (let i = 0; i < spokes; i++) {
    const a = (i * tau) / spokes,
      delta = tau / spokes;
    const y = top + Math.min(0.74, r * 0.047);
    // Machined radial, split Y, helical, diamond and fan crowns.
    const start = rotor(0.22, a, y + 0.35);
    const end = rotor(0.948, a, top);
    const arm = (A, B, t, paint = c) => rod(A, B, r * t, paint, 6);
    if (style === 1) {
      const knee = rotor(0.56, a, y);
      arm(start, knee, 0.132);
      for (const s of sides)
        arm(knee, rotor(0.94, a + delta * s * 0.24, top), 0.083);
    } else if (style === 3) {
      for (const s of sides) {
        const mid = rotor(0.61, a + s * 0.19 * delta, y);
        arm(start, mid, 0.083);
        arm(mid, end, 0.081);
      }
    } else if (style === 4) {
      const mid = rotor(0.55, a + 0.07, y + 0.1);
      arm(start, mid, 0.14, dark);
      arm(mid, rotor(0.94, a + delta * 0.39, top), 0.116);
      arm(mid, rotor(0.94, a + delta * 0.16, top), 0.089);
    } else {
      arm(
        start,
        rotor(0.949, a + (style === 2 ? -0.53 * delta : 0), top),
        style === 2 ? 0.083 : 0.119,
      );
      if (!style)
        arm(
          rotor(0.52, a, y + 0.07 * r),
          rotor(0.91, a, top + 0.096 * r),
          0.024,
          rim,
        );
    }
    box(
      ...rotor(1.012, a, 0.61 * top),
      r * (style === 4 ? 0.5 : 0.24),
      top * (style === 3 ? 0.15 : 0.21),
      r * 0.047,
      style === 1 ? c : dark,
      a,
      0.13,
    );
    if (style === 0 || style === 2)
      box(
        ...rotor(1.015, a + 0.31 * delta, 0.61 * top),
        r * 0.059,
        top * 0.25,
        r * 0.048,
        chrome,
        a,
      );
  }
  cyl(0, top + 0.47, 0, r * 0.34, 2.24, c, style === 2 ? 8 : 24);
  ring(0, top + 1.54, 0, r * 0.316, r * 0.037, rim);
  cyl(0, top + 1.61, 0, r * 0.245, 0.64, dark);
  cyl(0, top + 2.8, 0, r * (f === 7 ? 0.115 : 0.15), 4.6, alloy, 18);
  if (f !== 3 && f !== 7) {
    cyl(0, top + 2.6, 0, r * 0.232, 1.5, style === 3 ? gold : black, 6);
    for (let i = 0; i < 3; i++)
      ring(0, top + 3.8 + i * 0.42, 0, r * 0.15, 0.104, edge);
  } else
    for (const s of sides)
      cyl(s * r * 0.25, top + 1.94, 0, r * 0.044, 0.24, black, 8);
  cyl(0, top + 5.11, 0, r * 0.092, 0.1, black, 6);
  return finish("motor");
}
function prop(p, accent, loss = 0, corner = 0) {
  const { put, cyl, ring, finish } = kit(),
    r = (p.diam??frames[p.base].diam) * 12.7,
    v = index(p);
  const c = factory(p);
  const tip = loss > 0.025 ? edge : (accent ?? c);
  const sweep =
    [0.13, 0.092, 0.068, 0.16, 0.112, 0.215, 0.035][p.base] *
    [1, 0.49, 1.38, 0.65][v] * 0.6;
  // A swept, twisted foil with closed rounded leading & trailing edges.
  for (let j = 0; j < p.blades; j++) {
    const missing = Math.min(1, Math.max(0, loss * p.blades - j));
    const length = r * (1 - missing);
    if (length < 0.16 * r) continue;
    const verts = [],
      faces = [];
    for (let i = 0; i <= 16; i++) {
      const u = 1 - (1 - i / 16) ** 1.4,
        t = 0.07 + 0.925 * u;
      const torn = missing > 0 && i === 16;
      // Planform of a moulded racing prop: full in the middle, rounded tip.
      const plan = [0.085, 0.135, 0.178, 0.2, 0.205, 0.198, 0.182, 0.155, 0.045];
      const at = u * 8, lo = Math.min(7, Math.floor(at));
      const chord = (plan[lo] + (plan[lo + 1] - plan[lo]) * (at - lo)) *
        [1, 0.92, 0.86, 1.32, 0.94, 1.06, 0.78][p.base] * [1, 1.06, 1.1, 0.84][v] * (p.blades > 4 ? 0.82 : 1);
      const twist = (0.66 - 0.48 * u) * p.pitch * 0.01;
      for (let k = 0; k < 10; k++) {
        const a = (k * tau) / 10;
        const x = r * chord * 0.5 * Math.cos(a);
        const lateral = x * Math.cos(twist) + r * (sweep * u * u - 0.043);
        // Constrain even the swept race tip to the selected rotor disc.
        verts.push(
          lateral,
          r * 0.019 * Math.sin(a) +
            x * Math.sin(twist) +
            missing * r * 0.17 * u ** 3,
          Math.sqrt(Math.max(0, (t * length) ** 2 - (lateral * u) ** 2)) -
            (torn
              ? Math.min(0.057, missing) *
                length *
                (0.5 + 0.44 * Math.sin(k * 11 + corner))
              : 0),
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
    const foil = g.toNonIndexed();
    const cut = [14, 13, 15, 12][v] * 60;
    for (const [start, end, col] of [
      [0, cut, c],
      [cut, faces.length, tip],
    ]) {
      const band = new T.BufferGeometry();
      for (const key of ["position", "normal"])
        band.setAttribute(
          key,
          new T.BufferAttribute(
            foil.attributes[key].array.slice(3 * start, 3 * end),
            3,
          ),
        );
      put(band, col, 0, 0, 0, (j * tau) / p.blades);
    }
    foil.dispose();
    g.dispose();
  }
  cyl(0, 0, 0, Math.min(6.4, r * 0.13), 4.2, c, 32);
  ring(0, 2.1, 0, Math.min(5.2, r * 0.105), 0.5, c);
  cyl(0, 2.7, 0, Math.min(4, r * 0.09), 2.4, alloy, 6);
  cyl(0, 4, 0, Math.min(2, r * 0.04), 0.6, black, 10);
  return weather(finish("prop"), p, loss, corner);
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
    c = factory(p);
  if (ion) {
    const cols = Math.ceil(n / 2),
      r = w / (2 * cols);
    for (let i = 0; i < n; i++) {
      const x = ((i % cols) - (cols - 1) * 0.5) * r * 2,
        y = n === 1 ? 0 : i < cols ? r : -r;
      cyl(x, y, 0, r, l, c, 24, true);
      cyl(x, y, l * 0.5, r * 0.81, 1, alloy, 22, true);
    }
  } else {
    // Cells under tight heat-shrink. Each one bulges a little.
    box(0, 0, 0, w, h, l, film, 0, Math.min(3.2, h * 0.3));
    for (let i = 0; i < n; i++)
      box(0, ((i - (n - 1) / 2) * h) / n, 0, w + 0.5, (h / n) * 0.97, l + 0.4, film, 0, (h / n) * 0.36);
  }
  const top = ion ? w / (n === 1 ? 2 : Math.ceil(n / 2)) : h * 0.5;
  // Printed label wrapped around the middle.
  const band = [0.62, 0.52, 0.7, 0.58][v];
  box(0, 0, 0, w + 0.8, top * 2 + 0.9, l * band, c, 0, ion ? 1.5 : Math.min(3.2, h * 0.3));
  for (const s of sides) box(0, 0, s * l * band * 0.485, w + 0.95, top * 2 + 1.05, l * 0.018, chrome, 0, 0.8);
  // Each wrap has its own graphics, independent of the paint on the airframe.
  // The seven-segment capacity stamp is geometry so it survives GLB export.
  const mask = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
  const label = String(p.capacity);
  const unit = Math.min(w / (label.length * 1.39), l * 0.086);
  const y = top + 1.09;
  const print = (x, z, w, d, color, rot = 0) =>
    box(x, y, z, w, 0.23, d, color, rot);
  box(0, top + 0.51, 0, w * 0.86, 0.87, l * band * 0.72, v === 1 ? c : film, 0, 0.28);
  const ink = v === 1 ? black : chrome;
  for (let j = 0; j < label.length; j++) {
    const dx = (j - (label.length - 1) * 0.5) * unit * 1.29;
    const bits = mask[Number(label[j])];
    for (const [i, [x, z]] of [
      [0, -1],
      [0.5, -0.5],
      [0.5, 0.5],
      [0, 1],
      [-0.5, 0.5],
      [-0.5, -0.5],
      [0, 0],
    ].entries()) {
      if (bits & (1 << i))
        print(
          dx + x * unit,
          z * unit,
          (x ? 0.2 : 0.91) * unit,
          (x ? 0.92 : 0.19) * unit,
          ink,
        );
    }
  }
  // Cell count and rating, printed small beside the capacity.
  for (let i = 0; i < n; i++)
    print((i - (n - 1) / 2) * unit * 0.5, l * band * 0.24, unit * 0.3, unit * 0.62, v === 1 ? black : c);
  for (const s of sides) {
    const x = s * (w * 0.5 + 0.45);
    for (let i = 0; i < 2 + (family(p) % 3); i++)
      box(x, top * (0.42 - i * 0.34), l * band * (0.05 * i - 0.06), 0.3, top * 0.13, l * band * (0.62 - 0.13 * i), v === 1 ? film : chrome);
  }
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
    n === 1 ? ceramic : plug,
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
  const { box, cyl, put, rod, finish } = kit(),
    v = index(p),
    c = factory(p);
  const w = [20, 15, 17, 21, 24, 15, 20, 14, 22, 19][v];
  const r = [7.9, 5.95, 7.4, 8.35, 10.45, 6.25, 8.8, 5.65, 9.45, 9.1][v];
  const end = [16, 13, 12, 13, 15, 15, 13, 11, 14, 14][v];
  const caseDepth = [13, 6, 10, 14, 16, 10, 12, 6, 13, 15][v];
  const bezel = [dark, c, black, edge, gold, c, blue, black, c, carbon][v];
  const front = (x, y, z, r, h, c, n = 36) => cyl(x, y, z, r, h, c, n, true);
  const rib = (x, y, z, w, h, d, c, tilt) =>
    put(new T.BoxGeometry(w, h, d), c, x, y, z, 0, 0, tilt);
  function fastener(x, y, z) {
    front(x, y, z, 0.86, 0.56, chrome, 14);
    front(x, y, z + 0.3, 0.48, 0.16, black, 6);
  }
  // A weather-sealed box, two board cameras, two machined pods, a
  // wide action-camera housing, two split shells and a square sun hood.
  if (v === 1 || v === 7) {
    const length = v === 1 ? w * 1.29 : w;
    box(0, 0, 0, w, length, 1.7, c, 0, 0.75);
    box(0, 0, -1.7, w * 0.8, w * 0.79, 2.4, dark);
    box(0, 0, 2, w * 0.75, w * 0.75, 3, carbon, 0, 0.7);
    if (v === 1) {
      box(0, -7.6, 1.7, w * 0.6, 2.4, 2, ceramic);
      for (const sign of sides) box(sign * 6.9, 0, 0, 1.6, 5, 5, c, 0, 0.6);
    } else for (const s of sides) box(s * 7, 0, 0, 2.4, 8, 5, c, 0, 0.8);
    for (let i = -2; i <= 2; i++)
      box(i * 1.55, length * 0.5 - 1, 1, 1, 1.2, 0.4, gold);
    for (const s of sides)
      for (const t of sides)
        fastener(s * (w / 2 - 1.3), t * (length / 2 - 1.4), 1);
  } else if (v === 2 || v === 5) {
    front(0, 0, 0, w / 2, caseDepth, c, v === 2 ? 10 : 36);
    front(0, 0, -4, w * 0.51, 2, dark, v === 2 ? 10 : 36);
    for (const s of sides) {
      box(s * w * 0.5, 0, 0, 2.8, v === 5 ? 8 : 12, caseDepth, c, 0, 1);
      if (v === 2)
        for (const t of sides)
          rib(6.1 * s, 6.1 * t, 0, 3.8, 4, 10, dark, s * t * 0.78);
      else if (s === 1)
        for (let i = 0; i < 3; i++)
          front(0, 0, 1 + 1.2 * i, w * 0.51, 0.6, edge);
    }
  } else {
    const h = v === 3 ? 17 : w;
    box(0, 0, 0, w, h, caseDepth, v === 4 ? dark : c, 0, v === 3 ? 4 : 2.2);
    box(
      0,
      0,
      -caseDepth * 0.42,
      w + 0.28,
      h + 0.28,
      1.2,
      v === 4 ? c : dark,
      0,
      0.6,
    );
    if (v === 0 || v === 6) {
      box(0, 0, caseDepth / 2, w - 2, w - 2, 2, dark, 0, 1);
      for (const s of sides)
        for (let j = 0; j < 4; j++)
          box(
            s * (w / 2 + 0.2),
            0,
            j * 2.1 - 3,
            1.1,
            w - 5,
            1.05,
            v === 0 ? dark : c,
            0,
            0.45,
          );
      if (v === 6)
        for (const s of sides) rib(0, s * w * 0.475, 4, w + 2, 2, 8, blue, 0);
    }
    if (v === 8) {
      front(0, 0, 6, w * 0.57, 5, black, 8);
      front(0, 0, 8, w * 0.56, 2, c, 8);
      for (const s of sides) box(s * 10.7, 0, -1, 3, 16, 9, carbon, 0, 1.3);
    }
    if (v === 4) {
      for (const s of sides) {
        box(0, s * 11, 10, 24, 2, 9, carbon, 0, 0.9);
        box(s * 11, 0, 10, 2, 21, 9, carbon, 0, 0.9);
        box(s * 11, 0, 14.5, 1.25, 13, 0.5, c);
      }
    }
    for (const s of sides)
      for (const t of sides)
        fastener(
          (w / 2 - 2) * s,
          (h / 2 - 2.5) * t,
          caseDepth * 0.5 + (v === 0 || v === 6 ? 1.1 : 0.1),
        );
  }
  // Side mounting sockets and rear board connector.
  for (const s of sides) {
    const x = s * (w * 0.5 + (v === 5 || v === 2 ? 1.4 : 0));
    rod([x - s, 0, 0], [x + s * 0.9, 0, 0], 2.2, alloy, 18);
    rod([x + s * 0.8, 0, 0], [x + s, 0, 0], 1.23, black, 8);
  }
  const back = -caseDepth * 0.5;
  box(0, 0, back, w * 0.58, 5, 3, carbon, 0, 0.6);
  box(0, 0, back - 1.64, w * 0.43, 3, 0.62, ceramic);
  for (let i = -2; i <= 2; i++)
    box(i * w * 0.067, 0, back - 2, 0.5, 1.7, 0.5, gold);
  const start = caseDepth / 2;
  front(0, 0, (end + start) / 2, r * 0.94, end - start, black);
  front(
    0,
    0,
    end - 3,
    r,
    2.4,
    v === 3 ? alloy : carbon,
    v === 2 || v === 6 ? 12 : 42,
  );
  const knurls = [28, 16, 12, 0, 0, 22, 8, 14, 0, 18][v];
  for (let i = 0; i < knurls; i++) {
    const a = (i * tau) / knurls;
    rib(
      -Math.sin(a) * r,
      Math.cos(a) * r,
      end - 3,
      r * 0.09,
      r * 0.075,
      2.2,
      v === 5 ? c : black,
      a,
    );
  }
  front(0, 0, end - 1.36, r * 1.04, 0.95, bezel, 48);
  front(0, 0, end - 0.58, r * 0.96, 0.74, black, 48);
  front(0, 0, end - 0.19, r * 0.86, 0.3, edge, 48);
  const obj = finish("camera");
  const lens = glass(r * 0.83, v);
  lens.position.z = end;
  obj.add(lens);
  return obj;
}
function radio(p) {
  const { box, rod, cyl, ring, finish } = kit(),
    v = p.style,
    h = [76, 94, 111][v];
  const link = Number(p.id.split("-")[1]);
  const c = factory(p),
    trim = [gold, chrome, 0xfc5858, 0x98f8ed][link];
  box(0, 0, 0, 144, 31, h, c, 0, 9);
  if (v === 2) {
    for (const s of sides)
      rod([s * 41, -12, -h * 0.41], [s * 41, -12, -h * 0.66], 3, chrome);
    rod([-41, -12, -h * 0.66], [41, -12, -h * 0.66], 3.5, chrome);
  }
  box(0, 16, 0, 124, 5, h * 0.92, c, 0, 2.4);
  if (link === 1 || link === 2) box(0, 19, -4, 21, 2, h * 0.54, carbon, 0, 0.8);
  if (link === 3)
    for (const side of sides)
      box(side * 63, 17, -5, 6.4, 4, h * 0.68, trim, 0, 2);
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
    if (link === 1 || link === 3) box(s * 41, 19, -8, 47, 4, 47, dark, 0, 2);
    for (const sign of sides)
      for (const t of sides)
        cyl(s * 41 + sign * 19, 22, -8 + t * 19, 1.27, 2, chrome, 8);
    cyl(s * 41, 19, -8, 22, 7, black);
    ring(s * 41, 23, -8, 19, 2, trim);
    cyl(s * 41, 22, -8, 14, 4, carbon);
    cyl(s * 41, 31, -8, 3, 20, chrome);
    cyl(s * 41, 42, -8, 4.5, 6, trim);
    for (let i = 0; i < (v === 0 ? 2 : 3); i++) {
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
  const z = -h * 0.5;
  if (link === 3) {
    for (const s of sides)
      rod([s * 13, 4, z], [s * 28, 12, z - 32], 3.8, black);
  } else {
    rod([0, 4, z], [0, 9, z - 30], 4, black);
    if (link === 0) rod([-22, 9, z - 30], [22, 9, z - 30], 4, carbon);
    if (link === 2) box(0, 10, z - 30, 29, 7, 19, dark, 0, 3);
    if (link === 1) rod([0, 8, z - 26], [0, 13, z - 53], 3.5, c);
  }
  return finish("radio");
}
function accessory(p) {
  const { box, cyl, ring, rod, screw, finish } = kit(),
    v = index(p);
  if (p.k === "gps") {
    const c = factory(p);
    const w = [0, 16, 25, 15, 24, 12, 18, 22, 28][v];
    const d = [0, 16, 25, 23, 26, 14, 21, 28, 31][v];
    const z0 = v === 3 ? -3.4 : 0;
    const patch = (r, y) => {
      box(0, y, z0, r, 3.8, r, ceramic, 0, 1.2);
      box(
        0,
        y + 1.93,
        z0,
        r * 0.81,
        0.22,
        r * 0.81,
        v === 1 ? 0xd09365 : 0xc7805b,
        0,
        0.46,
      );
      cyl(0.75, y + 2.12, z0 + 1.2, 0.96, 0.51, chrome, 14);
      box(
        -r * 0.34,
        y + 2.09,
        z0 - r * 0.34,
        r * 0.24,
        0.26,
        r * 0.1,
        ceramic,
        -0.785,
      );
    };
    if (v === 2) {
      // Potted compass puck with a graduated ring and north index.
      cyl(0, 0, 0, 13.6, 5, dark, 40);
      cyl(0, 2, 0, 13.8, 2.8, c, 48);
      cyl(0, 3.75, 0, 12.3, 1.1, edge, 48);
      cyl(0, 4.41, 0, 11.8, 0.55, dark, 48);
      ring(0, 4.8, 0, 8, 0.26, c);
      for (let i = 0; i < 32; i++) {
        const a = (tau * i) / 32;
        box(
          Math.sin(a) * 10,
          4.75,
          Math.cos(a) * 10,
          i % 8 === 0 ? 1 : 0.45,
          0.21,
          i % 4 === 0 ? 2.25 : 1,
          i === 0 ? red : chrome,
          a,
        );
      }
      for (const s of sides)
        for (const t of sides)
          rod([s * 3.5, 5, 0], [0, 5, t * 6], 0.75, t === 1 ? red : chrome);
      cyl(0, 5, 0, 1.55, 1, c);
    } else if (v === 4) {
      cyl(0, 0.4, 0, 15, 5, c, 8);
      cyl(0, 2.85, 0, 14, 0.95, carbon, 8);
      patch(16, 5.2);
      for (const s of sides)
        for (const t of sides) screw(s * 8.7, 3.57, t * 8.7, 1.12);
      for (const s of sides) rod([s * 3, 3.6, 9], [0, 3.6, 12], 0.62, c);
      box(0, -2.2, 0, 20, 3, 19, dark, 0, 1.3);
    } else {
      box(0, 0, 0, w, 1.5, d, c, 0, 0.55);
      box(0, -1.84, z0, w * 0.83, 2.4, w * 0.77, alloy, 0, 0.6);
      patch(v>4?w*.69:v === 1 ? 12 : 11, 2.6);
      if(v>=6)for(const side of sides){
        box(side*(w*.5-1),1.15,0,1.2,1.5,d*.47,black);
        cyl(side*(w*.5-1),2.08,0,.53,.54,gold,10);
      }
      if (v === 3) {
        box(0, 1.5, 4, 5, 1.6, 3.4, black);
        for (const sx of sides)
          for (let i = 0; i < 3; i++)
            box(
              sx * (3.2 + i * 1.3),
              1.5,
              4,
              0.82,
              1.4,
              2.45,
              i ? ceramic : red,
            );
      }
      for (const sx of sides) {
        for (let i = 0; i < (v === 3 ? 7 : 4); i++)
          cyl(sx * (w / 2 - 0.95), 0.78, i * 2 - 6, 0.54, 0.19, gold, 10);
        box(sx * (w / 2 - 0.95), 1.35, -d * 0.5 + 3, 1.3, 1, 2, black);
      }
    }
    const pins = p.compass ? 6 : 4;
    box(0, 0, d * 0.5, pins * 1.55 + 1.3, 3.8, 3.3, ceramic, 0, 0.5);
    for (let i = 0; i < pins; i++)
      box(
        (i - (pins - 1) * 0.5) * 1.55,
        0,
        d * 0.5 + 1.65,
        0.83,
        1.8,
        0.45,
        gold,
      );
  } else if (p.k === "buzzer") {
    if (v === 2) {
      box(0, 0, 0, 13, 4, 21, blue, 0, 1.5);
      box(0, 2, 6, 11, 4, 9, factory(p), 0, 1);
      box(3, 4.5, 6, 2, 1.6, 4, mint);
      box(0, 0, 10, 7, 2.5, 5, ceramic, 0, 0.4);
      screw(-4, 4, 6);
    }
    if (v === 1)
      for (const side of sides)
        rod([side * 2, 0, -2], [side * 2, -5, -2], 0.54, alloy);
    cyl(0, 4, -2, 6, 8, black);
    ring(0, 6.85, -2, 5.98, 0.47, factory(p));
    ring(0, 8, -2, 4, 0.7, edge);
    cyl(0, 8, -2, 1.8, 0.45, carbon);
  } else if (p.k === "led") {
    const n = [7, 6, 9, 8, 5, 10, 4, 11][v];
    const pitch = 48 / n;
    const radius = Math.min(pitch * 0.34, 3.2);
    const twin = v === 1 || v === 4 || v === 6;
    box(0, 0, 0, 9, 1.65, 54, v % 2 ? dark : carbon, 0, 0.75);
    for (const side of sides) {
      box(0, 0.92, side * 25.3, 5, 0.35, 1.72, gold);
      box(side * 4.1, 1, 0, 0.39, 0.44, 47, v === 2 || v === 7 ? gold : alloy);
    }
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) * 0.5) * pitch;
      box(
        0,
        1.37,
        z,
        6.9,
        1,
        Math.min(7, pitch * 0.84),
        v === 3 ? black : ceramic,
        0,
        0.4,
      );
      if (twin)
        for (const s of sides)
          box(s * 1.56, 2, z, 2.48, 0.94, radius * 1.81, p.color, 0, 0.42);
      else cyl(0, 2, z, radius, 1, p.color, v % 3 === 0 ? 16 : 6);
    }
  } else if (p.k === "paint") {
    const facets = [48, 6, 5, 8, 12, 36, 4, 10][v];
    cyl(0, 0, 0, 12, 4, dark, facets);
    cyl(0, 3, 0, 11.7, 5, p.color, facets);
    cyl(0, 5.54, 0, 8, 0.22, edge, facets);
    cyl(0, 5.68, 0, 7, 0.3, p.color, facets);
    for (let i = 0; i <= v; i++)
      box((i - 0.5 * v) * 1.17, 5.9, 0, 0.54, 0.25, 5, chrome, -0.32);
  } else if (p.k === "power") {
    const levels = [25, 100, 400, 800, 1000, 1600];
    for (const [i, mw] of levels.entries()) {
      const height = p.auto ? 14 : mw <= p.mw ? 4 + i * 4 : 2;
      box(
        i * 5 - 12.5,
        height / 2,
        0,
        3.5,
        height,
        5,
        p.auto || mw <= p.mw ? factory(p) : edge,
        0,
        0.65,
      );
    }
    box(0, 0, 0, 33, 2, 8, dark, 0, 0.8);
    if (p.auto)
      for (const s of sides) rod([s * 13, 15, 0], [0, 23, 0], 1.56, blue);
  }
  return finish(p.k);
}
// Inspection uses the worst affected corner of a motor or prop set.
export function partModel(p, wear = {}, cfg) {
  const losses = wear[p.k] || [0],
    amount = Math.max(0, ...losses),
    i = losses.indexOf(amount);
  if (p.k === "frame" && (cfg || amount || wear.guards?.some(Boolean) || wear.arms?.some(Boolean)))
    return chassis(hardware({ frame: p.id }, cfg), wear).mesh;
  if (p.k === "prop") return prop(p, null, amount, i);
  return weather(cleanPart(p), p, amount, i);
}
function cleanPart(p) {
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
    case "frame":
    case "shape":
      return chassis(
        hardware({ [p.k]: p.id }),
        {},
        null,
        p.k === "shape" ? factory(p) : null,
      ).mesh;
    case "action": case "guard": case "cap": case "antenna": case "ground": case "flow":
      return addOn(p, kit());
    default:
      return accessory(p);
  }
}
export function stackModel(i, base = Math.floor(i/3), wear = {}) {
  const kitPair=stackKits[i];
  const g = new T.Group();
  for (const [key, y] of [
    ["fc", 11],
    ["esc", 0],
  ]) {
    const board = partModel(kitPair[key], wear);
    board.position.y = y;
    g.add(board);
  }
  const { cyl, screw, finish } = kit();
  for (const x of [-15, 15])
    for (const z of [-15, 15]) {
      cyl(x, 6, z, 1.4, 14, alloy);
      screw(x, 15, z, 2);
    }
  g.add(finish("mounts"));
  g.scale.setScalar(boardScale(kitPair.fc));
  return g;
}
const boardScale=board=>board.mount?board.mount/30:[.96,.78,.96,.54,.64,.96,.96][board.base];
export function assembly(hw, installed, wear = {}) {
  const root = new T.Group(),
    { p, base } = hw;
  root.name = "Assembly";
  if (!installed.has("frame")) return root;

  const finish = installed.has("paint") ? p.paint.color : null;
  const { mesh, hubs, width, deck, length, thick, arm } = chassis(
    hw,
    wear,
    finish,
  );
  root.add(mesh);
  const top = thick * 0.5,
    small = base === 3 || base === 4;
  const size = base === 3 ? 0.54 : base === 4 ? 0.64 : base === 1 ? 0.78 : 0.96;
  function add(obj, x, y, z, s = 1) {
    if (["fc", "esc", "camera", "pack", "vtx"].includes(obj.name))
      weather(obj, p[obj.name], wear[obj.name]?.[0]);
    obj.position.set(x, y, z);
    obj.scale.setScalar(s);
    root.add(obj);
    return obj;
  }
  const leads = kit(),
    lamps = [];
  if (installed.has("esc")) add(electronics(p.esc), 0, top + 2, 0, boardScale(p.esc));
  if (installed.has("fc"))
    add(electronics(p.fc), 0, top + 2 + boardScale(p.esc) * 9, 0, boardScale(p.fc));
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
  for (const [k, x, y, z, s] of [
    ["action", 0, deck + (p.action.g > 100 ? 27 : 17), length * 0.42, 1],
    ["antenna", width * 0.3, deck + 1, -length * 0.46, small ? 0.7 : 1],
    ["cap", -width * 0.34, top + 5, -length * 0.4, small ? 0.7 : 1],
    ["flow", 0, -top - 3, -length * 0.2, small ? 0.7 : 1],
  ])
    if (installed.has(k) && !p[k].stock) {
      const obj = add(addOn(p[k], kit()), x, y, z, s);
      if (k === "action") obj.rotation.x = -0.35;
      if (k === "flow") obj.rotation.x = Math.PI;
    }
  if (installed.has("guard") && !p.guard.stock)
    add(protection(p.guard, kit(), hubs, { top, deck, length, width, radius: p.prop.diam * 12.7 }), 0, 0, 0);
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
        z * length * 0.174,
        w + 2,
        1.6,
        Math.min(length * 0.078, 9),
        black,
      );
      for (const side of sides)
        leads.box(
          (side * w) / 2,
          y,
          z * length * 0.174,
          2,
          2 * h,
          Math.min(length * 0.078, 9),
          black,
        );
    }
  }
  const hasMotor = installed.has("motor");
  let healthyMotor;
  for (const { x, z, i } of hubs) {
    const a = Math.atan2(x, z),
      d = Math.hypot(x, z);
    if (hasMotor) {
      const lost = wear.motor?.[i] || 0;
      const obj = add(
        lost
          ? weather(motor(p.motor), p.motor, lost, i)
          : (healthyMotor ??= motor(p.motor)).clone(),
        x,
        top,
        z,
      );
      obj.userData.corner = i;
      if (lost) obj.rotation.z = 0.06 + 0.42 * lost;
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
      const y = top + (hasMotor ? p.motor.statorHeight + 7 : 2);
      const obj = add(prop(p.prop, finish, wear.prop?.[i], i), x, y, z);
      obj.userData.corner = i;
      obj.userData.bent = wear.motor?.[i] || 0;
      obj.userData.loss = wear.prop?.[i] || 0;
      if (obj.userData.bent) obj.rotation.z = 0.06 + 0.42 * obj.userData.bent;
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
    root.userData.lights = (
      mode,
      t,
      settings,
      armed = false,
      warning = false,
    ) => {
      lamps.forEach((m, i) => {
        const state = firmwareLED(settings, t, armed, warning, i);
        if (state) {
          if (state.hue != null) m.color.setHSL(state.hue, 1, 0.5);
          else m.color.setHex(state.color);
          m.emissive.copy(m.color);
          m.emissiveIntensity = state.brightness * 1.6;
          m.color.multiplyScalar(state.brightness);
          return;
        }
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
  return root;
}
