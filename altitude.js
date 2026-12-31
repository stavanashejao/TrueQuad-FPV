// Air-column calculations used by Flight, the virtual bench and Weather.
// Geometric heights and aerodynamic roughness in metres, T in kelvin.
const bound = (x, a, b) => Math.min(b, Math.max(a, x));
export const viscosity = (T) =>
  (1.716e-5 * (T / 273.15) ** 1.5 * 383.55) / (T + 110.4);
const ref = viscosity(288.15) / 1.225;
export const airRatio = (rho, T) =>
  bound((rho * ref) / viscosity(T), 0.5, 1.25);

// Relative change of Re at constant RPM and geometry. Log-log slopes
// from UIUC data, retaining only trends with R² >= .7 (see checks).
// Interpolate adjacent diameters to avoid jumps while changing prop size.
const bands = [
  [3, 0.053534, 0],
  [3.2, 0.101003, 0.077949],
  [5, 0, 0],
  [7, 0.171837, -0.152631],
  [10, 0.076148, 0],
];
export function sensitivity(diameter) {
  const inches = diameter / 0.0254;
  let i = 1;
  while (i < bands.length - 1 && inches > bands[i][0]) i++;
  const a = bands[i - 1],
    b = bands[i],
    t = bound((inches - a[0]) / (b[0] - a[0]), 0, 1);
  return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
}
export function altitudeLoad(s, rho, T) {
  const ratio = airRatio(rho, T);
  s.ct = s.staticCT * ratio ** s.reSlope[0];
  s.cp = s.staticCP * ratio ** s.reSlope[1];
  s.coolingScale = Math.sqrt(ratio);
  s.hoverSpin = Math.sqrt((s.mass * 9.80665) / (4 * rho * s.ct * s.d ** 4));
}

// Neutral log law, integrated Businger-Dyer correction in the surface
// layer. The large-scale profile above it is a bounded game scenario.
// Hour-dependent stability is synthetic. Gusts remain in the local solver.
function psi(zeta) {
  if (zeta >= 0) return -5 * zeta;
  const x = Math.sqrt(Math.sqrt(1 - 16 * zeta));
  return (
    2 * Math.log((1 + x) / 2) +
    Math.log((1 + x * x) / 2) -
    2 * Math.atan(x) +
    Math.PI / 2
  );
}
export function stability(sky) {
  if (!sky) return 0;
  const sun = bound(sky.sun ?? 0, -1, 1);
  return (
    -sun *
    (sun < 0 ? 1 / 280 : 1 / 100) *
    (1 - 0.85 * bound(sky.rain ?? 0, 0, 1)) *
    (1 - 0.65 * bound(sky.mist ?? 0, 0, 1))
  );
}
function profile(z, z0, inverseL) {
  return Math.log(z / z0) - psi(z * inverseL) + psi(z0 * inverseL);
}
export function windRatio(height, z0, inverseL = 0) {
  if (!z0) return 1;
  const z = bound(height, z0, 100);
  const ratio = profile(z, z0, inverseL) / profile(10, z0, inverseL);
  if (height <= 100) return ratio;
  // Match the surface-layer gradient at 100 m, then smoothly level off.
  const gradient =
    inverseL >= 0 ? 1 + 500 * inverseL : (1 - 1600 * inverseL) ** -0.25;
  return (
    ratio +
    (gradient / profile(10, z0, inverseL)) * -Math.expm1(-(height - 100) / 100)
  );
}
export function meanSpeed(u10, height, z0, inverseL, shear = 0) {
  return Math.max(
    0,
    u10 * windRatio(height, z0, inverseL) + shear * bound(height / 10, 0, 5),
  );
}
export function referenceWind(base, o, sky) {
  return base.indoor || !o.windOn
    ? 0
    : base.speed * o.wind * (sky?.speed ?? 1) * 0.01;
}
export function meanAt(base, o, sky, h, z0 = base.roughness ?? 0.03) {
  if (base.indoor || !o.windOn) return 0;
  return meanSpeed(
    referenceWind(base, o, sky),
    h,
    base.uniform ? 0 : z0,
    stability(sky),
    o.shear,
  );
}

// Blend log roughness across the shoreline to avoid a crosswind impulse.
export function shoreRoughness(bed, land, sea) {
  if (bed <= -1.5) return sea;
  if (bed >= 1.5) return land;
  const x = 0.5 + bed / 3,
    t = x * x * (3 - 2 * x);
  return sea * (land / sea) ** t;
}
