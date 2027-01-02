import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { JSDOM } from "jsdom";
import {
  catalog,
  fit,
  byId,
  sections,
  hardware,
  options,
} from "./garage/parts.js";
import { account, quote, checkout, equip, settle } from "./garage/store.js";
import { specs, alternate, RateLoop, starter } from "./garage/firmware.js";
import { transmitter } from "./garage/radio.js";
import names from "./garage/names.json" with { type: "json" };
import { factory, Flight, dt } from "./physics.js";
import { Pacer } from "./pacing.js";
import { current, profile } from "./tuning/profile.js";
import { landing } from "./tuning/level.js";
import { restoreTune } from "./tuning/presets.js";
import { loopCount } from "./tuning/controller.js";
import { impactDamage, requestFault } from "./damage.js";
import { Recorder } from "./telemetry.js";
const model = (opt) =>
  new Flight({ ...factory(), ...opt }, new Vector3(0, 50, 0), {
    speed: 0,
    alt: 0,
    az: 0,
  });
const build = (raw) => equip(factory(), checkout(account(), raw));
const run = (s, u = {}, n = 120) => {
  for (let i = 0; i < n; i++) s.step(u);
  return s;
};
test("60/90/120 Hz cadence, draw cap and reflection budget under ideal vsync", () => {
  for (const hz of [60, 90, 120, 144]) {
    for (const mode of [0, 1, 2]) {
      const p = new Pacer(mode);
      let count = 0,
        reflections = 0;
      for (let i = 0; i < hz * 6; i++) {
        const t = (i * 1000) / hz;
        if (p.due(t)) {
          count++;
          reflections += +p.reflection(t, 1);
        }
      }
      assert.equal(count, Math.min(hz, mode === 1 ? 60 : 120) * 6);
      assert.equal(p.scale, 1);
      assert(reflections <= 120);
    }
  }
});
test("Frame budget recovers gradually without dropping simulation ticks", () => {
  const p = new Pacer();
  let t = 0;
  for (let i = 0; i < 290; i++) p.due((t += 1000 / 30));
  assert.equal(p.scale, 0.6);
  for (let i = 0; i < 420; i++) p.due((t += 1000 / 60));
  assert(p.scale > 0.6 && p.scale < 0.8);
  assert(!p.reflection(t, 0));
});
test("Catalog dependencies, pricing and atomic checkout", () => {
  assert.equal(byId.size, Object.values(catalog).flat().length);
  assert.equal(Object.keys(sections).length, 22);
  const heard = new Set();
  for (const { id: frame } of catalog.frame) {
    for (const { id: vtx } of catalog.vtx)
      for (const { id: rx } of catalog.rx) {
        const parts = fit({
          frame,
          vtx,
          rx,
          radio: "radio-3-1",
          shape: "shape-3",
        });
        assert.deepEqual(fit(parts), parts);
        const { p } = hardware(parts);
        assert.equal(p.camera.type, p.vtx.type);
        assert.equal(p.radio.id,"radio-3-1");
        assert.equal(hardware(parts).build.controlOK,p.rx.link===p.radio.link);
        assert(!p.vtx.powers || p.vtx.powers.includes(p.power.mw));
        for (const k in parts)
          for (const x of options(k, parts)) heard.add(x.id);
      }
  }
  for (const x of byId.values()) {
    assert.equal(fit({[x.k]:x.id, ...(x.k === "power" && !x.auto ? {vtx:catalog.vtx.find(v=>v.powers?.includes(x.mw)).id} : {})})[x.k], x.id);
    if(!heard.has(x.id)) assert.match(x.id,/^(fc|esc)-extra|^(motor|pack)-\d-(four|six)-\d$/);
  }
  const u = account(),
    draft = fit({ frame: "frame-1", vtx: "vtx-3" }),
    before = structuredClone(u);
  const q = quote(u, draft);
  assert(q.cost > 0);
  assert.equal(checkout({ ...u, credits: 0 }, draft).credits, 0);
  const next = checkout(u, draft);
  assert.deepEqual(u, before);
  assert.equal(next.credits, u.credits);
  assert.equal(quote(next, draft).cost, 0);
  assert.deepEqual(account(JSON.parse(JSON.stringify(next))), next);
  assert.deepEqual(fit({ frame: "bogus", motor: -3 }), fit());
});
test("All base kits hover, including the 3.5 inch cinewhoop, under all three controller families", () => {
  for (const { id: frame } of catalog.frame) {
    const opt = build({ frame });
    for (const f of ["bf", "ap", "inav"]) {
      const s = run(
        model({
          ...opt,
          bf: f === "bf" ? profile({ v: current }) : null,
          altTune: starter(f),
          // Stock INAV and Copter gains oscillate on a 10:1 race quad, as in
          // life. The game installs the fitted preset, checked below.
          ...(frame.startsWith("frame-5") || frame.startsWith("frame-3")
            ? f !== "bf" && restoreTune(opt, f) : {}),
        }),
        {},
        300,
      );
      assert(
        Math.abs(s.p.y - 50) < 0.12 && s.w.length() < 0.1 && s.trim < 1,
        frame + " " + f,
      );
      assert(s.J.every((j) => 2 * j < s.J.reduce((a, b) => a + b)));
      assert.equal(s.f.capacity, hardware(opt.parts).p.pack.capacity);
    }
  }
});
test("Hardware alters inertia, torque response, latency, load, sag, capacity and frame geometry", () => {
  const base = model(build({})),
    full = model(
      build({
        motor: "motor-0-2",
        pack: "pack-0-2",
        fc: "fc-0-2",
        shape: "shape-3",
        prop: "prop-0-3",
        rx: "rx-1",
        vtx: "vtx-4",
        led: "led-4",
      }),
    );
  assert(
    full.kv > base.kv &&
      full.mass > base.mass &&
      full.f.capacity > base.f.capacity,
  );
  assert(full.propInertia > base.propInertia && full.armX[0] > full.armX[3]);
  assert(
    full.o.video > base.o.video &&
      full.o.processing < base.o.processing &&
      full.o.rcLag > base.o.rcLag,
  );
  assert(full.hw.watts > base.hw.watts);
  const x = model(build({ power: "power-0" })),
    y = model(build({ power: "power-1000" }));
  assert(y.volts < x.volts && y.amps > x.amps);
  for (const { id: frame } of catalog.frame)
    for (const { id: shape } of catalog.shape) {
      const s = run(model(build({ frame, shape })), {
        roll: 0.25,
        pitch: 0.2,
        yaw: 0.1,
      });
      assert(s.w.z < 0 && s.w.x < 0 && s.w.y < 0, frame + " " + shape);
    }
});
test("Wear persists per rotor and item across changes, practice reset and re-entry. Development replacements preserve credits", () => {
  const user = checkout(account(), { frame: "frame-1" }),
    s = model(equip(factory(), user));
  const hit = new Vector3(1, 0, 0);
  impactDamage(s, hit, new Vector3(-20, 0, 0), new Vector3());
  const d = s.propWear.slice();
  assert(d[0] > 0 && !d[1] && d[3] > 0);
  requestFault(s, "stop", 2);
  requestFault(s, "repair", 0);
  const worn = settle(user, { sim: s, time: 20, score: 0 });
  assert.equal(worn.credits, user.credits);
  const again = model(equip(factory(), worn));
  assert.deepEqual(again.propWear, d);
  assert(
    again.guardDamage[0] &&
      again.frameDamage &&
      again.motorDamage[0] &&
      !again.motorDamage[2],
  );
  const replacement = checkout(worn, { ...worn.parts, prop: "prop-1-1" });
  assert(model(equip(factory(), replacement)).damage.every((x) => !x));
  const returned = checkout(replacement, worn.parts);
  assert.deepEqual(model(equip(factory(), returned)).propWear, d);
  const repair = quote(returned, returned.parts).damage;
  assert(repair.length >= 3);
  const fixed = checkout(
    returned,
    returned.parts,
    repair.map((x) => x.item.id),
  );
  assert.equal(fixed.credits, returned.credits);
  assert.equal(quote(fixed, fixed.parts).damage.length, 0);
  const ok = model(equip(factory(), fixed));
  assert(
    !ok.frameDamage &&
      ok.guardDamage.every((x) => !x) &&
      ok.damage.every((x) => !x),
  );
});
import { readFileSync } from "node:fs";
test("Alternate settings accept endpoints, stay finite and have a measured effect in the full audit", () => {
  const probes = new Map(
    readFileSync(new URL("./docs/firmware-audit.csv", import.meta.url), "utf8")
      .trim()
      .split("\n")
      .slice(1)
      .map((row) => [row.split(",").slice(0, 2).join(","), row.split(",")]),
  );

  for (const family of ["ap", "inav"]) {
    for (const { k, v, min, max } of Object.values(specs[family])) {
      assert(names[family].includes(k), k);
      const recorded = probes.get(family + "," + k);
      assert(recorded, k);
      const [, , , from, to, motor, rate, other] = recorded;
      const instrument = /^(vbat_|BATT_|battery_capacity|acc_lpf_|INS_ACCEL_FILTER$)/.test(k);
      assert(instrument ? +other > 1e-7 : +rate > 1e-7, k);
      for (const x of [min, v, max, +from, +to]) {
        const t = alternate(family, { [k]: x });
        assert.equal(t.values[k], x, k);
        const s = model({ altTune: t, assist: false });
        run(s, { roll: 0.21, pitch: 0.31, yaw: 0.24, throttle: 0.7 }, 25);
        assert(Number.isFinite(s.w.length() + s.volts + s.meter.display), k);
      }
    }
    const t = alternate(family);
    const s = model({ altTune: t });
    run(s, { pitch: 0.1 });
    const tick = s.tick;
    s.retune({ altTune: alternate(family === "ap" ? "inav" : "ap") });
    assert.equal(s.tick, tick);
    assert(s.alt instanceof RateLoop && s.alt.ap === (family !== "ap"));
  }
});
test("Horizon recovery, Acro trainer lookahead, Level feedforward and EZ landing authority", () => {
  const bf = profile({ v: current });
  const tilt = (aid) => {
    const s = model({ bf, assist: false, aid });
    s.q.setFromAxisAngle(new Vector3(0, 0, 1), 0.6);
    return run(s, {}, 3).setpoint[2];
  };
  assert(tilt(2) < tilt(1) && tilt(1) < tilt(0));
  assert.notEqual(
    run(model({ bf }), { roll: 0.1 }, 3).setpoint[2],
    run(model({ bf: { ...bf, angle_feedforward: 0 } }), { roll: 0.1 }, 3)
      .setpoint[2],
  );
  assert.equal(landing(bf, 0, 0, 0), bf.ez_landing_limit / 100);
  assert.equal(landing(bf, 0, 0, 100), 1);
  assert.equal(landing(bf, 0, 1, 0), 1);
});
test("Live gimbals show calibrated input and held commands independently, including corners", () => {
  const el = new JSDOM("<main></main>").window.document.querySelector("main"),
    draw = transmitter(el);
  draw({ lift: 1, yaw: -1, roll: 0.5, pitch: -1 }, [false, true], {
    lift: 0,
    yaw: 0,
    roll: 0,
    pitch: 0,
  });
  assert.deepEqual(
    Array.from(el.querySelectorAll(".well b"), (n) => [
      n.style.left,
      n.style.top,
    ]),
    [
      ["8%", "8%"],
      ["71%", "92%"],
    ],
  );
  assert.equal(el.querySelector(".well i").style.left, "50%");
  assert.equal(el.querySelectorAll(".lit").length, 1);
  assert.match(el.textContent, /Roll 50%/);
});
test("Rolling telemetry reuses storage without changing exported snapshots", () => {
  const s = model(build({})),
    log = new Recorder(3);
  for (let i = 0; i < 3; i++) log.push(run(s, { yaw: 0.2 }, 10));
  const old = log.snapshot(),
    expected = structuredClone(old),
    id = log.rows[0].q;
  log.push(run(s, { roll: 0.4 }, 5));
  assert.equal(id, log.rows[0].q);
  assert.deepEqual(old, expected);
  assert.deepEqual(log.view().at(-1).q, s.q.toArray());
});
test("PID sample-and-hold, motor direction, yaw recovery, sensor bias and mixer modes feed the plant", () => {
  const create = (patch) =>
    model({
      bf: profile({ v: current, ...patch }),
      assist: false,
      noise: 0,
      flex: 0,
      wind: 0,
    });
  // An 8 kHz gyro clock divided by pid_process_denom, bounded for phones.
  assert.deepEqual([1, 2, 4, 8, 16].map(loopCount), [4, 4, 4, 2, 1]);
  const reduced = create({ pid_process_denom: 16 });
  assert.equal(reduced.tune.period, 1 / 480);
  assert.equal(create({}).tune.period, 1 / 1920);
  run(reduced, { roll: 0.3 }, 3);
  assert(reduced.setpoint[2] < 0);
  const forward = create({}),
    reversed = create({ yaw_motors_reversed: "ON" });
  forward.step({});
  reversed.step({});
  // The switch informs the mixer only. Motors turn as they are wired.
  assert.equal(
    Math.sign(reversed.rotorPhase[0]), Math.sign(forward.rotorPhase[0]));
  const spin = create({ yaw_spin_recovery: "ON", yaw_spin_threshold: 500 });
  spin.sensor[1] = 12;
  spin.step({ yaw: 0.5 });
  assert(spin.tune.recovering);
  assert.equal(spin.setpoint[1], 0);
  const bias = run(create({ gyro_offset_yaw: 500 }), {}, 6);
  assert(bias.sensor[1] > 0);
  const runs = ["LEGACY", "DYNAMIC", "LINEAR"].map(
    (mixer_type) =>
      run(
        create({ mixer_type }),
        { throttle: 0.25, pitch: 0.3, roll: 0.15, yaw: 0.11 },
        18,
      ).outputs,
  );
  assert.notDeepEqual(runs[0], runs[1]);
  assert.notDeepEqual(runs[2], runs[1]);
  assert.notDeepEqual(runs[0], runs[2]);
});
test("Hard impact damages electronics. Replacing just the pack reduces internal voltage drop", () => {
  const user = checkout(account(), { frame: "frame-0" });
  const s = model(equip(factory(), user));
  impactDamage(s, new Vector3(0, 1, 0), new Vector3(0, -21, 0), new Vector3());
  s.retune({ wind: 6 });
  const worn = settle(user, { sim: s, time: 0, score: 0 });
  const before = model(equip(factory(), worn));
  for (const k of ["pack", "fc", "esc", "vtx", "camera"]) {
    assert(before.ledger[k][0] > 0);
    assert(quote(worn, worn.parts).damage.some((d) => d.item.k === k));
  }
  const replaced = checkout(worn, worn.parts, [worn.parts.pack]);
  const after = model(equip(factory(), replaced));
  assert.equal(after.ledger.pack[0], 0);
  assert(after.ledger.esc[0] > 0);
  before.powertrain.rotorPower.fill(12);
  after.powertrain.rotorPower.fill(12);
  before.powertrain.update(before, dt);
  after.powertrain.update(after, dt);
  assert(after.volts > before.volts);
});
test("Auto gives a persistently overloaded 120 Hz device a 60 Hz recovery window", () => {
  const p = new Pacer();
  let t = 0;
  for (let i = 0; i < 130; i++) p.due((t += 1000 / 120));
  for (let i = 0; i < 360; i++) p.due((t += 1000 / 45));
  assert(p.cooldown > 0);
  for (let i = 0; i < 250; i++) p.due((t += 1000 / 120));
  assert(Math.abs(p.fps - 60) <= 1);
  for (let i = 0; i < 1600; i++) p.due((t += 1000 / 120));
  assert(Math.abs(p.fps - 120) <= 1);
});
