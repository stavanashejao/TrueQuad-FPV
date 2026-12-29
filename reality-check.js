// Read decoded public Blackbox CSVs locally. Use logged motor commands and
// voltage to test the game's electrical drive in isolation over 20 and 40 ms.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { Vector3 } from "three";
import { Flight, factory, dt } from "./physics.js";
const paths = process.argv.slice(2);
if (paths.length !== 4)
  throw Error("Pass four decoded fixtures in the order given in RESPONSE.md");
console.log(
  "fixture,ticks_480Hz,windows,measured_mean_rpm,predicted_mean_rpm,hold_rmse_rpm,model_rmse_rpm,mae_rpm,kv120_mean_rpm,kv120_rmse_rpm,vx_mean_rpm,vx_rmse_rpm,ai_mean_rpm,ai_rmse_rpm",
);
for (const [index, path] of paths.entries()) {
  const [s, fast, vx, ai] = [100, 120, 100, 100].map(
    (kv, i) =>
      new Flight(
        {
          ...factory(),
          kv,
          vxDrive: i >= 2,
          neuralLag: i === 3,
          frame: 1,
          assist: false,
        },
        new Vector3(0, 120, 0),
        { alt: 0, az: 0, speed: 0 },
      ),
  );
  const idle = index === 3 ? 48 : 158;
  const stats = [10, 19].map((ms) => ({
    ms,
    n: 0,
    y: 0,
    p: 0,
    hold: 0,
    err: 0,
    abs: 0,
    fast: 0,
    fastErr: 0,
    vx: 0,
    ai: 0,
    aiErr: 0,
    vxErr: 0,
  }));
  let fields,
    window = [];
  const lines = createInterface({
    input: createReadStream(path),
    crlfDelay: Infinity,
  });
  for await (const line of lines) {
    const cols = line.split(",");
    if (!fields) {
      const keys = cols.map((x) => x.trim().replace(/^\uFEFF/, ""));
      fields = [
        "time (us)",
        "vbatLatest (V)",
        ...["motor", "eRPM"].flatMap((x) =>
          [0, 1, 2, 3].map((i) => x + "[" + i + "]"),
        ),
      ].map((x) => keys.indexOf(x));
      if (fields.includes(-1)) throw Error("Missing Blackbox field");
      continue;
    }
    const row = fields.map((i) => Number(cols[i]));
    const last = window.at(-1);
    if (last && Math.abs(row[0] - last[0] - 1000) > 100) window = [];
    if (
      !row.every(Number.isFinite) ||
      row[1] < 10 ||
      row[1] > 18 ||
      row.slice(2, 6).some((u) => u <= idle || u >= 2047) ||
      row.slice(6).some((x) => x <= 0)
    ) {
      window = [];
      continue;
    }
    window.push(row);
    if (row[0] - window[0][0] < 40000) continue;
    const first = window[0],
      start = first.slice(6).map((x) => (x * 100) / 7);
    for (const sim of [s, fast, vx, ai])
      for (let i = 0; i < 4; i++)
        sim.rps[i] = sim.powertrain.speeds[i] = start[i] / 60;
    let cursor = 0;
    for (let tick = 0; tick < 19; tick++) {
      const elapsed = tick * dt * 1e6;
      while (window[cursor + 1] && window[cursor + 1][0] - first[0] <= elapsed)
        cursor++;
      const input = window[cursor],
        volts = input[1];
      for (const sim of [s, fast, vx, ai]) {
        const b = sim.powertrain,
          max = (sim.maxSpin * volts) / (4.2 * sim.f.cells);
        for (let i = 0; i < 4; i++) {
          // motor() accepts the final drive fraction, including idle.
          sim.rps[i] = b.motor(
            sim,
            i,
            max * ((input[2 + i] - 48) / (2047 - 48)),
            max,
            dt,
            volts,
          );
          b.speeds[i] = b.escState[i];
        }
      }
      if (tick !== 9 && tick !== 18) continue;
      const stat = stats[tick === 9 ? 0 : 1],
        time = first[0] + (tick + 1) * dt * 1e6;
      const observed = window.reduce((a, r) =>
        Math.abs(a[0] - time) < Math.abs(r[0] - time) ? a : r,
      );
      for (let i = 0; i < 4; i++) {
        const actual = (observed[6 + i] * 100) / 7,
          pred = s.rps[i] * 60;
        stat.ai += ai.rps[i] * 60;
        stat.aiErr += (actual - ai.rps[i] * 60) ** 2;
        stat.vx += vx.rps[i] * 60;
        stat.vxErr += (actual - vx.rps[i] * 60) ** 2;
        stat.fast += fast.rps[i] * 60;
        stat.fastErr += (actual - fast.rps[i] * 60) ** 2;
        stat.n++;
        stat.y += actual;
        stat.p += pred;
        stat.hold += (start[i] - actual) ** 2;
        stat.err += (actual - pred) ** 2;
        stat.abs += Math.abs(actual - pred);
      }
    }
    window = [];
  }
  for (const x of stats) {
    if (!x.n) throw Error("No valid windows");
    console.log(
      [
        index + 1,
        x.ms,
        x.n / 4,
        ...[
          x.y / x.n,
          x.p / x.n,
          Math.sqrt(x.hold / x.n),
          Math.sqrt(x.err / x.n),
          x.abs / x.n,
          x.fast / x.n,
          Math.sqrt(x.fastErr / x.n),
          x.vx / x.n,
          Math.sqrt(x.vxErr / x.n),
          x.ai / x.n,
          Math.sqrt(x.aiErr / x.n),
        ].map((n) => n.toFixed(2)),
      ].join(","),
    );
  }
}
