// Reduced, discrete arm-root damage. The denominator is a game parameter,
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
    (0.53 * grams * Math.sqrt(s.o.stiffness * 0.01)) /
    (s.hw?.build.impact ?? 1);
  // Resolve the incident energy into axial and transverse shares.
  // The effective contact mass already includes rotational compliance.
  // Use reduced axial vulnerability and a transverse lever, independent
  // of the CG offset. This is a game proxy for root failure.
  const ax = s.armX?.[i] ?? s.arm;
  const az = s.armZ ?? s.arm;
  const along =
    ((i === 0 || i === 3 ? -ax : ax) * n.x + (i < 2 ? -az : az) * n.z) /
    Math.max(1e-6, Math.hypot(ax, az));
  const axial = Math.min(1, along * along);
  const load =
    (energy * (0.7 * axial + lever * (1 - axial))) / Math.max(0.001, capacity);
  // Residual capacity falls with prior impacts. A bending hit and a
  // glancing hit can thus leave different residual strength on each arm.
  const damage = Math.min(1, Math.max(0, load - 0.025) / (1 - 0.72 * old));
  s.armDamage[i] = old + (1 - old) * damage;
  if (damage) s.onLoss?.("arms", i, damage);
}
