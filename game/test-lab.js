import test from "node:test";
import assert from "node:assert/strict";
import { Flight, factory, frames, dt } from "./physics.js";
import { Vector3 as V } from "three";
import { atmosphere } from "./air.js";
import { contact } from "./contact.js";
import {
  summary,
  spectrum,
  sample,
  record,
  scenarios,
  Recorder,
} from "./telemetry.js";
import { controls, fields, validated, switches } from "./settings.js";
const create = (o = {}, weather = {}) =>
  new Flight(
    { ...factory(), noise: 0, flex: 0, assist: false, ...o },
    new V(0, 25, 0),
    { alt: 100, speed: 0, az: 0, ...weather },
  );
test("All seven aircraft and every lab scenario stay finite with all channels sampled", () => {
  for (let id = 0; id < scenarios.length; id++) {
    const rows = record({ ...factory(), frame: id % frames.length }, id);
    for (const r of rows)
      for (const v of Object.values(r))
        if (typeof v === "number") assert(Number.isFinite(v), scenarios[id]);
    assert.equal(rows.length, 1200);
    if (id < 3) assert(summary(rows, true).overshoot !== null);
  }
});
test("Wind, pressure, moisture and temperature at fixed conditions", () => {
  assert(atmosphere(0, 0, 100).rho < atmosphere(0).rho);
  assert(atmosphere(0, 0, 0, 30).rho > atmosphere(0).rho);
  const calm = create(
    { draft: 6, thermal: 3, shear: 2 },
    { speed: 7, indoor: true },
  );
  calm.step({});
  assert.equal(calm.wind.length(), 0);
  for (let heading of [0, 90, 180, -90]) {
    let s = create({ heading, gust: 0 }, { speed: 4 });
    s.step({},15); // 25 m world Y, 10 m above the surface at reference wind.
    assert(
      s.wind.distanceTo(
        new V(
          4 * Math.cos((heading * Math.PI) / 180),
          0,
          4 * Math.sin((heading * Math.PI) / 180),
        ),
      ) < 1e-8,
    );
  }
});
test("Equivalent circuit, coulomb counting, sag, polarization, heat, ESC delay and KV", () => {
  const low = create({ charge: 35 }),
    s = create(),
    slow = create({ esc: 9 });
  assert(low.volts < s.volts);
  assert(create({ kv: 90 }).maxSpin < s.maxSpin);
  const demand = s.powertrain.rotorPower.reduce((a, b) => a + b);
  assert(Math.abs(s.volts * s.amps - s.powertrain.electronics - demand) < 1e-7);
  s.step({ throttle: 1 });
  slow.step({ throttle: 1 });
  assert(s.rps[0] > slow.rps[0]);
  assert(Math.abs(1 - s.energy - (s.amps * dt) / (3.6 * s.f.capacity)) < 1e-12);
  for (let j = 0; j < 260; j++) s.step({ throttle: 1 });
  const hot = s.powertrain.temp[0],
    loaded = s.volts,
    polar = s.powertrain.polar;
  for (let j = 0; j < 550; j++) s.step({ throttle: 0.3 });
  assert(
    hot > s.powertrain.ambient &&
      s.volts > loaded &&
      s.powertrain.polar < polar,
  );
});
test("Normal restitution, sliding, angular impulse, damage and damage opt-out", () => {
  const n = new V(0, 1, 0),
    s = create({ bounce: 40 }),
    noDamage = create({ damageOn: false, bounce: 40 });
  for (let q of [s, noDamage]) {
    q.v.set(4, -6, 0);
    const energy = 0.5 * q.mass * q.v.lengthSq();
    contact(q, n, 0.012);
    assert(Math.abs(q.v.y - 2.4) < 1e-8 && q.w.length() > 0 && q.v.x < 4);
    assert(
      0.5 * q.mass * q.v.lengthSq() +
        0.5 *
          q.w
            .clone()
            .multiply(new V(...q.J))
            .dot(q.w) <
        energy,
    );
  }
  // A flat 6 m/s drop is taken by the feet. A hard one reaches the arms.
  assert(!s.damage.some(Boolean) && !noDamage.incidents.length);
  for (const q of [s, noDamage]) {
    q.w.set(0, 0, 0);
    q.v.set(0, -14, 0);
    q.t += 1;
    contact(q, n, 0.001);
  }
  assert(Math.max(...s.armDamage) > 0 && Math.max(...noDamage.armDamage) === 0);
});
test("RC queue delays, specific force, feedforward and center of thrust", () => {
  let s = create({ rcLag: 20, feed: 45 });
  for (let i = 0; i < 9; i++) s.step({ roll: 0.6 });
  assert.equal(Math.abs(s.setpoint[2]), 0);
  assert(Math.abs(s.acc[1] - 9.80665) < 0.01);
  for (let i = 0; i < 7; i++) s.step({ roll: 0.6 });
  assert(s.terms[3][2] < 0 && s.centerThrust.x < 0);
});
test("Spectrum resolves a known tone, rolling telemetry preserves exact state", () => {
  const signal = Array.from({ length: 480 }, (_, i) => ({
    vibration: 3 * Math.sin((2 * Math.PI * i * 47) / 480),
  }));
  const peak = spectrum(signal).reduce((a, b) =>
    a.amplitude > b.amplitude ? a : b,
  );
  assert.equal(peak.t, 47);
  assert(Math.abs(peak.amplitude - 3) < 0.001);
  const s = create(),
    logger = new Recorder(20);
  for (let i = 0; i < 40; i++) {
    s.step({ roll: 0.5 });
    logger.push(s);
  }
  const rows = logger.snapshot();
  assert.equal(rows.length, 20);
  assert.deepEqual(rows.at(-1).q, s.q.toArray());
  assert.deepEqual(rows.at(-1).pos, s.p.toArray());
  assert(Math.abs(rows[0].t - 21 * dt) < 1e-10);
});
test("Same solver ticks give identical output across 30, 60 and 120 Hz render schedules", () => {
  function simulate(fps) {
    const s = create({ flex: 35, noise: 20, eddy: 15 }, { speed: 2 });
    for (let f = 0; f < fps; f++)
      for (let i = 0; i < 480 / fps; i++)
        s.step({ roll: s.tick < 96 ? 0.5 : 0 });
    return sample(s);
  }
  assert.deepEqual(simulate(30), simulate(120));
  assert.deepEqual(simulate(60), simulate(120));
});
test("Parameter validation and non-overlapping disks", () => {
  assert.equal(new Set(fields.map((x) => x[0])).size, fields.length);
  for (const [k, , unit, def, a, b, desc] of fields) {
    assert(unit && desc && a <= def && def <= b);
    assert.equal(validated({ [k]: NaN }, 6)[k], def);
    assert.equal(validated({ [k]: b + 10 }, 6)[k], b);
  }
  assert.throws(
    () => create({ frame: 5, span: 92, diameter: 110 }),
    /intersect/,
  );
});
test("Each physical control influences the intended live calculations in an excited maneuver", () => {
  const response = (patch) => {
    const s = new Flight(
      { ...factory(), assist: false, ...patch },
      new V(0, 20, 0),
      { speed: 4, az: 0.3, alt: 750 },
    );
    for (let i = 0; i < 535; i++)
      s.step(
        {
          roll: Math.sin(i / 67) * 0.32,
          pitch: Math.cos(i / 112) * 0.21,
          lift: i < 170 ? 0.6 : -0.2,
        },
        0,
      );
    const r = sample(s);
    return [
      s.energy,
      ...s.p.toArray(),
      ...s.w.toArray(),
      s.volts,
      r.gyro,
      r.vibration,
      s.airState.rho,
      r.motorTemp,
    ];
  };
  const original = response({});
  for (let [key, , , value, min, max] of fields) {
    if (
      [
        "video",
        "blur",
        "tilt",
        "cameraVib",
        "fov",
        "bounce",
        "friction",
      ].includes(key)
    )
      continue;
    const alternate = response({ [key]: value === max ? min : max });
    assert(alternate.every(Number.isFinite), key);
    assert(
      alternate.some((v, j) => Math.abs(v - original[j]) > 1e-10),
      key,
    );
  }
});
test("Effect isolation switches reach the appropriate physical state", () => {
  const check = (
    name,
    profile,
    steps,
    init,
    input,
    floor = 0,
    top = Infinity,
    wall = Infinity,
  ) => {
    function result(on) {
      const s = create(
        { ...profile, [name]: on },
        { speed: profile.windSpeed ?? 0 },
      );
      init(s);
      for (let i = 0; i < steps; i++) s.step(input(i), floor, top, wall, -1, 0);
      return [
        ...s.w.toArray(),
        s.v.length(),
        s.p.y,
        s.volts,
        s.powertrain.pack,
        s.vibration,
        s.fx.wash,
        ...s.I,
      ];
    }
    const a = result(false),
      b = result(true);
    assert(a.every(Number.isFinite) && b.every(Number.isFinite));
    assert(
      a.some((x, i) => Math.abs(x - b[i]) > 1e-11),
      name,
    );
  };
  for (const key of Object.keys(switches)) {
    if (key === "damageOn") continue;
    const params = { windSpeed: 4, frame: 1, flex: 65, lag: 150 };
    let init = (s) => s.v.set(2, -5, 1),
      u = () => ({ roll: 0.66, yaw: 0.45 });
    if (key === "antiWindup") u = () => ({ throttle: 0, roll: 1 });
    if (key === "groundOn" || key === "ceilingOn")
      init = (s) => (s.p.y = 0.115);
    check(
      key,
      params,
      key === "antiWindup" ? 8 : 66,
      init,
      u,
      0,
      key === "ceilingOn" ? 0.24 : Infinity,
      0.11,
    );
  }
});
test("96 seeded hardware and weather combinations stay finite for 600 mixed ticks each", () => {
  let seed = 342;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let n = 0; n < 96; n++) {
    const o = { ...factory(), frame: n % frames.length, assist: n % 5 === 0 };
    for (let [key, , , d, a, b] of fields)
      o[key] = Math.round(a + (b - a) * random());
    const s = new Flight(o, new V(0, 24, 0), { alt: 500, speed: 3, az: 0 });
    for (let i = 0; i < 600; i++) {
      s.step({
        pitch: Math.sin(i * dt * 8),
        lift: Math.sin(i * dt * 4),
        roll: 0.4 * Math.cos(i * dt * 9),
        yaw: 0.63,
      });
      assert(Number.isFinite(s.w.length() + s.v.length() + s.volts + s.amps));
      assert(Math.abs(s.q.length() - 1) < 1e-8);
    }
  }
});

test("Live vibration FFT matches a direct Hann transform at every bin, including DC and Nyquist", () => {
  for (const length of [4, 31, 64, 480, 512, 750]) {
    const rows = Array.from({length},(_,i)=>({
      vibration: 3.2 + Math.sin(i*.52) + .1*Math.cos(i*.03) + (i%2 ? .4 : -.4),
    }));
    const end = Math.min(627,length);
    const samples = rows.slice(Math.max(0,end-512),end);
    const n = samples.length;
    const avg = samples.reduce((a,s)=>a+s.vibration,0)/n;
    const weights = samples.map((_,i)=>.5-.5*Math.cos(2*Math.PI*i/(n-1)));
    const normalization = weights.reduce((a,w)=>a+w,0);
    const bins = spectrum(rows,end);
    assert.equal(bins.length,1+Math.floor(n/2));
    bins.forEach((bin,k)=>{
      let real=0,imag=0;
      samples.forEach(({vibration},i)=>{
        const value=(vibration-avg)*weights[i],angle=2*Math.PI*i*k/n;
        real+=Math.cos(angle)*value;
        imag-=Math.sin(angle)*value;
      });
      const expected=Math.hypot(real,imag)/normalization*(k===0||k===n/2?1:2);
      assert(Math.abs(bin.amplitude-expected)<1e-11);
      assert.equal(bin.t,k/(n*dt));
    });
  }
});
