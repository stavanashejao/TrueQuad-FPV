import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// A box with round edges of a fixed size, whatever its proportions. Indexed,
// 108 triangles, so that hundreds can share one batch.
export function softBox(w, h, d, r = 0.02) {
  const g = new T.BoxGeometry(w, h, d, 3, 3, 3),
    p = g.attributes.position,
    n = g.attributes.normal,
    half = [w / 2, h / 2, d / 2],
    at = new T.Vector3(),
    out = new T.Vector3();
  r = Math.min(r, half[0] * 0.9, half[1] * 0.9, half[2] * 0.9);
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)];
    const dir = v.map((x, k) => (Math.abs(x) > half[k] - 1e-6 ? Math.sign(x) : 0));
    out.fromArray(dir).normalize();
    at.fromArray(v.map((x, k) => Math.sign(x) * (half[k] - r))).addScaledVector(out, r);
    // A flat face keeps its own plane. Only its rim bends.
    p.setXYZ(i, at.x, at.y, at.z);
    n.setXYZ(i, out.x, out.y, out.z);
  }
  return g;
}

// Skin stretched over elliptical sections along a smooth curve. Each section
// is [x, y, z, half width, half depth]. Ends close in a dome.
export function loft(sections, { around = 18, steps = 5, fold = 0, seed = 0, side } = {}) {
  const pos = [],
    index = [],
    n = sections.length,
    up = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  const at = (t) => {
    const i = Math.min(n - 2, Math.floor(t)),
      f = t - i,
      q = [-1, 0, 1, 2].map((k) => sections[Math.max(0, Math.min(n - 1, i + k))]);
    return q[1].map((_, k) => {
      const [u, v, w, x] = q.map((s) => s[k]);
      return 0.5 * (2 * v + (w - u) * f + (2 * u - 5 * v + 4 * w - x) * f * f + (3 * v - u - 3 * w + x) * f ** 3);
    });
  };
  const wide = side ?? new T.Vector3(1, 0, 0);
  const rings = [],
    last = n - 1;
  const dome = [0.05, 0.5, 0.85];
  for (const k of dome) rings.push([0, -Math.sqrt(1 - k * k), k]);
  for (let i = 0; i <= last * steps; i++) rings.push([i / steps, 0, 1]);
  for (const k of [...dome].reverse()) rings.push([last, Math.sqrt(1 - k * k), k]);
  rings.forEach(([t, bulge, k], row) => {
    const s = at(t),
      e = at(Math.min(last, t + 0.02)),
      o = at(Math.max(0, t - 0.02));
    up.set(e[0] - o[0], e[1] - o[1], e[2] - o[2]).normalize();
    a.copy(wide).addScaledVector(up, -wide.dot(up)).normalize();
    b.crossVectors(up, a);
    c.set(s[0], s[1], s[2]).addScaledVector(up, bulge * Math.min(s[3], s[4]) * 0.8);
    for (let j = 0; j <= around; j++) {
      const q = (j * 2 * Math.PI) / around,
        // Cloth gathers into slanting folds near the joints.
        crease = fold
          ? fold * Math.sin(t * 9 + 2.4 * Math.sin(q + seed) + seed * 3) * (0.55 + 0.45 * Math.sin(q * 2 + t * 3 + seed))
          : 0,
        x = Math.cos(q) * (s[3] + crease) * k,
        y = Math.sin(q) * (s[4] + crease) * k;
      pos.push(c.x + a.x * x + b.x * y, c.y + a.y * x + b.y * y, c.z + a.z * x + b.z * y);
      if (row && j) {
        const m = row * (around + 1) + j;
        index.push(m - around - 2, m - around - 1, m, m - around - 2, m, m - 1);
      }
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  // Share the normals along the seam.
  const m = g.attributes.normal;
  for (let r = 0; r < rings.length; r++) {
    const i = r * (around + 1),
      j = i + around;
    up.fromBufferAttribute(m, i).add(a.fromBufferAttribute(m, j)).normalize();
    m.setXYZ(i, up.x, up.y, up.z);
    m.setXYZ(j, up.x, up.y, up.z);
  }
  return g;
}

// Collects coloured parts into one mesh. Cloth gets fine tonal variation and
// darker undersides, so that it does not look like plastic.
export function painter() {
  const pieces = [];
  const add = (g, c, x = 0, y = 0, z = 0, rotation = null, cloth = 0) => {
    if (rotation) g.applyQuaternion(rotation);
    if (x || y || z) g.translate(x, y, z);
    if (g.index) {
      const k = g;
      g = g.toNonIndexed();
      k.dispose();
    }
    g.deleteAttribute("uv");
    const p = g.attributes.position,
      n = g.attributes.normal,
      color = new T.Color(c),
      rgb = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const v = cloth
        ? 1 - cloth * (0.16 - 0.16 * n.getY(i)) +
          cloth * 0.09 * Math.sin(p.getX(i) * 31 + p.getY(i) * 17) * Math.sin(p.getY(i) * 43 - p.getZ(i) * 29)
        : 1;
      rgb[i * 3] = color.r * v;
      rgb[i * 3 + 1] = color.g * v;
      rgb[i * 3 + 2] = color.b * v;
    }
    g.setAttribute("color", new T.BufferAttribute(rgb, 3));
    pieces.push(g);
  };
  return {
    add,
    box: (x, y, z, w, h, d, c, r = 0.012, rotation) => add(softBox(w, h, d, r), c, x, y, z, rotation),
    ball: (x, y, z, w, h, d, c) => add(new T.SphereGeometry(1, 24, 16).scale(w, h, d), c, x, y, z),
    rod(a, b, r1, r2, c) {
      const d = new T.Vector3(...b).sub(new T.Vector3(...a));
      add(
        new T.CylinderGeometry(r2, r1, d.length(), 16), c,
        ...a.map((v, i) => (v + b[i]) / 2),
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
      );
    },
    skin: (sections, c, options = {}) => add(loft(sections, options), c, 0, 0, 0, null, options.cloth ?? 0),
    merge() {
      const g = mergeGeometries(pieces);
      pieces.forEach((p) => p.dispose());
      return g;
    },
  };
}

// A person in metres, facing +Z. Joints are given, so the same body stands,
// rides and surfs. Left is +X.
export function person(
  d,
  { hip = [0, 0.94, 0], chest = [0, 1.33, 0], head = [0, 1.63, 0.015], knees, feet, elbows, hands, skin, cloth, trousers, shoe, hair, hood = false, lean = 0 },
) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const at = (p, ...r) => [...p, ...r];
  // Hips, waist, ribs, shoulders and the base of the neck.
  d.skin([
    at(hip, 0.165, 0.118),
    at(mix(hip, chest, 0.3), 0.158, 0.113),
    at(mix(hip, chest, 0.62), 0.176, 0.124),
    at(chest, 0.196, 0.128),
    [chest[0], chest[1] + 0.085, chest[2] - 0.005, 0.178, 0.104],
    [chest[0], chest[1] + 0.135, chest[2] - 0.004, 0.083, 0.072],
  ], cloth, { around: 28, steps: 6, fold: 0.0055, cloth: 1 });
  // Trousers begin inside the jacket hem.
  d.skin([at([hip[0], hip[1] - 0.085, hip[2]], 0.15, 0.108), at([hip[0], hip[1] + 0.03, hip[2]], 0.158, 0.113)], trousers, { around: 24, cloth: 1 });
  const neck = [chest[0], chest[1] + 0.11, chest[2]];
  d.skin([at(neck, 0.057, 0.06), at(mix(neck, head, 0.6), 0.053, 0.057)], skin);
  if (hood)
    d.skin([
      [neck[0] - 0.08, neck[1] + 0.02, neck[2] - 0.055, 0.03, 0.036],
      [neck[0], neck[1] + 0.005, neck[2] - 0.1, 0.045, 0.052],
      [neck[0] + 0.08, neck[1] + 0.02, neck[2] - 0.055, 0.03, 0.036],
    ], cloth, { side: new T.Vector3(0, 1, 0), fold: 0.004, cloth: 1 });
  // Jaw, cheeks, brow and skull in profile, then nose and ears.
  const [x, y, z] = head;
  d.skin([
    [x, y - 0.108, z + 0.03, 0.03, 0.03],
    [x, y - 0.085, z + 0.022, 0.054, 0.066],
    [x, y - 0.04, z + 0.01, 0.07, 0.087],
    [x, y + 0.02, z, 0.077, 0.097],
    [x, y + 0.07, z - 0.006, 0.073, 0.093],
    [x, y + 0.108, z - 0.01, 0.045, 0.058],
  ], skin, { around: 26, steps: 6 });
  d.skin([[x, y + 0.03, z + 0.09, 0.008, 0.008], [x, y - 0.012, z + 0.113, 0.014, 0.013], [x, y - 0.02, z + 0.1, 0.015, 0.009]], skin, { around: 12 });
  if (hair != null)
    d.skin([
      [x, y - 0.03, z - 0.05, 0.05, 0.052],
      [x, y + 0.03, z - 0.022, 0.082, 0.088],
      [x, y + 0.08, z - 0.01, 0.079, 0.099],
      [x, y + 0.121, z - 0.012, 0.045, 0.06],
    ], hair, { around: 24, fold: 0.002 });
  [1, -1].forEach((s, i) => {
    d.ball(x + s * 0.079, y - 0.005, z - 0.004, 0.011, 0.028, 0.018, skin);
    const foot = feet[i],
      knee = knees[i],
      top = [hip[0] + s * 0.085, hip[1] - 0.03, hip[2]];
    d.skin([
      at(top, 0.092, 0.1),
      at(mix(top, knee, 0.45), 0.084, 0.09),
      at(knee, 0.063, 0.068),
      at(mix(knee, foot, 0.35), 0.062, 0.068),
      at(mix(knee, foot, 0.84), 0.052, 0.06),
    ], trousers, { around: 20, steps: 6, fold: 0.0065, seed: i * 1.7 + 0.4, cloth: 1 });
    // Shoe: heel, arch, ball and toe over a pale sole.
    const [fx, fy, fz] = foot;
    const long = new T.Vector3(1, 0, 0);
    d.skin([
      [fx, fy + 0.052, fz - 0.065, 0.034, 0.043],
      [fx, fy + 0.06, fz - 0.015, 0.041, 0.05],
      [fx, fy + 0.046, fz + 0.07, 0.044, 0.036],
      [fx, fy + 0.033, fz + 0.15, 0.04, 0.024],
    ], shoe, { side: long, around: 18 });
    d.skin([
      [fx, fy + 0.012, fz - 0.075, 0.036, 0.013],
      [fx, fy + 0.012, fz + 0.03, 0.043, 0.013],
      [fx, fy + 0.014, fz + 0.155, 0.041, 0.013],
    ], 0xc9c6bd, { side: long, around: 16 });
    const shoulder = [chest[0] + s * 0.17, chest[1] + 0.046, chest[2] - 0.005],
      elbow = elbows[i],
      hand = hands[i],
      wrist = mix(elbow, hand, 0.86);
    d.skin([
      at(shoulder, 0.06, 0.07),
      at(mix(shoulder, elbow, 0.4), 0.058, 0.064),
      at(elbow, 0.05, 0.053),
      at(mix(elbow, wrist, 0.5), 0.045, 0.047),
      at(wrist, 0.036, 0.037),
    ], cloth, { around: 18, steps: 6, fold: 0.005, seed: i * 2.1, cloth: 1 });
    const along = new T.Vector3(...hand).sub(new T.Vector3(...elbow)).normalize();
    const q = (k) => hand.map((v, j) => v + along.getComponent(j) * k);
    d.skin([at(wrist, 0.026, 0.026), at(q(0), 0.04, 0.024), at(q(0.035), 0.038, 0.02)], skin, { around: 14 });
  });
}

// A car along +X, wheels on the ground. Body and cabin are lofted from nose
// to tail, so the panels curve in plan, in profile and in section.
export function carBody({ length: L, width: W, height: H, paint, roof, stripe, rally = false }) {
  const d = painter(),
    side = new T.Vector3(0, 0, 1),
    black = 0x15181c,
    glass = 0x1c2b36;
  // Superelliptic sections, [x, centre height, half width, half height].
  const shell = (rows, c, power = 3.4) => {
    const g = loft(rows.map(([x, y, w, h]) => [x, y, 0, w, h]), { around: 32, steps: 6, side });
    const p = g.attributes.position;
    const at = (x, k) => {
      let i = 0;
      while (i < rows.length - 2 && x < rows[i + 1][0]) i++;
      const a = rows[i],
        b = rows[i + 1],
        f = Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])));
      return a[k] + (b[k] - a[k]) * f;
    };
    for (let i = 0; i < p.count; i++) {
      const cy = at(p.getX(i), 1),
        u = p.getZ(i) / at(p.getX(i), 2),
        v = (p.getY(i) - cy) / at(p.getX(i), 3),
        r = Math.hypot(u, v) || 1,
        q = r / (Math.abs(u) ** power + Math.abs(v) ** power) ** (1 / power) || 1,
        k = r > 0.5 ? q : 1;
      p.setZ(i, p.getZ(i) * k);
      p.setY(i, cy + (p.getY(i) - cy) * k);
    }
    g.computeVertexNormals();
    d.add(g, c);
  };
  const w = W / 2,
    l = L / 2;
  shell([
    [l * 0.965, H * 0.36, w * 0.82, H * 0.145],
    [l * 0.88, H * 0.38, w * 0.92, H * 0.18],
    [l * 0.45, H * 0.42, w * 0.96, H * 0.215],
    [0, H * 0.43, w * 0.94, H * 0.235],
    [-l * 0.5, H * 0.44, w * 0.97, H * 0.24],
    [-l * 0.88, H * 0.45, w * 0.91, H * 0.21],
    [-l * 0.98, H * 0.46, w * 0.78, H * 0.15],
  ], paint);
  shell([
    [l * 0.4, H * 0.64, w * 0.74, H * 0.03],
    [l * 0.13, H * 0.76, w * 0.74, H * 0.165],
    [-l * 0.12, H * 0.78, w * 0.72, H * 0.205],
    [-l * 0.45, H * 0.76, w * 0.7, H * 0.18],
    [-l * 0.72, H * 0.67, w * 0.66, H * 0.07],
  ], glass, 2.8);
  shell([
    [l * 0.1, H * 0.945, w * 0.6, H * 0.025],
    [-l * 0.12, H * 0.965, w * 0.62, H * 0.035],
    [-l * 0.42, H * 0.935, w * 0.58, H * 0.03],
  ], roof ?? paint, 2.6);
  for (const s of [-1, 1]) {
    // Pillars, mirrors, sill, lamps and the wheels with their rims.
    d.rod([l * 0.41, H * 0.63, s * w * 0.7], [l * 0.09, H * 0.94, s * w * 0.58], 0.03, 0.03, paint);
    d.rod([-l * 0.16, H * 0.62, s * w * 0.74], [-l * 0.16, H * 0.95, s * w * 0.6], 0.03, 0.028, paint);
    d.rod([-l * 0.68, H * 0.65, s * w * 0.66], [-l * 0.42, H * 0.93, s * w * 0.56], 0.045, 0.035, paint);
    d.ball(l * 0.27, H * 0.69, s * w * 0.95, 0.07, 0.055, 0.1, paint);
    d.box(0, H * 0.235, s * w * 0.9, L * 0.44, 0.09, 0.12, black, 0.03);
    d.ball(l * 0.95, H * 0.45, s * w * 0.62, 0.13, 0.07, 0.19, 0xf7f2e2);
    d.ball(-l * 0.985, H * 0.52, s * w * 0.6, 0.1, 0.06, 0.2, 0xc51d12);
    if (stripe) d.box(-l * 0.05, H * 0.42, s * w * 0.955, L * 0.5, 0.11, 0.05, stripe, 0.02);
    for (const e of [-1, 1]) {
      const x = e * l * 0.6,
        r = H * 0.245,
        z = s * w * 0.86;
      // Dark wheel housing with a rolled lip.
      d.add(new T.CylinderGeometry(r * 1.17, r * 1.17, 0.3, 32).rotateX(Math.PI / 2), 0x0e1013, x, r * 1.06, s * w * 0.79);
      d.add(new T.TorusGeometry(r * 1.15, 0.035, 10, 32, Math.PI), paint, x, r * 1.06, s * w * 0.93);
      d.add(new T.TorusGeometry(r * 0.76, r * 0.25, 12, 32).scale(1, 1, 1.5), black, x, r, z);
      d.add(new T.CylinderGeometry(r * 0.74, r * 0.74, 0.14, 28).rotateX(Math.PI / 2), 0x2a2d31, x, r, z);
      for (let k = 0; k < 5; k++)
        d.add(new T.BoxGeometry(0.05, r * 0.66, 0.03).translate(0, r * 0.36, 0).rotateZ((k * 2 * Math.PI) / 5), 0xc9ced2, x, r, z + s * 0.085);
      d.add(new T.CylinderGeometry(r * 0.17, r * 0.17, 0.04, 16).rotateX(Math.PI / 2), 0xc9ced2, x, r, z + s * 0.09);
    }
    if (rally) d.rod([-l * 0.84, H * 0.62, s * w * 0.6], [-l * 0.9, H * 0.87, s * w * 0.64], 0.03, 0.03, black);
  }
  d.box(l * 1.0, H * 0.3, 0, 0.1, H * 0.1, w * 0.9, black, 0.03);
  d.box(l * 0.87, H * 0.225, 0, 0.3, 0.1, w * 1.45, black, 0.04);
  if (rally) d.skin([[-l * 0.89, H * 0.88, -w * 0.97, 0.17, 0.025], [-l * 0.89, H * 0.88, w * 0.97, 0.17, 0.025]], black, { side: new T.Vector3(1, 0, 0), around: 16 });
  return d.merge();
}
