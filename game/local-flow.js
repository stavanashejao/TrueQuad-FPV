// Local perturbations refreshed at 30 Hz, shared by the four hub queries.
export function localFlow(s, wall, wx, wz, height) {
  const p = s.p;

  s.trafficWake = 0;
  for (const a of s.traffic ?? []) {
    if (
      Math.abs(p.x - a.x) > a.rx + 55 ||
      Math.abs(p.z - a.z) > a.rz + 55 ||
      Math.abs(p.y - a.y) > 12
    )
      continue;
    a.pose(s.t + (s.trafficClock ?? 0));
    const v = a.velocity,
      r = a.position,
      speed = Math.hypot(v.x, v.z);
    if (speed < 1) continue;
    const dx = p.x - r.x,
      dz = p.z - r.z;
    const trail = -(dx * v.x + dz * v.z) / speed;
    if (trail < 0 || trail > 50) continue;
    const cross = (dx * v.z - dz * v.x) / speed;
    s.trafficWake +=
      0.13 *
      speed *
      Math.exp(
        -trail / 18 - (cross ** 2 + (p.y - r.y - 1) ** 2) / (5 + 0.28 * trail),
      );
  }
  const sun = s.director?.sun ?? 0.6;
  s.seaBreeze = s.coast
    ? Math.max(-0.3, sun) *
      Math.exp(-height / 90) *
      Math.max(0, 1 - Math.abs(p.y - height) / 35)
    : 0;
  s.localGust =
    0.18 *
    Math.sin(0.007 * p.x + 0.012 * p.z - 0.23 * s.t) *
    Math.cos(0.011 * p.x + 0.13 * s.t);
}
