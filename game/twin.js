// Empirical proxies for a virtual practice craft only. No geographic data,
// hardware identifiers or raw samples go into the saved settings.
export function observations(csv, { poles, cells, oneG = 2048, high = false }) {
  const lines = csv.matchAll(/[^\r\n]+/g);
  const names =
    lines
      .next()
      .value?.[0].split(",")
      .map((x) => x.trim()) ?? [];
  const columns = [
    "time (us)",
    "vbatLatest (V)",
    "amperageLatest (A)",
    "accSmooth[2]",
    ...["eRPM", "gyroADC", "setpoint"].flatMap((key, j) =>
      Array.from({ length: j ? 3 : 4 }, (_, i) => key + "[" + i + "]"),
    ),
  ].map((k) => names.indexOf(k));
  const sag = [],
    lift = [],
    tracking = [0, 0, 0];
  let tracked = 0,
    last,
    block,
    prior,
    polar = 0,
    start;
  for (const [line] of lines) {
    const fields = line.split(",");
    const read = (i) =>
      fields[columns[i]]?.trim() ? +fields[columns[i]] : NaN;
    const t = read(0);
    if (!Number.isFinite(t)) continue;
    if (last === undefined || t <= last || t - last > 5000) {
      prior = null;
      block = null;
      start = t;
      polar = 0;
      last = t;
    }
    const dt = (t - (last ?? t)) * 1e-6;
    last = t;
    const v = read(1),
      a = read(2);
    const valid = v >= cells * 2.5 && v <= cells * 4.4 && a >= 0 && a < 300;
    if (valid) polar += (a - polar) * -Math.expm1(-dt / 0.85);
    if (!block)
      block = { t, n: 0, i: 0, v: 0, load: 0, acc: 0, good: 0, liftN: 0 };
    block.n++;
    if (valid) {
      block.i += a + 0.25 * polar;
      block.v += v;
      block.good++;
    }
    const acc = read(3) / oneG;
    let sum = 0;
    for (let i = 4; i < 8; i++) {
      const rps = (read(i) * 200) / (60 * poles);
      sum += rps > 0 && rps < 3400 ? rps * rps : NaN;
    }
    if (acc > 0.4 && acc < 3.5 && Number.isFinite(sum)) {
      block.acc += acc;
      block.load += sum;
      block.liftN++;
    }
    const scale = high ? 10 : 1;
    if ([8, 9, 10, 11, 12, 13].every((i) => Number.isFinite(read(i)))) {
      for (let i = 0; i < 3; i++)
        tracking[i] += ((read(8 + i) - read(11 + i)) / scale) ** 2;
      tracked++;
    }
    if (t - block.t < 99000) continue;
    if (block.good === block.n && t - start > 1500000) {
      const current = block.i / block.n,
        volts = block.v / block.n;
      if (
        prior &&
        Math.abs(current - prior.current) >= 1 &&
        Math.abs(volts - prior.volts) < cells * 0.65
      )
        sag.push([
          current - prior.current,
          ((prior.volts - volts) * 1000) / cells,
        ]);
      prior = { current, volts };
    } else prior = null;
    if (block.liftN >= 0.95 * block.n)
      lift.push([block.load / block.liftN, block.acc / block.liftN]);
    block = null;
  }
  return {
    sag,
    lift,
    tracking: tracked ? tracking.map((v) => Math.sqrt(v / tracked)) : null,
  };
}

function regression(train, test, base, low, high) {
  if (train.length < 25 || test.length < 10 || !Number.isFinite(base))
    return null;
  const value =
    train.reduce((s, [x, y]) => s + x * y, 0) /
    train.reduce((s, [x]) => s + x * x, 0);
  if (!Number.isFinite(value)) return null;
  const error = (k) =>
    Math.sqrt(
      test.reduce((s, [x, y]) => s + (x * k - y) ** 2, 0) / test.length,
    );
  const rmse = error(value),
    stock = error(base);
  return {
    value,
    rmse,
    stock,
    n: test.length,
    accepted: value >= low && value <= high && rmse < stock * 0.95,
  };
}

export function compareTwin(
  first,
  other,
  { cells, mass, diameter, density, ct, resistance = 6 },
) {
  const compare = (key, ...args) => {
    const rows = first[key],
      split = other ? rows.length : Math.floor(rows.length * 0.75);
    return regression(
      rows.slice(0, split),
      other?.[key] ?? rows.slice(split),
      ...args,
    );
  };
  const gPerRps2 =
    (density * (diameter * 0.0254) ** 4) / (mass * 0.001 * 9.80665);
  const lift = compare(
    "lift",
    ct * gPerRps2,
    ct * gPerRps2 * 0.65,
    ct * gPerRps2 * 1.55,
  );
  if (lift) lift.factor = lift.value / (ct * gPerRps2);
  return {
    lift,
    sag: compare("sag", resistance, 2, 22),
    tracking: (other ?? first).tracking,
    external: !!other,
  };
}
