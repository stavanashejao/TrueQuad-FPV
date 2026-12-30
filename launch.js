import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Starting points on older maps are scenic camera positions, sometimes
// above water. Search outward for dry ground and a clear vertical exit.
export function launchSite(anchor, ground, detect, heading, indoor = false) {
  let best = null,
    score = Infinity;
  const dx = 1.05 * Math.cos(heading) + 1.65 * Math.sin(heading);
  const dz = 1.65 * Math.cos(heading) - 1.05 * Math.sin(heading);
  for (let ring = 0; ring < 135; ring++) {
    const dist = ring * 4;
    if (best && score < dist) break;
    const count = ring ? Math.ceil(2 * Math.PI * ring) : 1;
    for (let j = 0; j < count; j++) {
      const a = (j * 2 * Math.PI) / count;
      const x = anchor.x + dist * Math.cos(a),
        z = anchor.z + dist * Math.sin(a);
      if (Math.max(Math.abs(x), Math.abs(z)) > (ground.half ?? 1100) - 16) continue;
      const y = ground(x, z);
      if (
        !Number.isFinite(y) ||
        y < 0 ||
        y > (ground.ceiling ?? 980) - 60 ||
        (!indoor && y < 0.2 && y !== 0.01)
      )
        continue;
      const py = ground(x + dx, z + dz);
      if (py < 0 || Math.abs(py - y) > 0.48) continue;
      let slope = 0;
      for (const [u, v] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        slope = Math.max(slope, Math.abs(y - ground(x + u, z + v)));
      if (slope > 0.24 || dist + slope * 360 >= score) continue;
      const clear = (x, y, z, r) => {
        const info = detect({ x, y: y + 1, z }, r);
        return (
          !info.hit &&
          !info.foliage &&
          info.floor <= y + 0.04 &&
          (indoor || info.ceiling === Infinity)
        );
      };
      if (!clear(x, y, z, 1.25) || !clear(x + dx, py, z + dz, 0.66)) continue;
      let clearAbove = true;
      for (const h of [3, 6, 10, 15]) {
        const info = detect({ x, y: y + h, z }, 2);
        if (info.foliage || (!indoor && info.hit)) {
          clearAbove = false;
          break;
        }
      }
      if (!clearAbove) continue;
      score = dist + slope * 360;
      best = {
        x,
        z,
        y: y + 0.014 + slope * 0.6,
        ground: y,
        pilot: new T.Vector3(x + dx, py, z + dz),
        heading,
      };
    }
  }
  if (!best)
    throw new Error(
      "No open launch site nearby. Choose another starting area.",
    );
  return best;
}

// One vertex-colour batch for the pilot, transmitter and headset. Local +Z
// points toward the launch mat. All dimensions are in metres.
export function pilotModel(link, radio) {
  const pieces = [],
    ink = 0x161f29,
    cloth = 0x263d56,
    shoe = 0x21242a,
    skin = 0xae6947,
    trim = 0xff742e;
  const add = (g, c, x, y, z, rotation) => {
    const geom = g.index ? g.toNonIndexed() : g;
    geom.deleteAttribute("uv");
    if (rotation) geom.applyQuaternion(rotation);
    geom.translate(x, y, z);
    const n = geom.attributes.position.count,
      color = new T.Color(c);
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(rgb, 3 * i);
    geom.setAttribute("color", new T.BufferAttribute(rgb, 3));
    pieces.push(geom);
  };
  const box = (x, y, z, w, h, d, c, r = 0.008) =>
    add(new RoundedBoxGeometry(w, h, d, 1, r), c, x, y, z);
  const ball = (x, y, z, w, h, d, c) =>
    add(new T.SphereGeometry(1, 14, 10).scale(w, h, d), c, x, y, z);
  const segment = (a, b, w, h, c) => {
    const d = new T.Vector3(...b).sub(new T.Vector3(...a));
    add(
      new T.CylinderGeometry(h, w, d.length(), 12),
      c,
      ...a.map((v, i) => (v + b[i]) / 2),
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        d.normalize(),
      ),
    );
  };
  const width = [0.16, 0.195, 0.212][radio],
    tips = link === "Analog" ? 2 : link === "DJI" ? 2 : 4;
  const headset =
    link === "Analog"
      ? 0xebe9df
      : link === "DJI"
        ? 0x4e5660
        : link === "Walksnail"
          ? 0x252631
          : ink;
  const visor = link === "HDZero" ? 0.125 : link === "DJI" ? 0.103 : 0.08;
  // Layered jacket, backpack, collar, head and wraparound strap.
  box(0, 1.21, -0.137, 0.31, 0.45, 0.19, ink, 0.065);
  segment([0, 1, 0], [0, 1.42, 0], 0.17, 0.207, cloth);
  ball(0, 1.405, 0, 0.227, 0.092, 0.166, cloth);
  ball(0, 0.985, 0, 0.174, 0.123, 0.132, ink);
  segment([0, 1.39, 0], [0, 1.56, 0], 0.069, 0.068, skin);
  ball(0, 1.622, 0.013, 0.099, 0.137, 0.108, skin);
  ball(0, 1.552, 0.064, 0.081, 0.077, 0.067, 0x39241f);
  ball(0, 1.707, 0, 0.105, 0.065, 0.111, ink);
  ball(0, 1.647, 0, 0.109, 0.032, 0.117, ink);
  box(0, 1.642, 0.135, 0.216, visor, 0.112, headset, 0.025);
  box(0, 1.642, 0.192, 0.175, visor * 0.64, 0.015, ink);
  box(
    0,
    1.643,
    0.202,
    0.099,
    0.004,
    0.004,
    link === "Walksnail" ? 0x32cdff : trim,
  );
  box(0, 1.647, -0.108, 0.102, 0.06, 0.047, ink);
  // Gimbals and a display in a compact, box or wide transmitter case.
  box(
    0,
    1.143,
    0.333,
    width,
    radio === 0 ? 0.093 : 0.12,
    0.074,
    ink,
    radio === 0 ? 0.036 : 0.014,
  );
  box(0, 1.116, 0.372, radio === 2 ? 0.099 : 0.059, 0.035, 0.004, 0x53969e);
  segment([0, 1.185, 0.314], [0, 1.27, 0.3], 0.005, 0.005, shoe);
  for (const s of [-1, 1]) {
    const x = s * 0.109;
    segment([x, 0.94, 0], [s * 0.147, 0.56, 0.028], 0.094, 0.076, ink);
    ball(s * 0.147, 0.56, 0.028, 0.077, 0.082, 0.078, ink);
    segment(
      [s * 0.147, 0.56, 0.028],
      [s * 0.184, 0.105, -0.014],
      0.076,
      0.055,
      ink,
    );
    box(s * 0.184, 0.069, 0.058, 0.129, 0.112, 0.276, shoe, 0.041);
    box(s * 0.184, 0.018, 0.058, 0.131, 0.032, 0.28, 0xbdbbb4);
    box(s * 0.13, 0.748, 0.093, 0.118, 0.138, 0.047, cloth, 0.013);
    const elbow = [s * 0.263, 1.116, 0.09];
    segment([s * 0.18, 1.407, 0], elbow, 0.081, 0.061, cloth);
    ball(...elbow, 0.061, 0.067, 0.061, cloth);
    segment(elbow, [s * (width / 2 + 0.04), 1.155, 0.282], 0.061, 0.044, cloth);
    segment(
      [s * 0.14, 1.148, 0.264],
      [(s * width) / 2, 1.149, 0.34],
      0.04,
      0.037,
      skin,
    );
    ball((s * width) / 2, 1.15, 0.336, 0.04, 0.053, 0.042, skin);
    segment(
      [(s * width) / 2, 1.18, 0.343],
      [s * width * 0.26, 1.19, 0.365],
      0.016,
      0.012,
      skin,
    );
    segment(
      [s * 0.121, 1.46, 0.072],
      [s * 0.08, 1.22, 0.17],
      0.019,
      0.017,
      ink,
    );
    segment([s * 0.08, 1.22, 0.17], [0, 1.16, 0.306], 0.007, 0.007, trim);
    segment(
      [s * width * 0.24, 1.17, 0.37],
      [s * width * 0.24, 1.17, 0.379],
      0.024,
      0.024,
      0x8796a5,
    );
    segment(
      [s * width * 0.24, 1.17, 0.38],
      [s * width * 0.24, 1.182, 0.403],
      0.005,
      0.004,
      trim,
    );
    box(
      s * 0.056,
      1.65,
      0.201,
      0.032,
      0.02,
      0.009,
      link === "DJI" ? 0x182332 : 0x474a57,
    );
    const tip = [s * (link === "DJI" ? 0.104 : 0.129), 1.74, 0.136];
    segment(
      [s * 0.082, 1.66, 0.127],
      tip,
      0.007,
      link === "DJI" ? 0.017 : 0.008,
      ink,
    );
    if (link !== "DJI") ball(...tip, 0.021, 0.016, 0.02, headset);
    if (tips === 4)
      segment(
        [s * 0.094, 1.645, 0.139],
        [s * 0.132, 1.598, 0.17],
        0.01,
        0.018,
        headset,
      );
  }
  const mesh = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }),
  );
  mesh.name =
    "FPV pilot · " + link + " · " + ["Pocket", "Boxer", "TX16S"][radio];
  return mesh;
}
export function launchScene(scene, site, hw) {
  const pilot = pilotModel(hw?.p.vtx.type ?? "Analog", hw?.p.radio.style ?? 1);
  pilot.position.copy(site.pilot);
  pilot.rotation.y = Math.atan2(site.x - site.pilot.x, site.z - site.pilot.z);
  scene.add(pilot);
  const mat = new T.Group();
  mat.name = "Launch mat";
  mat.position.set(site.x, site.y, site.z);
  mat.rotation.y = site.heading;
  const paint = (geo, c, y) => {
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: c }));
    m.position.y = y;
    mat.add(m);
    return m;
  };
  paint(
    new T.CylinderGeometry(0.57, 0.595, site.y - site.ground + 0.04, 64),
    0xe65d1b,
    -(site.y - site.ground + 0.04) / 2,
  );
  paint(new T.RingGeometry(0.48, 0.507, 64), 0xffffff, 0.001).rotation.x =
    -Math.PI / 2;
  for (const d of [-1, 1])
    paint(new T.BoxGeometry(0.065, 0.002, 0.54), 0xffffff, 0.001).position.x =
      d * 0.14;
  paint(new T.BoxGeometry(0.28, 0.002, 0.065), 0xffffff, 0.001);
  scene.add(mat);
  return { pilot, mat };
}
