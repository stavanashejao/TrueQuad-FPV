import trees from "./trees.json" with { type: "json" };
// Compact XGBoost regression trees. No allocation during traversal.
export function predict(name, features) {
  let sum = 0;
  for (const root of trees[name]) {
    let n = root;
    while (typeof n !== "number") n = n[features[n[0]] < n[1] ? 2 : 3];
    sum += n;
  }
  return sum;
}
export function fault(m) {
  const x = [
    m.rise ?? 600,
    m.overshoot,
    m.settling ?? 600,
    m.rms,
    m.residual,
    m.clip,
  ];
  let best = 0.62,
    result = "";
  for (const [label, desc] of [
    ["lag", "slow correction or filter delay"],
    ["ring", "strong correction, weak damping or processing delay"],
    ["tracking", "reduced integral action or feedforward"],
  ]) {
    const score = predict(label, x);
    if (score > best) {
      best = score;
      result = desc;
    }
  }
  return result;
}
// Recursive least mean squares on normalized frame times, predicting the next gap.
export class FrameForecast {
  constructor() {
    this.w = new Float64Array([0.5, 0.25, 0.25]);
    this.x = new Float64Array(3);
    this.reset();
  }
  reset() {
    this.x.fill(1);
    this.count = this.risk = 0;
  }
  observe(gap, budget) {
    if (!Number.isFinite(gap) || gap <= 0 || gap > 100) return;
    const y = Math.min(3, gap / budget),
      x = this.x,
      w = this.w;
    const error = y - (w[0] * x[0] + w[1] * x[1] + w[2]);
    const step = (0.08 * error) / (2 + x[0] ** 2 + x[1] ** 2);
    for (let i = 0; i < 3; i++) w[i] += step * x[i];
    x[1] = x[0];
    x[0] = y;
    this.risk += Number(w[0] * y + w[1] * x[1] + w[2] > 1.25);
    this.count++;
  }
  stressed() {
    const v = this.count > 20 && this.risk / this.count > 0.16;
    this.risk = this.count = 0;
    return v;
  }
}
