import * as T from "three";
import { rng } from "./world.js";

// Visual wildlife only. Motion uses the flight clock so pause freezes a flock.
export function wildlife(scene, id, land, path) {
  const rand = rng(4481 + id);
  const flock = new T.Group();
  scene.add(flock);
  const wing = new T.BufferGeometry();
  wing.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        0, 0, -0.16, 0.37, 0.08, -0.12, 0.45, 0.08, 0.06, 0, 0, -0.16, 0.45,
        0.08, 0.06, 0, 0, 0.13, 0.37, 0.08, -0.12, 0.79, -0.03, 0.07, 0.45,
        0.08, 0.06,
      ],
      3,
    ),
  );
  wing.computeVertexNormals();
  const feathers = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    color: id === 2 ? 0xdfded3 : 0x4a4135,
  });
  const body = new T.SphereGeometry(0.082, 7, 4).scale(1, 1, 3.35);
  const birds = [];
  const centers = path.launches.map(({ p, heading = 0 }) =>
    p
      .clone()
      .add(new T.Vector3(-Math.sin(heading) * 69, -3, -Math.cos(heading) * 69)),
  );
  for (const [j, center] of centers.entries()) {
    for (let i = 0; i < 8; i++) {
      const bird = new T.Group(),
        left = new T.Mesh(wing, feathers),
        right = new T.Mesh(wing, feathers);
      left.scale.x = -1;
      bird.add(left, right, new T.Mesh(body, feathers));
      bird.scale.setScalar(0.68 + rand() * 0.47);
      flock.add(bird);
      birds.push({
        bird,
        left,
        right,
        phase: i * 0.32 + rand() * 0.34,
        j,
        center,
        rate: 0.23 + rand() * 0.073,
        radius: 18 + rand() * 13,
        level: rand() * 6,
        flight: 0,
      });
    }
  }
  let last = 0;
  return function update(t, sim) {
    const dt = Math.max(0, t - last);
    last = t;
    for (let b of birds) {
      const { bird, phase, rate, center, radius, level } = b;
      if(center.distanceToSquared(sim.p)>320**2){
        bird.visible=false;
        b.flight=0;
        continue;
      }
      const near = bird.visible && last > 0 && bird.position.distanceToSquared(sim.p) < 28 * 28;
      b.flight = T.MathUtils.damp(
        b.flight,
        near ? 1 : 0,
        near ? 1.24 : 0.23,
        dt,
      );
      const a = t * rate + phase,
        r = radius + 11 * b.flight;
      const x = center.x + Math.cos(a) * r,
        z = center.z + Math.sin(a) * r;
      const y = Math.max(
        center.y + level + Math.sin(a * 3) * 2 + 22 * b.flight,
        land.ground(x, z) + 7,
      );
      bird.position.set(x, y, z);
      bird.rotation.set(0, -a, 0.27, "YXZ");
      const flap =
        0.14 +
        Math.sin(t * 14 + phase) *
          (0.28 + b.flight * 0.56) *
          Math.max(0.06, Math.cos(t * 1.82 + level));
      b.left.rotation.z = -flap;
      b.right.rotation.z = flap;
      bird.visible = bird.position.distanceToSquared(sim.p) < 225 ** 2;
    }
  };
}
