import test from "node:test";
import assert from "node:assert/strict";
import { build, trial } from "./checks/preset-study.mjs";
import { factory, frames, Flight } from "./physics.js";
import { Vector3 } from "three";
import { starter, alternate } from "./garage/firmware.js";
import { account, purchase, snapshot } from "./garage/store.js";
import { hardware } from "./garage/parts.js";
import {
  basicKeys,
  current,
  profile,
  selected,
  update,
} from "./tuning/profile.js";
import {
  automatic,
  quadPreset,
  restoreTune,
  syncTune,
} from "./tuning/presets.js";
import { record, summary } from "./telemetry.js";

const families = ["bf", "inav", "ap", "basic"];
const tune = (o) =>
  o.bf ??
  o.altTune?.values ??
  Object.fromEntries(basicKeys.map((k) => [k, o[k]]));

test("Fitted values round-trip for all frames, controller models and modification sets", () => {
  for (let i = 0; i < frames.length; i++)
    for (let m = -1; m < 6; m++) {
      const b = build(i, m);
      for (const f of families) {
        const o = restoreTune(b, f);
        assert(automatic(o));
        assert.deepEqual(tune(o), quadPreset(b, f));
        const saved = JSON.parse(JSON.stringify(snapshot(o)));
        assert.deepEqual(tune(syncTune({ ...b, ...saved })), tune(o));
        const s = new Flight(o, new Vector3(0, 120, 0), {
          alt: 100,
          az: 0,
          speed: 0,
        });
        assert.deepEqual(tune(s.o), tune(o));
        if (f === "bf") {
          assert.deepEqual(selected(o.banks, current), o.bf);
          for (const k of Object.keys(o.bf).filter((k) =>
            k.startsWith("simplified_"),
          )) {
            assert.deepEqual(update(o.bf, k, o.bf[k]), o.bf, k);
            if (typeof o.bf[k] === "number") assert.equal(o.bf[k] % 5, 0);
          }
          if (b.parts)
            assert.equal(
              o.bf.motor_kv,
              Math.round((hardware(b.parts).p.motor.kv * b.kv) / 100),
            );
        } else if (f !== "basic")
          assert.deepEqual(o.altTune, alternate(f, tune(o)));
      }
    }
});

test("Changes to fitted hardware update presets. Paint and wear leave them alone", () => {
  for (const f of families) {
    const b = build(1);
    const first = restoreTune(b, f);
    const second = syncTune({ ...first, weight: 130, lag: 120, spread: 115 });
    assert.notDeepEqual(tune(second), tune(first));
    assert.deepEqual(
      tune(
        syncTune({
          ...first,
          parts: { ...first.parts, paint: "paint-3" },
          wear: { prop: [1, 0, 0, 0] },
        }),
      ),
      tune(first),
    );
    assert.deepEqual(
      tune(syncTune({ ...second, weight: 100, lag: 100, spread: 100 })),
      tune(first),
    );
  }
  const a = purchase(account(), factory(), { frame: "frame-1" });
  const b = purchase(a.next, a.equipped, {
    ...a.next.parts,
    motor: "motor-1-2",
    prop: "prop-1-2",
  });
  assert.notEqual(a.equipped.bf.motor_kv, b.equipped.bf.motor_kv);
  assert.notEqual(a.equipped.bf.p_roll, b.equipped.bf.p_roll);
  assert.deepEqual(b.equipped.bf, quadPreset(b.equipped));
});

test("Legacy manual tunes survive upgrades and part swaps until reset", () => {
  const b = build(1);
  for (const c of [
    { ...b, P: 119 },
    { ...b, bf: profile({ v: current, p_roll: 57 }) },
    { ...b, altTune: alternate("inav", { mc_p_pitch: 66 }) },
    { ...b, altTune: alternate("ap", { ATC_RAT_RLL_P: 0.152 }) },
  ]) {
    const saved = syncTune(c);
    assert.equal(saved.presetMode, "custom");
    const changed = syncTune({ ...b, ...snapshot(saved), weight: 130 });
    assert.deepEqual(tune(changed), tune(c));
    const reset = restoreTune(changed);
    assert(automatic(reset));
    assert.deepEqual(tune(reset), quadPreset(changed));
    assert.equal(reset.weight, 130);
  }
  for (const c of [
    b,
    { ...b, bf: profile({ v: current }) },
    { ...b, altTune: starter("ap") },
    { ...b, altTune: starter("inav") },
  ]) {
    assert.deepEqual(tune(syncTune(c)), quadPreset(c));
  }
});

test("Reset replaces current profiles and filters together without mutating the parked profile or calibration", () => {
  const o = restoreTune(build(1, 1), "bf");
  const bank = o.banks[current];
  bank.PID = 2;
  bank.Rates = 1;
  bank.names.PID[2] = "Cinema";
  bank.cellProfiles[2] = 6;
  bank.data.PID[0].p_roll = 19;
  o.presetMode = "custom";
  Object.assign(o.bf, {
    simplified_pids_mode: "OFF",
    p_roll: 19,
    gyro_lpf1_static_hz: 58,
    roll_srate: 55,
    align_board_roll: 10,
  });
  o.extensions = { bf: { auto_profile_cell_count: 6, osd_units: 1 } };
  const restored = restoreTune(o);
  assert.equal(o.bf.p_roll, 19);
  assert.equal(bank.cellProfiles[2], 6);
  assert.equal(restored.banks[current].cellProfiles[2], 0);
  assert.equal(restored.banks[current].names.PID[2], "Cinema");
  assert.equal(restored.banks[current].data.PID[0].p_roll, 19);
  assert.deepEqual(restored.extensions.bf, { osd_units: 1 });
  assert.deepEqual(restored.bf, { ...quadPreset(o), align_board_roll: 10 });
  assert.deepEqual(restored.bf, selected(restored.banks, current));
  const ap = restoreTune(build(0), "ap");
  ap.altTune.values.RC1_TRIM = 1520;
  ap.extensions = { ap: { FILT1_TYPE: 1, OSD1_ENABLE: 1 } };
  const next = restoreTune(ap);
  assert.equal(next.altTune.values.RC1_TRIM, 1520);
  assert.deepEqual(next.extensions.ap, { OSD1_ENABLE: 1 });
});

test("Halo roll overshoot, Midge yaw recovery and mixer headroom are measured in flight", () => {
  const halo = build(1);
  const calc = (o) => summary(record({ ...o, aid: 0 }, 0), true);
  const stock = calc({ ...halo, bf: profile({ v: current }) });
  const fitted = calc(restoreTune(halo, "bf"));
  assert(fitted.overshoot < 5 && fitted.overshoot < stock.overshoot);
  assert(fitted.rms < stock.rms && fitted.settling < stock.settling);
  const yaw = summary(record(restoreTune(build(3, 1), "ap"), 2), true);
  assert(yaw.residual < 2 && yaw.overshoot < 5);
  const racer = summary(
    record(restoreTune(build(5, 3), "ap"), 0, true, 0.72),
    true,
  );
  assert(racer.clip < 10);
  for (const f of families) {
    const o = restoreTune(build(4, 1), f);
    const results = trial(o);
    assert.deepEqual(results, trial(o));
    assert(results.flat().every(Number.isFinite));
  }
});
