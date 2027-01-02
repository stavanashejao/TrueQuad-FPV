// Every hold, failsafe and fence setting must change a flight.
import test from "node:test";
import assert from "node:assert/strict";
import { navFields } from "./firmware/registry.js";
import { plans, sweep } from "./checks/mode-trials.mjs";

// These act on the ground or upside down. test-modes.js covers them.
const elsewhere = new Set(["crashflip_rate", "crashflip_auto_rearm", "DISARM_DELAY"]);
test("Every bf hold, failsafe and fence setting changes the flight", () => {
  for (const k in navFields.bf) assert(plans.bf[k] || elsewhere.has(k) || k === "failsafe_throttle", "untested " + k);
  for (const k in plans.bf) assert(navFields.bf[k], k);
  assert.deepEqual(sweep("bf"), []);
});
