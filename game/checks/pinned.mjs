import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const sources = {
  attitude: [
    "ArduPilot/ardupilot/Copter-4.6.3/libraries/AC_AttitudeControl/AC_AttitudeControl.cpp",
    "70014b76855b967b568156fcdf8132e7002cce4af3b519bde87710787a028bcb",
  ],
  rc: [
    "iNavFlight/inav/9.0.1/src/main/fc/rc_controls.c",
    "dbef9ac9563f0af99f6ce4e04c4df980dbfb4a28cba1ce71e5b4a5148af25c0e",
  ],
  bf: [
    "betaflight/betaflight/2026.12.2/src/main/fc/rc.c",
    "cd6d4462ea704e1e9fc269ab4cd9abf558e0c5ca3e3e01f46840d8e554855f86",
  ],
  inav: [
    "iNavFlight/inav/9.0.1/src/main/fc/rc_curves.c",
    "915cc4c5c8d0ec6f0aa5968ce4ce4ce647e5f3179a12484fd77cd482d3fa3639",
  ],
  ap: [
    "ArduPilot/ardupilot/Copter-4.6.3/libraries/AP_Math/control.cpp",
    "baa8adfe92785a8c04c580a5e8dd23e81cf133982902c22ae008129fe5f7d5cb",
  ],
};
const cache = new Map();
export function source(f) {
  if (cache.has(f)) return cache.get(f);
  const [path, digest] = sources[f];
  const s = process.argv[2]
    ? readFileSync(join(process.argv[2], f + ".src"))
    : execFileSync("curl", [
        "-fsSL",
        "https://raw.githubusercontent.com/" + path,
      ]);
  assert.equal(createHash("sha256").update(s).digest("hex"), digest);
  cache.set(f, s.toString());
  return cache.get(f);
}
export function body(f, start) {
  const s = source(f),
    a = s.indexOf(start),
    b = s.indexOf("\n}", a);
  assert(a >= 0 && b > a);
  return s.slice(a, b + 2);
}
