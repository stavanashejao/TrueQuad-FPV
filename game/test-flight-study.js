import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { dt } from "./physics.js";
import { airframe } from "./airframe.js";
import { initial } from "./settings.js";
import { account, checkout, purchase, quote, settle, snapshot } from "./garage/store.js";
import { catalog, fit, hardware } from "./garage/parts.js";
import { cleanBuild } from "./garage/construction.js";
import { workshopPair } from "./garage/comparison.js";
import { siteLoad } from "./garage/site.js";
import { staticBench } from "./garage/bench.js";
import { rotorMap } from "./garage/rotors.js";
import { plan, returns } from "./return-profile.js";
import { navigation, policy } from "./navigation.js";
import { scan } from "./return-map.js";
import { HomeFlight } from "./home.js";
import { record, summary, sample, channels } from "./telemetry.js";
import { rig, fitTrials, investigations, selectionPairs, weatherTrials } from "./checks/flight-study.js";

test("All disjoint item and stack pairs retain the user's choices", () => {
  assert.equal(selectionPairs(), 51774);
  for (const board of catalog.fc) {
    const id = board.id.replace("fc-", "esc-");
    assert(catalog.esc.some(x => x.id === id && x.mount === board.mount));
  }
});

test("Sweep all frame and prop sets, including a 10-inch frame with 3-inch props", () => {
  const rows = fitTrials();
  assert.equal(rows.length, 1508);
  const blocked = rows.filter(r => r.at(-1));
  assert(blocked.every(r => r[3] === 0));
  assert.equal(blocked.length, 594);
  assert.equal(rows.filter(r => !r.at(-1) && r[5] < 1).length, 378);
  const parts = { frame: "frame-6", prop: "prop-4-0" };
  const r = staticBench(hardware(parts));
  assert(r.thrust > 1 && r.ratio < .11 && r.weight > 17);
  assert.equal(staticBench(hardware(parts, { mount: 1 })).blocked, "Hub does not fit");
  const s = rig(parts, { assist: false });
  assert(s.hoverSpin > s.maxSpin);
  assert(s.rps.every(n => n > 0 && n <= s.maxSpin));
  assert(s.specific.y < 1.1);
  assert(rig({ frame: "frame-4", prop: "prop-6-0" }).rps.every(n => n === 0));
  s.rps.fill(0);
  s.powertrain.speeds.fill(0);
  for (let i = 0; i < 1 / dt; i++) s.step({ throttle: 1 });
  assert(!s.faultEvent && s.p.y < 27);
});

test("Twelve paired investigations exercise construction, propulsion, control, video and exposure", () => {
  const rows = investigations();
  const trial = (group, key) => rows.find(r => r[0] === group && r[1] === key);
  const fault = (group, key) => trial(group, key).at(-1);
  assert.equal(rows.length, 42);
  assert(trial("frame", 1)[3] < trial("frame", 2)[3]);
  assert(trial("blade", 0)[7] < trial("blade", 1)[7]);
  assert(trial("balance", 0)[7] < trial("balance", 2)[7]);
  assert.equal(fault("harness", 0), "");
  assert.equal(fault("harness", 3), "Power connector failure");
  assert.equal(fault("power", "stock"), "");
  assert.match(fault("power", "microPack"), /starting voltage/);
  assert.match(fault("power", "microMotor"), /motor burnout/);
  // A long-range pack sags hard at full throttle and keeps flying.
  assert.equal(fault("power", "liIon"), "");
  assert.equal(fault("stack", "microESC"), "ESC overvoltage");
  assert.equal(fault("stack", "microFC"), "FC overvoltage");
  assert.equal(fault("stack", "miniHV"), "");
  assert(trial("corner", "stock")[6] < .1);
  assert(trial("corner", "hand")[6] > 150 && trial("corner", "reversed")[6] > 150);
  assert(trial("corner", "inverted")[5] < trial("corner", "stock")[5]);
  assert.equal(trial("link", "camera")[11], 0);
  assert(trial("link", "camera")[12] && !fault("link", "camera"));
  assert(!trial("link", "radio")[12] && !trial("link", "shared")[12]);
  assert.equal(fault("squall", 0), "Wet flight controller");
  assert.equal(fault("squall", 2), "");
  assert(trial("squall", 0)[10] > trial("squall", 2)[10]);
  assert(trial("idle", 0)[9] < trial("idle", 2)[9]);
  assert.equal(trial("antenna", 0)[4], trial("antenna", 2)[4]);
  assert(trial("antenna", 0)[11] > trial("antenna", 2)[11]);
  assert.notEqual(trial("profile", "bf")[4], trial("profile", "inav")[4]);
});

test("Saved build, damaged part, repair and practice isolation", () => {
  const parts = fit({ fc: "fc-3-0" });
  const s = rig(parts, { construction: { battery: 2, cover: 1 } });
  const { next } = purchase(account(), s.o, parts);
  next.pending = false;
  s.powertrain.idle(s, .05);
  assert(s.faultEvent.smoke && !s.powered);
  const saved = account(JSON.parse(JSON.stringify(settle(next, { sim: s, time: 0, score: 0 }))));
  assert.equal(saved.builds[parts.frame].battery, 2);
  assert.equal(saved.builds[parts.frame].cover, 1);
  assert.equal(quote(saved, parts).damage[0].item.id, parts.fc);
  const repaired = checkout(saved, parts, [parts.fc]);
  assert.equal(quote(repaired, parts).damage.length, 0);
  assert(!repaired.pending);
  assert.deepEqual(repaired.tunes, saved.tunes);
  const practice = rig(parts, { damageOn: false });
  practice.step();
  assert(practice.faultEvent && !practice.ledger.fc.some(Boolean));
  const radio = rig({ radio: "radio-3-1" });
  radio.step();
  assert(!radio.faultEvent.smoke && !radio.ledger.fc.some(Boolean));
});

test("Nested edits keep defaults and sanitize saved parts, output maps and return settings", () => {
  assert.equal(policy({ bf: {}, navigation: { bf: { rotors: {} } } }).min, 8);
  assert.equal(cleanBuild({ blade: 22, layup: -3 }).blade, 0);
  assert.deepEqual(rotorMap("bf", { order: [2,2,2,2] }).order, [4,2,1,3]);
  const fields = navigation({ ap: { rotors: { hand: 4 }, return: { RTL_SPEED: 747 } } });
  const s = rig({}, { navigation: fields }, "ap");
  const parked = snapshot(s.o);
  assert.equal(parked.navigation.ap.rotors.force[2], -.62);
  assert.equal(parked.navigation.ap.return.RTL_SPEED, 747);
  assert.equal(returns("inav", { nav_rth_alt_mode: "bogus" }).nav_rth_alt_mode, "AT_LEAST");
  assert.equal(plan("ap", fields.ap.return, 1, 1, 45).speed, 7.47);
  assert.equal(plan("inav", { nav_rth_allow_landing: "NEVER", nav_rth_home_altitude: 300 }, 0, 0, 30).final, 3);
  assert.equal(plan("bf", { gps_rescue_alt_mode: "FIXED", gps_rescue_return_alt: 41 }, 0, 0, 70).height, 41);
});

test("Motor command plots follow physical corners after a channel swap", () => {
  const s = rig({}, { navigation: { bf: { rotors: { order: [2,4,1,3] } } } });
  s.outputs.set([.12,.30,.50,.41]);
  const row = sample(s);
  assert.equal(row.m1, 30);
  assert.equal(row.m2, 12);
});

test("Blocked serial ports, terrain, overhangs and trees affect simulated returns", () => {
  const s = rig({ gps: "gps-2" }, { construction: { routing: 2 } });
  s.powertrain.idleTime = 30;
  assert(!new HomeFlight(s, () => 0).ready);
  const start = new Vector3(0, 5, 0), end = new Vector3(0, 0, 40);
  assert(scan(start, end, () => 0, [[0,12,0,4,1,4]]).blocked);
  const trees = scan(start, end, () => 0, [], [[0,0,15,28]]);
  assert(trees.top >= 33 && trees.remaining(30) >= 33 && trees.remaining(1) < 5);
});

test("Weather exposure is repeatable and affects wind, density, ice and cooling", () => {
  const frames = [catalog.frame[1]];
  const rows = weatherTrials(frames);
  assert.deepEqual(rows, weatherTrials(frames));
  const find = name => rows.find(row => row[1] === name);
  assert(find("gale")[4] > find("breeze")[4]);
  assert(find("highland")[3] < find("breeze")[3]);
  assert(find("ice")[9] > 0 && find("cold")[9] === 0);
  assert(find("rain")[8] > find("still")[8]);
  assert(find("heat")[10] > find("breeze")[10]);
});

test("Workshop comparisons run isolated copies of the real fitted quad", () => {
  for (const family of ["bf","inav","ap"]) {
    const s = rig({ frame: "frame-1", pack: "pack-1-2" }, { construction: { cover: 2 } }, family);
    const before = JSON.stringify(s.o);
    const [stock, fitted] = workshopPair(s.o, "stock");
    assert.notEqual(stock.parts.pack, fitted.parts.pack);
    assert.equal(stock.construction.cover, 0);
    assert.equal(fitted.construction.cover, 2);
    const [a,b] = workshopPair(s.o, "weather");
    assert.deepEqual(a,b);
    a.parts.prop = "prop-6-0";
    assert.notEqual(b.parts.prop, a.parts.prop);
    const failed = record(a, 21, false);
    assert(failed.at(-1).stopped && failed.at(-1).stopReason);
    const result = record(b, 21);
    assert(!result.at(-1).stopped && summary(result).travel > 2);
    assert.equal(JSON.stringify(s.o), before);
  }
});

test("Weather preview uses fitted mass, density and quadratic wind drag", () => {
  const s = rig({ frame: "frame-1", pack: "pack-1-3" }, { construction: { layup: 2 } });
  const light = siteLoad(s.o, { speed: 4 }, null, 30);
  const strong = siteLoad(s.o, { speed: 8 }, null, 30);
  assert.equal(light.rho, s.rho);
  assert.equal(light.mass, s.mass);
  assert.equal(strong.drag, light.drag * 4);
  assert.equal(siteLoad(s.o, { speed: 8, indoor: true }).drag, 0);
  assert(siteLoad(s.o, { speed: 8, alt: 2500 }).rho < strong.rho);
});
test("Lab weather presets override map offsets and feed the displayed channels", () => {
  const o = { ...rig().o, wind: 230, heading: 110, draft: 6, thermal: 8, temp: 21 };
  const differences = ["drift","density","ambient","dew","volts","ice","windX"];
  for (const [i, key] of differences.entries()) {
    const a = record(o, 21 + i, false).at(-1);
    const b = record(o, 21 + i, true).at(-1);
    assert(!a.stopped && !b.stopped);
    assert(Math.abs(b[key] - a[key]) > 1e-6, key);
    for (const name of ["atmosphere","density","moisture","electrical","wind"]) {
      for (const k of channels[name][2]) assert(Number.isFinite(b[k]), k);
    }
    if (i === 0) {
      assert.equal(a.windX, 4);
      assert.equal(b.windX, 22);
      assert.equal(b.windY, 0);
    }
    if (i === 4) assert(b.ambient < -4 && b.ambient > -6);
  }
  assert.equal(o.wind, 230);
  assert.equal(o.temp, 21);
});
test("Extreme fitted mass distributions keep positive principal inertia", () => {
  for (const frame of catalog.frame) {
    const props = [catalog.prop[0], catalog.prop.at(-1), catalog.prop.find(p => p.diam === frame.diam)];
    const packs = [catalog.pack[0], catalog.pack.at(-1), catalog.pack.find(p => p.cells === frame.cells)];
    for (const motor of catalog.motor) for (const prop of props) for (const pack of packs) {
      const hw = hardware({
        frame: frame.id, motor: motor.id, prop: prop.id, pack: pack.id,
      }, { battery: 1, layup: 1, lead: 1 });
      const model = airframe({ ...initial, ...hw.settings }, hw);
      const values = [...model.J, model.mass, model.maxSpin, model.tau];
      assert(values.every(x => Number.isFinite(x) && x > 0), frame.id + " / " + motor.id);
    }
  }
});
