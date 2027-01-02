import { Quaternion, Vector3 } from "three";
import { equipmentShock, strikeProfile } from "./impact-materials.js";
import {strikeArm, impactEnergy} from "./fracture.js";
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
// Twigs seldom pull evenly. Drag acts on the side that is in the leaves and
// turns the nose toward the tree. Single twigs then catch one blade or arm
// for a moment, wherever the path meets them, and kick the frame about.
const grab = new Vector3(), pull = new Vector3(), home = new Quaternion();
function twigs(s, density, speed, outX, outZ, dt) {
  if (!s.J || !s.w?.isVector3 || !(s.arm > 0) || speed < 0.35) return;
  home.copy(s.q).conjugate();
  const k = (0.4 + 1.65 * density) * Math.min(speed, 15);
  grab.set(-outX, 0, -outZ).applyQuaternion(home).multiplyScalar(s.arm * 0.5 * (1 - density));
  pull.copy(s.v).applyQuaternion(home).multiplyScalar(-k * s.mass * 0.35);
  grab.cross(pull);
  s.twigPath = (s.twigPath ?? 0) + speed * dt;
  const cell = Math.floor(s.twigPath / 0.16),
    hash = (n) => {
      const v = Math.sin(cell * 127.1 + n * 311.7) * 43758.5453;
      return v - Math.floor(v);
    },
    caught = hash(0) < 0.25 + 0.5 * density ? density * Math.min(1, speed / 7) * 110 : 0;
  const limit = (v, top) => Math.max(-top, Math.min(top, v));
  s.w.x += dt * (limit(grab.x / s.J[0], 160) + caught * (hash(1) * 2 - 1));
  s.w.y += dt * (limit(grab.y / s.J[1], 120) + caught * (hash(2) * 2 - 1) * 0.7);
  s.w.z += dt * (limit(grab.z / s.J[2], 160) + caught * (hash(3) * 2 - 1));
}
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
    s.leafStrike = (s.leafStrike ?? 0) + info.density * speed * dt;
    s.struckTree = tree;
    twigs(s, info.density, speed, dx / distance, dz / distance, dt);
  }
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
// Loss fraction from energy over strength: nothing below the yield point,
// then a smooth rise to complete failure.
function yieldLoss(x, start) {
  const u = clip((x - start) / (1 - start));
  return u * (0.55 + 0.45 * u);
}
// A spinning blade that touches the ground chips at every pass and brakes the
// rotor. Its reaction kicks the quad sideways, which is how a low clip at
// speed turns into a tumble. Energy comes from the rotor.
export function scrapeProps(s, touching, n, face) {
  for (const c of touching) {
    if (c.kind !== "prop" || c.ring || !(c.normal > 0)) continue;
    const i = c.i, rps = s.rps[i];
    if (rps < 4 || s.propWear[i] >= 1) continue;
    const tip = Math.PI * s.d * rps, h = 1 / 480;
    const chip = Math.min(0.2, h * 9 * face.wear * (tip / 110) ** 1.5 * (s.hw?.build.wear ?? 1));
    s.propWear[i] = add(s.propWear[i], chip);
    s.onLoss?.("prop", i, chip);
    refreshProps(s);
    const inertia = s.propInertia || 1e-6;
    const kick = Math.min(0.35 * face.friction * c.normal + 2e-4 * tip * s.mass,
      (0.08 * inertia * 2 * Math.PI * rps) / (0.5 * s.d));
    s.rps[i] = Math.max(0, rps - (kick * 0.5 * s.d) / (inertia * 2 * Math.PI));
    // Blade travel at the outer edge is across the arm. FL and RR turn clockwise.
    const turn = Math.sign(s.rotors?.spin[i] ?? 1) * (i % 2 ? -1 : 1);
    const len = Math.hypot(c.r.x, c.r.z) || 1;
    const k = s.v.clone().set((turn * c.r.z) / len, 0, (-turn * c.r.x) / len);
    k.addScaledVector(n, -k.dot(n));
    const moment = c.r.clone().cross(k).multiplyScalar(kick);
    s.v.addScaledVector(k.applyQuaternion(s.q), kick / s.mass);
    s.w.x += moment.x / s.J[0];
    s.w.y += moment.y / s.J[1];
    s.w.z += moment.z / s.J[2];
    const scar = (s.scrape ??= [0, 0, 0, 0]);
    scar[i] += chip;
    if (scar[i] > 0.06 || s.propWear[i] >= 0.9) {
      // A strike inside the same hit belongs to that entry.
      const last = s.incidents[0];
      if (last?.kind === "impact" && last.t === s.t) last.loss = Math.max(last.loss ?? 0, scar[i]);
      else log(s, short[i] + " · prop strike", { kind: "impact", speed: tip, loss: scar[i], scrape: true });
      scar[i] = 0;
    }
  }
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
  // Strength of one prop, one motor and the chassis, in joules. They follow
  // the fitted weight, so heavy long-range parts survive more and a loaded
  // quad hits its parts harder.
  const grams = s.hw?.p;
  const props = s.hw?.build.wear ?? 1;
  const propJ = (3.1 * (grams ? grams.prop.g / 4 : s.f.mass * 0.0085)) / props;
  const motorJ = 1.9 * (grams ? grams.motor.g / 4 : s.f.mass * 0.055);
  const frameJ = (1.15 * s.materials.frameCapacity * (grams ? grams.frame.g : s.f.mass * 0.22)) /
    (s.hw?.build.impact ?? 1);
  let loss = 0,
    failedArms = 0,
    maxSpeed = 0,
    chassis = 0,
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
    const severity = predict("impact", [
      Math.min(1, approach / 16),
      s.mass / (s.mass + 0.45),
      exposure,
      s.o.stiffness / 200,
    ]);
    // Energy this corner has to absorb: its share of the moving mass,
    // reduced by what the surface gives, plus part of the sideways slide.
    const across = Math.hypot(v.x + w.y * z, v.y + w.z * x - w.x * z, v.z - w.y * x);
    const slide = Math.sqrt(Math.max(0, across ** 2 - approach ** 2));
    const share = (damageShare * proximity) / Math.max(1, 0.3 * total);
    const mass = impactEnergy(s.mass, s.J, n, x, z, 1, restitution) * 2;
    const energy = share * profile.hard * (1 + 0.25 * severity) *
      mass * (0.5 * (approach ** 2 - 2.5 ** 2) + 0.3 * approach * Math.min(slide, 2.5 * approach));
    const protection = profile.shielding;
    const previous = s.armDamage[i];
    // Props give way first and spare the motor and arm behind them.
    const spare = Math.max(0, energy - 0.5 * propJ * (1 - s.propWear[i]) * exposure);
    strikeArm(s,i,x,z,n,approach,energy>0?spare/(mass*0.5*approach**2):0,protection,restitution);
    if (previous < 1 && s.armDamage[i] >= 1) failedArms |= 1 << i;
    if (guarded) {
      const crush = profile.guardLoss * proximity * damageShare;
      s.onLoss?.("guards", i, crush);
      s.guardDamage[i] = add(s.guardDamage[i], crush);
      loss = Math.max(loss, crush);
    }
    const spin = clip(s.rps[i] / s.maxSpin);
    const blade = yieldLoss(
      (energy * (0.08 + 0.92 * Math.sqrt(exposure)) * (0.6 + 0.7 * spin) *
        profile.penetration * (1 - 0.45 * protection)) / propJ, 0.07);
    const bearing = yieldLoss(
      (spare * (0.3 + 0.7 * exposure) * (1 - 0.5 * protection)) / motorJ, 0.1);
    chassis += spare * (1 - protection);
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
  const frameLoss = yieldLoss(chassis / frameJ, 0.12);
  s.onLoss?.("frame", 0, frameLoss);
  s.frameDamage = add(s.frameDamage, frameLoss);
  equipmentShock(s, n, peak.meanG, maxSpeed);
  // Mounts and straps let go one after another as the shock grows. Express it
  // as the speed of an equal hit on concrete. Extra payload pulls harder.
  const load = Math.sqrt(s.mass * 1000 / (s.hw?.referenceMass ?? s.f.mass));
  const shock = Math.max(0, -v.dot(n)) * peak.hard ** 0.3 *
    Math.min(1.3, Math.max(0.8, load)) * (guarded ? 0.8 : 1);
  if (failedArms || shock > 14) breakup(s, shock, n, failedArms);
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
