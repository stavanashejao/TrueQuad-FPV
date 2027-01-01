import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { Flight, dt, frames, factory } from "./physics.js";
import { contact } from "./contact.js";
import { requestFault, faults } from "./damage.js";
import { scenario, clock, directorOptions, fronts } from "./director.js";
import { sample } from "./telemetry.js";
import { flightSound } from "./acoustics.js";
import { craft, rotorPose } from "./craft.js";
import { precipitation, skyLighting } from "./weather-view.js";
const { Vector3: V } = T;
const config = {
  mode: "fixed",
  start: "shower",
  seed: 411,
  interval: 10,
  hour: 15,
  strength: 100,
};
const create = (o = {}, sky = config, biome = 0) => {
  const s = new Flight({ ...factory(), frame: 1, ...o }, new V(0, 24, 0), {
    speed: 3,
    az: 0,
    alt: 90,
  });
  s.director = scenario(sky, biome, false);
  return s;
};
function advance(s, n = 1) {
  for (let i = 0; i < n; i++) s.step({}, 0);
  return s;
}
const strike = (s, x, y, z, speed) => {
  const n = new V(x, y, z).normalize();
  s.v.copy(n).multiplyScalar(-speed);
  s.w.set(0, 0, 0);
  contact(s, n, 0.01);
  return s;
};
test("Director options reject invalid values, indoor and off modes have no director", () => {
  assert.equal(scenario(config, 1, true), null);
  assert.equal(scenario({ mode: "off" }, 2, false), null);
  assert.equal(directorOptions({ mode: "garbage" }).mode, "off");
  assert.equal(directorOptions({ start: "__proto__" }).start, "breeze");
  assert.equal(directorOptions({ seed: NaN }).seed, 357);
  assert.equal(directorOptions({ interval: 0 }).interval, 10);
  assert.equal(directorOptions({ scale: 5 }).scale, 60);
  assert.equal(directorOptions({ strength: 900 }).strength, 100);
});
test("Time of day wraps midnight and remains attached to the simulation clock", () => {
  const s = create({}, { ...config, hour: 23, scale: 300 });
  s.t = 12;
  s.step();
  assert.equal(clock(s.director.hour), "00:00");
  const f = create({}, { ...config, hour: 6, scale: 0 });
  f.t = 1000;
  f.step();
  assert.equal(clock(f.director.hour), "06:00");
});
test("Seeded fronts replay at 30 and 120 Hz and are independent of pilot stress", () => {
  function trace(rate, seed, wear = false) {
    const s = create({}, { ...config, mode: "sequence", seed });
    const d = s.director;
    if (wear) s.motorDamage.fill(1);
    for (let frame = 0; frame < rate * 65; frame++)
      for (let step = 0; step < 480 / rate; step++) {
        d.observe(s, 0, dt);
        s.t += dt;
      }
    return [d.history, d.values, d.hour];
  }
  const a = trace(30, 32);
  assert.deepEqual(a, trace(120, 32, true));
  assert.notDeepEqual(a, trace(30, 41));
  assert.equal(a[0].length, 7);
  const a1 = advance(create(), 500),
    a2 = advance(create(), 500);
  assert.deepEqual(sample(a1), sample(a2));
});
test("Adaptive director responds to workload, damage and low altitude with a continuous six-second transition", () => {
  for (const why of ["battery", "damage", "low", "clipping"]) {
    const s = create({}, { ...config, mode: "adaptive", start: "squall" });
    const d = s.director;
    if (why === "battery") s.energy = 0.1;
    if (why === "damage") requestFault(s, "bent", 2);
    if (why === "low") s.p.y = 0.9;
    if (why === "clipping") s.clipped = true;
    const original = d.speed;
    for (let n = 0; n < 2 * 480; n++) {
      d.observe(s, 0, dt);
      s.t += dt;
      if (d.key === "breeze") break;
    }
    assert.equal(d.key, "breeze", why);
    assert(Math.abs(original - d.speed) < 0.00001);
    for (let n = 0; n < 6 * 480; n++) {
      d.observe(s, 0, dt);
      s.t += dt;
    }
    assert(d.speed < 0.6 && d.rain === 0);
  }
  const fixed = create({ charge: 10 });
  advance(fixed, 3);
  assert.equal(fixed.director.key, "shower");
});
test("Front selection drives actual density, gust direction, immersion, thermal lift and wind opt-out", () => {
  const seen = new Set();
  for (const start of Object.keys(fronts)) {
    const s = advance(create({}, { ...config, start }), 160);
    const r = sample(s);
    seen.add(JSON.stringify(r.pos));
    assert(Number.isFinite(r.ambient + r.density + r.pressure));
    if (start === "thermal") assert(r.windY > 2);
    if (start === "cross") assert(r.windZ > 1);
    if (start === "shower") {
      assert(r.humidity > 50 && r.rain > 50);
      assert(
        flightSound(s, { active: true, venue: 0, floor: 0, id: 0 }).rain > 0,
      );
    }
  }
  assert.equal(seen.size, Object.keys(fronts).length);
  const calm = advance(
    create({ windOn: false }, { ...config, start: "squall" }),
    25,
  );
  assert.equal(calm.wind.length(), 0);
  assert.notEqual(calm.rho, advance(create({ windOn: false }, null), 25).rho);
});
test("Impact maps contact direction into body axes, including tied edges and rotated quads", () => {
  const a = strike(create({ guardOn: false }), 1, 0, 1, 12);
  assert.deepEqual(a.damage.map(Boolean), [true, false, false, false]);
  assert(a.motorDamage[0] > 0 && a.frameDamage > 0);
  const b = strike(create({ guardOn: false }), -1, 0, 0, 9);
  assert.deepEqual(b.damage.map(Boolean), [false, true, true, false]);
  const c = create({ guardOn: false });
  c.q.setFromAxisAngle(new V(0, 1, 0), Math.PI);
  strike(c, 1, 0, 1, 9);
  assert.deepEqual(c.damage.map(Boolean), [false, false, true, false]);
  assert.equal(strike(create(), 0, 1, 0, 2).incidents.length, 0);
  assert.equal(
    strike(create({ damageOn: false }), 1, 0, 0, 13).incidents.length,
    0,
  );
});
test("Guarded rotors absorb repeated strikes and initial faults survive repairs", () => {
  const g = strike(create(), 1, 0, 1, 10);
  const exposed = strike(create({ guardOn: false }), 1, 0, 1, 10);
  assert(g.damage[0] < exposed.damage[0] && g.guardDamage[0] > 0);
  const p = g.damage[0];
  assert.equal(p, 0);
  strike(g, 1, 0, 1, 10);
  assert(g.damage[0] > p);
  g.retune({ fault: 12 });
  assert(g.damage[0] > g.propWear[0]);
  g.retune({ weight: 108 });
  assert(g.motorDamage[0] > 0);
  requestFault(g, "repair");
  assert(Math.abs(g.damage[0] - 0.12) < 1e-12);
  assert(
    !g.guardDamage.some(Boolean) &&
      !g.motorDamage.some(Boolean) &&
      !g.frameDamage,
  );
});
test("Scheduled faults advance only on solver ticks, support cancellation and survive retuning", () => {
  const s = create({}, null);
  requestFault(s, "stop", 1, 3);
  s.retune({ lag: 105 });
  advance(s, 1440);
  assert(!s.motorDamage.some(Boolean));
  advance(s);
  assert.equal(s.motorDamage[1], 1);
  assert.equal(s.pending, null);
  requestFault(s, "chip", 0, 10);
  requestFault(s, "cancel");
  assert.equal(s.pending, null);
  assert.throws(() => requestFault(s, "chip", 4), RangeError);
  assert.throws(() => requestFault(s, "oops", 1), RangeError);
  assert.throws(() => requestFault(s, "bent", 1, -1), RangeError);
});
test("A shed prop loses lift and aerodynamic torque while a failed drive spins down", () => {
  const normal = create({}, null),
    shed = create({}, null),
    stop = create({}, null);
  requestFault(shed, "shed", 3);
  requestFault(stop, "stop", 3);
  for (const s of [normal, shed, stop]) advance(s);
  assert.equal(shed.thrust[3], 0);
  assert(shed.rps[3] > 0);
  assert(shed.power < normal.power && shed.v.y < normal.v.y);
  assert(shed.w.distanceTo(normal.w) > 0.001);
  assert(stop.thrust[3] > 0 && stop.rps[3] < normal.rps[3]);
  advance(stop, 180);
  assert(stop.rps[3] < 1);
  assert.equal(sample(shed).prop4, 100);
  assert.equal(sample(stop).wear4, 100);
  const drone = craft({ ...frames[1], blades: 3 });
  rotorPose(drone, shed);
  assert.deepEqual(
    drone.userData.rotors.map((o) => o.visible),
    [true, true, false, true],
  );
  requestFault(shed, "repair");
  rotorPose(drone, shed);
  assert(drone.userData.rotors.every((o) => o.visible));
});
test("All seven frames remain finite under each induced fault with severe weather", () => {
  for (const frame of frames.keys())
    for (const key of Object.keys(faults)) {
      const s = create({ frame }, { ...config, start: "squall" });
      requestFault(s, key, frame % 4);
      advance(s, 320);
      for (const x of Object.values(sample(s)))
        if (typeof x === "number") assert(Number.isFinite(x), key);
      assert(s.outputs.every((o) => o >= 0 && o <= 1));
    }
});
test("Rain and night lighting restore the original scene without advancing the simulation", () => {
  const s = create({}, { ...config, hour: 0 });
  const scene = new T.Scene(),
    sun = new T.DirectionalLight(0xffffff, 2),
    fill = new T.HemisphereLight();
  scene.background = new T.Color(0xedecea);
  scene.fog = new T.Fog(scene.background, 40, 230);
  const before = scene.background.clone();
  const light = skyLighting(scene, sun, fill);
  const rain = precipitation(scene, 0, false);
  const reduced = precipitation(scene, 0, true);
  light(s.director);
  const middle = fill.intensity;
  light(s.director, 0);
  assert(fill.intensity < middle);
  light(s.director, 2);
  assert(fill.intensity > middle);
  reduced(s.director, s.wind);
  assert.equal(scene.children.length, 0);
  rain(s.director, s.wind);
  assert(
    sun.intensity === 0 && scene.fog.far < 230 && scene.children[0].visible,
  );
  assert.equal(scene.children[0].geometry.drawRange.count, 880);
  rain(s.director, s.wind, 2);
  assert.equal(scene.children[0].geometry.drawRange.count, 3600);
  rain(null, s.wind);
  light(null);
  assert(!scene.children[0].visible && scene.background.equals(before));
  assert.equal(scene.fog.far, 230);
  assert.equal(sun.intensity, 2);
  assert.equal(s.t, 0);
});
test("Lab compares matched twins before the timed fault and diagnoses the measured loss", async () => {
  const { record, summary } = await import("./telemetry.js");
  const { explain } = await import("./tutor.js");
  for (const id of [15, 16, 17]) {
    const a = record(factory(), id, false),
      b = record(factory(), id, true);
    const metrics = summary(b);
    if (id !== 17) {
      assert.deepEqual(a.slice(0, 288), b.slice(0, 288));
      assert.notEqual(a[288].lift1, b[288].lift1);
      assert.equal(a[288].prop1 + a[288].wear1, 0);
    } else {
      assert(b[0].rain > 0 && a[0].rain === 0);
      assert.notEqual(a.at(-1).drift, b.at(-1).drift);
    }
    assert.match(
      explain(metrics),
      id === 15 ? /prop loss/ : id === 16 ? /Motor wear/ : /wind peaked/,
    );
  }
});
