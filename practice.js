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
    world.reflect = (_r, _c, _t, _active, sim) => illuminate(sim?.director);
  }
  function box(x, y, z, w, h, d, c, solid = true) {
    let obj = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshLambertMaterial({ color: c }),
    );
    obj.position.set(x, y, z);
    scene.add(obj);
    if (solid) boxes.push([x, y, z, w / 2, h / 2, d / 2]);
  }
  box(0, -0.1, 0, 2500, 0.22, 2500, room ? 0x454f58 : 0x65904a, false);
  if (room) {
    for (let sign of [-1, 1]) {
      box(0, 6, 30 * sign, 41, 12, 0.4, 0x687684);
      box(sign * 20, 6, 0, 0.4, 12, 60, 0x3d5165);
      for (let z = -27; z < 30; z += 6)
        box(19.7 * sign, 6, z, 0.2, 11, 0.24, 0x8599a7, false);
      box(0, 2, 29.7 * sign, 39, 0.35, 0.12, 0xff6727, false);
    }
    box(0, 12, 0, 41, 0.5, 60, 0x35414c);
    for (let z = -24; z < 29; z += 8)
      box(0, 11.68, z, 32, 0.1, 0.6, 0xfaf5e2, false);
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
