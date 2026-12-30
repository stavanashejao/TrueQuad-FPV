import { atmosphere } from "../air.js";
import { airframe } from "../airframe.js";
import { hardware } from "./parts.js";

// Static horizontal drag at rest. No rotor inflow, gusts, active tilt or
// motor limits. The angle is a force triangle, never a flight recommendation.
export function siteLoad(o, base, sky = null, localHeight = 0) {
  const frame = airframe(o, o.parts ? hardware(o.parts, o.construction) : null);
  const air = atmosphere((base.alt ?? 0) + localHeight + o.elevation,
    o.temp + (sky?.temp ?? 0), Math.max(o.humidity, sky?.humidity ?? 0),
    o.pressure + (sky?.pressure ?? 0));
  const speed = !base.indoor && o.windOn ? (sky?.speed ?? 1) * base.speed * o.wind / 100 : 0;
  const drag = o.bodyOn ? .5 * air.rho * speed ** 2 * frame.dragArea : 0;
  const weight = frame.mass * 9.80665;
  return {
    mass: frame.mass, speed, drag, weight, tilt: Math.atan2(drag, weight) * 180 / Math.PI,
    temperature: air.T - 273.15, rho: air.rho, dew: air.dew,
    wet: !base.indoor && (sky?.rain ?? 0) > .01,
  };
}
