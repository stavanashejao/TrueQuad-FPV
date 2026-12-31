import { skyLighting } from "./weather-view.js";
import * as T from "three";
export function practice(scene, room) {
  const { Vector3: V } = T;
  const ground = () => 0.01,
    boxes = [];
  const world = { items: [], stones: [], dispose() {}, reflect() {} };
  const land = { ground };
  scene.background = new T.Color(room ? 0x202833 : 0x9accfa);
  scene.fog = new T.Fog(scene.background, 60, 230);
  const fill = new T.HemisphereLight(0xf9faff, 0x847862, 2.1);
  scene.add(fill);
  const sun = new T.DirectionalLight(0xffe6c0, 1.6);
  sun.position.set(4, 8, 3);
  scene.add(sun);
  if (!room) {
    const illuminate = skyLighting(scene, sun, fill);
    world.reflect = (_r, _c, _t, _active, sim) =>
      illuminate(sim?.director, sim?.o?.night);
  }
  const batches = new Map();
  function box(x, y, z, w, h, d, c, solid = true, glow = false) {
    const key = glow ? "neon" : "paint";
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push([x, y, z, w, h, d, c]);
    if (solid) boxes.push([x, y, z, w / 2, h / 2, d / 2]);
  }
  box(0, -0.1, 0, 2500, 0.22, 2500, room ? 0x263c55 : 0x639b46, false);
  if (room) {
    for (let sign of [-1, 1]) {
      box(0, 6, 30 * sign, 41, 12, 0.4, 0x394963);
      box(sign * 20, 6, 0, 0.4, 12, 60, 0x223550);
      const neon = sign > 0 ? 0xff6426 : 0x26e1ff;
      for (let z = -27; z < 30; z += 6) {
        box(19.7 * sign, 6, z, 0.2, 11, 0.24, 0x627392, false);
        box(19.55 * sign, 6, z, 0.1, 6, 0.12, neon, false, true);
        box(sign * 17, 0.038, z, 1.2, 0.01, 0.4, neon, false, true);
        box(sign * 12, 11.65, z, 0.07, 0.08, 4, neon, false, true);
      }
      for (const y of [1, 9])
        box(sign * 19.55, y, 0, 0.05, 0.09, 59, neon, false, true);
      for (const x of [-13, -8, 8, 13])
        box(
          x,
          6,
          29.69 * sign,
          0.14,
          8,
          0.08,
          x > 0 ? 0xff6c1e : 0x25ddff,
          false,
          true,
        );
      for (const x of [3, 15])
        box(x * sign, 0.03, 0, 0.12, 0.01, 59, neon, false, true);
      box(0, 2, 29.7 * sign, 39, 0.35, 0.12, 0xff6727, false);
    }
    box(0, 12, 0, 41, 0.5, 60, 0x35414c);
    for (let z = -24; z < 29; z += 8)
      box(0, 11.68, z, 32, 0.1, 0.6, 0xfff6e6, false, true);
  }
  const grid = new T.GridHelper(
    room ? 60 : 320,
    room ? 30 : 80,
    0xe58e38,
    room ? 0x92a3ab : 0x8ca16d,
  );
  grid.position.y = 0.025;
  scene.add(grid);
  const sites = [
    [-12, -18],
    [12, -18],
    [12, 14],
    [-12, 14],
  ].map(([x, z], i) => {
    box(x, 1, z, 1.2, 2, 1.2, 0xf06827);
    box(x, 1.8, z, 1.25, 0.25, 1.25, 0xeeeeef, false);
    return { name: "Pylon " + (i + 1), p: new V(x, 3, z) };
  });
  // Two draw calls for all painted geometry and light strips.
  for (const [key, items] of batches) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(),
      key === "neon" ? new T.MeshBasicMaterial() : new T.MeshLambertMaterial(),
      items.length,
    );
    const matrix = new T.Matrix4();
    items.forEach(([x, y, z, w, h, d, c], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(w, h, d).setPosition(x, y, z));
      mesh.setColorAt(i, new T.Color(c));
    });
    scene.add(mesh);
  }
  return {
    weather: {
      name: room ? "Indoor gym" : "Open field",
      speed: room ? 0 : 3,
      az: 0,
      alt: 120,
      indoor: room,
    },
    land,
    world,
    stuff: { boxes, blades: [] },
    path: { sites, start: new V(0, 4, 7), markers: [], pad: new V(0, 0.01, 0) },
  };
}
