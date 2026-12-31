import test from "node:test";
import assert from "node:assert/strict";
import { rig } from "./checks/flight-study.js";
import { exposure } from "./garage/exposure.js";
import { faultCard } from "./garage/fault-card.js";
import { sample } from "./telemetry.js";
import { findings } from "./garage/bench.js";

const loaded = {
  frame: "frame-1",
  fc: "fc-4-0",
  vtx: "vtx-5",
  led: "led-1",
  gps: "gps-2",
};
test("A sustained accessory overload records live demand, FC limit and video share once", () => {
  const s = rig(loaded);
  for (let j = 0; j < 120 && !s.faultEvent; j++) s.powertrain.idle(s, 0.05);
  assert.equal(s.faultEvent.reason, "Regulator overload");
  const card = faultCard(s, s.faultEvent.what);
  assert.match(card, /8.42 W \/ 6.75 W limit · VTX 6.30 W/);
  assert.match(card, /F405/);
  assert.match(card, /Choose an FC/);
  assert.doesNotMatch(card, /short circuit|landmarks|Compare the load/);
  assert(sample(s).railLoad > 120);
  assert(findings(s.hw).some((t) => t.includes("rail overloaded")));
  s.powertrain.videoWatts = 0;
  s.powertrain.railWatts = 0;
  assert.equal(faultCard(s, s.faultEvent.what), card);
  const direct = rig(loaded, { construction: { videoRail: 1 } });
  for (let j = 0; j < 120; j++) direct.powertrain.idle(direct, 0.05);
  assert(!direct.faultEvent);
  assert(sample(direct).railLoad < 35);
  assert(!findings(direct.hw).some((t) => t.includes("rail overloaded")));
});
test("Startup faults identify the installed equipment and separate setup problems from component damage", () => {
  for (const [parts, options, reason, fix] of [
    [{ fc: "fc-3-0" }, {}, "FC overvoltage", /1–2S supported/],
    [{ esc: "esc-3-0" }, {}, "ESC overvoltage", /Match the pack/],
    [{ pack: "pack-3-micro-0" }, {}, "FC below starting voltage", /too low/],
    [
      { gps: "gps-2" },
      { construction: { routing: 1 } },
      "GPS and receiver share a port",
      /Serial ports/,
    ],
    [
      { radio: "radio-3-1" },
      {},
      "Receiver and radio mismatch",
      /Choose a radio/,
    ],
    [{ prop: "prop-6-0" }, {}, "Overlapping propellers", /smaller props/],
    [{ frame: "frame-1", prop: "prop-series3-0" }, {}, "Prop hits duct", /duct/],
    [
      { prop: "prop-3-0" },
      { construction: { mount: 1 } },
      "Hub does not fit",
      /adapter/,
    ],
  ]) {
    const s = rig(parts, options);
    s.step({});
    assert.equal(s.faultEvent?.reason, reason);
    const card = faultCard(s, reason);
    assert.match(card, fix);
    assert(!/undefined|NaN|Infinity/.test(card));
    assert.equal(card.includes("magicSmoke"), s.faultEvent.smoke);
  }
  const s = rig();
  s.ledger.esc.fill(1);
  s.step({});
  assert.match(faultCard(s), /Existing damage/);
});
test("Temperature, channel current, overdrive, moisture and power trips have separate evidence", () => {
  for (const [part, trip, proof] of [
    ["vtx", (s, d) => (d.vtx = 111), /111.0 °C/],
    [
      "fc",
      (s, d) => {
        d.wet = 0.85;
        d.moisture = 3.1;
      },
      /85% wet/,
    ],
    ["pack", (s, d) => (d.pack = 86), /86.0 °C/],
    [
      "pack",
      (s, d) => {
        s.amps = 85;
        d.packDose = 0.7;
      },
      /battery rating/,
    ],
    [
      "pack",
      (s, d) => {
        s.amps = 120;
        d.leadDose = 0.15;
      },
      /harness rating/,
    ],
    ["motor", (s, d) => (d.temp[2] = 150), /Rear right motor overheated/],
    [
      "motor",
      (s, d) => {
        d.torque[1] = 3;
        d.motorDose[1] = 0.6;
      },
      /Front right motor drew/,
    ],
    [
      "motor",
      (s, d) => {
        s.volts = 30;
        s.outputs[0] = 1;
        d.motorDose[0] = 0.6;
      },
      /drive voltage/,
    ],
    ["esc", (s, d) => (d.esc = 135), /135.0 °C/],
    [
      "esc",
      (s, d) => {
        d.rotorPower[3] = 2000;
        d.bridgeDose[3] = 0.31;
      },
      /Rear left motor exceeded/,
    ],
  ]) {
    const s = rig({}, { construction: { lead: 1 }, damageOn: false });
    trip(s, s.powertrain);
    exposure(s, s.powertrain, 1 / 480, false);
    assert.equal(s.faultEvent?.part, part);
    const card = faultCard(s);
    assert.match(card, proof);
    assert.match(card, /No wear saved/);
    assert.doesNotMatch(card, /NaN|Infinity|undefined/);
    assert(s.faultEvent.diagnosis.fix);
  }
});
test("Impacts, water and depletion get specific guidance, ordinary landings stay clean", () => {
  const s = rig();
  assert.match(faultCard(s, "Water contact"), /water surface/);
  assert.match(faultCard(s, "Pack depleted"), /0% remaining/);
  assert.match(faultCard(s, "Severe impact"), /arms and props/);
  assert.equal(faultCard(s, "Soft landing"), "");
});
