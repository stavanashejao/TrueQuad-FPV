// Least-squares reduction of isolated-prop wind-tunnel data from UIUC.
// See prop_fit.py for the data sources, held-out tests and units.
export const curves = [
  {
    ct: [0.183602, 0.0065617, -0.3530472, 0.76208, -0.28090631, -0.18089821],
    cp: [0.121119, -0.0126537, -0.1422379, 0.76208, -0.13449715, -0.06227736],
  },
  {
    ct: [0.125828, -0.0961031, -0.2079367, 0.588927, -0.28017692, 0.2121982],
    cp: [0.059879, -0.0429331, -0.024279],
  },
  {
    ct: [0.0879, -0.0543125, -0.1329609, 0.583, -0.15677702, -0.12137506],
    cp: [0.0392, 0.020466, -0.0878932, 0.583, -0.07662073, -0.02431872],
  },
];
// Blade angle of the tunnel props, pitch over diameter. Advance ratio is
// rescaled by pitch so a steeper prop keeps pulling to a higher airspeed.
const tunnelPitch = [4 / 5, 2.2 / 3.2, 4 / 7];
export const advanceScale = (curve, pitch, diameter) =>
  tunnelPitch[curves.indexOf(curve)] / Math.max(0.2, pitch / diameter);
// Axial drag of a prop overtaken by the air, on rho n² d⁴. Equivalent to
// a disc drag coefficient of 0.45, the same as the descending idle rotor.
const brake = (Math.PI / 8) * 0.45;

function polynomial(c, advance) {
  const j = Math.min(0.45, Math.max(0, advance));
  const dx = advance > 0.45 && c.length > 3 ? advance - 0.45 : 0;
  return (
    (dx && dx * (c[4] + dx * c[5])) + c[0] + j * (c[1] + j * c[2])
  );
}
// Past the last tunnel point follow the measured slope through zero. The
// prop then brakes, limited by its disc drag. Shaft torque fades to a small
// windmilling value instead of staying at the last positive reading.
export function evaluate(coefficients, advance) {
  const end = coefficients.length > 3 ? coefficients[3] : 0.45;
  if (!(advance > end)) return polynomial(coefficients, advance);
  const last = polynomial(coefficients, end);
  const slope = (last - polynomial(coefficients, end - 0.002)) / 0.002;
  const line = last + slope * (advance - end);
  if (line >= 0) return line;
  const limit = brake * advance * advance;
  return line / (1 - line / limit);
}
export function evaluateTorque(coefficients, advance) {
  return Math.max(-0.08 * coefficients[0], evaluate(coefficients, advance));
}
// The small tunnel prop has two blades. Published three-blade 3″ runs need
// about a third more shaft power for the same lift, slightly more below 3″.
export const smallProp = (d) =>
  d > 0.1045 ? 1 : 1.35 * Math.max(0.94, Math.min(1.1, (0.0762 / d) ** 0.1));
// Small slow blades lose efficiency. The published P2207 run needs about
// 15% more shaft torque per gram at 12,600 RPM than at 28,000 RPM.
export function slowBlade(rotation, rated) {
  const x = Math.min(1.1, Math.max(0.12, rotation / rated));
  return x ** -0.18;
}
