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
export function evaluate(coefficients, advance) {
  const j = Math.min(0.45, Math.max(0, advance));
  // Continuous high-advance extension only where positive-thrust data exist.
  const dx =
    advance > 0.45 && coefficients.length > 3
      ? Math.min(advance, coefficients[3]) - 0.45
      : 0;
  const extra = dx ? dx * (coefficients[4] + dx * coefficients[5]) : 0;
  return extra + coefficients[0] + j * (coefficients[1] + j * coefficients[2]);
}
