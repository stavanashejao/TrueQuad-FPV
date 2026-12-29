// Least-squares reduction of isolated-prop wind-tunnel data from UIUC.
// See prop_fit.py for the data sources, held-out tests and units.
export const curves = [
  {
    ct: [0.183602, 0.0065617, -0.3530472],
    cp: [0.121119, -0.0126537, -0.1422379],
  },
  {
    ct: [0.125828, -0.0961031, -0.2079367],
    cp: [0.059879, -0.0429331, -0.024279],
  },
  { ct: [0.0879, -0.0543125, -0.1329609], cp: [0.0392, 0.020466, -0.0878932] },
];
export function evaluate(coefficients, advance) {
  const j = Math.min(0.45, Math.max(0, advance));
  return coefficients[0] + j * (coefficients[1] + j * coefficients[2]);
}
