import { collisionGrid } from "./landmarks.js";
import { brushTree } from "./damage.js";
import { contact } from "./contact.js";
import { craft } from "./craft.js";
import { profile, current } from "./tuning/profile.js";

import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, frames, dt, g } from "./physics.js";
import { account, checkout, equip, settle, quote } from "./garage/store.js";
import { temperature } from "./systems.js";
import { heatTrial } from "./heat-lab.js";
import { AirFeedback, flightCue, handset } from "./rumble.js";
import { Controller } from "./controller.js";
import { inducedSpeed } from "./wake.js";
import { sample, channels, record } from "./telemetry.js";
const build = (frame = 1, vtx = "vtx-2") =>
  equip(factory(), checkout(account(), { frame: "frame-" + frame, vtx }));
const model = (o) =>
  new Flight({ ...o, assist: false }, new Vector3(0, 100, 0), {
    speed: 0,
    az: 0,
    alt: 0,
  });
const close = (x, y, eps = 1e-8) =>
  assert(Math.abs(x - y) < eps, x + " vs " + y);
test("Every frame falls at g in the unpowered drag-free limit and accelerometer sees zero specific force", () => {
  for (let i = 0; i < frames.length; i++)
    for (const weight of [75, 130]) {
      const s = model({ ...build(i), weight, bodyOn: false, rotorOn: false });
      s.rps.fill(0);
      s.powered = false;
      for (let j = 0; j < 480; j++) s.step({ throttle: 0 });
      close(s.v.y, -g);
      close(s.p.y, 100 - g / 2);
      close(s.specific.length(), 0);
      close(s.force.y, -s.mass * g);
    }
});
test("Motor demand and terminal voltage stay consistent through a full throttle step on all seven kits", () => {
  for (let i = 0; i < frames.length; i++) {
    const s = model({ ...build(i, "vtx-0"), noise: 0, flex: 0, electrical: 0 });
    let prior = s.volts;
    for (let k = 0; k < 125; k++) {
      const energy = s.energy;
      s.step({ throttle: 1 });
      const b = s.powertrain;
      close(energy - s.energy, (s.amps * dt) / (3.6 * s.f.capacity));
      close(s.volts, b.open - b.resistance * s.amps, 1e-6);
      if (!b.limited)
        close(
          s.amps * s.volts,
          b.electronics + b.rotorPower.reduce((a, b) => a + b),
          1e-6,
        );
      if (k >= 100)
        assert(
          Math.abs(s.volts - prior) < 0.2,
          frames[i].name + " " + Math.abs(s.volts - prior),
        );
      prior = s.volts;
    }
    assert(s.v.y > 0);
  }
});
test("Lumped heat solution agrees with the constant-power analytical limit and cooling semigroup", () => {
  close(temperature(20, 20, 10, 0.2, 30, 150), 20 + 50 * (1 - Math.exp(-1)));
  const a = temperature(100, 20, 0, 0.2, 30, 100);
  assert(a > 20 && a < 100);
  close(
    temperature(a, 20, 0, 0.2, 30, 50),
    temperature(100, 20, 0, 0.2, 30, 150),
  );
});
test("Powered idle drains charge and can throttle video in still air without heating stopped motors or moving the vehicle", () => {
  const s = model(build()),
    b = s.powertrain;
  for (let i = 0; i < 3600; i++) b.idle(s, 0.05);
  assert(s.energy < 1 && b.vtx > 68 && b.videoScale < 1 && b.esc > b.ambient);
  close(b.temp[0], b.ambient);
  close(s.t, 0);
  close(s.p.y, 100);
  const hot = b.vtx;
  for (let i = 0; i < 3600; i++) b.idle(s, 0.05, 10);
  assert(b.vtx < hot && b.videoScale === 1);
  const cold = model({ ...build(), heatOn: false });
  cold.powertrain.idle(cold, 1);
  assert.equal(cold.powertrain.vtx, cold.powertrain.ambient);
});
test("Thermal bench compares load, airflow and power with repeatable component histories", () => {
  const air = heatTrial(build(), "idle", 10, 15);
  const still = heatTrial(build(), "idle", 0, 15);
  assert(still.firstLimit > 0 && air.firstLimit === null);
  assert(air.maxVtx < still.maxVtx && air.maxEsc < still.maxEsc);
  const hot = heatTrial(build(0), "high", 0, 25),
    hover = heatTrial(build(0), "hover", 0, 25);
  assert(
    hot.maxMotor > hover.maxMotor &&
      hot.maxEsc > hover.maxEsc &&
      hot.firstLimit > 0,
  );
  assert.deepEqual(heatTrial(build(), "idle", 10, 15), air);
  assert.throws(() => heatTrial(build(), "strange"));
});
test("Heating reduces ESC and motor authority. Replays capture thermal limits separately from pack saturation", () => {
  const s = model(build()),
    b = s.powertrain;
  const target = 1000;
  const cold = b.motor(s, 0, target, target, 1);
  b.esc = 108;
  b.vtx = 90;
  b.update(s, 0);
  const reduced = b.motor(s, 0, target, target, 1);
  assert(reduced < cold && b.videoScale < 1);
  b.temp[0] = 110;
  assert(b.motor(s, 0, target, target, 1) < reduced);
  const row = sample(s);
  assert(row.thermalLimit && !row.powerLimit);
  for (const name of ["motorsHeat", "thermal"])
    for (const field of channels[name][2]) assert(Number.isFinite(row[field]));
});
test("Propwash pulse timing follows actual disk exposure, respects opt-out and stays quiet in hover", () => {
  function pulses(side, on = true) {
    const s = model({ ...build(), wakeOn: on });
    const vi = inducedSpeed((s.mass * g) / 4, s.d, s.rho);
    const driver = new AirFeedback(),
      seen = [];
    if (side !== null) s.v.set(vi * side, -vi, 0);
    for (let j = 0; j < 150; j++) {
      s.step({});
      const cue = driver.sample(s);
      if (cue) seen.push([s.t, cue.weak]);
    }
    return seen;
  }
  const wash = pulses(0);
  assert(wash.length > 0 && wash.length <= 3);
  assert.deepEqual(wash, pulses(0));
  assert.equal(pulses(null).length, 0);
  assert.equal(pulses(2).length, 0);
  assert.equal(pulses(0, false).length, 0);
});
test("Phone fallback, controller priority, simultaneous mode, mute and cancellation are independent", async () => {
  const calls = [];
  globalThis.ApexInput = {
    phoneAvailable: () => true,
    phonePulse: (...args) => {
      calls.push(["phone", ...args]);
      return true;
    },
    cancelPhone: () => calls.push(["cancel"]),
    rumble: () => {
      calls.push(["pad"]);
      return true;
    },
    stopRumble: () => calls.push(["stop"]),
  };
  try {
    const c = new Controller();
    assert(handset());
    const pad = {
      id: "Example",
      index: 4,
      rumbleMotors: 2,
      connected: true,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: [],
    };
    assert(await c.vibrate(flightCue(5)));
    assert.equal(calls[0][0], "phone");
    c.poll([pad]);
    assert.equal(calls.at(-1)[0], "cancel");
    assert(await c.vibrate(flightCue(4)));
    assert.equal(calls.at(-1)[0], "pad");
    c.both = true;
    await c.vibrate(flightCue(22));
    assert.deepEqual(
      calls.slice(-2).map((x) => x[0]),
      ["pad", "phone"],
    );
    assert(calls.at(-1)[1] > calls[0][1]);
    c.stopFeedback();
    assert.deepEqual(
      calls.slice(-2).map((x) => x[0]),
      ["stop", "cancel"],
    );
    c.phoneStrength = 0;
    c.profile.rumble = 0;
    assert(!(await c.vibrate(flightCue(3))));
    c.poll([{ ...pad, rumbleMotors: 0 }]);
    c.phoneStrength = 65;
    c.both = false;
    assert(await c.vibrate(flightCue(3)));
    c.stopFeedback();
  } finally {
    delete globalThis.ApexInput;
  }
});
test("A small collision immediately interrupts a propwash pulse", async () => {
  const c = new Controller();
  const calls = [];
  const pad = {
    index: 2,
    vibrationActuator: { pulse: (a, d) => calls.push(d) },
  };
  await c.rumble.play(
    pad,
    80,
    { strong: 0.2, weak: 0.5, duration: 60, texture: true },
    100,
  );
  await c.rumble.play(pad, 80, flightCue(1), 110);
  assert.equal(calls.length, 2);
});
test("Rate tests keep even inverted racing cases clear of the ground", () => {
  for (const axis of [0, 1])
    assert(record(build(5), axis, true, 0.75).every((r) => r.height > 1));
});

test("Branch drag and wear occur on a pass, not on every physics tick or overlapping crown", () => {
  const tree = [0, 0, 0, 10];
  const detect = collisionGrid(
    [],
    { items: [tree], stones: [] },
    { ground: () => 0 },
    new Vector3(100, 0, 100),
  );
  function fly(guardOn, damageOn = true, speed = 5) {
    const s = model({ ...build(), guardOn, damageOn });
    s.p.set(1, 4, 0);
    s.v.set(-speed, 0, 0);
    s.rps.fill(120);
    const info = detect(s.p, 0.1);
    assert.equal(info.foliage, tree);
    assert.equal(info.hit, false);
    close(brushTree(s, info, dt), speed);
    assert(s.v.length() < speed);
    assert.deepEqual(s.ledger.prop, s.propWear);
    const wear = s.propWear.slice();
    for (let i = 0; i < 150; i++) {
      s.t += dt;
      assert.equal(
        brushTree(s, { ...info, foliage: i % 2 ? tree : tree.slice() }, dt),
        null,
      );
    }
    assert.deepEqual(s.propWear, wear);
    assert.equal(
      s.motorDamage.reduce((a, b) => a + b),
      0,
    );
    assert.equal(s.frameDamage, 0);
    return s;
  }
  const s = fly(false);
  const wear = Math.max(...s.propWear);
  assert(wear > 0 && wear < 0.04);
  assert.equal(s.propWear.filter(Boolean).length, 1);
  const user = checkout(account(), s.o.parts);
  const worn = settle(user, { sim: s, time: 1, score: 0 });
  const { damage } = quote(worn, worn.parts);
  assert.deepEqual(
    damage.map((x) => x.item.id),
    [worn.parts.prop],
  );
  assert.deepEqual(model(equip(factory(), worn)).propWear, s.propWear);
  const fixed = checkout(worn, worn.parts, [worn.parts.prop]);
  assert.equal(Math.max(...model(equip(factory(), fixed)).propWear), 0);
  const protectedQuad = fly(true);
  close(Math.max(...protectedQuad.propWear), 0);
  assert(Math.max(...protectedQuad.guardDamage) > 0);
  assert.deepEqual(protectedQuad.ledger.guards, protectedQuad.guardDamage);
  close(Math.max(...fly(false, false).propWear), 0);
  close(Math.max(...fly(false, true, 40).propWear), 0.018);
  const outside = detect(new Vector3(4, 4, 0), 0.1);
  assert.equal(outside.foliage, undefined);
  s.t += 0.15;
  brushTree(s, outside, dt);
  s.v.set(-3, 0, 0);
  brushTree(s, detect(s.p, 0.1), dt);
  assert(Math.max(...s.propWear) > wear);
  s.p.x = 0.05;
  const wood = detect(s.p, 0.1);
  assert(wood.hit && wood.trunk);
  assert.equal(brushTree(s, wood, dt), null);
  contact(s, wood.normal, wood.depth);
  assert(s.p.x > 0.1 && s.v.x >= 0);
});

test("LED modes drive glow color and visibility", () => {
  const { lights, glow } = craft({ ...frames[1], led: 0xff00ff }).userData;
  const tint = () => glow.material.uniforms.tint.value.getHex();
  lights(1, 0.5);
  assert.equal(glow.visible, false);
  lights(1, 1);
  assert.equal(glow.visible, true);
  lights(2, 0.6);
  assert.equal(tint(), 0x15ceff);
  lights(3, 0.5);
  const a = tint();
  lights(3, 1);
  assert.notEqual(a, tint());
  lights(0, 2);
  assert.equal(tint(), 0xff00ff);
});
test("Virtual crash disarm requires both a gyro shock and mixer saturation", () => {
  const s = model({
    ...factory(),
    bf: profile({ v: current, crash_recovery: "DISARM" }),
  });
  s.t = 2;
  s.der[0] = 100000;
  s.sensor[0] = 14;
  s.mixRange = 0.2;
  s.tune.crashCheck(s, [0, 0, 0]);
  assert(s.powered);
  s.mixRange = 1.2;
  s.tune.crashCheck(s, [0, 0, 0]);
  assert(s.crashStopped && !s.powered);
});
