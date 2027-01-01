import * as T from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// Weld the duplicate positions of the polyhedron faces before shading.
// These surfaces use world-space material projections, not an unfolded UV seam.
export function boulder(radius, detail = 1, seed = 0) {
  const source = new T.IcosahedronGeometry(radius, detail);
  source.deleteAttribute("normal");
  source.deleteAttribute("uv");
  const g = mergeVertices(source),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / radius,
      y = p.getY(i) / radius,
      z = p.getZ(i) / radius;
    const r =
      radius *
      (0.985 +
        0.073 * Math.sin(4 * x + 2 * y + seed) * Math.cos(5 * z - y) +
        0.032 * Math.cos(11 * y + 3 * x));
    p.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  return g;
}

// Six inset planes, twelve edge bevels and eight corner triangles.
// Independent normals on the insets keep the main walls planar.
export function bevel(radius = 0.035) {
  const positions = [],
    normals = [],
    indices = [];
  const at = (signs, axis) =>
    3 *
      ((signs[0] > 0 ? 1 : 0) +
        (signs[1] > 0 ? 2 : 0) +
        (signs[2] > 0 ? 4 : 0)) +
    axis;
  function face(a, b, c, d) {
    const point = (i) => new T.Vector3().fromArray(positions, i * 3);
    const normal = point(b)
      .sub(point(a))
      .cross(point(c).sub(point(a)));
    if (normal.dot(point(a)) < 0) {
      indices.push(a, c, b);
      if (d != null) indices.push(a, d, c);
    } else {
      indices.push(a, b, c);
      if (d != null) indices.push(a, c, d);
    }
  }
  const corners = Array.from({ length: 8 }, (_, i) =>
    [1, 2, 4].map((k) => (i & k ? 1 : -1)),
  );
  for (const s of corners) {
    for (let i = 0; i < 3; i++) {
      positions.push(...s.map((v, k) => v * (k === i ? 0.5 : 0.5 - radius)));
      normals.push(...s.map((v, k) => (k === i ? v : 0)));
    }
    face(at(s, 0), at(s, 1), at(s, 2));
  }
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3,
      k = (i + 2) % 3;
    for (const s of corners) {
      const flip = (...axes) => s.map((v, a) => (axes.includes(a) ? -v : v));
      if (s[i] < 0) face(at(s, j), at(s, k), at(flip(i), k), at(flip(i), j));
      if (s[j] < 0 && s[k] < 0)
        face(at(s, i), at(flip(j), i), at(flip(j, k), i), at(flip(k), i));
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

export function stitch(g, columns, rows) {
  const p = g.attributes.position;
  const v = new T.Vector3(),
    w = new T.Vector3();
  for (let j = 0; j < rows; j++) {
    const i = j * (columns + 1);
    p.copyAt(i + columns, p, i);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let j = 0; j < rows; j++) {
    const i = j * (columns + 1);
    v.fromBufferAttribute(n, i)
      .add(w.fromBufferAttribute(n, i + columns))
      .normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    n.copyAt(i + columns, n, i);
  }
}

// Grow only the visual horizon. The playable surface keeps its exact triangle
// diagonal and collision heights. Copy the boundary attributes bit for bit.
export function horizonApron(land, half, span, sea) {
  const { position: p, color: c, normal: n, uv } = land.attributes;
  const side = Math.sqrt(p.count) - 1,
    stride = side + 1;
  const edge = [];
  for (let j = 0; j < side; j++) edge.push(j);
  for (let j = 0; j < side; j++) edge.push(j * stride + side);
  for (let j = 0; j < side; j++) edge.push(p.count - 1 - j);
  for (let j = 0; j < side; j++) edge.push((side - j) * stride);
  const v = [],
    rgb = [],
    st = [],
    ids = [],
    L = edge.length;
  for (const extra of [0, 0.045, 0.18, 0.43, 0.74, 1.05]) {
    for (const i of edge) {
      const x = p.getX(i),
        z = p.getZ(i);
      const drop = T.MathUtils.smoothstep(extra, 0, 1);
      const end = sea ? -10 : -0.075 * half;
      v.push(
        x * (1 + extra),
        T.MathUtils.lerp(p.getY(i), end, drop),
        z * (1 + extra),
      );
      st.push(uv.getX(i) + (x * extra) / span, uv.getY(i) - (z * extra) / span);
      rgb.push(c.getX(i), c.getY(i), c.getZ(i));
      if (extra) {
        const k = v.length / 3 - 1,
          next = k % L === L - 1 ? k + 1 - L : k + 1;
        ids.push(k - L, next - L, k, k, next - L, next);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(st, 2));
  g.setIndex(ids);
  g.computeVertexNormals();
  edge.forEach((i, j) => g.attributes.normal.copyAt(j, n, i));
  return g;
}

// Broken rock for close range. Planar cuts give the flat faces and hard
// edges of fractured stone, then finer noise weathers them. The form stays
// star-shaped about its centre and inside the radius of the plain boulder.
export function crag(radius, detail, seed = 0, layered = false) {
  const source = new T.IcosahedronGeometry(radius, detail);
  source.deleteAttribute("normal");
  source.deleteAttribute("uv");
  const g = mergeVertices(source, 1e-5),
    p = g.attributes.position,
    v = new T.Vector3();
  const cuts = [];
  let mean = 0;
  let state = Math.imul(seed + 7, 1664525) + 1013904223;
  const random = () =>
    ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 15; i++) {
    const z = random() * 2 - 1,
      a = random() * Math.PI * 2,
      q = Math.sqrt(1 - z * z);
    cuts.push([
      new T.Vector3(q * Math.cos(a), z * 0.8, q * Math.sin(a)).normalize(),
      0.87 + random() * 0.12,
    ]);
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const { x, y, z } = v;
    let r =
      1.015 +
      0.05 * Math.sin(4 * x + 2 * y + seed) * Math.cos(5 * z - y) +
      0.02 * Math.cos(11 * y + 3 * x);
    for (const [n, d] of cuts) {
      const along = v.dot(n);
      if (along > 0.05) r = Math.min(r, d / along);
    }
    // Ledges of harder and softer beds in the sandstone parks.
    if (layered) {
      const bed = y * 7.5 + 0.35 * Math.sin(3 * x + 2 * z + seed);
      const f = bed - Math.floor(bed);
      r *= 0.955 + 0.05 * T.MathUtils.smoothstep(f, 0.1, 0.45) * (1 - T.MathUtils.smoothstep(f, 0.8, 1));
    }
    r *=
      1 +
      0.014 * Math.sin(17 * x + 9 * z + seed) * Math.sin(15 * y - 8 * z) +
      0.007 * Math.sin(37 * x - 21 * y) * Math.cos(33 * z + 11 * x);
    p.setXYZ(i, x * r, y * r, z * r);
    mean += r / p.count;
  }
  // Keep the average size and the limits of the plain boulder, because the
  // collision shapes were fitted to that. Rocks look different, not smaller.
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const r = v.length(),
      k = T.MathUtils.clamp((r * 0.985) / mean, 0.885, 1.085) / r;
    v.multiplyScalar(k * radius);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// A standing rock: full width from the ground to a harder cap, with worn beds,
// a narrower neck and upright joints. It fills its collision box better than a
// stretched boulder, which met the ground at a point. Unit size, centred.
export function pillar(detail, seed = 0, layered = false) {
  const source = new T.IcosahedronGeometry(1, detail);
  source.deleteAttribute("normal");
  source.deleteAttribute("uv");
  const g = mergeVertices(source, 1e-5),
    p = g.attributes.position;
  const step = (x, a, b) => T.MathUtils.smoothstep(x, a, b);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      up = p.getY(i);
    const rho = Math.hypot(x, z),
      full = (rho ** 4 + up ** 4) ** -0.25,
      y = up * full;
    const angle = Math.atan2(z, x);
    let wide = 0.94;
    const bed = y * 5.3 + 0.35 * Math.sin(angle * 2 + seed) + 0.4 * Math.sin(y * 9 + seed),
      f = bed - Math.floor(bed);
    wide -= (layered ? 0.13 : 0.05) * (1 - step(f, 0.05, 0.4) * (1 - step(f, 0.82, 1)));
    wide -= (layered ? 0.2 : 0.08) * step(y, -0.25, 0.42) * (1 - step(y, 0.52, 0.66));
    wide -= 0.07 * (1 - Math.abs(Math.sin(angle * 2.5 + seed + y * 0.7))) ** 3;
    wide += 0.05 * Math.sin(angle * 3 + y * 4 + seed) + 0.02 * Math.sin(angle * 11 - y * 13);
    wide = Math.min(1, wide) * 0.53;
    // The foot runs on below the ground, so no gap opens on a steep slope.
    const root = y < -0.55 ? (y + 0.55) * 0.9 : 0;
    p.setXYZ(i, x * full * wide, y * 0.5 + root + 0.012 * Math.sin(5 * x + 4 * z + seed), z * full * wide);
  }
  g.computeVertexNormals();
  return g;
}
