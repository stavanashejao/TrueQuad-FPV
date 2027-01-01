// Air loads that turn the whole aircraft: rotor and body damping, plus the
// moments that tip a falling or diving quad. Estimates in FLIGHT-LOADING.md.
import { verticalAreaRatio } from "./flight-loading.js";

// A tilting rotor meets faster air on one side. Blade-element hub damping,
// halved for the induced flow that follows the tilt. Chord is .19 of radius
// for the three-blade reference. The arm part already sits in the axial flow.
const hub = (0.5 * 5.7 * 0.19) / 16;
export function rotationDamping(out, s, airSpeed) {
  const { w, arm, armZ, d, rho, J, rps, damage, armDamage } = s;
  const r = d / 2;
  let spin = 0;
  for (let i = 0; i < 4; i++)
    if (!(armDamage[i] >= 1)) spin += Math.abs(rps[i]) * (1 - damage[i]);
  const rotor = hub * rho * s.o.blades * r ** 5 * 2 * Math.PI * spin;
  // Flat arms, motors and stopped blades sweep through the air as it turns.
  const plate = 0.5 * rho * s.dragArea * verticalAreaRatio;
  const side = 0.5 * rho * s.dragArea;
  const pitch = plate * armZ * armZ * (0.5 * airSpeed + 0.35 * armZ * Math.abs(w.x));
  const roll = plate * arm * arm * (0.5 * airSpeed + 0.35 * arm * Math.abs(w.z));
  const yaw = side * (arm * arm + armZ * armZ) *
    (0.5 * airSpeed + 0.5 * arm * Math.abs(w.y));
  out[0] = (rotor + pitch) / J[0];
  out[1] = yaw / J[1];
  out[2] = (rotor + roll) / J[2];
  return out;
}

// Body axes, N·m. Drag acts beside the centre of mass, and a flat frame
// tries to turn broadside to the flow, so a dead quad never falls nose first.
export function bodyMoment(out, s, air, force, airSpeed) {
  const x = -s.o.cg * 0.001,
    y = -s.dragLever,
    z = -s.cgZ;
  out.set(
    y * force.z - z * force.y,
    z * force.x - x * force.z,
    x * force.y - y * force.x,
  );
  if (airSpeed < 0.05) return out;
  const plate =
    s.rho * s.dragArea * verticalAreaRatio * 2 * s.arm * 0.03 * air.y;
  // Half of rho V² S c Cm sin(2a), written with the body-axis velocity.
  out.x += plate * air.z;
  out.z -= plate * air.x;
  const powered = s.rps[0] + s.rps[1] + s.rps[2] + s.rps[3] > 0.5 * s.hoverSpin;
  if (powered) return out;
  // Without thrust the wake behind the frame sheds unevenly and rocks it.
  const shed = (s.shedding ??= { seed: ((s.o.seed ?? 6215) ^ 0x2f6b) >>> 0, v: [0, 0, 0] });
  const rate = Math.min(1, (0.9 * airSpeed) / (2 * s.arm * 480));
  const size = 0.5 * s.rho * airSpeed ** 2 * s.dragArea * verticalAreaRatio * 2 * s.arm;
  for (let i = 0; i < 3; i++) {
    shed.seed = (Math.imul(1664525, shed.seed) + 1013904223) >>> 0;
    const n = shed.seed / 2147483648 - 1;
    shed.v[i] += rate * (n * 2.4 / Math.sqrt(Math.max(rate, 1e-4)) - shed.v[i]);
    shed.v[i] = Math.max(-3, Math.min(3, shed.v[i]));
  }
  out.x += 0.02 * size * shed.v[0];
  out.y += 0.006 * size * shed.v[1];
  out.z += 0.02 * size * shed.v[2];
  return out;
}
