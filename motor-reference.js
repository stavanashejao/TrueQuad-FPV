// Bitcraze Crazyflie 2.x (2015), static stand with four brushed motors.
// Reported duty percent, current A, thrust gf, voltage V, average RPM.
// Preserve the source's 43.25% entry. No extrapolation beyond the test.
export const stand = [
  [0, 0.24, 0, 4.01, 0],
  [6.25, 0.37, 1.6, 3.98, 4485],
  [12.5, 0.56, 4.8, 3.95, 7570],
  [18.75, 0.75, 7.9, 3.92, 9374],
  [25, 0.94, 10.9, 3.88, 10885],
  [31.25, 1.15, 13.9, 3.84, 12277],
  [37.5, 1.37, 17.3, 3.8, 13522],
  [43.25, 1.59, 21, 3.76, 14691],
  [50, 1.83, 24.4, 3.71, 15924],
  [56.25, 2.11, 28.6, 3.67, 17174],
  [62.5, 2.39, 32.8, 3.65, 18179],
  [68.75, 2.71, 37.3, 3.62, 19397],
  [75, 3.06, 41.7, 3.56, 20539],
  [81.25, 3.46, 46, 3.48, 21692],
  [87.5, 3.88, 51.9, 3.4, 22598],
  [93.75, 4.44, 57.9, 3.3, 23882],
];
export function motorPoint(duty, samples = stand) {
  if (!(Number.isFinite(duty) && duty >= 0 && duty <= 93.75))
    throw RangeError("Outside the measured range");
  const i = Math.max(
    1,
    samples.findIndex((r) => r[0] >= duty),
  );
  const lo = samples[i - 1],
    hi = samples[i],
    t = (duty - lo[0]) / (hi[0] - lo[0]);
  const value = (k) => lo[k] + t * (hi[k] - lo[k]);
  const amps = value(1),
    volts = value(3);
  return {
    amps,
    volts,
    rpm: value(4),
    thrust: value(2) * 0.00980665,
    watts: amps * volts,
    measured: t === 0 || t === 1,
  };
}
