// Isolated motor replay with observed start RPM and a fixed voltage assumption.
import { Flight, factory, dt } from "../physics.js";
import { Vector3 } from "three";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { basename } from "node:path";
import assert from "node:assert/strict";
console.log("flight,windows,hold_rms_rpm,stock_rms_rpm,fitted_rms_rpm");
for (const path of process.argv.slice(2)) {
  const sims = [false, true].map(
    (fawkesDrive) =>
      new Flight(
        { ...factory(), frame: 5, fawkesDrive, assist: false },
        new Vector3(0, 100, 0),
      ),
  );
  let n = 0,
    window = [],
    fields;
  const sums = [0, 0, 0];
  for await (const line of createInterface({ input: createReadStream(path) })) {
    const cols = line.split(",").map((x) => x.trim());
    if (!fields) {
      fields = [
        "time (us)",
        ...["motor", "eRPM"].flatMap((k) =>
          [0, 1, 2, 3].map((i) => k + "[" + i + "]"),
        ),
      ].map((k) => cols.indexOf(k));
      assert(fields.every((i) => i >= 0));
      continue;
    }
    const row = fields.map((i) => Number(cols[i]));
    const gap = row[0] - window.at(-1)?.[0];
    if (gap > 1100 || gap <= 0) window = [];
    if (
      !row.every(Number.isFinite) ||
      row.slice(1, 5).some((u) => u <= 140 || u >= 2047) ||
      row.slice(5).some((x) => x <= 0)
    ) {
      window = [];
      continue;
    }
    window.push(row);
    const start = window[0],
      duration = 19 * dt * 1e6;
    if (row[0] - start[0] < duration) continue;
    const end = window.reduce((a, b) =>
      Math.abs(a[0] - start[0] - duration) <
      Math.abs(b[0] - start[0] - duration)
        ? a
        : b,
    );
    for (let i = 0; i < 4; i++) {
      const initial = (start[5 + i] * 100) / 7,
        actual = (end[5 + i] * 100) / 7;
      sums[0] += (initial - actual) ** 2;
      for (const [j, s] of sims.entries()) {
        const volts = 3.7 * s.f.cells,
          max = (s.maxSpin * 3.7) / 4.2,
          drive = s.powertrain;
        s.rps[i] = drive.speeds[i] = initial / 60;
        let cursor = 0;
        for (let tick = 0; tick < 19; tick++) {
          while (window[cursor + 1][0] - start[0] <= tick * dt * 1e6) cursor++;
          const duty = (window[cursor][1 + i] - 48) / 1999;
          s.rps[i] = drive.motor(s, i, duty * max, max, dt, volts);
          drive.speeds[i] = drive.escState[i];
        }
        sums[1 + j] += (s.rps[i] * 60 - actual) ** 2;
      }
    }
    window = [];
    n++;
  }
  assert(n > 100 && sums[2] < sums[1]);
  console.log(
    [
      basename(path),
      n,
      ...sums.map((sum) => Math.sqrt(sum / (4 * n)).toFixed(2)),
    ].join(","),
  );
}
