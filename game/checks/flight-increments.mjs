// Single-step and accumulated replay of observed angular rates through TrueQuad's attitude
// integrator. Equal moments, zero torque isolate the kinematic substep.
import { Quaternion, Vector3 } from "three";
import { integrateAttitude } from "../dynamics.js";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import assert from "node:assert/strict";
const files = process.argv.slice(2);
assert.equal(files.length, 8);
console.log(
  "recording,intervals,excluded_gaps,hold_rmse_deg,midpoint_rmse_deg,p95_deg,windows_100ms,rmse_100ms_deg,windows_1s,rmse_1s_deg,windows_5s,rmse_5s_deg",
);
for (const path of files) {
  const lines = readFileSync(path, "utf8").trim().split("\n").slice(1);
  const errors = [];
  // Non-overlapping windows within each horizon, ending at the first
  // timestamp at or beyond the horizon. Never integrate across a gap.
  const windows = [1e5, 1e6, 5e6].map((duration) => ({
    duration,
    start: null,
    count: 0,
    squared: 0,
    pose: new Quaternion(),
  }));
  let held = 0,
    skipped = 0,
    prev;
  const q = new Quaternion(),
    dq = new Quaternion(),
    ref = new Quaternion(),
    w = new Vector3();
  const deg = 180 / Math.PI;
  for (const line of lines) {
    const row = line.split(",").map(Number);
    assert(row.length === 30 && row.every(Number.isFinite));
    if (prev) {
      const dt = (row[0] - prev[0]) * 1e-6;
      assert(dt > 0);
      if (dt > 0.03) {
        skipped++;
        for (const window of windows) window.start = null;
      } else {
        q.fromArray(prev, 10).normalize();
        ref.fromArray(row, 10).normalize();
        w.set(
          (prev[27] + row[27]) / 2,
          (prev[28] + row[28]) / 2,
          (prev[29] + row[29]) / 2,
        );
        held += (deg * q.angleTo(ref)) ** 2;
        integrateAttitude(w, q, dq, [1, 1, 1], 0, 0, 0, 0, dt);
        errors.push(deg * q.angleTo(ref));
        for (const window of windows) {
          if (window.start === null) {
            window.start = prev[0];
            window.pose.fromArray(prev, 10).normalize();
          }
          // Reuse the same rotation from the actual game integrator.
          window.pose.multiply(dq).normalize();
          if (row[0] - window.start >= window.duration) {
            window.count++;
            window.squared += (deg * window.pose.angleTo(ref)) ** 2;
            window.start = null;
          }
        }
      }
    }
    prev = row;
  }
  errors.sort((a, b) => a - b);
  const n = errors.length;
  const rmse = Math.sqrt(errors.reduce((s, v) => s + v * v, 0) / n);
  console.log(
    [
      basename(path),
      n,
      skipped,
      Math.sqrt(held / n),
      rmse,
      errors[Math.floor(0.95 * n)],
      ...windows.flatMap(({ count, squared }) => {
        assert(count > 0 && Number.isFinite(squared));
        return [count, Math.sqrt(squared / count)];
      }),
    ].join(","),
  );
  assert(n > 0 && rmse < Math.sqrt(held / n) && rmse < 0.11);
}
