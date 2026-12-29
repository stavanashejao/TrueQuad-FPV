import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
const pi = Math.PI;
// The mesh faces +Z locally and is turned by pi on the simulated body.
export function rotorPose(drone, s) {
  drone.userData.rotors.forEach((obj, j) => {
    const i = [2, 1, 3, 0][j],
      loss = s.damage[i];
    obj.rotation.y = s.rotorPhase[i];
    obj.visible = loss < 1;
    obj.material.opacity = 0.24 * (1 - loss) * Math.min(1, s.rps[i] / 60);
    for (const [k, blade] of obj.children.entries()) {
      const remain =
        1 - Math.min(1, Math.max(0, loss * obj.children.length - k));
      blade.visible = remain > 0;
      blade.scale.set(Math.sqrt(remain), 1, Math.sqrt(remain));
      blade.material.opacity = 0.88 - 0.57 * Math.min(1, s.rps[i] / 60);
      blade.material.color.setHex(
        remain < 1 ? 0xffbb55 : drone.userData.accent,
      );
    }
  });
}
export function craft(c) {
  const drone = new T.Group(),
    parts = new Map(),
    dark = 0x121924,
    carbon = 0x283342,
    metal = 0x697485,
    accent = c.accent ?? 0xff5015,
    led = c.led ?? 0xff3400;
  drone.userData.accent = accent;
  function add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(g);
  }
  function box(x, y, z, w, h, d, col, ry = 0, rx = 0, rz = 0) {
    add(new T.BoxGeometry(w, h, d), col, x, y, z, rx, ry, rz);
  }
  function tube(x, y, z, r, h, col, front = false, n = 32) {
    add(new T.CylinderGeometry(r, r, h, n), col, x, y, z, front ? pi / 2 : 0);
  }
  function ring(x, y, z, r, w, col) {
    add(new T.TorusGeometry(r, w, 6, 56), col, x, y, z, pi / 2);
  }
  let a = c.duct ? 0.99 : 1.08;
  for (let i of [-1, 1])
    for (let j of [-1, 1]) {
      let x = a * i * ((c.aspect ?? 1) + j * (c.sweep || 0)),
        z = a * j * Math.sqrt(2 - (c.aspect ?? 1) ** 2);
      if (c.led) ring(x, 0.067, z, 0.228, 0.022, led);
      box(
        x / 2,
        -0.075,
        z / 2,
        0.23,
        0.12,
        Math.hypot(x, z),
        carbon,
        Math.atan2(x, z),
      );
      if (c.duct) {
        add(
          new T.CylinderGeometry(0.961, 0.944, 0.31, 60, 1, true),
          dark,
          x,
          -0.06,
          z,
        );
        ring(x, 0.087, z, 0.947, 0.042, carbon);
        ring(x, 0.097, z, 0.955, 0.018, accent);
        ring(x, -0.205, z, 0.935, 0.028, carbon);
        ring(x, -0.099, z, 0.952, 0.019, accent);
        ring(x, -0.09, z, 0.957, 0.008, led);
        for (let k = 0; k < 4; k++) {
          let t = (k * pi) / 2;
          box(
            x + 0.49 * Math.sin(t),
            -0.16,
            z + 0.49 * Math.cos(t),
            0.066,
            0.049,
            0.92,
            carbon,
            t,
          );
        }
      }
      tube(x, 0, z, 0.225, 0.27, dark);
      tube(x, 0.099, z, 0.21, 0.065, metal);
      tube(x, 0.135, z, 0.184, 0.035, accent);
      const disc = new T.Mesh(
        new T.CylinderGeometry(0.9, 0.9, 0.017, 40),
        new T.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        }),
      );
      disc.position.set(x, 0.19, z);
      drone.add(disc);
      for (let k = 0; k < (c.blades || 3); k++) {
        let t = (k * pi * 2) / (c.blades || 3) + i * j * 0.77;
        let blade = new T.Shape();
        blade.moveTo(-0.06, 0);
        blade.bezierCurveTo(-0.15, 0.35, -0.04, 0.76, 0.12, 0.855);
        blade.lineTo(0.25, 0.845);
        blade.bezierCurveTo(0.14, 0.59, 0.17, 0.22, 0.06, 0);
        let foil = new T.ExtrudeGeometry(blade, {
          depth: 0.024,
          bevelEnabled: false,
        });
        foil.rotateX(pi / 2);
        foil.rotateZ(0.21 * i * j);
        foil.rotateY(t);
        disc.add(
          new T.Mesh(
            foil,
            new T.MeshBasicMaterial({
              color: accent,
              transparent: true,
              opacity: 0.31,
              depthWrite: false,
            }),
          ),
        );
      }
      tube(x, 0.192, z, 0.137, 0.094, dark);
      tube(x, 0.248, z, 0.068, 0.03, metal, false, 6);
      tube(x, 0.267, z, 0.038, 0.018, dark, false, 6);
      box(i * 0.346, 0.162, j * 0.61, 0.065, 0.47, 0.074, accent);
      tube(i * 0.346, 0.419, j * 0.61, 0.045, 0.04, metal, false, 6);
    }
  box(0, -0.13, 0, 0.74, 0.126, 1.94, dark);
  box(0, 0.142, 0, 0.64, 0.38, 1.55, carbon);
  for (let y of [0.04, 0.18, 0.34]) box(0, y, 0, 0.82, 0.044, 1.53, dark);
  for (let i of [-1, 1]) {
    for (let k = 0; k < 6; k++)
      box(
        0.419 * i,
        0.24,
        k * 0.115 - 0.38,
        0.027,
        0.056,
        0.061,
        k === 0 ? led : metal,
      );
    box(i * 0.33, 0.28, 0.95, 0.087, 0.65, 0.59, accent, 0, -0.22);
    box(i * 0.34, 0.28, 1.2, 0.09, 0.54, 0.065, carbon, 0, -0.22);
    box(i * 0.4, 0.2, -0.63, 0.04, 0.07, 0.28, led);
    box(i * 0.31, 0.55, -1.08, 0.047, 1.16, 0.047, dark, 0, -0.53, -i * 0.35);
    box(
      i * 0.49,
      1.015,
      -1.36,
      0.097,
      0.26,
      0.095,
      accent,
      0,
      -0.53,
      -i * 0.35,
    );
  }
  box(0, 0.33, 0.94, 0.58, 0.54, 0.47, dark);
  for (let [r, z, col] of [
    [0.27, 1.17, carbon],
    [0.24, 1.23, dark],
    [0.216, 1.26, metal],
    [0.205, 1.29, dark],
    [0.159, 1.31, 0x193356],
    [0.106, 1.33, 0x060819],
  ])
    tube(0, 0.33, z, r, 0.047, col, true);
  tube(-0.063, 0.399, 1.36, 0.038, 0.008, 0xb0dfff, true);
  box(0, 0.582, -0.13, 0.59, 0.418, 1.29, carbon);
  for (let i of [-1, 1]) {
    box(0.288 * i, 0.59, -0.13, 0.036, 0.32, 1.22, dark);
    box(i * 0.255, 0.79, -0.13, 0.045, 0.02, 1.23, accent);
  }
  for (let z of [-0.48, 0.2]) {
    box(0, 0.612, z, 0.656, 0.447, 0.186, dark);
    box(0, 0.84, z, 0.49, 0.012, 0.098, accent);
  }
  for (let k = 0; k < 5; k++)
    box(0, 0.8, -0.29 + k * 0.057, 0.32, 0.02, 0.025, metal);
  if (c.gps) box(0, 0.35, -1.04, 0.39, 0.11, 0.4, 0xf6d495);
  for (let [col, geo] of parts) {
    let mat = new T.MeshStandardMaterial({
      color: col,
      metalness: 0.32,
      roughness: 0.48,
      side: T.DoubleSide,
      emissive: col === led ? col : col === accent ? col : 0,
      emissiveIntensity: col === led ? 1.4 : 0.56,
    });
    drone.add(new T.Mesh(mergeGeometries(geo), mat));
  }
  drone.userData.rotors = drone.children.slice(0, 4);
  return drone;
}
