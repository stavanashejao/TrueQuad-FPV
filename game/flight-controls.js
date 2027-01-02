import { resolve } from "./firmware/registry.js";
// Keep the saved assist/aid fields compatible with existing aircraft.
// hold splits the self-leveling family: 0 game Level, 1 Angle with a manual
// throttle, 2 barometer altitude hold, 3 GPS position hold.
export const flightModes = [
  "Acro", "Level", "Horizon", "Angle", "Altitude hold", "Position hold",
  "Loiter", "Brake", "Circle", "Land",
];
export const shortModes = ["Acro", "Level", "Horizon", "Angle", "Alt", "GPS", "Loiter", "Brake", "Circle", "Land"];
// Loiter, Brake, Circle and Land are ArduPilot flight modes.
export function modesFor(o) {
  const ap = !o.bf && o.altTune?.family === "ap";
  const placed = !!o.parts && (o.parts.gps !== "gps-0" || (!!o.parts.flow && o.parts.flow !== "flow-0"));
  return [0, 1, 2, 3, 4, ...(placed ? [5] : []), ...(ap ? (placed ? [6, 7, 8, 9] : [9]) : [])];
}
export const modeLabels = ["ACRO", "LEVEL", "HORIZON", "ANGLE", "ALT HOLD", "POS HOLD",
  "LOITER", "BRAKE", "CIRCLE", "LAND"];
export const modeHints = [
  "Manual throttle and rotation. Center each rotation axis to stop turning.",
  "Easiest. Levels itself, brakes and holds its climb speed for you.",
  "Self-leveling near center, rotation at the edges. Manual throttle.",
  "Levels itself. You work the throttle, and the quad drifts on until you brake.",
  "Levels itself and holds height with the barometer. It still drifts with the wind.",
  "Holds height and place when you let go. Needs a GPS with six satellites, or an optical flow camera near the ground.",
  "The stick sets a speed. Let go and it glides, then brakes to a stop.",
  "Stops as fast as it can and stays there. The sticks do nothing.",
  "Flies a circle around a point ahead, nose to the middle. Pitch changes the radius, roll the speed.",
  "Comes down on its own and stops the motors. You can still shift it with the stick.",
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
// Betaflight crashflip_rate: full power up to this turn rate, then less.
const flipRate = (s) => s.o.bf
  ? resolve("bf", s.o.extensions?.bf).crashflip_rate * 10 * Math.PI / 180 : 0;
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
      // Betaflight leaves the motors off unless told to arm again.
      if (s.o.bf && !resolve("bf", s.o.extensions?.bf).crashflip_auto_rearm) {
        s.armed = s.powered = false;
        s.flipped = true;
      }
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
  const pace = flipRate(s) || 3.5;
  const power = 0.85 * Math.abs(push) * Math.max(0, Math.min(1, 2 - turning / pace));
  for (let i = 0; i < 4; i++)
    // Reversed thrust on this side turns the quad the way the stick points.
    if ((sideways ? side[i] : -end[i]) * push > 0) s.outputs[i] = power;
}
