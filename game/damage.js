import { equipmentShock, strikeProfile } from "./impact-materials.js";
import {strikeArm} from "./fracture.js";
import {releaseBlade,breakup} from "./fragments.js";
import { predict } from "./intelligence/models.js";
// Virtual component wear. Rotor indices run clockwise from front left
// when viewed from above, with -Z forward. Damage is an effectiveness
// reduction, not a measurement of missing material or a fracture model.
export const corners = ["Front left", "Front right", "Rear right", "Rear left"];
export const short = ["FL", "FR", "RR", "RL"];
export const xs = [-1, 1, 1, -1],
  zs = [-1, -1, 1, 1];
const clip = (x) => Math.min(1, Math.max(0, x));
const add = (old, loss) => 1 - (1 - old) * (1 - clip(loss));
export function initDamage(s) {
  s.damage = [s.o.fault / 100, 0, 0, 0];
  s.propWear = [0, 0, 0, 0];
  s.motorDamage = [0, 0, 0, 0];
  s.armDamage = [0,0,0,0];
  s.sectionsWear = Array(12).fill(0);
  s.flexFactor=1;
  s.guardDamage = [0, 0, 0, 0];
  s.frameDamage = 0;
  s.incidents = [];
  s.bumpUntil = [0, 0, 0, 0];
  s.pending = null;
  s.practice={shaft:new Float64Array(4), debris:new Float64Array(4),loose:0,overload:0,drift:0};
}
export function refreshProps(s) {
  for (let i = 0; i < 4; i++)
    s.damage[i] = add(s.propWear[i], i === 0 ? s.o.fault / 100 : 0);
}
function log(s, what, event) {
  s.incidents.unshift({ t: s.t, what, ...event });
  s.incidents.length = Math.min(12, s.incidents.length);
}
export const faults = {
  chip: ["Chipped prop", 0.14, 0],
  bent: ["Bent prop", 0.36, 0],
  shed: ["Broken prop", 1, 0],
  bearing: ["Motor wear", 0, 0.35],
  stop: ["Motor failure", 0, 1],
  shaft: ["Bent shaft",0,0],
  debris: ["Tangled grass",0,0],
  loose: ["Loose flight controller",0,0],
  overload: ["Flight controller overload",0,0],
  drift: ["Roll stick drift",0,0],
  sync: ["ESC desynchronization",0,0],
};
export function requestFault(s, key, i, delay = 0) {
  if (key === "repair" || key === "cancel") {
    s.pending = null;
    if (key === "repair") {
      for (const a of [s.propWear, s.motorDamage, s.guardDamage, s.armDamage]) a.fill(0);
      s.frameDamage = 0;
      s.sectionsWear.fill(0);
      s.flexFactor=1;
      s.practice.shaft.fill(0);s.practice.debris.fill(0);
      s.practice.loose=s.practice.overload=s.practice.drift=0;
      s.powertrain.desync.fill(0);
      refreshProps(s);
      log(s, "Repaired in-flight wear", { kind: "repair" });
    } else log(s, "Canceled scheduled fault", { kind: "cancel" });
    return;
  }
  if (
    !Object.hasOwn(faults, key) ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 3 ||
    ![0, 3, 10, 30].includes(delay)
  )
    throw new RangeError("Invalid practice fault");
  s.pending = { key, i, due: s.t + delay };
  checkFault(s);
}
export function checkFault(s) {
  if (!s.pending || s.t + 1e-8 < s.pending.due) return;
  const { i, key } = s.pending,
    [name, prop, motor] = faults[key];
  s.pending = null;
  if(key==="sync"){s.powertrain.desync[i]=.14;s.powertrain.dropouts++;}
  if(key==="shaft"||key==="debris")s.practice[key][i]=1;
  if(["loose","overload","drift"].includes(key))s.practice[key]=1;
  s.propWear[i] = add(s.propWear[i], prop);
  s.motorDamage[i] = add(s.motorDamage[i], motor);
  refreshProps(s);
  log(s, short[i] + " · " + name + " · practice", {
    kind: "fault",
    loss: Math.max(prop, motor)||.17,
  });
}
// A brush with flexible foliage removes some translational energy. Register
// wear once per pass. The separate rigid contact handles trunk strikes.
export function brushTree(s, info, dt) {
  const tree = info.foliage;
  if (info.trunk) return null;
  if (!tree) {
    if (s.t >= (s.clearFoliageAt ?? 0)) s.brushed = false;
    return null;
  }
  const speed = s.v.length();
  s.v.multiplyScalar(
    Math.exp(-dt * (0.4 + 1.65 * info.density) * Math.min(speed, 15)),
  );
  const dx = s.p.x - tree[0],
    dz = s.p.z - tree[2],
    distance = Math.max(0.01, Math.hypot(dx, dz));
  if (info.density > 0) {
    s.treeWake = Math.min(1, info.density);
    s.treeTime = s.t;
    s.treeX = dx / distance;
    s.treeZ = dz / distance;
  }
  s.clearFoliageAt = s.t + 0.12;
  if (s.brushed || speed < 0.35 || info.density < 0.025) return null;
  s.brushed = true;
  const toward = s.p
    .clone()
    .set(tree[0] - s.p.x, 0, tree[2] - s.p.z)
    .applyQuaternion(s.q.clone().conjugate());
  const i = toward.z < 0 ? (toward.x < 0 ? 0 : 1) : toward.x < 0 ? 3 : 2;
  const protectedBlade = s.f.duct && s.o.guardOn && s.guardDamage[i] < 1;
  const loss =
    s.o.damageOn && s.rps[i] > 1
      ? Math.min(
          0.018,
          (0.001 + 0.0009 * speed) *
            (0.5 + info.density) *
            (0.65 + 0.7 * clip(s.rps[i] / s.maxSpin)),
        )
      : 0;
  if (loss) {
    if (protectedBlade) {
      const scuff = 0.25 * loss;
      s.onLoss?.("guards", i, scuff);
      s.guardDamage[i] = add(s.guardDamage[i], scuff);
      log(s, short[i] + " · duct brush", {kind:"impact", speed, loss:scuff});
      return speed;
    }
    if(info.density>.8&&speed>5)s.practice.debris[i]=Math.max(s.practice.debris[i],.12);
    s.onLoss?.("prop", i, loss);
    s.propWear[i] = add(s.propWear[i], loss);
    refreshProps(s);
    log(s, short[i] + " · branch contact", { kind: "impact", speed, loss });
  }
  return speed;
}
// The contact plane is known, not the exact struck blade. Project the
// hub locations onto its body-space normal, allowing tied leading edges.
// Closing speed at each hub includes the pre-impact body rotation.
export function impactDamage(s, n, v, w, restitution=s.o.bounce*.01, surface="solid") {
  if (!s.o.damageOn) return;
  const guarded = s.f.duct && s.o.guardOn;
  const side = Math.hypot(n.x, n.z);
  const exposure = clip(side + Math.max(0, -n.y));
  // Project the actual hubs so swept and elongated frames make contact at
  // the correct leading corner. For a level landing all four contacts tie.
  const projection = (i) =>
    n.x * xs[i] * (s.armX?.[i] ?? s.arm) + n.z * zs[i] * (s.armZ ?? s.arm);
  const leading = Math.min(
    projection(0),
    projection(1),
    projection(2),
    projection(3),
  );
  const contactWeight = i => clip(1 - (projection(i)-leading)/(.22*s.d));
  const total=contactWeight(0)+contactWeight(1)+contactWeight(2)+contactWeight(3);
  let loss = 0,
    failedArms = 0,
    maxSpeed = 0,
    peak = null,
    hit = [];
  for (let i = 0; i < 4; i++) {
    const proximity = contactWeight(i);
    if (!proximity) continue;
    const x = xs[i] * (s.armX?.[i] ?? s.arm) - s.o.cg * 0.001,
      z = zs[i] * (s.armZ ?? s.arm) - s.cgZ;
    const approach = -(
      v.dot(n) +
      w.y * z * n.x +
      (w.z * x - w.x * z) * n.y -
      w.y * x * n.z
    );
    if (approach <= 2.5) continue;
    // Soft contacts flex first. Count a cluster of small bounces at the
    // same corner once, but always resolve the physical contact impulse.
    if (approach < 6 && s.t < s.bumpUntil[i]) continue;
    s.bumpUntil[i] = s.t + 0.14;
    const u = clip((approach - 4) / 5);
    const damageShare = 0.055 + 0.945 * u * u * (3 - 2 * u);
    maxSpeed = Math.max(maxSpeed, approach);
    const profile = strikeProfile(s, n, surface, approach, s.guardDamage[i]);
    if (!peak || profile.meanG > peak.meanG) peak = profile;
    // Squared closing speed is a proxy for specific impact energy.
    const severity = predict("impact", [
      Math.min(1, approach / 16),
      s.mass / (s.mass + 0.45),
      exposure,
      s.o.stiffness / 200,
    ]);
    const load =
      ((damageShare * proximity * (approach ** 2 - 2.5 ** 2)) / 172) * (1 + 0.25 * severity);
    const protection = profile.shielding;
    const previous = s.armDamage[i];
    strikeArm(s,i,x,z,n,approach,damageShare*profile.hard*proximity/total,protection,restitution);
    if (previous < 1 && s.armDamage[i] >= 1) failedArms |= 1 << i;
    if (guarded) {
      const crush = profile.guardLoss * proximity * damageShare;
      s.onLoss?.("guards", i, crush);
      s.guardDamage[i] = add(s.guardDamage[i], crush);
      loss = Math.max(loss, crush);
    }
    const spin = clip(s.rps[i] / s.maxSpin);
    const blade =
      (s.hw?.build.wear ?? 1) * load * profile.hard * (0.08 + 0.92 * exposure) *
      (0.55 + spin) * profile.penetration * (1 - 0.45 * protection);
    const bearing =
      Math.max(0, load * profile.hard - 0.15) *
      (0.13 + 0.34 * exposure) *
      (1 - 0.5 * protection);
    if(blade>=1 && s.propWear[i]<1)releaseBlade(s,i,x,z);
    s.onLoss?.("prop", i, blade);
    s.onLoss?.("motor", i, bearing);
    loss = Math.max(
      loss,
      add(s.propWear[i], blade) - s.propWear[i],
      add(s.motorDamage[i], bearing) - s.motorDamage[i],
    );
    s.propWear[i] = add(s.propWear[i], blade);
    s.motorDamage[i] = add(s.motorDamage[i], bearing);
    hit.push(short[i]);
  }
  if (!hit.length) return;
  const frameLoss = (s.hw?.build.impact ?? 1) * Math.max(0, maxSpeed ** 2 - 36) *
    peak.hard * (1 - peak.shielding) / (450 * s.materials.frameCapacity);
  s.onLoss?.("frame", 0, frameLoss);
  s.frameDamage = add(s.frameDamage, frameLoss);
  equipmentShock(s, n, peak.meanG, maxSpeed);
  const normalSpeed = Math.max(0, -v.dot(n));
  if (failedArms || normalSpeed > 16) breakup(s, normalSpeed, n, failedArms);
  refreshProps(s);
  const detail = peak.first + " · " + peak.material + " · " + surface +
    " · ~" + Math.round(peak.meanG) + " g avg";
  log(s, hit.join(" / ") + " · impact " + maxSpeed.toFixed(1) + " m/s · " + detail, {
    detail, meanG: peak.meanG, first: peak.first, material: peak.material, surface,
    kind: "impact",
    speed: maxSpeed,
    loss,
  });
}
