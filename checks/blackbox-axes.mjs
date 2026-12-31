// External historical BF 4.5.2 traces, decoded at 1 kHz. See RESPONSE.md.
// Evaluate the same P and PT1 functions as the virtual controller using
// observed error. Neither gains nor controller state are learned from data.
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { basename } from "node:path";
import assert from "node:assert/strict";
import { low, proportional } from "../tuning/controller.js";

const files = process.argv.slice(2);
assert.equal(
  files.length,
  4,
  "Pass the four decoded 611–614 .01.csv logs in order",
);
console.log("log,axis,rows,valid,raw_MAE,modeled_MAE,p95_abs_error");
for (const [j, path] of files.entries()) {
  const name = 611 + j;
  assert.equal(basename(path), name + ".01.csv");
  const idle = j === 3 ? 48 : 158;
  const gains = j === 3 ? [59, 42, 45] : [45, 47, 45];
  const residuals = [[], [], []],
    raw = [0, 0, 0];
  let indices,
    rows = 0,
    previous,
    yaw;
  for await (const line of createInterface({
    input: createReadStream(path),
    crlfDelay: Infinity,
  })) {
    if (!indices) {
      const header = line.split(",").map((x) => x.trim());
      const axes = (k, n = 3) =>
        Array.from({ length: n }, (_, i) => k + "[" + i + "]");
      indices = [
        "time (us)",
        ...axes("setpoint"),
        ...axes("gyroADC"),
        ...axes("axisP"),
        ...axes("motor", 4),
      ].map((k) => header.indexOf(k));
      assert(indices.every((i) => i >= 0));
      continue;
    }
    if (!line.trim()) continue;
    const columns = line.split(",");
    const vals = indices.map((k) => Number(columns[k]));
    assert(vals.every(Number.isFinite));
    const now = vals[0];
    rows++;
    if (!previous || Math.abs(now - previous - 1000) > 100)
      yaw = low(0.001, 100, "PT1", vals[3] - vals[6]);
    previous = now;
    const valid = vals
      .slice(10)
      .every(
        (m) =>
          m > idle + 0.01 * (2047 - idle) && m < 2047 - 0.01 * (2047 - idle),
      );
    for (let k = 0; k < 3; k++) {
      const err = vals[1 + k] - vals[4 + k],
        measured = vals[7 + k];
      const filtered = k === 2 ? yaw(err) : err;
      if (!valid || Math.abs(err) < 5) continue;
      residuals[k].push(Math.abs(proportional(gains[k], filtered) - measured));
      raw[k] += Math.abs(proportional(gains[k], err) - measured);
    }
  }
  for (const [k, values] of residuals.entries()) {
    values.sort((a, b) => a - b);
    const n = values.length;
    assert(n > 0);
    console.log(
      [
        name,
        ["roll", "pitch", "yaw"][k],
        rows,
        n,
        ...[
          raw[k] / n,
          values.reduce((a, b) => a + b, 0) / n,
          values[Math.floor(0.95 * n)],
        ].map((x) => x.toFixed(4)),
      ].join(","),
    );
  }
}
