// Execute the packaged worker directly, including typed-array transfers.
// Android-specific scheduling and graphics are outside this check.
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const file = readdirSync("dist/assets").find((f) =>
  /^rotor-worker-.*\.js$/.test(f),
);
assert(file && readFileSync("dist/sw.js", "utf8").includes(file));
let count = 0,
  last;
globalThis.self = {
  postMessage(frame, transfer) {
    assert(!frame.error, frame.error);
    last = structuredClone(frame, { transfer });
    assert(last.tick > count * 4);
    assert(last.plane.length === 576 && last.top.length === 576);
    count++;
  },
};
await import("../dist/assets/" + file);
self.onmessage({ data: { blades: 3, pitchRatio: 0.8, size: 24 } });
assert.equal(count, 36);
assert.equal(last.tick, last.steps);
assert(Math.abs(last.average - 0.10152010207945149) < 1e-8);
console.log(
  "Offline cache entry and packaged worker passed",
  file,
  count,
  "snapshots",
  last.average,
);
