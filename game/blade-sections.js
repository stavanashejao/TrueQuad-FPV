// Blade-element estimate of the first spatial moment of lift. Existing
// tunnel polars own the net thrust. No second addition to collective lift.
// Integrate over a revolution to avoid aliasing shaft rates above Nyquist.
const stations = 8,
  sectors = 16;
const sin = Float64Array.from({ length: sectors }, (_, i) =>
  Math.sin((i * 2 * Math.PI) / sectors),
);

// Dimensionless velocities normalized by tip speed. Positive mu adds to
// the advancing side. Ideal helical pitch, synthetic taper and bounded
// thin-airfoil lift slope. Exclude reverse-flow stations from the fit.
export function sectionMoment(mu, inflow, pitchRatio) {
  if (mu === 0) return 0;
  const axial = Math.max(-0.12, Math.min(0.25, inflow));
  let first = 0,
    weight = 0;
  for (let b = 0; b < stations; b++) {
    const r = 0.2 + (0.8 * (b + 0.5)) / stations;
    const twist = Math.atan(pitchRatio / (Math.PI * r));
    const chord = 1 - 0.55 * r;
    for (let j = 0; j < sectors; j++) {
      const radial = sin[j];
      const speed = r + mu * radial;
      if (speed <= 0) continue;
      const alpha = twist - Math.atan2(axial, speed);
      const cl = Math.min(1.1, Math.max(-1.1, 2 * Math.PI * alpha));
      const lift =
        chord * speed * Math.sqrt(speed * speed + axial * axial) * cl;
      first += lift * r * radial;
      weight += Math.abs(lift);
    }
  }
  return Math.max(-0.25, Math.min(0.25, first / Math.max(1e-8, weight)));
}
// Cache a small table per pitch ratio, interpolating four stations per
// hub at 480 Hz. Bound the table cache during repeated live retuning.
const tables = new Map(),
  rows = 16,
  cols = 16;
export function bladeTable(pitchRatio) {
  const key = Math.round(100 * pitchRatio);
  if (tables.has(key)) return tables.get(key);
  const a = new Float32Array((rows + 1) * (cols + 1));
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= cols; j++)
      a[i * (cols + 1) + j] = sectionMoment(
        (0.4 * j) / cols,
        (0.37 * i) / rows - 0.12,
        key * 0.01,
      );
  if (tables.size >= 16) tables.delete(tables.keys().next().value);
  tables.set(key, a);
  return a;
}
export function liftOffset(a, mu, inflow) {
  const x = Math.min(1, Math.max(0, mu / 0.4)) * cols;
  const y = Math.min(1, Math.max(0, (inflow + 0.12) / 0.37)) * rows;
  const i = Math.min(cols - 1, x | 0),
    j = Math.min(rows - 1, y | 0);
  const k = i + (cols + 1) * j,
    l = k + cols + 1;
  const u = x - i,
    v = y - j;
  return (
    (1 - v) * (a[k] + u * (a[k + 1] - a[k])) +
    v * (a[l] + u * (a[l + 1] - a[l]))
  );
}

// Fixed-thrust, edgewise actuator disc. Zeng, Xu & Zhang, Eq. 65, with
// hover velocity based on this hub's thrust. Rationalize before evaluating
// to avoid loss of significance at large advance ratios.
export function crossflowRatio(cross, hover) {
  if (!(hover > 0) || !cross) return 1;
  const q = (cross / hover) ** 2;
  return Math.sqrt(2 / (Math.sqrt(q * q + 4) + q));
}

// Convective relaxation is a proxy, independent of the wake encounter model.
// Store a dimensionless ratio per disc. Zero thrust resets its memory.
export function dynamicInflow(last, cross, hover, diameter, h) {
  if (!(hover > 0)) return 1;
  const target = crossflowRatio(cross, hover);
  const rate = (2 * hover + cross) / (diameter * 0.5);
  return last + (target - last) * -Math.expm1(-h * rate);
}
