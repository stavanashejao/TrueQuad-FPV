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
    const rail = rz === 0;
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
        this.yaw = rail ? 0 : Math.atan2(rz * s, rx * c);
        this.spin = rail
          ? 0
          : (speed * rx * rz) / (rx * rx * c * c + rz * rz * s * s);
        this.cos = Math.cos(this.yaw);
        this.sin = Math.sin(this.yaw);
        if (id === 2) {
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
      [9, 8.5, 0, 1.5, 1.4, 4.5],
      [14, 9.3, 0, 0.2, 3, 0.2],
      [3.6, 3.82, -3.9, 4, 1.64, 2.1],
      [3.6, 3.82, 3.9, 4, 1.64, 2.1],
    ]);
    actor("coast-speedboat", 1610, 0, 1090, 115, 64, 0.16, 0.5, [
      [0, 0.35, 0, 7, 1.5, 2.6],
      [0, 1.5, 0, 3, 0.8, 2],
    ]);
  }
  if (id === 1) {
    const field = parks[id].districts.find(
      (p) => p.name === "Dust Bowl Circuit",
    );
    actor("dust-bowl-rally", field.x, field.y, field.z, 68, 43, 0.28, 0, [
      [0, 0.56, 0, 4.5, 0.92, 2],
      [-0.2, 1.2, 0, 2.1, 0.6, 1.8],
    ]);
  }
  return actors;
}

export function vehicleContact(actors, p, r, t, info) {
  for (const a of actors) {
    if (
      Math.abs(p.x - a.x) > a.rx + 27 ||
      Math.abs(p.z - a.z) > a.rz + 27 ||
      Math.abs(p.y - a.y) > (a.id==="cabin"?16:13)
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
    material = new T.MeshPhysicalMaterial({
      metalness: 0.24,
      roughness: 0.38,
      clearcoat: 0.66,
      clearcoatRoughness: 0.2,
    });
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
    if (a.id === "dust-bowl-rally") {
      add(0, 0.62, 0, 4.54, 0.73, 1.95, 0xf25e16);
      add(-0.2, 1.15, 0, 2.12, 0.59, 1.8, 0x243745);
      add(-0.2, 1.47, 0, 2.21, 0.085, 1.85, white);
      for (const sign of [-1, 1]) {
        add(2.28, 0.78, sign * 0.65, 0.06, 0.24, 0.5, white);
        add(-2.28, 0.68, sign * 0.7, 0.08, 0.24, 0.41, 0xec190a);
        add(0, 0.67, sign * 0.979, 4.21, 0.14, 0.02, white);
        add(-1.87, 1.1, sign * 0.69, 0.08, 0.47, 0.08, dark);
        for (const front of [-1, 1])
          add(front * 1.34, 0.38, sign * 0.94, 0.77, 0.74, 0.33, 0x191919);
      }
      add(-1.9, 1.32, 0, 0.37, 0.1, 2.09, dark);
      // A single, world-space trail. Rebuild its positions from the same
      // schedule as the collidable vehicle, including after a pause.
      const dust = new T.BufferGeometry();
      const puff = new Float32Array(84 * 3);
      dust.setAttribute(
        "position",
        new T.BufferAttribute(puff, 3).setUsage(T.DynamicDrawUsage),
      );
      const cloud = new T.Points(
        dust,
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          vertexShader: `varying float alpha;
        void main(){
          vec4 p=modelViewMatrix*vec4(position,1.);
          gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(115./max(.1,-p.z),1.,31.);
          alpha=.29*(1.-smoothstep(.7,3.,position.y));
        }`,
          fragmentShader: `varying float alpha;
        void main(){gl_FragColor=vec4(.91,.58,.32,alpha*(1.-smoothstep(.07,.5,length(gl_PointCoord-.5))));}`,
        }),
      );
      cloud.position.set(a.x, a.y, a.z);
      cloud.name = "Moving transport";
      cloud.frustumCulled = false;
      scene.add(cloud);
      a.plume = (t, p, effects, wind) => {
        cloud.visible =
          !!effects && !!p && cloud.position.distanceToSquared(p) < 190 ** 2;
        if (!cloud.visible) return;
        for (let i = 0; i < 84; i++) {
          const age = (((t * 0.67 + i * 0.618) % 1) + 1) % 1;
          const u = (t - age * 1.5 - 0.135) * a.speed + a.phase;
          puff[i * 3] =
            a.rx * Math.sin(u) +
            age * (Math.sin(51 * i) * 2.2 + (wind?.x ?? 0) * 0.48);
          puff[i * 3 + 1] = 0.21 + age * (2.2 + 0.8 * Math.cos(i * 3));
          puff[i * 3 + 2] =
            a.rz * Math.cos(u) +
            age * (Math.cos(18 * i) * 2.2 + (wind?.z ?? 0) * 0.48);
        }
        dust.attributes.position.needsUpdate = true;
      };
    } else if (id < 2) {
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
        add(x, y, z, w, h, d, y > 1 ? (x === 3.6 ? 0xe1641d : white) : paint);
      if (a.id === "coast-ferry") {
        // Working heli-deck, cable reels, wheelhouse and raised bulwarks.
        // Deck markings remain below the flight model's contact tolerance.
        add(0, 2.99, 0, 39, 0.035, 13, 0x2e5b59);
        add(12, 7.86, 0, 9.43, 0.2, 10.52, 0x072638);
        add(9, 9.17, 0, 1.6, 0.24, 4.55, 0xf59022);
        add(14, 10.68, 0, 1.82, 0.14, 0.4, white);
        add(14, 10.94, 0, 0.21, 0.26, 0.21, 0xff3431);
        for (let i = 0; i < 4; i++)
          add(12.15 + i * 0.66, 7.99, 1.74, 0.51, 0.18, 1.15, 0x9daebb);
        for (let i = -9; i <= 7; i++)
          add(i * 1.94, 3.012, 0, 0.018, 0.01, 12.8, dark);
        for (const side of [-1, 1]) {
          add(0, 2.69, side * 6.51, 39, 0.32, 0.12, white);
          add(0, 0.8, side * 6.51, 39, 0.24, 0.09, 0xe84c26);
          add(0, 2.33, side * 6.51, 39, 0.16, 0.2, 0x0c2632);
          add(0, 3.03, side * 5.81, 37, 0.03, 0.08, white);
          add(-15.92, 3.03, side * 2.6, 0.14, 0.02, 5.1, white);
          add(3.6, 4.66, side * 3.9, 4.1, 0.19, 2.3, 0xff8215);
          add(3.6, 4.45, side * 5.01, 4.13, 0.22, 0.11, dark);
          add(12, 5.55, side * 5.12, 9.4, 0.24, 0.61, 0x164568);
          add(12, 4.25, side * 5.08, 8.32, 0.85, 0.22, 0x174056);
          add(7.4, 4.33, side * 3.1, 0.21, 2.6, 1.5, dark);
          add(7.25, 4.64, side * 3.1, 0.1, 0.66, 0.73, 0x6db5cc);
          add(9, 8.61, side * 2.3, 1.58, 0.51, 0.17, dark);
          for (let i = 0; i < 16; i++) {
            const x = i * 2.25 - 17;
            add(x, 1.81, side * 6.55, 0.63, 0.42, 0.12, dark);
            if (i % 3 === 0)
              add(x, 1.55, side * 6.64, 0.39, 1.62, 0.32, 0x14222c);
          }
          for (let i = -3; i <= 3; i++) {
            add(12 + i * 1.18, 6.45, side * 5.13, 0.126, 1.56, 0.14, white);
            add(12 + side * 4.61, 6.45, i * 1.32, 0.15, 1.56, 0.14, white);
            add(12 + i * 1.18, 4.25, side * 5.23, 0.1, 1.09, 0.09, white);
          }
        }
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
      } else {
        add(0, 1.8, 0, 3.15, 0.25, 2.1, dark);
        for (const side of [-1, 1]) {
          add(0, 0.76, side * 1.31, 6.87, 0.2, 0.07, 0xff501c);
          add(0, 1.6, side * 1.02, 2.45, 0.39, 0.06, 0x203958);
          add(-3.38, 0.42, side * 0.6, 0.36, 1.21, 0.53, dark);
        }
      }
    }
    const batch = new T.InstancedMesh(cube, material, pieces.length);
    pieces.forEach(([x, y, z, w, h, d, c], i) => {
      batch.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
      batch.setColorAt(i, tint.setHex(c));
    });
    group.add(batch);
    if (id < 2) {
      const underside = new T.Mesh(
        new T.PlaneGeometry(a.plume ? 4.9 : 40, a.plume ? 2.19 : 3.35).rotateX(
          -Math.PI / 2,
        ),
        new T.MeshBasicMaterial({
          color: 0x071121,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        }),
      );
      underside.position.y = 0.024;
      group.add(underside);
    }
    group.name = "Moving transport";
    scene.add(group);
    a.group = group;
  }
  return {
    actors,
    draw(t, p, effects = true, wind) {
      for (const a of actors) {
        a.pose(t);
        a.plume?.(t, p, effects, wind);
        a.group.position.copy(a.position);
        a.group.rotation.y = a.yaw;
      }
    },
    probe(p, r, t, info) {
      return vehicleContact(actors, p, r, t, info);
    },
  };
}
