// Synthetic local park actors. A single seed-independent schedule can be
// sampled from collision, the camera or a replay without advancing animation.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parks } from "./catalog.js";
import { carBody, painter, person, softBox } from "./figure.js";
import { swell, vehicleContact } from "./traffic.js";
const pi = Math.PI;
const palette = {
  red: 0xd95021,
  orange: 0xff851d,
  white: 0xf3eee0,
  carbon: 0x1a2634,
  black: 0x161822,
  skin: 0xb56a47,
  blue: 0x159386,
  yellow: 0xffbf17,
};
function model(type) {
  const parts = [];
  function shape(g, x, y, z, c, r = 0) {
    if (g.index) g = g.toNonIndexed();
    g.rotateZ(r);
    g.translate(x, y, z);
    g.deleteAttribute("uv");
    const colors = new Float32Array(g.attributes.position.count * 3),
      t = new T.Color(palette[c] ?? c);
    for (let k = 0; k < colors.length; k += 3) t.toArray(colors, k);
    g.setAttribute("color", new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const box = (x, y, z, w, h, d, c, a) =>
    shape(Math.min(w, h, d) > 0.05 ? softBox(w, h, d, 0.05) : new T.BoxGeometry(w, h, d), x, y, z, c, a);
  const wheel = (x, y, z, r, width) =>
    shape(
      new T.CylinderGeometry(r, r, width, 28).rotateX(pi / 2),
      x,
      y,
      z,
      "black",
    );
  if (type === "cabin") {
    box(0, 0, 0, 3, 2.5, 2.7, "red");
    box(0, 0.34, 0, 3.04, 1.35, 2.74, "carbon");
    for (let j = -1; j < 2; j++) box(j, 0.34, 0, 0.08, 1.38, 2.8, "white");
    box(0, 2, 0, 0.19, 1.8, 0.18, "black");
    box(0, 2.9, 0, 1.6, 0.3, 0.48, "carbon");
  } else if (type === "roadster") {
    parts.push(carBody({ length: 4.3, width: 1.86, height: 1.3, paint: palette.orange }));
  } else {
    const ride = type === "bike" || type === "moto",
      surf = type === "surfer";
    // People face +Z in the figure, and transport moves along +X.
    const d = painter(),
      moto = type === "moto";
    if (ride) {
      const axle = 0.35;
      for (const s of [-1, 1]) {
        const x = s * (moto ? 0.68 : 0.55);
        d.add(new T.TorusGeometry(0.3, moto ? 0.052 : 0.028, 12, 40), palette.black, x, axle, 0);
        d.add(new T.TorusGeometry(0.262, 0.011, 8, 40), 0xb9bec2, x, axle, 0);
        for (let k = 0; k < 9; k++) {
          const q = (k * pi) / 9;
          d.rod([x - 0.26 * Math.cos(q), axle - 0.26 * Math.sin(q), 0], [x + 0.26 * Math.cos(q), axle + 0.26 * Math.sin(q), 0], 0.003, 0.003, 0x9aa0a4);
        }
        d.add(new T.CylinderGeometry(0.03, 0.03, 0.09, 16).rotateX(pi / 2), 0x6a7278, x, axle, 0);
      }
      const r = moto ? 0.032 : 0.021,
        head = [moto ? 0.42 : 0.36, 0.9, 0],
        crank = [-0.06, 0.37, 0],
        seat = [-0.24, 0.8, 0],
        fork = moto ? 0.68 : 0.55,
        frame = moto ? palette.red : palette.yellow;
      d.rod(crank, head, r, r, frame);
      d.rod(crank, seat, r, r, frame);
      d.rod(seat, head, r, r, frame);
      for (const s of [-1, 1]) {
        d.rod([-fork, axle, s * 0.06], crank, r * 0.7, r * 0.7, frame);
        d.rod([-fork, axle, s * 0.06], seat, r * 0.6, r * 0.6, frame);
        d.rod([fork, axle, s * 0.06], [head[0], head[1] + 0.02, s * 0.05], r * 0.8, r * 0.9, 0x2b3036);
      }
      d.rod([0.34, 1.04, -0.33], [0.34, 1.04, 0.33], 0.014, 0.014, palette.black);
      d.rod([0.34, 1.04, 0], head, 0.018, 0.018, palette.black);
      if (moto) {
        const side = new T.Vector3(0, 0, 1);
        d.ball(0, 0.47, 0, 0.19, 0.17, 0.12, 0x555c62);
        d.skin([[0.36, 0.83, 0, 0.1, 0.06], [0.2, 0.84, 0, 0.13, 0.11], [0, 0.79, 0, 0.09, 0.07]], palette.red, { side });
        d.skin([[0.05, 0.83, 0, 0.09, 0.045], [-0.3, 0.83, 0, 0.11, 0.05], [-0.68, 0.9, 0, 0.07, 0.03]], palette.black, { side });
        d.skin([[0.94, 0.74, 0, 0.05, 0.012], [0.7, 0.78, 0, 0.07, 0.014], [0.46, 0.76, 0, 0.05, 0.012]], palette.white, { side });
        d.skin([[-0.5, 0.86, 0, 0.07, 0.014], [-0.95, 0.94, 0, 0.05, 0.01]], palette.white, { side });
      } else d.skin([[-0.16, 0.87, 0, 0.03, 0.02], [-0.33, 0.87, 0, 0.07, 0.028]], palette.black, { side: new T.Vector3(0, 0, 1) });
    } else if (surf) {
      const side = new T.Vector3(0, 0, 1);
      d.skin([[1.15, 0.15, 0, 0.03, 0.014], [0.8, 0.08, 0, 0.19, 0.028], [0.1, 0.05, 0, 0.27, 0.034], [-0.7, 0.06, 0, 0.22, 0.028], [-1.08, 0.09, 0, 0.1, 0.014]], palette.yellow, { side, around: 24 });
      d.skin([[1.02, 0.142, 0, 0.016, 0.012], [0.1, 0.085, 0, 0.018, 0.008], [-1, 0.11, 0, 0.014, 0.01]], palette.white, { side, around: 12 });
    }
    const body = painter();
    const look = { skin: palette.skin, cloth: ride ? palette.orange : palette.blue, trousers: 0x242f3b, shoe: 0x2e3238 };
    if (ride)
      // Seated, hands on the bar, one foot down and one up.
      person(body, {
        ...look, hip: [0, 0.98, -0.25], chest: [0, 1.3, 0.02], head: [0, 1.56, 0.17],
        knees: [[0.15, 0.66, 0.1], [-0.15, 0.82, 0.14]], feet: [[0.13, 0.22, -0.02], [-0.13, 0.42, -0.06]],
        elbows: [[0.3, 1.1, 0.16], [-0.3, 1.1, 0.16]], hands: [[0.27, 1.05, 0.34], [-0.27, 1.05, 0.34]],
      });
    else if (surf) {
      // Side-on crouch with the arms out for balance.
      person(body, {
        ...look, cloth: 0x1d3a4a, trousers: 0x1d3a4a, shoe: palette.skin, hair: 0x2c1c12,
        hip: [0, 0.72, -0.08], chest: [0.04, 1.06, 0.08], head: [0.08, 1.35, 0.12],
        knees: [[0.34, 0.5, 0.14], [-0.3, 0.46, 0.16]], feet: [[0.36, 0.09, -0.03], [-0.4, 0.09, -0.03]],
        elbows: [[0.42, 1.06, 0.12], [-0.36, 1.12, 0.06]], hands: [[0.68, 1.04, 0.2], [-0.6, 1.2, 0.1]],
      });
    } else {
      person(body, {
        ...look, hair: 0x3a2618, hood: true,
        knees: [[0.11, 0.52, 0.12], [-0.11, 0.52, -0.02]], feet: [[0.12, 0, 0.16], [-0.12, 0.04, -0.22]],
        elbows: [[0.25, 1.1, -0.06], [-0.25, 1.1, 0.04]], hands: [[0.24, 0.9, 0.1], [-0.24, 0.98, 0.24]],
      });
      body.skin([[0, 1.02, -0.19, 0.13, 0.08], [0, 1.2, -0.21, 0.16, 0.1], [0, 1.46, -0.17, 0.12, 0.07]], palette.orange, { around: 24, fold: 0.004, cloth: 0.8 });
      body.rod([-0.18, 1.5, -0.2], [0.18, 1.5, -0.2], 0.065, 0.065, 0x5d6a3c);
    }
    if (ride) {
      // Helmet with a peak, and a visor band.
      body.skin([[0, 1.6, 0.14, 0.1, 0.13], [0, 1.66, 0.13, 0.105, 0.135], [0, 1.72, 0.12, 0.075, 0.1]], palette.yellow, { around: 24, steps: 6 });
      body.skin([[0, 1.655, 0.25, 0.085, 0.01], [0, 1.66, 0.34, 0.06, 0.007]], palette.black);
    }
    const human = body.merge();
    human.rotateY(surf ? 0 : pi / 2);
    parts.push(human);
    const machine = ride || surf ? d.merge() : null;
    if (machine) parts.push(machine);
  }
  const geometry = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const body = new T.Mesh(
    geometry,
    new T.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.48,
      clearcoat: type === "roadster" ? 0.93 : 0.1,
    }),
  );
  body.name = "Moving transport";
  return body;
}
export function parkLife(scene, id, fleet, ground, surface=swell) {
  const subjects = {},
    more = [];
  if (fleet)
    for (const a of fleet.actors) {
      const name = a.id.includes("ferry")
        ? "ferry"
        : a.id.includes("speedboat")
          ? "speedboat"
          : a.id.includes("rally")
            ? "rally"
            : "train";
      subjects[name] = a;
    }
  const make = (key, name, rate, w, h, d) => {
    const site = parks[id].districts.find((b) => b.name === name);
    const { x, y, z } = site,
      group = model(key),
      v = new T.Vector3();
    const a = {
      x,
      y,
      z,
      id: key,
      height: key === "cabin" ? 0 : h * 0.66,
      rx: 100,
      rz: key === "surfer" ? 235 : 95,
      speed: rate,
      position: new T.Vector3(),
      velocity: new T.Vector3(),
      body: [[0, key === "cabin" ? 0 : h / 2, 0, w, h, d]],
      place(t, out) {
        const u = t * rate,
          c = Math.cos(u),
          s = Math.sin(u);
        if (key === "cabin") return out.set(x + s * 67, y + 13, z + 14);
        if (key === "hiker") return out.set(x - 52, y, z + 21);
        if (key === "surfer") {
          const px = x + 65 * s,
            pz = z + 220 + 12 * Math.cos(2 * u);
          return out.set(px, surface(px, pz, t) + 0.17, pz);
        }
        if (key === "roadster") return out.set(x + 66 * s, y, z + 44 * c);
        const px = x + 62 * s,
          pz = z + 61 * c + 8 * Math.sin(3 * u);
        const jump = key === "bike" ? 0.84 : 3.8;
        return out.set(
          px,
          ground(px, pz) + Math.max(0, Math.cos(3 * u)) ** 3 * jump,
          pz,
        );
      },
      pose(t) {
        this.place(t, this.position);
        this.velocity
          .subVectors(this.place(t + 0.002, v), this.position)
          .multiplyScalar(500);
        this.yaw =
          key === "cabin" ? 0 : Math.atan2(-this.velocity.z, this.velocity.x);
        this.cos = Math.cos(this.yaw);
        this.sin = Math.sin(this.yaw);
        this.spin = 0;
        const turn = ((t * rate) / (2 * pi)) % 1;
        this.phaseIndex =
          key === "moto"
            ? Math.cos(3 * t * rate) > 0.65
              ? 1
              : Math.sin(3 * t * rate) > 0
                ? 2
                : 0
            : Math.floor(3 * turn);
        return this;
      },
    };
    a.group = group;
    scene.add(group);
    more.push(a.pose(0));
    subjects[key] = a;
  };
  if (id === 0) {
    make("bike", "Switchback Bowl", 0.18, 1.9, 1.95, 0.6);
    make("cabin", "Gondola Base", 0.105, 3, 2.5, 2.7);
    make("hiker", "Lakeside Camp", 0, 0.55, 1.75, 0.62);
  } else if (id === 1) make("moto", "Coyote Jump Park", 0.245, 2.1, 2, 0.68);
  else {
    make("surfer", "Surf Point", 0.19, 2.3, 1.82, 0.58);
    make("roadster", "Ocean Drive", 0.31, 4.3, 1.3, 1.95);
  }
  return {
    subjects,
    probe: (p, r, t, info) => vehicleContact(more, p, r, t, info),
    draw(t, eye) {
      for (const a of more) {
        const g = a.group;
        g.visible = Math.abs(a.x - eye.x) < 620 && Math.abs(a.z - eye.z) < 620;
        if (!g.visible) continue;
        a.pose(t);
        g.position.copy(a.position);
        g.rotation.set(
          0,
          a.id === "cabin" ? 0 : a.yaw,
          a.id === "moto" ? Math.atan2(a.velocity.y, 16) : 0,
          "YXZ",
        );
      }
    },
  };
}
