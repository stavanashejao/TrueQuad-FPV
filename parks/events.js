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
export function sceneEvent(scene, id) {
  const [name, site, period, duration] = sightings[id],
    park = parks[id];
  const { x, y, z } = park.districts.find((d) => d.name === site);
  const anchor = new T.Vector3(x, y, z + (id === 2 ? 290 : 0));
  if (id === 2) anchor.y = 0;
  const group = new T.Group();
  group.visible = false;
  group.name = name;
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
        a.position.set(px, swell(px, anchor.z, t) + 4.8 * h - 3, anchor.z);
        a.rotation.z = 0.77 * Math.cos(u * tau * 2 - 0.95);
        const ring = group.children[1],
          j = (u * 2 + 0.35) % 1;
        const cx = px - (j * 95) / 2;
        ring.position.set(cx, swell(cx, anchor.z, t) + 0.1, anchor.z);
        ring.scale.setScalar(3 + 13 * j);
        ring.material.opacity = 0.73 * (1 - j);
      }
      marker.copy(models[0].position);
    },
  };
}
