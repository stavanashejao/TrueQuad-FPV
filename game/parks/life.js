// Synthetic local park actors. A single seed-independent schedule can be
// sampled from collision, the camera or a replay without advancing animation.
import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { parks } from "./catalog.js";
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
    shape(new T.BoxGeometry(w, h, d), x, y, z, c, a);
  const wheel = (x, y, z, r, width) =>
    shape(
      new T.CylinderGeometry(r, r, width, 12).rotateX(pi / 2),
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
    box(0, 0.53, 0, 4.26, 0.68, 1.8, "orange");
    box(-0.24, 1, 0, 2.18, 0.53, 1.55, "carbon");
    box(-0.3, 1.28, 0, 1.77, 0.09, 1.64, "orange");
    box(-1.9, 1, 0, 0.35, 0.13, 2.1, "black");
    for (const s of [-1, 1]) {
      box(2.15, 0.59, s * 0.62, 0.1, 0.16, 0.44, "white");
      box(-2.15, 0.61, s * 0.66, 0.09, 0.2, 0.39, "red");
      for (const x of [-1.35, 1.35]) wheel(x, 0.36, s * 0.88, 0.35, 0.26);
    }
  } else {
    const ride = type === "bike" || type === "moto",
      surf = type === "surfer";
    if (ride) {
      for (let s of [-1, 1]) {
        shape(
          new T.TorusGeometry(0.32, 0.06, 5, 14),
          s * 0.68,
          0.38,
          0,
          "black",
        );
        box(s * 0.45, 0.6, 0, 0.073, 0.75, 0.08, "white", s * 0.61);
      }
      box(0.02, 0.79, 0, 1.28, 0.11, 0.13, "yellow");
      box(0.4, 0.98, 0, 0.08, 0.09, 0.68, "carbon");
      if (type === "moto") {
        box(0, 0.61, 0, 0.78, 0.44, 0.37, "red");
        box(-0.63, 0.85, 0, 0.59, 0.09, 0.25, "white");
      }
    } else if (surf) {
      shape(
        new T.SphereGeometry(1, 15, 6).scale(1.21, 0.08, 0.32),
        0,
        0.07,
        0,
        "yellow",
      );
    }
    const base = ride ? 0.33 : surf ? 0.04 : 0;
    for (const s of [-1, 1]) {
      box(
        s * (surf ? 0.32 : 0.11),
        base + 0.41,
        s * 0.11,
        0.17,
        0.82,
        0.17,
        "carbon",
        s * (surf ? 0.56 : 0.2),
      );
      box(
        ride ? 0.32 : 0,
        base + 1.04,
        s * (surf ? 0.42 : 0.24),
        ride ? 0.61 : 0.14,
        ride ? 0.13 : 0.56,
        surf ? 0.45 : 0.14,
        "skin",
        ride ? -0.36 : 0.06,
      );
    }
    box(
      0,
      base + 1.02,
      0,
      0.43,
      0.62,
      0.5,
      ride ? "orange" : "blue",
      ride ? -0.38 : 0,
    );
    shape(
      new T.SphereGeometry(0.2, 10, 6),
      ride ? 0.16 : 0,
      base + 1.53,
      0,
      "skin",
    );
    shape(
      new T.SphereGeometry(0.23, 10, 6, 0, 2 * pi, 0, 1.57),
      ride ? 0.16 : 0,
      base + 1.56,
      0,
      "yellow",
    );
    if (type === "hiker") box(-0.28, 1, 0, 0.22, 0.64, 0.42, "orange");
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
