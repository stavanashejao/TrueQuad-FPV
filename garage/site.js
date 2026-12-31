import { envelope } from "../envelope.js";
import { atmosphere } from "../air.js";
import { airframe } from "../airframe.js";
import { altitudeLoad, meanAt } from "../altitude.js";
import { hardware } from "./parts.js";

// Evaluate the same air and prop estimates used by Flight. This is a
// still-hover requirement, independent of the pack's ability to deliver it.
export function siteLoad(
  o,
  base,
  sky = null,
  localHeight = 0,
  agl = 10,
  z0 = base.roughness ?? 0.03,
) {
  const hw = o.parts ? hardware(o.parts, o.construction) : null;
  const frame = airframe(o, hw);
  const { climb, size } = envelope(frame.f, hw);
  const msl = (base.alt ?? 0) + localHeight + o.elevation;
  const at = (h) =>
    atmosphere(
      h,
      o.temp + (sky?.temp ?? 0),
      Math.max(o.humidity, sky?.humidity ?? 0),
      o.pressure + (sky?.pressure ?? 0),
    );
  const air = at(msl);
  altitudeLoad(frame, air.rho, air.T);
  const speed = meanAt(base, o, sky, agl, z0);
  const drag = o.bodyOn ? 0.5 * air.rho * speed ** 2 * frame.dragArea : 0;
  const weight = frame.mass * 9.80665;
  const rpm = 60 * frame.hoverSpin;
  const power = 4 * frame.cp * air.rho * frame.hoverSpin ** 3 * frame.d ** 5;
  const levels = [2, 10, 50, 100, 300, 600].map((height) => {
    const local = at(msl - agl + height);
    altitudeLoad(frame, local.rho, local.T);
    const wind = meanAt(base, o, sky, height, z0);
    return { height, wind, hover: 60 * frame.hoverSpin, density: local.rho };
  });
  return {
    climb,
    size,
    levels,
    msl,
    agl,
    rpm,
    power,
    mass: frame.mass,
    speed,
    drag,
    weight,
    tilt: (Math.atan2(drag, weight) * 180) / Math.PI,
    temperature: air.T - 273.15,
    rho: air.rho,
    dew: air.dew,
    wet: !base.indoor && (sky?.rain ?? 0) > 0.01,
  };
}
