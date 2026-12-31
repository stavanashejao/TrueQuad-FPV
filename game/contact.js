import {releaseAssemblies} from "./fragments.js";
import { impactDamage } from "./damage.js";
import { Vector3 as V } from "three";
// Rigid point impulse against a static plane. Contact normal points into free space.
export function contact(s, normal, penetration, material="solid") {
  const wet=Math.max(s.director?.rain??0,s.groundWet??0);
  const rebound=material==="soil"?.72-.32*wet:material==="wood"?.82:1;
  const friction=material==="soil"?1+.35*wet:material==="metal"?.78-.38*wet:1-.22*wet;
  const n = normal.clone().normalize(),
    inv = s.q.clone().conjugate();
  const nb = n.clone().applyQuaternion(inv),
    r = nb.clone().multiplyScalar(-s.arm * 0.55);
  const corner = Math.abs(nb.y) < 0.85 ? 1 : 0;
  if (corner) r.y -= s.arm * 0.15;
  else {
    r.x -= Math.sign(nb.x) * s.arm * 0.55;
    r.z -= Math.sign(nb.z) * s.arm * 0.55;
  }
  const jInv = new V(...s.J);
  function impulse(direction, restitution, maxImpulse = Infinity) {
    const vel = s.v.clone().applyQuaternion(inv).add(s.w.clone().cross(r));
    const rel = vel.dot(direction);
    if (rel >= 0) return 0;
    const axis = r.clone().cross(direction);
    const effective = 1 / s.mass + axis.clone().divide(jInv).dot(axis);
    const magnitude = Math.min(
      maxImpulse,
      (-(1 + restitution) * rel) / effective,
    );
    s.v.addScaledVector(
      direction.clone().applyQuaternion(s.q),
      magnitude / s.mass,
    );
    s.w.addScaledVector(axis.divide(jInv), magnitude);
    return magnitude;
  }
  const detachedBefore = s.detached;
  const normalSpeed = Math.max(0, -s.v.dot(n));
  if (
    s.o.damageOn &&
    (normalSpeed > 2.5 || s.w.length() * s.arm * 2 > 2.5 - normalSpeed)
  )
    impactDamage(s, nb, s.v.clone().applyQuaternion(inv), s.w, rebound*s.o.bounce*.01,material);
  const released=!detachedBefore && s.detached;
  const initialJ=released ? kinetic(s) : 0;
  const normalImpulse = impulse(nb, normalSpeed > 0.6 ? rebound*s.o.bounce / 100 : 0);
  const tangent = s.v.clone().applyQuaternion(inv).add(s.w.clone().cross(r));
  tangent.addScaledVector(nb, -tangent.dot(nb));
  if (tangent.lengthSq() > 1e-12)
    impulse(
      tangent.normalize().negate(),
      0,
      normalImpulse * friction * s.o.friction * 0.01,
    );
  const shift=Math.max(0,penetration)+1e-6;
  s.p.addScaledVector(n,shift);
  if(released) {
    // Existing blade particles were emitted before this contact.
    releaseAssemblies(s,initialJ-kinetic(s),n.clone().multiplyScalar(shift));
    if(s.debrisPlane!=null)s.debrisPlane+=shift;
  }
  return normalSpeed;
}

export function kinetic(s) {
  return .5*(s.mass*s.v.lengthSq()+s.J[0]*s.w.x**2+s.J[1]*s.w.y**2+s.J[2]*s.w.z**2);
}
