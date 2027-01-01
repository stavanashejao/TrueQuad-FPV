// Keep the saved assist/aid fields compatible with existing aircraft.
// hold splits the self-leveling family: 0 game Level, 1 Angle with a manual
// throttle, 2 barometer altitude hold, 3 GPS position hold.
export const flightModes = [
  "Acro", "Level", "Horizon", "Angle", "Altitude hold", "Position hold",
];
export const modeLabels = ["ACRO", "LEVEL", "HORIZON", "ANGLE", "ALT HOLD", "POS HOLD"];
export const modeHints = [
  "Manual throttle and rotation. Center each rotation axis to stop turning.",
  "Easiest. Levels itself, brakes and holds its climb speed for you.",
  "Self-leveling near center, rotation at the edges. Manual throttle.",
  "Levels itself. You work the throttle, and the quad drifts on until you brake.",
  "Levels itself and holds height with the barometer. It still drifts with the wind.",
  "Holds height and place with GPS when you let go. Needs a GPS and six satellites.",
];
export const responses = ["Soft", "Balanced", "Direct"];
export function flightMode(o) {
  return o.assist ? (o.hold > 0 ? 2 + o.hold : 1) : o.aid === 1 ? 2 : 0;
}
// True while the flight controller works the throttle.
export function autoThrottle(o, returning = false) {
  return !!o.assist && (o.hold !== 1 || returning);
}
export function modeSettings(index) {
  return {
    assist: index === 1 || index > 2,
    aid: index === 2 ? 1 : 0,
    hold: index > 2 ? index - 2 : 0,
  };
}
export function stickLayout(o) {
  // Self-leveling needs spring-return bank and pitch to recover on release.
  if (autoThrottle(o) || ((o.assist || o.aid === 1) && o.stickMode === 0)) return 2;
  return o.stickMode;
}
// Pilot-side shaping only. Lab signals and the firmware rate tables stay raw.
export function responseCurve(x, preset) {
  const amount = preset === 0 ? 0.45 : preset === 1 ? 0.25 : 0;
  return x * (1 - amount * (1 - x * x));
}

// Simulator recovery assist. Require a slow, inverted quad resting on a
// solid surface. Preserve horizontal position, wear, battery and firmware.
export function flipUpright(sim, floor) {
  if (sim.crashStopped || !sim.powered) return "Motors stopped · Reset flight";
  if (sim.up.y >= -0.25) return "Flip requires an upside-down quad";
  if (
    !(floor >= 0) ||
    Math.abs(sim.p.y - floor) > sim.d * 0.52 + 0.04 ||
    sim.v.length() > 1.5 ||
    sim.w.length() > 6
  )
    return "Wait for ground contact";
  const nose = sim.up.clone().set(0, 0, -1).applyQuaternion(sim.q);
  sim.up.set(0, 1, 0);
  sim.q.setFromAxisAngle(sim.up, Math.atan2(-nose.x, -nose.z));
  sim.p.y = floor + sim.d * 0.52 + 0.012;
  sim.v.set(0, 0, 0);
  sim.w.set(0, 0, 0);
  sim.I.fill(0);
  sim.aid.resetBlend();
  return null;
}
