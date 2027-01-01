// Motor and battery loss scales. Fits to published bench tables and motor data
// sheets, listed in FLIGHT-LOADING.md. Game estimates for every other part.

// Winding plus ESC resistance in ohms and no-load loss in watts at 1,000 RPM.
// Motor constant grows with mass^1.75, idle loss with mass^1.25.
export function loss(grams, kv) {
  return {
    ohms: 1.1e8 / (grams ** 1.75 * kv * kv),
    idle: 0.00354 * grams ** 1.25,
    // Sustained bench current for one minute, amperes.
    amps: 3.2 * grams ** 0.72,
  };
}
// Torque-producing current and the power it wastes.
export function motorWatts(model, kv, torque, rps, temperature = 25) {
  const amps = (Math.abs(torque) * kv * Math.PI) / 30;
  const copper = 1 + 0.0039 * Math.min(150, temperature - 25);
  return (
    amps * amps * model.ohms * copper +
    model.idle * (Math.max(0, rps) * 0.06) ** 1.3
  );
}
// Cell resistance falls as the cell gets larger. Reference is 1,300 mAh.
export function packOhms(reference, capacity, size = 1300) {
  return reference * (size / capacity) ** 0.8;
}
// Rested LiPo voltage in V/cell at 5% steps of remaining charge. Flat in the
// middle, steep near empty.
const rested = [
  3.27, 3.61, 3.69, 3.71, 3.73, 3.75, 3.77, 3.79, 3.8, 3.82, 3.84, 3.85,
  3.87, 3.91, 3.95, 3.98, 4.02, 4.08, 4.11, 4.15, 4.2,
];
export function lipoVoltage(charge) {
  const x = 20 * Math.max(0, Math.min(1, charge));
  const i = Math.min(19, Math.floor(x));
  return rested[i] + (x - i) * (rested[i + 1] - rested[i]);
}
// Ions run short near empty, so sag grows quickly in the last tenth.
export const emptyFactor = (charge) =>
  1 + 1.6 * Math.exp(-Math.max(0, charge) / 0.05);
