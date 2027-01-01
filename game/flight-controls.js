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

// Turtle mode, as in Betaflight. The motors stop, then the pair on the side
// you push spins backwards and rolls the quad over its other edge.
// Returns a message when it cannot start.
export function flipUpright(sim, floor) {
  if (sim.turtle) {
    sim.turtle = null;
    return "Turtle mode off";
  }
  if (!sim.armed || !sim.powered) return "Arm first, then flip";
  if (sim.up.y >= 0.5) return "Flip requires an upside-down quad";
  if (
    !(floor >= 0) ||
    Math.abs(sim.p.y - floor) > sim.d * 0.75 + 0.04 ||
    sim.v.length() > 1.5 ||
    sim.w.length() > 6
  )
    return "Wait for ground contact";
  sim.turtle = { ready: false, since: sim.t };
  sim.I.fill(0);
  sim.aid.resetBlend();
  return null;
}
// Motor order FL FR RR RL. Body pitch up is +X, left bank is +Z.
const side = [-1, 1, 1, -1], end = [-1, -1, 1, 1];
export function turtleOutputs(s, pitch, roll, limit) {
  const mode = s.turtle, still = s.rps.every((n) => n < 4);
  s.outputs.fill(0);
  s.throttle = 0;
  // The ESCs reverse only once the props have stopped, both ways round.
  // Cut the power past the edge and let it fall onto its feet.
  if (mode.over ||= mode.ready && s.up.y > 0.1) {
    if (still) {
      s.turtle = null;
      s.landed = true;
    }
    return;
  }
  if (!mode.ready) {
    mode.ready = still;
    return;
  }
  // The stronger axis wins, so two motors always share the lift. A careful
  // pilot eases off as it starts to turn.
  const sideways = Math.abs(roll) > Math.abs(pitch);
  const push = sideways ? roll : pitch;
  if (Math.abs(push) < 0.15 || !limit) return;
  const turning = Math.abs(sideways ? s.w.z : s.w.x);
  const power = 0.85 * Math.abs(push) * Math.max(0, Math.min(1, 2 - turning / 3.5));
  for (let i = 0; i < 4; i++)
    // Reversed thrust on this side turns the quad the way the stick points.
    if ((sideways ? side[i] : -end[i]) * push > 0) s.outputs[i] = power;
}
