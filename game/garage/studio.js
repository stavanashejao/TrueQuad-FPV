// Photo-studio surroundings for metal and lacquer to reflect. Built from a few
// glowing panels once per renderer, so nothing is downloaded.
import * as T from "three";
const rooms = new WeakMap();
function bake(renderer, outdoors) {
  const room = new T.Scene(), parts = [];
  const add = (g, color, side = T.FrontSide) => {
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ color, side }));
    parts.push(m);
    room.add(m);
    return m;
  };
  const panel = (x, y, z, w, h, level, tint = [1, 1, 1]) => {
    const m = add(new T.PlaneGeometry(w, h), new T.Color(...tint.map((v) => v * level)), T.DoubleSide);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
  };
  const dome = new T.SphereGeometry(20, 32, 20), c = new Float32Array(dome.attributes.position.count * 3);
  const low = outdoors ? [0.13, 0.125, 0.09] : [0.035, 0.038, 0.045];
  const mid = outdoors ? [0.62, 0.7, 0.78] : [0.13, 0.145, 0.17];
  const high = outdoors ? [0.3, 0.48, 0.8] : [0.3, 0.33, 0.38];
  for (let i = 0; i < c.length / 3; i++) {
    const y = dome.attributes.position.getY(i) / 20, t = Math.min(1, Math.abs(y) * (y < 0 ? 5 : 1.4));
    for (let k = 0; k < 3; k++) c[i * 3 + k] = mid[k] + ((y < 0 ? low : high)[k] - mid[k]) * t;
  }
  dome.setAttribute("color", new T.BufferAttribute(c, 3));
  const sky = add(dome, 0xffffff, T.BackSide);
  sky.material.vertexColors = true;
  if (outdoors) panel(-7, 13, 5, 2.4, 2.4, 46, [1, 0.95, 0.86]);
  else {
    panel(-5, 10, 4, 9, 5, 7.5, [1, 0.97, 0.92]);
    panel(10, 4, -3, 3, 11, 6.5, [0.86, 0.94, 1]);
    panel(-11, 2, -5, 2, 9, 4.2, [0.9, 0.95, 1]);
    panel(2, 3, 13, 9, 1.4, 2.6);
  }
  const maker = new T.PMREMGenerator(renderer);
  const target = maker.fromScene(room, outdoors ? 0.015 : 0.02);
  maker.dispose();
  for (const m of parts) { m.geometry.dispose(); m.material.dispose(); }
  return target.texture;
}
export function surroundings(renderer, outdoors = false) {
  let kept = rooms.get(renderer);
  if (!kept) rooms.set(renderer, (kept = {}));
  return (kept[outdoors ? "sky" : "studio"] ??= bake(renderer, outdoors));
}
// The flying quad reflects the open sky. The strength follows the daylight.
export function outdoorGloss(renderer, scene) {
  let sky;
  scene.traverse((n) => { if (!sky && n.isHemisphereLight) sky = n; });
  let map;
  try { map = renderer?.getContext ? surroundings(renderer, true) : null; } catch { map = null; }
  return (drone) => {
    if (!map || !sky) return;
    const level = Math.min(1.1, 0.42 * sky.intensity * (sky.color.r + sky.color.g + sky.color.b) / 3);
    for (const { material: m } of drone.children) if (m?.userData.role) {
      m.envMap ??= map;
      m.envMapIntensity = level;
    }
  };
}
// Lamps and reflections for the Shop, the menu and the catalogue pictures.
export function light(renderer, scene) {
  scene.environment = surroundings(renderer);
  scene.environmentIntensity = 1.05;
  for (const [color, level, x, y, z] of [
    [0xfff3e2, 2.3, -3, 6, 4], [0xd6ecff, 1.9, 4, 3, -5], [0xffe2c8, 0.55, 4, -3, 3],
  ]) {
    const lamp = new T.DirectionalLight(color, level);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  return true;
}
