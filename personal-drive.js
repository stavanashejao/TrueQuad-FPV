// Decoded Betaflight CSV with time in microseconds and eRPM in hundreds.
// Fit a first-order command response per volt and score a later time block.
export function previousSettings(o) {
  const saved = {};
  for (const key of [
    "weight",
    "diameter",
    "resistance",
    "kv",
    "lag",
    "brake",
    "propMass",
    "pitch",
  ])
    if (Number.isFinite(o?.[key])) saved[key] = o[key];
  for (const key of [
    "sagOn",
    "learnedFlow",
    "vxDrive",
    "fawkesDrive",
    "neuralLag",
  ])
    if (typeof o?.[key] === "boolean") saved[key] = o[key];
  return saved;
}
export function cleanDrive(d, frame) {
  if (!d || d.frame !== frame || !Number.isInteger(frame)) return null;
  for (const [key, low, high] of [
    ["rpmPerVolt", 100, 50000],
    ["lag", 2, 100],
    ["bend", 0, 5],
    ["error", 0, 200000],
    ["hold", 0, 200000],
    ["windows", 10, 2000],
  ]) {
    if (!Number.isFinite(d[key]) || d[key] < low || d[key] > high) return null;
  }
  const { rpmPerVolt, lag, bend, error, hold, windows } = d;
  const result = { frame, rpmPerVolt, lag, bend, error, hold, windows };
  if (
    Number.isFinite(d.liftFactor) &&
    d.liftFactor >= 0.65 &&
    d.liftFactor <= 1.55
  )
    result.liftFactor = d.liftFactor;
  if (Number.isFinite(d.sag) && d.sag >= 2 && d.sag <= 22) result.sag = d.sag;
  if (d.external === true) result.external = true;
  if (d.restore) result.restore = previousSettings(d.restore);
  return result;
}

function windowsFor(csv, { poles, cells, voltage }) {
  if (
    !Number.isInteger(poles) ||
    poles % 2 ||
    poles < 4 ||
    poles > 40 ||
    !Number.isInteger(cells) ||
    cells < 1 ||
    cells > 12 ||
    !(voltage >= 2.5 && voltage <= 4.4)
  )
    throw Error("Check poles, cells and voltage.");
  const lines = csv.matchAll(/[^\r\n]+/g);
  const header = (lines.next().value?.[0] ?? "")
    .split(",")
    .map((k) => k.trim());
  const v = header.indexOf("vbatLatest (V)");
  const fields = [
    "time (us)",
    ...["motor", "eRPM"].flatMap((k) =>
      [0, 1, 2, 3].map((i) => k + "[" + i + "]"),
    ),
  ].map((k) => header.indexOf(k));
  if (fields.includes(-1))
    throw Error(
      "Use decoded CSV with time (us), four motor and four eRPM columns.",
    );
  let windows = [],
    stride = 1,
    index = 0;
  let samples = [];
  for (const [line] of lines) {
    const parts = line.split(",");
    const row = fields.map((i) => (parts[i]?.trim() ? Number(parts[i]) : NaN));
    const volts = v < 0 ? cells * voltage : Number(parts[v]);
    const gap = row[0] - samples.at(-1)?.[0];
    if (gap < 100 || gap > 2500) samples = [];
    if (
      !row.every(Number.isFinite) ||
      !(volts >= 2 * cells && volts <= 4.5 * cells) ||
      row.slice(1, 5).some((x) => x <= 140 || x >= 2047) ||
      row.slice(5).some((x) => x <= 0 || (x * 200) / poles > 200000)
    ) {
      samples = [];
      continue;
    }
    for (let i = 1; i <= 4; i++) {
      row[i] = (row[i] - 48) / 1999;
      row[i + 4] *= 200 / poles;
    }
    row.push(volts);
    samples.push(row);
    if (row[0] - samples[0][0] >= 40000) {
      if (index++ % stride === 0) windows.push(samples);
      if (windows.length >= 4000) {
        windows = windows.filter((_, i) => i % 2 === 0);
        stride *= 2;
      }
      samples = [];
    }
  }
  if (windows.length < 40)
    throw Error(
      "Too few powered 40 ms intervals. Check cells, log rate and eRPM.",
    );
  const n = Math.min(2000, windows.length);
  const selected = Array.from(
    { length: n },
    (_, i) => windows[Math.floor((i * windows.length) / n)],
  );
  return { selected, measuredVoltage: v >= 0 };
}
export function fitDrive(csv, config, validation) {
  const { frame } = config;
  const { selected, measuredVoltage } = windowsFor(csv, config);
  const other = validation ? windowsFor(validation, config) : null;
  if (other && other.measuredVoltage !== measuredVoltage)
    throw Error("Both flights need the same voltage channels.");
  if (other) {
    const seen = new Set(selected.map((w) => w[0].slice(1, 9).join(",")));
    if (
      other.selected.filter((w) => seen.has(w[0].slice(1, 9).join(",")))
        .length >
      other.selected.length * 0.1
    )
      throw Error(
        "Choose a separate validation flight without overlapping data.",
      );
  }
  const split = other ? selected.length : Math.floor(selected.length * 0.75);
  const train = selected.slice(0, split),
    test = other?.selected ?? selected.slice(split);
  // For any time constant and curvature the final speed is affine in
  // loaded RPM/V. Solve that coefficient by least squares on training data.
  function evaluate(data, lag, bend, fixed) {
    let xx = 0,
      xy = 0,
      yy = 0,
      hold = 0;
    for (const rows of data) {
      const end = rows.at(-1);
      const response = [0, 0, 0, 0];
      let decay = 1;
      for (let j = 0; j < rows.length - 1; j++) {
        const r = rows[j];
        const a = Math.exp((r[0] - rows[j + 1][0]) / (1000 * lag));
        decay *= a;
        for (let i = 0; i < 4; i++) {
          const u = r[i + 1];
          response[i] =
            a * response[i] +
            ((1 - a) * r[9] * u * (1 + bend)) / (1 + bend * u);
        }
      }
      for (let i = 0; i < 4; i++) {
        const y = end[i + 5] - decay * rows[0][i + 5],
          x = response[i];
        xx += x * x;
        xy += x * y;
        yy += y * y;
        hold += (end[i + 5] - rows[0][i + 5]) ** 2;
      }
    }
    const rpmPerVolt = fixed ?? xy / xx;
    const mse =
      Math.max(0, yy - 2 * rpmPerVolt * xy + rpmPerVolt ** 2 * xx) /
      (data.length * 4);
    return {
      lag,
      bend,
      rpmPerVolt,
      error: Math.sqrt(mse),
      hold: Math.sqrt(hold / (4 * data.length)),
    };
  }
  let best;
  for (const lag of [3, 6, 10, 15, 22, 32, 45, 55, 70, 90])
    for (const bend of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.5, 2, 3, 4]) {
      const trial = evaluate(train, lag, bend);
      if (!best || trial.error < best.error) best = trial;
    }
  const score = evaluate(test, best.lag, best.bend, best.rpmPerVolt);
  const drive = cleanDrive(
    { ...score, frame, windows: test.length, external: !!other },
    frame,
  );
  if (!drive)
    throw Error("The fitted speed or response is outside the simulator range.");
  const stock = config.stock;
  const reference = stock
    ? evaluate(test, stock.lag, 0, stock.rpm / (4.2 * stock.cells)).error
    : null;
  return { drive, measuredVoltage, reference };
}
