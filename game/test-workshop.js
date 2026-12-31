import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, frames, rad } from "./physics.js";
import { build } from "./checks/preset-study.mjs";
import { classTrial } from "./checks/class-study.mjs";
import { restoreTune } from "./tuning/presets.js";
import { snapshot, account, purchase } from "./garage/store.js";
import { display } from "./firmware/display.js";
import { skyMask } from "./navigation.js";
import { layout, cleanLayout } from "./firmware/layout.js";
import { resolve, unpack } from "./firmware/registry.js";
import { FlightCoach, advice, signature } from "./intelligence/flight-coach.js";
const flight = (o) =>
  new Flight({ ...o, assist: false }, new Vector3(0, 100, 0), {
    alt: 0,
    az: 0,
    speed: 0,
  });
test("Class trials separate a 3 inch toothpick and 10 inch cruiser in wind, coasting, acceleration and high/hot air", () => {
  for (const fw of ["bf", "inav", "ap", "basic"]) {
    const small = classTrial(4, fw),
      big = classTrial(6, fw);
    assert(small.g < big.g && big.Jroll_gm2 > 100 * small.Jroll_gm2);
    assert(small.lag_ms < big.lag_ms && small.peak_deg_s2 > big.peak_deg_s2);
    assert(
      small.wind_drift_m > big.wind_drift_m && small.coast_m_s < big.coast_m_s,
    );
    for (const x of [small, big]) assert(x.hotHigh250_m_s < x.climb250_m_s);
  }
});
test("Li-ion on all seven sizes has more charge, slower ascent and more voltage drop at equal input", () => {
  for (let i = 0; i < frames.length; i++) {
    const [a, b] = [0, 5].map((m) =>
      flight({ ...restoreTune(build(i, m), "bf"), charge: 60 }),
    );
    assert.equal(a.hw.p.pack.chemistry, "LiPo");
    assert.equal(b.hw.p.pack.chemistry, "Li-ion");
    assert(
      a.f.capacity < b.f.capacity &&
        a.mass < b.mass &&
        a.J[0] < b.J[0] &&
        b.dragArea > a.dragArea,
    );
    assert.equal(a.rotorDrag, b.rotorDrag);
    assert.equal(a.propInertia, b.propInertia);
    for (let j = 0; j < 95; j++)
      for (const s of [a, b]) s.step({ throttle: 0.6 });
    assert(
      b.powertrain.open < a.powertrain.open &&
        b.volts < a.volts &&
        b.v.y < a.v.y,
    );
    assert.equal(b.o.bf.bat_capacity, b.f.capacity);
  }
});
test("OSD layout round-trips all exposed items, and every readout renders in its active context", () => {
  for (const f of ["bf", "inav", "ap", "basic"]) {
    const original = restoreTune(build(1), f);
    const model = layout(original);
    model.enable(true);
    for (const r of model.rows) r.edit(true, 37, 43);
    assert(!original.osd);
    const config = {
      ...original,
      ...snapshot({
        ...original,
        osd: model.osd,
        extensions: model.extensions,
      }),
    };
    const s = flight(config);
    s.step({ roll: 0.4 });
    s.pin = new Vector3(15, 0, 30);
    s.groundHeight = 50;
    s.satCount = 9;
    s.homeFix = {
      north: 40,
      east: 30,
      distance: 50,
      vn: 3,
      ve: 4,
      speed: 5,
      height: 1,
    };
    const rows = display(s);
    for (const r of model.rows) {
      const id = f === "ap" && !r.extra ? "OSD1_" + r.id : r.id;
      const row = rows.find(
        (x) =>
          x.key === id ||
          (["ladder", "OSD1_SIDEBARS"].includes(id) && x.key.startsWith(id)),
      );
      assert(row, f + " " + id);
      assert(
        !/NaN|undefined|Infinity/.test(row.text),
        f + " " + id + " " + row.text,
      );
      assert([row.x, row.y, row.angle].every(Number.isFinite));
      if (r.extra) assert.deepEqual([row.x, row.y], [0.37, 0.43]);
    }
    assert.match(rows.find((r) => r.key === "homeVector").text, /50m$/);
    assert.match(rows.find((r) => r.key === "linkDb").text, /dBm/);
    s.homeFix = null;
    assert.equal(display(s).find((x) => x.key === "homeVector").text, "NO FIX");
    const loaded = layout(config);
    assert(loaded.rows.every((r) => r.on));
    for (const r of loaded.rows) r.edit(false);
    s.retune({ osd: loaded.osd, extensions: loaded.extensions });
    assert.deepEqual(display(s), [], f);
  }
});
test("Screens preserve profile visibility, respect ranges and strip invalid placement data", () => {
  let m = layout(restoreTune(build(4), "bf"));
  m.rows.find((r) => r.id === "vbat").edit(false, 23, 40);
  assert.equal(unpack(m.extensions.bf.osd_vbat_pos)[2], 6);
  assert.equal(skyMask(() => 0)(new Vector3(), 1, 16).length, 16);
  assert.equal(skyMask(() => 10000)(new Vector3(), 1, 16).length, 0);
  assert.deepEqual(
    cleanLayout({
      ap: { foo: [1, 2, 3], stickR: [1, -1, 111], gpsFix: [0, null, 90] },
    }),
    { ap: { stickR: [1, 0, 100] } },
  );
  let o = restoreTune(build(2), "ap");
  for (const p of [2, 3, 4, 1]) {
    m = layout(o);
    m.select(p);
    o.extensions = m.extensions;
    assert.equal(layout(o).bank, p);
    assert(resolve("ap", o.extensions.ap)["OSD" + p + "_ENABLE"]);
  }
});
test("Custom coach gates on sustained evidence, detects three symptoms and never writes a tune", () => {
  const o = restoreTune(build(1), "bf"),
    s = flight(o);
  s.tick = 0;
  s.fx = { wash: 0 };
  s.t = 1;
  function run(kind) {
    const coach = new FlightCoach();
    const feed = (goal, rate, wash = 0) => {
      s.setpoint[2] = goal * rad;
      s.sensor[2] = rate * rad;
      s.tick += 4;
      s.fx.wash = wash;
      coach.observe(s);
    };
    for (let i = 0; i < 12; i++) feed(0, 0);
    if (kind === "peak")
      for (let i = 0; i < 28; i++) feed(160, i === 6 ? 205 : 155);
    if (kind === "wash") for (let i = 0; i < 20; i++) feed(0, 35, 0.5);
    if (kind === "ring")
      for (let i = 0; i < 30; i++) feed(0, i % 6 > 2 ? -29 : 29);
    if (kind === "clean") for (let i = 0; i < 120; i++) feed(i * 2, i * 2 - 3);
    return coach.issue;
  }
  assert.equal(run("peak"), null);
  s.o.presetMode = "custom";
  const before = signature(s.o);
  for (const kind of ["peak", "wash", "ring"]) {
    const issue = run(kind);
    assert.equal(issue.kind, kind);
    assert.equal(issue.axis, 2);
    const message = advice(s.o, issue);
    assert(message.test.includes("Try"));
    assert.match(
      advice({ ...s.o, wear: { prop: [0.3] } }, issue).test,
      /Repair/,
    );
  }
  assert.equal(run("clean"), null);
  assert.equal(signature(s.o), before);
});
test("Replacement controllers skip setup, inherit family and restore their own saved OSD and custom tune", () => {
  const a = purchase(account(), build(0), { frame: "frame-1" });
  a.next.pending = false;
  const config = restoreTune(a.equipped, "ap");
  config.presetMode = "custom";
  config.altTune.values.ATC_RAT_PIT_P = 0.075;
  config.osd = { ap: { compassTape: [1, 50, 5] } };
  const b = purchase(a.next, config, { frame: "frame-4" });
  assert(!b.next.pending && b.equipped.altTune.family === "ap");
  assert.deepEqual(b.equipped.osd, {});
  const back = purchase(b.next, b.equipped, a.next.parts);
  assert.deepEqual(back.equipped.osd, config.osd);
  assert.equal(back.equipped.altTune.values.ATC_RAT_PIT_P, 0.075);
});
