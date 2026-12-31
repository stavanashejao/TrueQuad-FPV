// Scenic sightings are optional in outdoor Free Flight. They never enter
// a collision grid, change a route or affect a scored flight. All particles
// are analytic, seeded from the park revision and phase, with no spawn loop.
import * as T from "three";
import { parks } from "./catalog.js";
import { swell } from "./traffic.js";
export const sightings = [
  ["Balloon festival", "Foxglove Meadow", 100, 65],
  ["Evening flypast", "Dry Lake", 48, 24],
  ["Breaching whale", "Surf Point", 38, 15],
];
const tau = 2 * Math.PI;
export function sceneEvent(scene, id, surface=swell) {
  const [name, site, period, duration] = sightings[id],
    park = parks[id];
  const { x, y, z } = park.districts.find((d) => d.name === site);
  const anchor = new T.Vector3(x, y, z + (id === 2 ? 290 : 0));
  if (id === 2) anchor.y = 0;
  const group = new T.Group();
  group.visible = false;
  group.name = name;
  group.userData.sighting = true;
  scene.add(group);
  const models = [];
  function add(parent, geo, col, u, v, w, lit = false) {
    const type = lit ? T.MeshBasicMaterial : T.MeshStandardMaterial;
    const mesh = new T.Mesh(geo, new type({ color: col }));
    mesh.position.set(u, v, w);
    parent.add(mesh);
    return mesh;
  }
  for (let i = 0; i < [4, 3, 1][id]; i++) {
    const actor = new T.Group();
    group.add(actor);
    models.push(actor);
    if (id === 0) {
      const color = [0xfd5823, 0x01b1bc, 0xffcd43, 0xca1e44][i];
      add(
        actor,
        new T.LatheGeometry(
          [
            [1.2, -7],
            [2.9, -4],
            [5.7, 0],
            [6.6, 3],
            [6.4, 6],
            [5.1, 8],
            [2.9, 9.6],
            [0.01, 10],
          ].map(([x, y]) => new T.Vector2(x, y)),
          22,
        ),
        color,
        0,
        0,
        0,
      );
      add(
        actor,
        new T.CylinderGeometry(6.46, 6.02, 1.38, 22, 1, true),
        0xffeedb,
        0,
        1.55,
        0,
      );
      add(actor, new T.BoxGeometry(2, 1.45, 1.9), 0x573720, 0, -9.6, 0);
      add(
        actor,
        new T.CylinderGeometry(0.23, 0.46, 2.3, 6),
        0xffcc4c,
        0,
        -8,
        0,
        true,
      );
    } else if (id === 1) {
      for (let j = 0; j < 2; j++)
        add(
          actor,
          new T.BoxGeometry(1.18, 0.09, 0.11),
          0x262d35,
          0,
          0,
          0,
        ).rotation.y = ((j ? 1 : -1) * Math.PI) / 4;
      for (let j = 0; j < 4; j++)
        add(
          actor,
          new T.CylinderGeometry(0.21, 0.21, 0.052, 9),
          j < 2 ? 0xff5622 : 0xffd962,
          j % 2 ? 0.39 : -0.39,
          0.1,
          j < 2 ? 0.39 : -0.39,
          true,
        );
      add(actor, new T.BoxGeometry(0.32, 0.24, 0.65), 0x232632, 0, 0.07, 0);
    } else {
      const color = 0x2c4451;
      add(actor, new T.SphereGeometry(1, 18, 10), color, 0, 0, 0).scale.set(
        6,
        1.5,
        1.65,
      );
      add(
        actor,
        new T.SphereGeometry(1, 14, 8),
        0xb0c2c3,
        0.6,
        -0.7,
        0,
      ).scale.set(5.2, 0.94, 1.4);
      for (const m of [-1, 1]) {
        const fin = add(
          actor,
          new T.SphereGeometry(1, 8, 5),
          color,
          1,
          -0.42,
          m * 2,
        );
        fin.scale.set(0.74, 0.19, 2.3);
        fin.rotation.y = m * 0.53;
        const tail = add(
          actor,
          new T.SphereGeometry(1, 9, 4),
          color,
          -5.7,
          0,
          m * 1.23,
        );
        tail.scale.set(1, 0.25, 1.7);
        tail.rotation.y = m * 0.6;
      }
      const foam = new T.RingGeometry(0.8, 1, 48);
      const splash = add(group, foam, 0xd1efef, 0, 0, 0, true);
      splash.rotation.x = -Math.PI / 2;
      splash.material.transparent = true;
      splash.material.depthWrite = false;
    }
  }
  const marker = anchor.clone();
  const key = park.id + "-event";
  function schedule(time) {
    const phase = time % period;
    return {
      active: phase < duration,
      phase,
      remaining: phase < duration ? duration - phase : period - phase,
    };
  }
  return {
    key,
    period,
    duration,
    name,
    site,
    anchor,
    marker,
    schedule,
    draw(t, p) {
      const phase = t % period;
      group.visible =
        phase < duration && p.distanceToSquared(anchor) < 850 ** 2;
      if (!group.visible) return;
      const u = phase / duration;
      if (id === 0) {
        models.forEach((m, i) => {
          m.position.set(
            x - 143 + u * 310 + i * 19,
            y + 56 + 46 * Math.sin(u * Math.PI) + i * 14,
            z + 48 * Math.cos(i * 1.72 + u),
          );
          m.rotation.z = 0.05 * Math.sin(t * 0.6 + i);
        });
      } else if (id === 1) {
        models.forEach((m, i) => {
          const a = (u - 0.5) * 4.2,
            d = 112 + i * 4;
          m.position.set(
            x + Math.sin(a) * d,
            y + 10 + 8 * Math.sin(a * 3 + i * 0.22),
            z + Math.cos(a) * d - 64,
          );
          m.rotation.set(0, Math.PI / 2 + a, 0.51 * Math.cos(a * 3), "YXZ");
        });
      } else {
        const a = models[0],
          h = Math.sin(u * tau * 2 - 0.95),
          px = x + u * 95 - 48;
        a.position.set(px, surface(px, anchor.z, t) + 4.8 * h - 3, anchor.z);
        a.rotation.z = 0.77 * Math.cos(u * tau * 2 - 0.95);
        const ring = group.children[1],
          j = (u * 2 + 0.35) % 1;
        const cx = px - (j * 95) / 2;
        ring.position.set(cx, surface(cx, anchor.z, t) + 0.1, anchor.z);
        ring.scale.setScalar(3 + 13 * j);
        ring.material.opacity = 0.73 * (1 - j);
      }
      marker.copy(models[0].position);
    },
  };
}

// Extra free-flight vignettes. Each is one instanced draw call, updated
// analytically only while in range. Local coordinates are in metres.
const programme = [
  [
    ["rail", "Mountain express", "Alpine Station", 62, 18, 0, -76],
    ["bike", "Downhill final", "Switchback Bowl", 74, 20, 0, 0],
    [
      "slide",
      "Rockslide · follow green arrows",
      "Boulder Run",
      86,
      16,
      0,
      -114,
    ],
  ],
  [["rally", "Rally grid start", "Dust Bowl Circuit", 52, 16, 0, 69]],
  [
    ["storm", "Offshore squall", "Breakwater End", 105, 44, 250, 0],
    ["ship", "Container ship arrival", "Pelican Platform", 115, 56, 260, 0],
    ["stars", "Pier fireworks", "Ferris Pier", 72, 27, 0, -140],
  ],
];
function vignette(scene, id, params, ground, quiet,surface) {
  const [kind, name, site, period, duration, dx, dz] = params,
    park = parks[id];
  const d = park.districts.find((p) => p.name === site);
  const anchor = new T.Vector3(d.x + dx, id === 2 ? 0 : d.y, d.z + dz);
  const seed = (park.seed + d.x + d.z) % period;
  const cube = new T.BoxGeometry(),
    material =
      kind === "stars"
        ? new T.MeshBasicMaterial()
        : new T.MeshLambertMaterial();
  const count = {
    rail: 42,
    bike: 24,
    slide: 23,
    rally: 35,
    ship: 21,
    storm: 56,
    stars: 96,
  }[kind];
  const mesh = new T.InstancedMesh(cube, material, count);
  mesh.visible = false;
  mesh.userData.sighting = true;
  mesh.name = name;
  mesh.position.copy(anchor);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const obj = new T.Object3D(),
    paint = new T.Color(),
    marker = anchor.clone();
  let index = 0;
  function part(x, y, z, w, h, length, color, yaw = 0, roll = 0) {
    obj.position.set(x, y, z);
    obj.rotation.set(0, yaw, roll, "YXZ");
    obj.scale.set(w, h, length);
    obj.updateMatrix();
    mesh.setMatrixAt(index, obj.matrix);
    mesh.setColorAt(index++, paint.setHex(color));
  }
  function floor(x, z) {
    return ground(x + anchor.x, z + anchor.z) - anchor.y;
  }
  const palette = [0xe74d28, 0x07b7c2, 0xf6bb36, 0x345d9a];
  function phase(t) {
    return (t + seed) % period;
  }
  return {
    key: park.id + "-" + kind + "-event",
    name,
    site,
    anchor,
    marker,
    kind,
    period,
    duration,
    schedule(t, hour) {
      const p = phase(t),
        nightOnly = kind === "stars" && hour >= 6 && hour < 19;
      return {
        active: !nightOnly && p < duration,
        nightOnly,
        phase: p,
        remaining: p < duration ? duration - p : period - p,
      };
    },
    draw(t, eye, hour) {
      const u = phase(t) / duration;
      mesh.visible =
        u < 1 &&
        eye.distanceToSquared(anchor) < 720 ** 2 &&
        !(kind === "stars" && hour >= 6 && hour < 19);
      if (!mesh.visible) return;
      index = 0;
      const fade = Math.min(1, u * 12, (1 - u) * 12),
        a = u * tau;
      if (kind === "rail") {
        // The train runs between two hills, along the north edge of the station.
        part(0, 0.07, 1, 244, 0.15, 0.13, 0x55515a);
        part(0, 0.07, -1, 244, 0.15, 0.13, 0x55515a);
        for (let j = 0; j < 5; j++) {
          const x = 350 * u - 142 - j * 13;
          if (Math.abs(x) > 122) continue;
          part(x, 1.75, 0, 12.7, 3.1, 3.3, 0xc63820);
          part(x, 3.41, 0, 12.7, 0.23, 3.5, 0xe6e3d9);
          for (let k = 0; k < 5; k++)
            part(x - 4.8 + k * 2.4, 2.16, 0, 1.85, 1, 3.4, 0x1c3442);
          part(x, 0.4, 0, 11, 0.53, 3.46, 0x28313a);
        }
      } else if (kind === "bike") {
        for (let j = 0; j < 4; j++) {
          const b = a - 0.2 * j,
            x = 66 * Math.sin(b),
            z = 61 * Math.cos(b),
            y = floor(x, z);
          part(x, y + 0.54, z, 1.26, 0.19, 0.28, palette[j], b);
          for (const sign of [-1, 1])
            part(
              x + sign * 0.59 * Math.cos(b),
              y + 0.28,
              z - sign * 0.59 * Math.sin(b),
              0.56,
              0.56,
              0.11,
              0x181d24,
              b,
              b * 14,
            );
          part(x, y + 0.91, z, 0.53, 0.65, 0.38, palette[j], b, -0.46);
          part(
            x + 0.23 * Math.cos(b),
            y + 1.32,
            z - 0.23 * Math.sin(b),
            0.34,
            0.35,
            0.38,
            0xffebcd,
            b,
          );
          part(
            x + 0.47 * Math.cos(b),
            y + 0.8,
            z - 0.47 * Math.sin(b),
            0.1,
            0.12,
            0.72,
            0x282939,
            b,
          );
        }
      } else if (kind === "slide") {
        for (let j = 0; j < 17; j++) {
          const f = Math.min(1, Math.max(0, (u - 0.019 * j) * 1.57)),
            x = 15 * Math.sin(j * 8.1) + 9 * f,
            z = -25 + f * 67;
          const r = (0.68 + (j % 3) * 0.52) * fade;
          part(
            x,
            floor(x, z) + r * 0.51 + Math.abs(Math.sin(f * 13)) * (1 - f) * 6,
            z,
            r,
            r * 1.1,
            r * 1.3,
            j % 2 ? 0x847264 : 0x604c3e,
            j + f * 4,
            f * 9,
          );
        }
        for (let j = 0; j < 3; j++)
          for (const side of [-1, 1])
            part(
              -29 - j * 5,
              10 + side * 1.18,
              34,
              0.42,
              4.2,
              0.63,
              0x54ff90,
              0,
              side * 0.76,
            );
      } else if (kind === "rally") {
        for (let j = 0; j < 5; j++) {
          const f = Math.max(0, (u - 0.14 - 0.025 * j) / 0.76),
            x = Math.min(122, 184 * f * f) - 56 - 9 * j,
            z = (j % 2) * 5,
            y = floor(x, z);
          part(x, y + 0.68, z, 4.23, 0.82, 2, palette[j % 4]);
          part(x - 0.3, y + 1.36, z, 2.1, 0.72, 1.93, 0x263546);
          for (const i of [-1, 1])
            part(
              x + i * 1.34,
              y + 0.39,
              z,
              0.84,
              0.81,
              2.23,
              0x202329,
              0,
              x * 1.5,
            );
          for (let k = 1; k <= 3; k++)
            part(
              x - 3 - k * 2,
              y + k * 0.47,
              z,
              3 * f,
              1.1 * k * f,
              k * f,
              0xc08854,
              0,
              0.3 * k,
            );
        }
      } else if (kind === "ship") {
        const z = 230 * (u - 0.65),
          y = surface(anchor.x, anchor.z + z, t);
        part(0, y + 1, z, 13, 6, 65, 0x273c56);
        part(0, y + 0.15, z, 13.1, 0.74, 65.1, 0xdc4929);
        part(0, y + 8, z - 24, 11, 8, 9, 0xece7de);
        part(0, y + 10, z - 24, 11.4, 1, 9.4, 0x30404b);
        for (let j = 0; j < 15; j++)
          part(
            4 * ((j % 3) - 1),
            y + 6,
            z - 13 + 9 * Math.floor(j / 3),
            3.86,
            4,
            8.8,
            palette[j % 4],
          );
        for (const side of [-1, 1])
          part(
            side * 9,
            y + 0.34,
            z - 36,
            1.5,
            0.22,
            39,
            0xbbebed,
            -side * 0.18,
          );
      } else if (kind === "storm") {
        // No screen flashes. A bank of dark clouds and a slanted rain curtain.
        for (let j = 0; j < 14; j++) {
          const x = 150 - 300 * u + 65 * Math.sin(9 * j),
            z = 45 * Math.cos(j * 4.6);
          part(x, 97 + (j % 4) * 8, z, 51, 24 * fade, 31, 0x475565, j, 0.09);
          for (let k = 1; k < 4; k++)
            part(
              x + 8 * k,
              80 - ((t * 28 + j * 31 + k * 17) % 67),
              z + 3 * k,
              0.22,
              14 * fade,
              0.22,
              0x90adbd,
              0,
              -0.28,
            );
        }
      } else {
        for (let j = 0; j < 3; j++) {
          const s = (u * 3 + j * 0.37) % 1;
          for (let k = 0; k < 32; k++) {
            const spread = Math.max(0, s - 0.25),
              r = 41 * spread,
              theta = k * 2.4;
            const size = fade * (quiet ? 0.36 : 0.81) * (1 - s);
            part(
              (j - 1) * 53 + r * Math.cos(theta),
              22 +
                Math.min(1, s * 4) * 80 +
                r * Math.sin(theta) -
                48 * spread * spread,
              r * Math.cos(k * 7),
              size,
              size * 2,
              size,
              [0xff963a, 0xffdf83, 0x43eaff][j],
              k,
              theta,
            );
          }
        }
      }
      mesh.count = index;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
      marker.copy(anchor);
    },
  };
}
export function parkEvents(scene, id, ground, quiet = false,surface=swell) {
  const events = [
    sceneEvent(scene, id,surface),
    ...programme[id].map((p) => vignette(scene, id, p, ground, quiet,surface)),
  ];
  // Replay changes only this scenic clock. It never changes the world clock,
  // vehicle physics, weather, rewards or a stored best time.
  return events.map((e) => {
    const original = e.schedule,
      draw = e.draw;
    let start = -Infinity;
    const offset = e.period - original(0, 23).phase;
    const playing = (t) => t >= start && t < start + e.duration;
    const shift = (t) => (playing(t) ? t - start + offset : t);
    return {
      ...e,
      schedule: (t, h) => original(shift(t), playing(t) ? 23 : h),
      draw: (t, eye, h) => draw(shift(t), eye, playing(t) ? 23 : h),
      replay(t) {
        start = t;
      },
    };
  });
}
