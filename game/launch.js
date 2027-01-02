import * as T from "three";
import { painter, person } from "./parks/figure.js";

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
  const d = painter(),
    ink = 0x1b232d,
    cloth = 0x2c4a69,
    denim = 0x2b323d,
    shoe = 0x3a3d44,
    skin = 0xb0724f,
    trim = 0xff742e;
  const { box, ball } = d;
  const segment = (a, b, w, h, c) => d.rod(a, b, w, h, c);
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
  person(d, {
    skin, cloth, trousers: denim, shoe, hair: 0x2a1c15, hood: true,
    knees: [[0.125, 0.52, 0.035], [-0.135, 0.52, 0.02]],
    feet: [[0.14, 0, 0.045], [-0.155, 0, -0.005]],
    elbows: [[0.262, 1.1, 0.085], [-0.262, 1.1, 0.085]],
    hands: [1, -1].map((s) => [s * (width / 2 + 0.012), 1.143, 0.318]),
  });
  // Cap, backpack with a front pocket, and the goggle strap.
  d.skin([[0, 1.69, 0.0, 0.086, 0.106], [0, 1.716, -0.002, 0.086, 0.104], [0, 1.738, -0.006, 0.072, 0.086]], ink, { around: 26, steps: 6 });
  d.skin([[0, 1.694, 0.06, 0.07, 0.012], [0, 1.69, 0.12, 0.062, 0.006], [0, 1.682, 0.16, 0.035, 0.004]], ink, { around: 20 });
  d.skin([[0, 1.02, -0.19, 0.13, 0.07], [0, 1.09, -0.205, 0.152, 0.092], [0, 1.3, -0.2, 0.147, 0.088], [0, 1.43, -0.172, 0.115, 0.06]], 0x252d37, { around: 26, steps: 6, fold: 0.003, cloth: 0.8 });
  d.skin([[0, 1.07, -0.286, 0.105, 0.018], [0, 1.2, -0.288, 0.11, 0.024], [0, 1.25, -0.28, 0.1, 0.014]], 0x313b48, { around: 20, cloth: 0.8 });
  box(0, 1.258, -0.296, 0.17, 0.006, 0.006, trim, 0.002);
  d.add(new T.TorusGeometry(0.09, 0.012, 8, 32, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI).scale(1, 1.9, 1.12).translate(0, 1.645, 0.005), ink);
  box(0, 1.642, 0.135, 0.19, visor, 0.092, headset, 0.03);
  box(0, 1.642, 0.179, 0.165, visor * 0.7, 0.012, 0x10151c, 0.005);
  box(0, 1.643, 0.186, 0.099, 0.004, 0.004, link === "Walksnail" ? 0x32cdff : trim, 0.001);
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
    segment(
      [(s * width) / 2, 1.18, 0.343],
      [s * width * 0.26, 1.19, 0.365],
      0.016,
      0.012,
      skin,
    );
    // Backpack strap over the shoulder, then the lanyard to the radio.
    d.skin([[s * 0.1, 1.44, -0.13, 0.02, 0.008], [s * 0.105, 1.49, -0.02, 0.021, 0.008], [s * 0.112, 1.42, 0.098, 0.021, 0.008], [s * 0.125, 1.27, 0.135, 0.021, 0.008], [s * 0.15, 1.13, 0.09, 0.018, 0.008]], 0x252d37, { around: 12 });
    segment([s * 0.08, 1.33, 0.128], [0, 1.19, 0.31], 0.004, 0.004, trim);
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
      0.187,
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
    d.merge(),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }),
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
