import * as T from "three";
import { parks } from "./catalog.js";

// Y is up. Surface gradients below are evaluated by the rendering shader and
// by the collision code on the same clock. Keep the legacy river flat.
export function swell(x, z, t) {
  const k = Math.min(
    1,
    Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 1150) / 350),
  );
  return (
    k *
    (0.29 * Math.sin(0.032 * x + 0.082 * z - 0.93 * t) +
      0.13 * Math.sin(0.12 * x - 0.05 * z - 1.22 * t) +
      0.21 * Math.sin(0.012 * t))
  );
}
export const swellVertex = `
uniform float clock, surf;
uniform vec2 origin;
varying vec3 pos;
void main(){
  pos=position;
  pos.xz+=origin;
  vec2 p=pos.xz;
  float k=surf*clamp((max(abs(p.x),abs(p.y))-1150.)/350.,0.,1.);
  pos.y=k*(.29*sin(.032*p.x+.082*p.y-.93*clock)+.13*sin(.12*p.x-.05*p.y-1.22*clock)+.21*sin(.012*clock));
  gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;

// A closed-form schedule keeps contacts independent of draw frequency.
// Rail stock shuttles between termini. Vessels follow two separate loops.
export function vehicles(id, path) {
  const train = id < 2;
  const centre = train
    ? id === 0
      ? path.sites[0].p
      : parks[id].districts.find((p) => p.name === "Freight Junction")
    : null;
  const actors = [];
  function actor(key, x, y, z, rx, rz, speed, phase, body) {
    const a = {
      id: key,
      x,
      y,
      z,
      rx,
      rz,
      speed,
      phase,
      body,
      position: new T.Vector3(),
      velocity: new T.Vector3(),
      pad: new T.Vector3(),
      pose(t) {
        const u = t * speed + phase,
          s = Math.sin(u),
          c = Math.cos(u);
        this.position.set(x + rx * s, y, z + rz * c);
        this.velocity.set(rx * speed * c, 0, -rz * speed * s);
        this.yaw = train ? 0 : Math.atan2(rz * s, rx * c);
        this.spin = train
          ? 0
          : (speed * rx * rz) / (rx * rx * c * c + rz * rz * s * s);
        this.cos = Math.cos(this.yaw);
        this.sin = Math.sin(this.yaw);
        if (!train) {
          const p = this.position;
          p.y = y + swell(p.x, p.z, t);
          this.velocity.y =
            (swell(
              p.x + this.velocity.x * 0.005,
              p.z + this.velocity.z * 0.005,
              t + 0.005,
            ) -
              swell(
                p.x - this.velocity.x * 0.005,
                p.z - this.velocity.z * 0.005,
                t - 0.005,
              )) *
            100;
        }
        this.pad.copy(this.position);
        if (key === "coast-ferry")
          this.pad.addScaledVector(
            this.forward.set(this.cos, 0, -this.sin),
            -7,
          ).y += 3;
        return this;
      },
      forward: new T.Vector3(),
    };
    actors.push(a.pose(0));
  }
  if (train) {
    const bodies = [];
    for (let j = -1; j <= 1; j++) bodies.push([j * 13, 1.7, 0, 12.6, 3.4, 3]);
    actor(
      id ? "canyon-ore-shuttle" : "alpine-express",
      centre.x,
      id ? centre.y + centre.rise + 1.9 : 30.05,
      centre.z,
      id ? 34 : 93,
      0,
      id ? 0.18 : 0.125,
      0,
      bodies,
    );
  } else {
    actor("coast-ferry", 1670, 0, 2280, 175, 62, 0.037, 0, [
      [0, 0.9, 0, 39, 4.2, 13],
      [12, 5.4, 0, 9, 4.8, 10],
      [12, 8.7, 0, 1, 1.8, 2],
    ]);
    actor("coast-speedboat", 1610, 0, 1090, 115, 64, 0.16, 0.5, [
      [0, 0.35, 0, 7, 1.5, 2.6],
      [0, 1.5, 0, 3, 0.8, 2],
    ]);
  }
  return actors;
}

export function vehicleContact(actors, p, r, t, info) {
  for (const a of actors) {
    if (
      Math.abs(p.x - a.x) > a.rx + 27 ||
      Math.abs(p.z - a.z) > a.rz + 27 ||
      Math.abs(p.y - a.y) > 13
    )
      continue;
    a.pose(t);
    const dx = p.x - a.position.x,
      dz = p.z - a.position.z,
      dy = p.y - a.position.y;
    const u = dx * a.cos - dz * a.sin,
      v = dx * a.sin + dz * a.cos;
    for (const [x, y, z, w, h, d] of a.body) {
      const ax = Math.abs(u - x) - w / 2,
        ay = Math.abs(dy - y) - h / 2,
        az = Math.abs(v - z) - d / 2;
      if (Math.max(ax, az) > r) continue;
      const surface = a.position.y + y + h / 2;
      if (ax <= 0 && az <= 0 && p.y >= surface - r && surface > info.floor) {
        info.floor = surface;
        info.deck =
          a.id === "coast-ferry" && y === 0.9 && Math.hypot(u + 7, v) < 4.8 - r;
        info.actor = a.id;
      } else if (Math.max(ax, ay, az) < r) {
        const edge = Math.max(ax, ay, az);
        if (r - edge <= (info.depth || 0)) continue;
        info.depth = r - edge;
        info.normal =
          edge === ax
            ? new T.Vector3(a.cos, 0, -a.sin).multiplyScalar(
                Math.sign(u - x) || 1,
              )
            : edge === az
              ? new T.Vector3(a.sin, 0, a.cos).multiplyScalar(
                  Math.sign(v - z) || 1,
                )
              : new T.Vector3(0, Math.sign(dy - y) || 1, 0);
        info.hit = true;
        info.deck = false;
        info.actor = a.id;
      } else continue;
      if (info.hit || p.y - surface < r + 0.02) {
        info.surfaceVelocity = a.velocity.clone();
        info.surfaceVelocity.x += a.spin * dz;
        info.surfaceVelocity.z -= a.spin * dx;
      }
    }
  }
  return info;
}
export function deckDwell(previous, info, sim, dt) {
  if (
    !info.deck ||
    info.hit ||
    !info.surfaceVelocity ||
    sim.up.y < 0.96 ||
    sim.p.y - info.floor > sim.d * 0.52 + 0.012
  )
    return 0;
  const v = sim.v,
    a = info.surfaceVelocity;
  return Math.hypot(v.x - a.x, v.z - a.z) < 0.85 && Math.abs(v.y - a.y) < 0.55
    ? previous + dt
    : 0;
}

export function traffic(scene, id, path) {
  const actors = vehicles(id, path);
  const cube = new T.BoxGeometry(),
    material = new T.MeshStandardMaterial({ roughness: 0.74 });
  const m = new T.Matrix4(),
    tint = new T.Color();
  for (const a of actors) {
    const group = new T.Group(),
      pieces = [];
    function add(x, y, z, w, h, d, c) {
      pieces.push([x, y, z, w, h, d, c]);
    }
    const white = 0xfff3d4,
      dark = 0x1d3141,
      paint = id === 0 ? 0xc32f2a : id === 1 ? 0xe28218 : 0x2576a2;
    if (id < 2) {
      for (let k = -1; k <= 1; k++) {
        const x = k * 13;
        add(x, 0.32, 0, 11, 0.62, 2.4, dark);
        add(x, 1.96, 0, 12.6, 2.76, 3, id === 1 && k < 1 ? 0x813c21 : paint);
        add(x, 3.35, 0, 12.62, 0.16, 3, 0xb8bfbe);
        for (const side of [-1, 1]) {
          add(x, 1.25, side * 1.51, 12.6, 0.24, 0.055, white);
          for (let j = -3; j <= 3; j++)
            add(
              x + j * 1.68,
              2.36,
              side * 1.52,
              1.3,
              1.12,
              0.058,
              id === 1 && k < 1 ? 0x68351c : 0x81ceda,
            );
          add(x + side * 6.32, 2.18, 0, 0.08, 1.12, 2.7, dark);
        }
      }
    } else {
      for (const [x, y, z, w, h, d] of a.body)
        add(x, y, z, w, h, d, y > 1 ? white : paint);
      if (a.id === "coast-ferry") {
        add(0, 2.96, 0, 39, 0.1, 13, 0x2e5b59);
        for (const side of [-1, 1]) {
          add(12, 6.5, side * 5, 8, 1.4, 0.14, dark);
          add(12 + side * 4.5, 6.5, 0, 0.1, 1.4, 10, dark);
          add(-7 + side * 1.4, 3.04, 0, 0.45, 0.07, 4.6, white);
        }
        add(-7, 3.04, 0, 2.8, 0.07, 0.5, white);
        const rim = new T.Mesh(
          new T.RingGeometry(4.46, 4.8, 40),
          new T.MeshBasicMaterial({ color: 0xffd36c }),
        );
        rim.position.set(-7, 3.06, 0);
        rim.rotation.x = -Math.PI / 2;
        group.add(rim);
      } else add(0, 1.8, 0, 3.15, 0.25, 2.1, dark);
    }
    const batch = new T.InstancedMesh(cube, material, pieces.length);
    pieces.forEach(([x, y, z, w, h, d, c], i) => {
      batch.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
      batch.setColorAt(i, tint.setHex(c));
    });
    group.add(batch);
    scene.add(group);
    a.group = group;
  }
  return {
    actors,
    draw(t) {
      for (const a of actors) {
        a.pose(t);
        a.group.position.copy(a.position);
        a.group.rotation.y = a.yaw;
      }
    },
    probe(p, r, t, info) {
      return vehicleContact(actors, p, r, t, info);
    },
  };
}
