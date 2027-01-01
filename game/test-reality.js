import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { createCanvas } from "@napi-rs/canvas";
import { Flight, factory } from "./physics.js";
import { account, checkout, equip, settle } from "./garage/store.js";
import { fatigue } from "./service-life.js";
import { evaluate, ReceiverLink } from "./rf.js";
import { optics } from "./lens-weather.js";
import { localFlow } from "./local-flow.js";
import { curves, evaluate as prop } from "./propellers.js";
const user = checkout(account(), { frame: "frame-1", gps: "gps-2" });
const sim = (u = user) =>
  new Flight(equip(factory(), u), new Vector3(0, 20, 0));
test("Battery history follows each pack, survives saves and changes capacity and sag", () => {
  const a = sim();
  a.powertrain.idle(a, 1);
  const saved = settle(user, { sim: a, time: 1, score: 0 });
  assert(saved.cycles[user.parts.pack] > 0);
  saved.cycles[user.parts.pack] = 180;
  const b = sim(account(JSON.parse(JSON.stringify(saved))));
  assert(b.powertrain.battery.capacity < a.powertrain.battery.capacity);
  assert(b.powertrain.resistance > a.powertrain.resistance);
  assert.equal(
    sim(checkout(saved, { ...saved.parts, pack: "pack-0-0" })).powertrain
      .battery.cycles,
    0,
  );
  b.powertrain.pack = -10;
  b.powertrain.idle(b, 0.05);
  assert(b.powertrain.battery.capacity < 0.8);
  const cells = b.powertrain.battery.cells;
  assert(Math.abs(cells.reduce((a, x) => a + x, 0) - b.volts) < 1e-8);
  assert(cells[0] < cells.at(-1));
});
test("Motor fault and worsening chip affect the loaded corner and ledger only", () => {
  const a = sim(),
    d = a.powertrain;
  d.esc = 90;
  a.rps.fill(0.3 * a.maxSpin);
  a.outputs.fill(1);
  a.propWear[0] = 0.3;
  a.motorDamage[0] = 0.25;
  fatigue(a, d, 0.03);
  assert.equal(a.ledger.prop[0], 0);
  assert.equal(a.ledger.motor[0], 0);
  a.ledger.prop[0] = 0.3;
  a.ledger.motor[0] = 0.25;
  fatigue(a, d, 0.03);
  assert(d.desync[0] > 0 && d.desync[1] === 0);
  assert(a.propWear[0] > 0.3 && a.ledger.prop[0] > 0);
  assert.equal(a.propWear[1], 0);
  a.o.damageOn = false;
  const saved = a.propWear[0];
  fatigue(a, d, 0.03);
  assert.equal(a.propWear[0], saved);
});
test("Thermal IMU and pressure errors stay separate from actual altitude", () => {
  const a = sim(),
    d = a.powertrain;
  a.o.noise = 1;
  a.air.x = 25;
  d.esc = 72;
  d.idle(a, 0.05);
  assert(d.gyroBias > 0 && d.baroError < 0);
  assert.equal(a.p.y, 20);
});
test("Local wake is downstream of traffic, sea breeze falls with height", () => {
  const a = sim();
  a.coast = true;
  a.traffic = [
    {
      x: 0,
      z: 0,
      rx: 1,
      rz: 1,
      y: 20,
      position: new Vector3(2, 19, 0),
      velocity: new Vector3(15, 0, 0),
      pose() {},
    },
  ];
  localFlow(a, 5, 1, 0, 2);
  assert(a.trafficWake > 0);
  const breeze = a.seaBreeze;
  a.p.x = 5;
  localFlow(a, 20, 1, 0, 100);
  assert.equal(a.trafficWake, 0);
  assert(a.seaBreeze < breeze);
});
test("Radio sampling, diversity and power are independent of the video decoder", () => {
  const r = new ReceiverLink();
  r.read({ roll: 0.3 }, 0, 1, 50);
  assert.equal(r.read({ roll: 0.6 }, 0.01, 1, 50).roll, 0.3);
  assert.equal(r.read({ roll: 0.6 }, 0.02, 1, 50).roll, 0.6);
  const s = sim(
    checkout(user, { ...user.parts, rx: "rx-1", radio: "radio-1-0" }),
  );
  s.up.set(0, 1, 0);
  s.o.rcPower = 1;
  const p = {
    distance: 80,
    dy: 1,
    foliage: 0,
    walls: 0,
    solid: 0,
    ridge: 0,
    buried: 0,
  };
  const m = evaluate(p, s);
  assert(m.backoff > 0 && m.antenna === 2);
  assert.equal(evaluate({ ...p, distance: 30000 }, s).telemetry, 0);
});
test("Wet night lens adds optical noise and drops, chase stays clear", () => {
  const canvas = createCanvas(384, 216),
    lens = optics(canvas),
    s = sim();
  lens(s, 0, false, false, false);
  assert(canvas.hidden);
  s.director = { sun: -0.5, rain: 1 };
  lens(s, 100, false, true, false);
  assert(!canvas.hidden);
  assert(
    canvas.getContext("2d").getImageData(0, 0, 384, 216).data.some(Boolean),
  );
  lens(s, 102, true, true, false);
  assert(canvas.hidden);
});
test("Advance transitions continuous, bounded even at near-zero RPM", () => {
  for (const curve of curves)
    for (const fit of [curve.ct, curve.cp]) {
      assert(Math.abs(prop(fit, 0.45) - prop(fit, 0.45000001)) < 1e-7);
      // Far past zero thrust the prop is a brake, bounded by its disc drag.
      const brake = prop(curve.ct, 3);
      assert(brake < 0 && brake >= -(Math.PI / 8) * 0.45 * 9 - 1e-9);
    }
});
import { Pacer } from "./pacing.js";
import { retained } from "./service-life.js";
test("Sustained heavy rendering pressure reacts in six intervals and ignores single hitches", () => {
  const p = new Pacer();
  p.due(0);
  p.due(100);
  p.due(116);
  assert.equal(p.scale, 1);
  for (let i = 1; i <= 6; i++) p.due(116 + i * 42);
  assert.equal(p.scale, 0.7);
});
test("Cell ageing is monotone and bounded beyond observed B0005 cycles", () => {
  assert.equal(retained(0, true), 1);
  assert(retained(130, true) < 0.8);
  assert.equal(retained(1500, true), 0.7);
  assert.equal(retained(300, false), 0.79);
});
import { bench } from "./pack-bench.js";
test("Storage and full experiments reach their endpoints, taper and heat under load", () => {
  const pack = sim().hw.p.pack;
  const full = bench(pack, 0, 0.5, 1, 20),
    store = bench(pack, 100, 1, 0.5, 22);
  assert.equal(store.rows.at(-1)[1], 0.5);
  assert.equal(full.rows.at(-1)[1], 1);
  assert(full.rows.at(-1)[0] > 30);
  assert(full.rows.at(-1)[2] > 20);
  assert(store.total < full.total);
  assert.equal(bench(pack, 0, 1, 1, 22).rows.length, 1);
});
import {requestFault} from "./damage.js";
test("Practice drills have distinct effects and clear without saving simulated failures",()=>{
 const a=sim(),d=a.powertrain;
 const initial=JSON.stringify(a.ledger);
 for(const key of ["shaft","debris","loose","overload","drift","sync"]){
   requestFault(a,key,2);
   if(key==="sync")assert(d.desync[2]>0);
   else if(["debris","shaft"].includes(key))assert.equal(a.practice[key][2],1);
   else assert.equal(a.practice[key],1);
   for(let i=0;i<30;i++)a.step({roll:.1});
   assert(Number.isFinite(a.v.length()));
   requestFault(a,"repair",0);
   assert(!a.practice.drift&&!a.practice.overload&&!a.practice.loose);
   assert(!a.practice.shaft.some(Boolean)&&!a.practice.debris.some(Boolean)&&!d.desync.some(Boolean));
 }
 assert.equal(JSON.stringify(a.ledger),initial);
});
