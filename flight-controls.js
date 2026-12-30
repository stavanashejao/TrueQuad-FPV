// Keep the saved assist/aid fields compatible with existing aircraft.
export const flightModes = ["Acro", "Level", "Horizon"];
export const responses = ["Soft", "Balanced", "Direct"];
export function flightMode(o) {
  return o.assist ? 1 : o.aid === 1 ? 2 : 0;
}
export function modeSettings(index) {
  return { assist: index === 1, aid: index === 2 ? 1 : 0 };
}
export function stickLayout(o) {
  // Horizon needs spring-return bank and pitch to recover on release.
  if (o.assist || (o.aid === 1 && o.stickMode === 0)) return 2;
  return o.stickMode;
}
// Pilot-side shaping only. Lab signals and the firmware rate tables stay raw.
export function responseCurve(x, preset) {
  const amount = preset === 0 ? 0.45 : preset === 1 ? 0.25 : 0;
  return x * (1 - amount * (1 - x * x));
}
