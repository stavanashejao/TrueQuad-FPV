import w from "./lag.json" with { type: "json" };
// Four hidden units. Correct response time only, preserving equilibrium.
export function lagFactor(speed, request) {
  const x = (request - speed) * 0.003,
    y = speed * 0.003 - 0.7;
  let sum = w[16];
  for (let i = 0; i < 4; i++)
    sum += w[12 + i] * Math.tanh(x * w[i] + y * w[4 + i] + w[8 + i]);
  return Math.exp(-0.85 * Math.tanh(sum));
}
