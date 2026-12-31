// Detached prop remnants are one-way particles. A released hub can no
// longer produce lift. Integrate at the flight clock, never at draw rate.
import {
  Vector3,
  Color,
  InstancedMesh,
  BoxGeometry,
  MeshStandardMaterial,
  Object3D,
} from "three";
export function releaseBlade(s, i, x, z) {
  const list = (s.fragments ??= []);
  if (list.length >= 12) return;
  const arm = new Vector3(x, 0, z);
  const v = s.w.clone().cross(arm).applyQuaternion(s.q).add(s.v);
  const p = arm.applyQuaternion(s.q).add(s.p);
  const phase = s.rotorPhase[i],
    speed = Math.min(8, 0.06 * Math.PI * s.d * s.rps[i]);
  v.add(
    new Vector3(
      Math.cos(phase) * speed,
      0,
      -Math.sin(phase) * speed,
    ).applyQuaternion(s.q),
  );
  list.push({
    p,
    v,
    size: s.d,
    angle: phase,
    spin: Math.min(90, s.rps[i]),
    age: 0,
    rest: false,
  });
}
export function stepFragments(s, h, floor) {
  const list = s.fragments;
  if (!list?.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if ((a.age += h) > 5) {
      list.splice(i, 1);
      continue;
    }
    if (a.rest) continue;
    const k = 1 / (1 + (a.drag ?? 0.13) * h * a.v.distanceTo(s.wind));
    a.v.lerp(s.wind, 1 - k);
    a.v.y -= 9.80665 * h;
    a.p.addScaledVector(a.v, h);
    a.angle += h * a.spin;
    // The surface hit is the one known local contact constraint. Resolve
    // penetration in its normal direction without creating kinetic energy.
    if (a.slot && s.debrisPlane != null) {
      const n = s.impactNormal;
      const depth = s.debrisPlane - n.dot(a.p) + a.radius;
      if (depth > 0) {
        const approach = n.dot(a.v);
        a.p.addScaledVector(n, depth);
        if (approach < 0) {
          a.v.addScaledVector(n, -1.32 * approach).multiplyScalar(0.78);
          a.spin *= 0.6;
        }
      }
    }
    const ground =
      Math.max(0, s.terrainHeight?.(a.p.x, a.p.z) ?? floor) +
      (a.scale?.y ?? 0.008) * 0.5;
    if (a.p.y <= ground && a.v.y < 0) {
      a.p.y = ground;
      a.v.multiplyScalar(0.58);
      a.v.y *= -0.4;
      a.spin *= 0.42;
      if (a.v.lengthSq() < 0.12) a.rest = true;
    }
  }
}
export function fragmentView(scene, color = 0xff6010) {
  let mesh;
  const o = new Object3D(),
    tint = new Color();
  return (list, useCraft = false) => {
    if (!list?.length) {
      if (mesh) mesh.visible = false;
      return;
    }
    if (!mesh) {
      mesh = new InstancedMesh(
        new BoxGeometry(1, 1, 1),
        new MeshStandardMaterial({ roughness: 0.68 }),
        40,
      );
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    mesh.visible = true;
    mesh.count = 0;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (useCraft && a.slot) continue;
      o.position.copy(a.p);
      o.rotation.set(a.rest ? 0 : a.angle * 0.6, a.angle, 0);
      if (a.scale) o.scale.copy(a.scale);
      else o.scale.set(a.size, a.size * 0.045, a.size * 0.14);
      mesh.setColorAt(mesh.count, tint.setHex(a.tint ?? color));
      o.updateMatrix();
      mesh.setMatrixAt(mesh.count++, o.matrix);
    }
    if (!mesh.count) {
      mesh.visible = false;
      return;
    }
    mesh.instanceColor.needsUpdate = true;
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// Terminal impact break-up only. Each released component has its own
// pose and ballistic trajectory. No continuing powered flight after breakup.
const mounts = [
  ["gps", 23, 0, 0.33, 0.88, 18, 0.32, 0.14, 0.32, 0xe3dfd1],
  ["buzzer", 24, 0.28, 0.21, 0.75, 19, 0.23, 0.21, 0.23, 0x241f28],
  ["rx", 25, -0.14, 0.25, 0.7, 21, 0.32, 0.08, 0.23, 0x193027],
  ["camera", 6, 0, 0.14, -1, 17, 0.52, 0.43, 0.36, 0x313842],
  ["pack", 5, 0, 0.43, 0, 19, 0.75, 0.53, 1.45, 0x535866],
  ["vtx", 4, 0, 0.17, 0.57, 20, 0.57, 0.13, 0.5, 0x60616b],
  ["esc", 3, 0, 0.045, 0, 23, 0.55, 0.075, 0.55, 0x204535],
  ["fc", 2, 0, 0.18, 0, 24, 0.54, 0.068, 0.54, 0x235868],
];
export function breakup(s, speed, n) {
  if (speed <= 16 || !s.o.damageOn || s.detached) return;
  const detached = new Uint8Array(27);
  const parts = s.hw?.p;
  let brokenFrame = false;
  const list = (s.fragments ??= []);
  const stress = speed * Math.sqrt(s.hw?.build.impact ?? 1);
  function eject(kind, slot, x, y, z, w, h, d, tint) {
    const r = new Vector3(x, y, z).multiplyScalar(s.arm);
    const v = s.w
      .clone()
      .cross(r)
      .addScaledVector(n, speed * 0.12);
    v.x += x * speed * 0.1 + Math.cos(slot * 2.4) * 0.8;
    v.y += 0.4 + Math.abs(y);
    v.z += z * speed * 0.1 + Math.sin(slot * 2.4) * 0.8;
    v.applyQuaternion(s.q).addScaledVector(s.v, 0.14);
    detached[slot] = 1;
    const p = r.applyQuaternion(s.q).add(s.p);
    const scale = new Vector3(w, h, d).multiplyScalar(s.arm);
    // The projected area is the orientation average of a tumbling box.
    const area =
      (scale.x * scale.y + scale.y * scale.z + scale.x * scale.z) * 0.5;
    const frameGrams = parts?.frame?.g ?? 60;
    const grams =
      kind === "motor"
        ? (parts?.motor?.g ?? 80) / 4
        : kind === "arm" || kind === "canopy"
          ? frameGrams * 0.12
          : kind === "guards"
            ? frameGrams * 0.04
            : (parts?.[kind]?.g ?? 10);
    const mass = Math.max(0.0002, grams * 0.001);
    const drag = (0.5 * (s.rho || 1.225) * 1.05 * area) / mass;
    list.push({
      kind,
      slot,
      tint,
      p,
      origin: p.clone(),
      mass,
      drag,
      radius: Math.min(scale.x, scale.y, scale.z) * 0.5,
      axis: new Vector3(Math.sin(slot), 0.44, Math.cos(slot)).normalize(),
      v,
      scale,
      angle: 0,
      spin: Math.min(65, speed * (0.42 + 0.05 * slot)),
      age: 0,
      rest: false,
    });
  }
  for (const [kind, slot, x, y, z, limit, w, h, d, tint] of mounts) {
    if (slot >= 23 && !(parts?.[kind]?.g > 0)) continue;
    const directed = stress * (1 - 0.16 * (x * n.x + y * n.y + z * n.z));
    if (directed < limit) continue;
    eject(kind, slot, x, y, z, w, h, d, tint);
    s.onLoss?.(kind, 0, 1);
  }
  if (stress >= 23) {
    eject("canopy", 26, 0, 0.31, 0, 0.76, 0.09, 1.65, 0x232329);
    brokenFrame = true;
  }
  for (let i = 0; i < 4; i++) {
    const x = ((i === 0 || i === 3 ? -1 : 1) * (s.armX?.[i] ?? s.arm)) / s.arm,
      z = ((i < 2 ? -1 : 1) * (s.armZ ?? s.arm)) / s.arm;
    const residual=1-.42*s.armDamage[i];
    if (stress * (1 - 0.22 * (x * n.x + z * n.z)) < 21*residual) continue;
    s.armDamage[i]=1;
    s.onLoss?.("arms",i,1);
    eject("arm", 19 + i, x * 0.56, 0, z * 0.56, 0.22, 0.12, 1.38, 0x302f38);
    eject("motor", 7 + i, x, 0.12, z, 0.37, 0.29, 0.37, 0xb76531);
    if (s.f.duct) {
      eject("guards", 11 + i, x, 0.1, z, 1.86, 0.26, 1.86, 0x21212a);
      s.guardDamage[i] = 1;
      s.onLoss?.("guards", i, 1);
    }
    detached[15 + i] = 1;
    s.motorDamage[i] = s.propWear[i] = 1;
    s.onLoss?.("motor", i, 1);
    s.onLoss?.("prop", i, 1);
    brokenFrame = true;
  }
  if (brokenFrame) {
    s.frameDamage = 1;
    if (s.ledger) s.ledger.frame[0] = 1;
    if (parts?.led?.g > 0) s.onLoss?.("led", 0, 1);
  }
  if (detached.some(Boolean)) {
    s.detached = detached;
    s.impactNormal = n.clone().applyQuaternion(s.q);
    if (Math.abs(s.impactNormal.y) < 0.9)
      s.debrisPlane = s.impactNormal.dot(s.p) - s.arm * 1.3;
    s.powered = false;
  }
}
