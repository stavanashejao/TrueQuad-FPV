import {releaseAssemblies} from "./fragments.js";
import { impactDamage, scrapeProps, xs, zs } from "./damage.js";
import { surface as ground } from "./impact-materials.js";
import { Vector3 as V } from "three";
// The quad touches the world with its real outline: four feet under the
// motors, four prop tips and the battery on top. Body axes, metres, from the
// centre of gravity. A level quad stands at 0.52 prop diameters.
export function supports(s) {
  const R = s.d * 0.52, points = s.supportPoints ??= [];
  for (let i = 0; i < 4; i++) {
    const ax = xs[i] * (s.armX?.[i] ?? s.arm), az = zs[i] * (s.armZ ?? s.arm);
    const x = ax - s.o.cg * 0.001, z = az - (s.cgZ ?? 0);
    const foot = points[i] ??= { r: new V(), kind: "foot", i };
    foot.r.set(x, -R, z);
    const tip = points[4 + i] ??= { r: new V(), kind: "prop", i };
    // A lost prop leaves only the motor bell. A duct still holds its rim.
    const ring = s.f.duct && s.o.guardOn && s.guardDamage[i] < 1;
    const reach = s.d * (ring ? 0.53 : s.propWear[i] > 0.9 ? 0.11 : 0.5);
    const span = Math.hypot(ax, az) || 1;
    // Low enough that a blade strikes at about 30 degrees of tilt, as on a
    // real quad whose motors sit just above the ground.
    tip.r.set(x + (ax / span) * reach, s.d * (ring ? -0.36 : -0.23), z + (az / span) * reach);
    tip.ring = ring;
    // Upside down the quad leans on the prop nuts beside the battery.
    const crown = points[10 + i] ??= { r: new V(), kind: "prop", i };
    crown.r.set(tip.r.x, s.d * 0.12, tip.r.z);
    crown.ring = ring;
  }
  for (let i = 0; i < 2; i++) {
    const top = points[8 + i] ??= { r: new V(), kind: "top", i };
    top.r.set(-s.o.cg * 0.001, R * 0.8, (i ? 0.55 : -0.55) * s.arm - (s.cgZ ?? 0));
  }
  return points;
}
const local = new V(), turned = { x: 0, y: 0, z: 0, w: 1 };
// Distance from the centre of gravity to the outline along -normal.
export function reach(s, normal) {
  const { x, y, z, w } = s.q;
  turned.x = -x; turned.y = -y; turned.z = -z; turned.w = w;
  local.copy(normal).applyQuaternion(turned);
  let most = 0;
  for (const point of supports(s)) most = Math.max(most, -point.r.dot(local));
  return most;
}
const axis = new V(), slip = new V(), flow = new V();
// Impulses at every touching point, solved together against a static plane.
// Contact normal points into free space. Each step moves one point towards
// rest, so friction and resting contacts only ever remove energy.
function resolve(s, touching, nb, body, spin, bounce, friction) {
  const [jx, jy, jz] = s.J;
  const effective = (r, d) => {
    axis.crossVectors(r, d);
    return 1 / s.mass + axis.x ** 2 / jx + axis.y ** 2 / jy + axis.z ** 2 / jz;
  };
  const push = (r, d, j) => {
    body.addScaledVector(d, j / s.mass);
    axis.crossVectors(r, d);
    spin.x += (axis.x * j) / jx;
    spin.y += (axis.y * j) / jy;
    spin.z += (axis.z * j) / jz;
  };
  for (const c of touching) c.normal = c.rubbed = 0;
  for (let pass = 0; pass < 10; pass++) {
    for (const c of touching) {
      const r = c.r;
      flow.crossVectors(spin, r).add(body);
      const closing = flow.dot(nb), goal = c.closing > 0.6 ? c.closing * bounce : 0;
      const next = Math.max(0, c.normal + (goal - closing) / effective(r, nb));
      push(r, nb, next - c.normal);
      c.normal = next;
      slip.crossVectors(spin, r).add(body);
      slip.addScaledVector(nb, -slip.dot(nb));
      const speed = slip.length(), room = friction * c.normal - c.rubbed;
      if (speed < 1e-6 || room <= 0) continue;
      slip.multiplyScalar(-1 / speed);
      const grip = Math.min(room, speed / effective(r, slip));
      push(r, slip, grip);
      c.rubbed += grip;
    }
  }
}
const nextBody = new V(), nextSpin = new V();
export function contact(s, normal, penetration, material="solid") {
  const wet=Math.max(s.director?.rain??0,s.groundWet??0);
  const face=ground(material, wet);
  const n = normal.clone().normalize(),
    inv = s.q.clone().conjugate();
  const nb = n.clone().applyQuaternion(inv);
  const points = supports(s);
  let most = -Infinity;
  for (const c of points) most = Math.max(most, (c.reach = -c.r.dot(nb)));
  const body = s.v.clone().applyQuaternion(inv);
  // Points within a fast tick of the surface touch together.
  const touching = points.filter((c) => penetration - (most - c.reach) > -2e-4);
  if (!touching.length) touching.push(points.find((c) => c.reach === most));
  let hardest = 0;
  for (const c of touching) {
    c.closing = -flow.crossVectors(s.w, c.r).add(body).dot(nb);
    hardest = Math.max(hardest, c.closing);
  }
  const detachedBefore = s.detached;
  const normalSpeed = Math.max(0, -s.v.dot(n));
  const restitution = face.rebound * s.o.bounce * 0.01;
  if (
    s.o.damageOn &&
    (normalSpeed > 2.5 || s.w.length() * s.arm * 2 > 2.5 - normalSpeed)
  )
    impactDamage(s, nb, body, s.w, restitution, material);
  const released=!detachedBefore && s.detached;
  const initialJ=kinetic(s);
  const friction = face.friction * s.o.friction * 0.01;
  const solve = (bounce) => {
    nextBody.copy(body);
    nextSpin.copy(s.w);
    resolve(s, touching, nb, nextBody, nextSpin, bounce, friction);
    return 0.5 * (s.mass * nextBody.lengthSq() + s.J[0] * nextSpin.x ** 2 +
      s.J[1] * nextSpin.y ** 2 + s.J[2] * nextSpin.z ** 2);
  };
  // Several bouncing points can trade energy. A dead contact never adds any.
  if (solve(restitution) > initialJ) solve(0);
  s.v.copy(nextBody).applyQuaternion(s.q);
  s.w.copy(nextSpin);
  if (s.o.damageOn) scrapeProps(s, touching, nb, face);
  const shift=Math.max(0,penetration)+1e-6;
  s.p.addScaledVector(n,shift);
  if(released) {
    // Existing blade particles were emitted before this contact.
    releaseAssemblies(s,initialJ-kinetic(s),n.clone().multiplyScalar(shift));
    if(s.debrisPlane!=null)s.debrisPlane+=shift;
  }
  return Math.max(normalSpeed, hardest);
}

export function kinetic(s) {
  return .5*(s.mass*s.v.lengthSq()+s.J[0]*s.w.x**2+s.J[1]*s.w.y**2+s.J[2]*s.w.z**2);
}
