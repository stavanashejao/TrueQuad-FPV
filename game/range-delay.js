// Collins obliquity factor for tropospheric delay, elevation >= 5 deg.
// Multiply by a zenith path length in metres. The live receiver sees
// a residual after correction. The static replay uses the full delay.
export function slantFactor(sinElevation) {
  const u = Math.max(Math.sin((5 * Math.PI) / 180), Math.min(1, sinElevation));
  return 1.001 / Math.sqrt(0.002001 + u * u);
}
