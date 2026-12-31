// Game estimates and bench references in FLIGHT-LOADING.md.
// Loaded RPM / (KV × volts) at full command with the nominal prop.
// Use the motor family, even when mounted on a different frame.
export function loadedFraction(motor) {
  if (motor.base !== 4) return 0.76;
  // F1204 2540, F1303 3018 and F1404 3016 operating points.
  // The 1604/4" combination extrapolates the last point.
  const width = motor.statorWidth;
  if (width <= 12) return 32065 / (5000 * 12.09);
  if (width === 13) return 34651 / (5000 * 11.7);
  return 40053 / (4600 * 15.64);
}

// Extra drag area per lightly driven rotor, m². A stopped, locked prop
// is part of the reference body CdA. No autorotation or shaft power credit.
export function rotorArea(d, blades, guard) {
  return Math.PI * d * d * 0.25 * 0.36 * (blades / 3) * (guard ? 0.75 : 1);
}

// Downward air-relative velocity in body axes. Fade as thrust-induced flow
// dominates or the aircraft turns edge-on. Force always dissipates energy.
export function descentDrag(area, rho, sink, lateral, induced) {
  if (sink <= 0) return 0;
  const v2 = sink * sink;
  const fraction = v2 / (v2 + lateral * lateral + 4 * induced * induced);
  return 0.5 * rho * area * v2 * fraction;
}

// Level-mode stick travel is a velocity request. Give lower ballistic
// loading more precision. The pilot can still use full power in Acro.
export function levelSpeeds(mass, dragArea, disks, diameter) {
  const loading = mass / (1.65 * dragArea + disks);
  const size = Math.min(1, diameter / 0.127);
  const scale = Math.min(1, Math.sqrt(loading / 12) * (0.65 + 0.35 * size));
  return {
    up: 7 * Math.max(0.5, scale),
    down: 7 * Math.max(0.4, scale * scale),
  };
}
