// Check interpolation away from the anchors. Endpoints require extrapolation.
import assert from "node:assert/strict";
import { stand, motorPoint } from "../motor-reference.js";
const keys = ["thrust", "volts", "amps", "watts", "rpm"];
console.log(
  "held_out_duty,abs_error_N,abs_error_V,abs_error_A,abs_error_W,abs_error_RPM",
);
const mae = keys.map(() => 0);
for (let i = 1; i < stand.length - 1; i++) {
  const [duty, amps, gf, volts, rpm] = stand[i];
  const observed = [gf * 0.00980665, volts, amps, amps * volts, rpm];
  const pred = motorPoint(
    duty,
    stand.filter((_, k) => k !== i),
  );
  assert(!pred.measured);
  const errors = keys.map((key, k) => Math.abs(pred[key] - observed[k]));
  errors.forEach((v, j) => {
    mae[j] += v / (stand.length - 2);
  });
  console.log([duty, ...errors].join(","));
}
console.log(["MAE", ...mae].join(","));
assert([0.003, 0.005, 0.02, 0.06, 170].every((limit, i) => mae[i] < limit));
