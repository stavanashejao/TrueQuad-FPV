// Reduced, discrete three-section arm damage. The denominator is a game parameter,
// not a measured fracture energy for a laminate or production chassis.
export function impactEnergy(mass, J, normal, x, z, speed, rebound) {
  const rx = -z * normal.y,
    ry = z * normal.x - x * normal.z,
    rz = x * normal.y;
  const inverse =
    1 / mass + (rx * rx) / J[0] + (ry * ry) / J[1] + (rz * rz) / J[2];
  return (0.5 * speed * speed * Math.max(0, 1 - rebound * rebound)) / inverse;
}
export function strikeArm(s, i, x, z, n, closing, share, shield, restitution) {
  const energy =
    impactEnergy(s.mass, s.J, n, x, z, closing, restitution) *
    share *
    (1 - shield);
  const old = s.armDamage[i];
  const grams = s.hw?.p.frame.g ?? s.f.mass * 0.22;
  const lever = Math.hypot(x, z) / Math.max(1e-6, Math.SQRT2 * s.arm);
  const capacity =
    (0.53 * (s.materials?.frameCapacity ?? 1) * grams * Math.sqrt(s.o.stiffness * 0.01)) /
    (s.hw?.build.impact ?? 1);
  // Resolve the incident energy into axial and transverse shares.
  // The effective contact mass already includes rotational compliance.
  // Use the arm axis in body coordinates independent of CG offset.
  const ax = s.armX?.[i] ?? s.arm;
  const az = s.armZ ?? s.arm;
  const along =
    ((i === 0 || i === 3 ? -ax : ax) * n.x + (i < 2 ? -az : az) * n.z) /
    Math.max(1e-6, Math.hypot(ax, az));
  const axial = Math.min(1, along * along);
  const layup = s.materials?.armModel ?? 0;
  const material = materials[layup];
  const d = s.sectionsWear;
  const index = i * 3;
  // Uniform axial strain energy, bending energy proportional to (L-x)^2.
  // Integrate across each third of the span rather than point-sampling
  // the bending stress at the root. The last station includes the mount.
  const bending = energy * (1 - axial) * lever;
  const compression = energy * axial;
  let worst = old;
  for (let j = 0; j < 3; j++) {
    const k = index + j;
    const fraction = bendingShares[j];
    const work = compression / 3 + bending * fraction;
    const strength =
      capacity * (material.axial[j] * axial + material.bend[j] * (1 - axial));
    const previous = d[k];
    const demand = work / Math.max(0.001, strength);
    // History-dependent residual strength. All failure scales are
    // synthetic. Preserve a finite margin for near-failed sections.
    const increment = Math.min(
      1,
      Math.max(0, demand - material.threshold) /
        (1 - material.softening * previous),
    );
    const next = (d[k] = previous + (1 - previous) * increment);
    worst = Math.max(worst, next);
    if (increment && s.ledger?.sectionsWear) {
      const prior = s.ledger.sectionsWear[k];
      s.ledger.sectionsWear[k] = prior + (1 - prior) * increment;
    }
  }
  if (worst > old) {
    s.armDamage[i] = worst;
    s.onLoss?.("arms", i, (worst - old) / (1 - old));
  }
  s.flexFactor = flexFactor(d);
}

// Strength fractions relative to the frame energy proxy. The light and
// reinforced options also change the global capacity in buildSpec.
const bendingShares = [19 / 27, 7 / 27, 1 / 27];
const materials = [
  {
    axial: [0.53, 0.56, 0.47],
    bend: [0.7, 0.43, 0.2],
    threshold: 0.025,
    softening: 0.72,
  },
  {
    axial: [0.49, 0.51, 0.44],
    bend: [0.66, 0.38, 0.16],
    threshold: 0.021,
    softening: 0.76,
  },
  {
    axial: [0.59, 0.62, 0.55],
    bend: [0.78, 0.49, 0.26],
    threshold: 0.035,
    softening: 0.66,
  },
  {
    axial: [0.4, 0.5, 0.51],
    bend: [0.88, 0.54, 0.24],
    threshold: 0.045,
    softening: 0.49,
  },
];

// Four cantilevers in parallel. Each arm contributes inverse compliance
// relative to its undamaged value. Retain residual stiffness for stability.
export function flexFactor(sections) {
  let sum = 0;
  for (let i = 0; i < 12; i += 3) {
    let compliance = 0;
    for (let j = 0; j < 3; j++)
      compliance += bendingShares[j] / (1 - 0.9 * sections[i + j]);
    sum += 1 / compliance;
  }
  return sum * 0.25;
}
