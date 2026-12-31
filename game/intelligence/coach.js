import { fault } from "./models.js";
import vectors from "./examples.json" with { type: "json" };
// Standardized nearest-neighbor lookup on virtual roll-response measurements.
const feature = (m) =>
  [
    m.rise ?? 600,
    m.overshoot,
    m.settling ?? 600,
    m.rms,
    m.residual,
    m.clip,
  ].map((v) => Math.log1p(v));
const scale = feature(vectors[0]).map((_, i) => {
  const col = vectors.map((v) => feature(v)[i]),
    mean = col.reduce((s, x) => s + x, 0) / col.length;
  return (
    Math.sqrt(col.reduce((s, x) => s + (x - mean) ** 2, 0) / col.length) || 1
  );
});
export function nearest(m, exclude) {
  const x = feature(m);
  let best = Infinity,
    result;
  for (const row of vectors) {
    if (row.frame === exclude) continue;
    const d = feature(row).reduce(
      (s, n, i) => s + ((x[i] - n) / scale[i]) ** 2,
      0,
    );
    if (d < best) {
      best = d;
      result = row;
    }
  }
  return best < 2 ? result : null;
}
const labels = {
  reference: "reference gains",
  lowP: "reduced P",
  highP: "raised P",
  lowD: "D and D Max off",
  noFF: "feedforward off",
  noI: "I off",
  slowFilter: "a slower gyro filter",
  delayed: "extra sensor and processing delay",
};
const fmt = (x) => (x == null ? "unavailable" : x.toFixed(1));
export function coach(
  m,
  a,
  o,
  axis,
  amplitude,
  target,
  referenceTarget,
  reference,
) {
  const name = ["roll", "pitch", "yaw"][axis],
    percent = Math.round(100 * amplitude);
  const lines = [
    name.toUpperCase() +
      " · " +
      percent +
      "% input. B tracking error " +
      fmt(m.rms) +
      " °/s RMS, A " +
      fmt(a.rms) +
      " °/s RMS. B overshoot " +
      (m.overshoot == null ? "unavailable" : fmt(m.overshoot) + "%") +
      ".",
  ];
  const trial =
    " Repeat the same pulse and compare with your previous B. Undo the change if settling, noise or limiting gets worse.";
  if (m.propLoss > 0 || m.motorLoss > 0)
    return [
      ...lines,
      "Wear can mimic a tuning problem. Inspect the affected prop or motor in Shop, repair it and repeat this test before changing gains.",
    ];
  if (m.overshoot == null || Math.abs(target) < 1)
    return [
      ...lines,
      "No usable step. Inspect receiver deadband and the setpoint trace, then try a larger pulse before adjusting PID.",
    ];
  if (
    Math.abs(target - referenceTarget) >
    Math.max(1, 0.05 * Math.abs(referenceTarget))
  )
    return [
      ...lines,
      "A and B command different speeds (" +
        fmt(referenceTarget) +
        " vs " +
        fmt(target) +
        " °/s). Compare rates and expo before attributing the difference to gains. Repeat at matching target speeds.",
    ];
  if (m.clip > 10)
    return [
      ...lines,
      "Output was limited for " +
        fmt(m.clip) +
        "% of samples. Try a smaller stick pulse first. If clipping persists, inspect power limits and motor wear. Raising gains can make this worse.",
    ];
  const bf = o.bf,
    ap = o.altTune?.family === "ap",
    cfg = bf ?? o.altTune?.values;
  if (!cfg) return lines;
  const match =
    bf?.v === "2026.12.2" &&
    axis === 0 &&
    percent === 48 &&
    Math.abs(target - 171.84) < 2
      ? nearest(m)
      : null;
  if (match)
    lines.push(
      "Closest simulated example from 56 trials was " +
        match.frame +
        " with " +
        labels[match.change] +
        ". Similar traces can have other causes.",
    );
  if (match) {
    const pattern = fault(m);
    if (pattern)
      lines.push(
        "Offline XGBoost comparison suggests checking " +
          pattern +
          ". This is a synthetic pattern match, not a confirmed fault.",
      );
  }
  const field = (term) =>
    bf
      ? term + "_" + name
      : ap
        ? "ATC_RAT_" +
          ["RLL", "PIT", "YAW"][axis] +
          "_" +
          (term === "f" ? "FF" : term.toUpperCase())
        : "mc_" + (term === "f" ? "cd" : term) + "_" + name;
  const ref = reference?.bf ?? reference?.altTune?.values;
  const changed = ["p", "i", "d", "f"].filter(
    (k) => Number.isFinite(ref?.[field(k)]) && ref[field(k)] !== cfg[field(k)],
  );
  let term = "p",
    direction = "lower",
    reason;
  if (m.vibration > Math.max(5, a.vibration * 2))
    return [
      ...lines,
      "Gyro vibration reached " +
        fmt(m.vibration) +
        " °/s RMS. Inspect the spectrum and compare with a healthy prop before increasing damping.",
    ];
  if (
    changed.length === 1 &&
    (m.rms > a.rms * 1.15 ||
      m.overshoot > a.overshoot + 10 ||
      m.residual > a.residual + 2)
  ) {
    term = changed[0];
    const k = field(term);
    direction = cfg[k] > ref[k] ? "lower" : "raise";
    reason =
      "A used " +
      k +
      " = " +
      ref[k] +
      ". " +
      {
        p: "P pushes against immediate error. Compare the first rise and peak.",
        d: "D resists rapid motion. Watch bounce after release and check for extra noise.",
        i: "I corrects persistent offsets. Compare the error late in the pulse and motion after release.",
        f: "Command feedforward acts when the stick moves. Compare the first response and the stop.",
      }[term] +
      " Test a step back toward A to isolate its contribution.";
  } else if (
    m.rise === null ||
    m.rise > 60 ||
    (m.rise > 1.45 * a.rise && a.rise > 0)
  ) {
    if (m.overshoot > 40)
      return [
        ...lines,
        "The response is both slow and peaky. Check gyro delay and motor lag separately before changing gains. Compare rise time and the first peak.",
      ];
    direction = "raise";
    reason =
      "The rise took " +
      (m.rise == null
        ? "longer than the measurable step"
        : fmt(m.rise) + " ms") +
      ". A weak correction or extra lag can cause this. Look for a shorter rise without a larger peak.";
  } else if (m.overshoot > 15) {
    reason =
      "The gyro passed the requested speed. Strong correction or delayed feedback can cause this. Look for less overshoot without a much slower rise.";
  } else if (m.residual > 3 || m.settling == null) {
    return [
      ...lines,
      "Residual motion measured " +
        fmt(m.residual) +
        " °/s RMS. Compare gyro and true rate after release. If only the gyro shakes, inspect vibration and filtering. If both move, check the I trace for a lingering correction before changing gains.",
    ];
  } else
    return [
      ...lines,
      "No strong reason to change this axis in this pulse. Try a different stick amplitude and check release behavior.",
    ];
  const key = field(term);
  if (direction === "lower" && !(cfg[key] > 0))
    return [
      ...lines,
      "This gain is already zero. Check feedforward and sensor delay before adjusting another setting.",
    ];
  return [
    ...lines,
    reason,
    "Manual experiment in Tune · " +
      direction +
      " " +
      key +
      " (currently " +
      cfg[key] +
      ") by one small step. Keep other settings fixed." +
      (bf && bf.simplified_pids_mode !== "OFF"
        ? " Direct editing can switch off simplified sliders."
        : "") +
      trial,
  ];
}
