import {flexFactor} from "./fracture.js";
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
// Frictionless, non-adhesive contacts between detached bodies. Integrate
// relative motion back to first contact when they cross in one physics tick.
// Split the impulse and position correction by inverse mass. No extra spin
// impulse for a central collision. Resting pieces can be struck again.
export function collidePieces(a,b,h) {
  if (a.rest && b.rest) return false;
  let x=a.p.x-b.p.x, y=a.p.y-b.p.y, z=a.p.z-b.p.z;
  const u=a.v.x-b.v.x, v=a.v.y-b.v.y, w=a.v.z-b.v.z;
  const r=a.radius+b.radius;
  if (Math.abs(x)>r+h*Math.abs(u) || Math.abs(y)>r+h*Math.abs(v) || Math.abs(z)>r+h*Math.abs(w)) return false;
  const vv=u*u+v*v+w*w, rv=x*u+y*v+z*w;
  const c=x*x+y*y+z*z-r*r;
  const d=rv*rv-vv*c;
  let rewind=0;
  if(vv>1e-14 && d>=0){
    const t=(rv+Math.sqrt(d))/vv;
    if(t>0 && t<=h) rewind=t;
  }
  if(c>=0 && !rewind) return false;
  x-=rewind*u; y-=rewind*v; z-=rewind*w;
  const distance=Math.hypot(x,y,z);
  if(distance<1e-10){
    const speed=Math.sqrt(vv);
    x=speed?-u/speed:1; y=speed?-v/speed:0; z=speed?-w/speed:0;
  }else{x/=distance; y/=distance; z/=distance;}
  const closing=Math.max(0,-(x*u+y*v+z*w));
  const dv=1.24*closing;
  const fraction=b.mass/(a.mass+b.mass);
  const correction=Math.max(0,r-distance)+rewind*dv;
  a.p.x+=fraction*x*correction; a.p.y+=fraction*y*correction; a.p.z+=fraction*z*correction;
  b.p.x-=(1-fraction)*x*correction; b.p.y-=(1-fraction)*y*correction; b.p.z-=(1-fraction)*z*correction;
  if(!closing)return false;
  a.v.x+=fraction*x*dv; a.v.y+=fraction*y*dv; a.v.z+=fraction*z*dv;
  b.v.x-=(1-fraction)*x*dv; b.v.y-=(1-fraction)*y*dv; b.v.z-=(1-fraction)*z*dv;
  a.rest=b.rest=false;
  return true;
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
  }
  // Only detached assemblies have measured dimensions and mass proxies.
  // Skip free blade particles and intact flights entirely.
  for (let i=0;i<list.length;i++){
    const a=list[i];
    if(!a.slot) continue;
    for(let j=i+1;j<list.length;j++){
      const b=list[j];
      if(b.slot && collidePieces(a,b,h))s.debrisContacts=(s.debrisContacts??0)+1;
    }
  }
  for(let i=0;i<list.length;i++){
    const a=list[i];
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
    if (a.p.y <= ground) {
      a.p.y = ground;
      if(a.v.y >= 0)continue;
      a.v.multiplyScalar(0.58);
      a.v.y *= -0.4;
      a.spin *= 0.42;
      if (a.v.lengthSq() < 0.12) {
        a.rest = true;
        a.v.set(0, 0, 0);
        a.spin = 0;
      }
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
export function breakup(s, speed, n, failedArms = 0) {
  if ((speed <= 16 && !failedArms) || !s.o.damageOn || s.detached) return;
  const detached = new Uint8Array(27);
  const parts = s.hw?.p;
  let brokenFrame = false;
  const list = (s.fragments ??= []);
  // A fatigue failure below the terminal-impact threshold only releases
  // components on the failed arms, even on a fragile build.
  const stress = speed > 16 ? speed * Math.sqrt(s.hw?.build.impact ?? 1) : 0;
  function eject(kind, slot, x, y, z, w, h, d, tint) {
    const r = new Vector3(x, y, z).multiplyScalar(s.arm);
    const v = new Vector3();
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
      axis: new Vector3(0,1,0),
      v,
      scale,
      angle: 0,
      spin: 0,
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
    if (!(failedArms & (1 << i)) &&
        stress * (1 - 0.22 * (x * n.x + z * n.z)) < 21*residual) continue;
    s.armDamage[i]=1;
    const offset=3*i;
    const sections=s.sectionsWear;
    if (sections) {
      // A forced separation through the chassis fails the root. A
      // local failure already carries its station from the contact.
      if (!(failedArms & (1 << i))) {
        sections[offset]=1;
        if(s.ledger?.sectionsWear)s.ledger.sectionsWear[offset]=1;
      }
      s.flexFactor=flexFactor(sections);
    }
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
    // Direct damage probes have no resolved contact impulse.
    releaseAssemblies(s,0);
  }
}

// Separate the released pieces about their own mass centroid. Radial
// increments have zero total impulse and moment. Their cross terms with
// rigid translation and rotation also sum to zero. They consume at most
// 3% of the energy lost by the resolved contact (a synthetic partition).
export function releaseAssemblies(s,lostJ,shift=null){
  const pieces=s.fragments.filter(part=>part.slot);
  const center=new Vector3();
  let mass=0;
  for(const piece of pieces){
    if(shift){
      piece.p.add(shift);
      piece.origin.add(shift);
    }
    center.addScaledVector(piece.p,piece.mass);
    mass+=piece.mass;
  }
  if(!mass)return;
  center.divideScalar(mass);
  let moment=0;
  for(const piece of pieces) moment+=piece.mass*center.distanceToSquared(piece.p);
  const rate=moment>1e-14?Math.sqrt(.06*Math.max(0,lostJ)/moment):0;
  const angular=s.w.clone().applyQuaternion(s.q);
  const spin=angular.length();
  const radial=new Vector3();
  for(const piece of pieces){
    radial.subVectors(piece.p,s.p);
    piece.v.crossVectors(angular,radial).add(s.v);
    piece.v.addScaledVector(radial.subVectors(piece.p,center),rate);
    piece.spin=spin;
    if(spin>0)piece.axis.copy(angular).divideScalar(spin);
  }
}
