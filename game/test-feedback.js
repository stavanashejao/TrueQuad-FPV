import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import * as T from "three";
import { Controller, controllerPanel, defaults } from "./controller.js";
import {
  Rumble,
  defaultStrength,
  flightCue,
  rumbleType,
  testCue,
} from "./rumble.js";
import { displayPose, displayCraft } from "./menu-quad.js";
import { Flight, factory, frames } from "./physics.js";
import { contact } from "./contact.js";
import { requestFault } from "./damage.js";

const pad = (index = 1) => ({
  index,
  id: "Gamepad " + index,
  mapping: "standard",
  connected: true,
  axes: [0, 0, 0, 0],
  buttons: Array(16).fill(0),
});

test("Contact speed, damage and fault severity shape bounded cues and repairs stay quiet", () => {
  const s = new Flight(factory(), new T.Vector3(0, 2, 0), { speed: 0, az: 0 });
  s.v.x = -7;
  const hit = contact(s, new T.Vector3(1, 0, 0), 0.01);
  const soft = flightCue(0.1),
    bump = flightCue(hit),
    hard = flightCue(hit, s.incidents[0]),
    crash = flightCue(24);
  assert.equal(s.incidents[0].kind, "impact");
  assert.equal(s.incidents[0].speed, 7);
  assert(soft.strong < bump.strong && bump.strong < crash.strong);
  assert(bump.weak < hard.weak && bump.duration < hard.duration);
  assert(crash.duration <= 300 && crash.strong === 1);
  assert(flightCue(0, null, true).duration > 0);
  assert.equal(flightCue(0), null);
  requestFault(s, "chip", 1);
  const chip = flightCue(0, s.incidents[0]);
  requestFault(s, "stop", 2);
  const motor = flightCue(0, s.incidents[0]);
  assert(chip.weak > chip.strong && chip.duration < motor.duration);
  for (const key of ["repair", "cancel"]) {
    requestFault(s, key);
    assert.equal(flightCue(0, s.incidents[0]), null);
  }
});
test("Dual rumble scales both motors, coalesces solver ticks and lets a crash interrupt", async () => {
  const r = new Rumble(),
    p = pad(),
    calls = [];
  p.vibrationActuator = {
    effects: ["dual-rumble"],
    playEffect: (...args) => {
      calls.push(args);
      return Promise.resolve("complete");
    },
    reset: () => calls.push("stop"),
  };
  const tap = flightCue(1);
  assert(await r.play(p, 50, tap, 0));
  assert.deepEqual(calls[0], [
    "dual-rumble",
    {
      startDelay: 0,
      duration: tap.duration,
      strongMagnitude: tap.strong / 2,
      weakMagnitude: tap.weak / 2,
    },
  ]);
  for (let tick = 1; tick < 36; tick++)
    assert(!(await r.play(p, 50, tap, (tick * 1000) / 480)));
  assert(await r.play(p, 50, flightCue(18), 78));
  assert(!(await r.play(p, 50, tap, 175)));
  assert(await r.play(p, 50, tap, 400));
  r.stop();
  assert.equal(calls.length, 4);
  assert.equal(calls.at(-1), "stop");
  assert(!(await r.play(p, 0, tap, 800)));
  assert.equal(calls.length, 4);
});
test("Native commands target the selected pad only and stop on device change or disconnect", async () => {
  const c = new Controller(),
    p = pad(),
    q = pad(3),
    commands = [];
  globalThis.ApexInput = {
    rumble(...args) {
      commands.push(args);
      return true;
    },
    stopRumble(i) {
      commands.push(["stop", i]);
    },
  };
  try {
    p.rumbleMotors = 2;
    q.rumbleMotors = 1;
    c.poll([p, q]);
    assert.equal(rumbleType(p), "Dual motor");
    c.profile.rumble = 100;
    assert(await c.vibrate(testCue));
    c.choose(q);
    c.poll([p, q]);
    c.profile.rumble = 100;
    assert(await c.vibrate(testCue));
    assert(c.poll([p]).lost);
    assert(!(await c.vibrate(testCue)));
    assert.deepEqual(commands, [
      [1, 204, 153, 220],
      ["stop", 1],
      [3, 204, 153, 220],
      ["stop", 3],
    ]);
    q.rumbleMotors = 0;
    assert(!rumbleType(q));
    assert(!(await new Rumble().play(q, 100, testCue)));
    assert.equal(commands.length, 4);
  } finally {
    delete globalThis.ApexInput;
  }
});
test("Pulse-only actuators, rejected effects and missing vibration support do not interrupt inputs", async () => {
  const r = new Rumble(),
    p = pad(),
    commands = [];
  p.hapticActuators = [
    {
      pulse: (...args) => {
        commands.push(args);
        return true;
      },
    },
  ];
  assert(await r.play(p, 50, testCue));
  r.stop();
  assert.deepEqual(commands, [
    [0.4, 220],
    [0, 0],
  ]);
  delete p.hapticActuators;
  for (const a of [
    undefined,
    {
      playEffect() {
        throw Error("denied");
      },
    },
    { playEffect: () => Promise.reject(Error("busy")) },
    { playEffect: () => "preempted" },
    { effects: ["trigger-rumble"], playEffect: () => true },
  ]) {
    p.vibrationActuator = a;
    assert(!(await r.play(p, 75, testCue)));
  }
  const c = new Controller();
  c.poll([p]);
  p.axes[2] = 1;
  assert.equal(c.poll([p]).data.roll, 1);
});

test("Existing profiles gain a strength slider, preserve Off and report unsupported connections", async () => {
  const p = pad(),
    c = new Controller(),
    dom = new JSDOM("<main></main>", {
      url: "https://example.test",
      pretendToBeVisual: true,
    });
  const { document, localStorage } = dom.window;
  let tick,
    pulses = 0;
  const globals = {
    document,
    localStorage,
    apexControllers: { 1: p },
    requestAnimationFrame: (f) => {
      tick = f;
      return 1;
    },
    cancelAnimationFrame: () => {},
  };
  Object.assign(globalThis, globals);
  try {
    c.poll([p]);
    c.profile = defaults(p);
    delete c.profile.rumble;
    c.profile.dead = 0.18;
    c.commit();
    c.poll([]);
    const el = (id) => document.getElementById(id);
    const stop = controllerPanel(document.querySelector("main"), c);
    assert.equal(c.profile.rumble, defaultStrength);
    assert.equal(c.profile.dead, 0.18);
    assert(el("testRumble").disabled && el("padRumble").disabled);
    p.vibrationActuator = {
      playEffect() {
        pulses++;
        return "complete";
      },
    };
    tick(performance.now());
    el("testRumble").click();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(pulses, 1);
    assert.match(el("rumbleStatus").textContent, /Test sent/);
    el("padRumble").value = 0;
    el("padRumble").dispatchEvent(new dom.window.Event("input"));
    el("resetPad").click();
    assert(el("testRumble").disabled);
    assert.equal(el("rumbleValue").textContent, "Off");
    const fresh = new Controller();
    fresh.poll([p]);
    assert(!(await fresh.vibrate(testCue)));
    assert.equal(pulses, 1);
    stop();
  } finally {
    for (const k in globals) delete globalThis[k];
    dom.window.close();
  }
});

test("Menu uses blade meshes on all frames, counter-rotates diagonal pairs and allows a still pose", () => {
  for (const frame of frames)
    for (const blades of [2, 3, 4]) {
      const quad = displayCraft(frame, { ...factory(), blades });
      const r = quad.userData.rotors;
      assert.equal(r.length, 4);
      assert(r.every((rotor) => rotor.children.length === blades));
      displayPose(quad, 0, 0, 0, true);
      const start = r.map((x) => x.rotation.y);
      displayPose(quad, 0.1, 0, 0.2, true);
      assert.deepEqual(
        r.map((x, i) => Math.sign(x.rotation.y - start[i])),
        [-1, 1, 1, -1],
      );
      assert(r[0].children[0].children[0].visible);
      displayPose(quad, 0, 0, 0, false);
      const angle = quad.rotation.clone(),
        position = quad.position.clone();
      displayPose(quad, 5, 0, 0, false);
      assert(quad.rotation.equals(angle) && quad.position.equals(position));
      assert(!r[0].children[0].children[0].visible);
      displayPose(quad, 5, 1, 0, false);
      assert(!quad.rotation.equals(angle));
    }
});

test("Small bumps and foliage pulse, stronger wash and damage produce stronger cues", async () => {
  const { BumpFeedback, AirFeedback } = await import("./rumble.js");
  const b = new BumpFeedback();
  const s = { t: 0, acceleration: new T.Vector3(), v: new T.Vector3(1, 0, 0) };
  assert.equal(b.sample(s), null);
  s.t = 0.04;
  s.acceleration.x = 0.65;
  assert(b.sample(s).texture);
  s.t = 0.06;
  assert.equal(b.sample(s), null);
  s.t = 0.25;
  assert(b.sample(s, 0.1).texture);
  const wake = (wash) =>
    new AirFeedback().sample({
      ...s,
      powered: true,
      o: { wakeOn: true },
      mass: 1,
      thrustVector: new T.Vector3(0, 10, 0),
      fx: { wash },
    });
  assert(wake(0.05).weak < wake(0.5).weak);
  assert(wake(0.5).duration < wake(1).duration);
  assert.equal(wake(1).strong, 1);
  const wear = (loss) => flightCue(4, { kind: "impact", speed: 4, loss });
  assert(wear(0.1).strong < wear(0.8).strong);
});

test("Flight haptics follow the fixed-step wind and frame signals independently of wake and refresh", async () => {
  const { rig } = await import("./checks/flight-study.js");
  const { MotionFeedback } = await import("./rumble.js");
  function fly(options, hz = 60, frame = 1) {
    const s = rig({ frame: "frame-" + frame }, { wakeOn:false, ...options }, "bf", options.eddy ? 5 : 0);
    const motion = new MotionFeedback(1/480), cues = [];
    for (let i = 0; i < hz; i++) {
      for (let j = 0; j < 480/hz; j++) {
        s.step({});
        const cue = motion.sample(s);
        if (cue && s.t > 0.18) cues.push([s.tick, cue]);
      }
    }
    return cues;
  }
  for (let i = 0; i < 7; i++)
    assert.deepEqual(fly({},60,i), [], "calm hover after spin-up, frame "+i);
  const air = {eddy: 85, vibrationOn:false};
  const gusts = fly(air);
  assert(gusts.length >= 3 && gusts.length <= 9);
  assert(gusts.every(([,c])=>c.texture && c.strong > c.weak && c.strong <= 1));
  assert.deepEqual(gusts,fly(air,120));
  assert.deepEqual(fly({...air,windOn:false}),[]);
  const buzz = fly({imbalance:80,windOn:false});
  assert(buzz.length > 1 && buzz.every(([,c]) => c.weak > c.strong));
  assert.deepEqual(buzz,fly({imbalance:80,windOn:false},30));
  assert.deepEqual(fly({imbalance:80,vibrationOn:false}),[]);
  const severe = fly({loose:90});
  assert(severe.length > buzz.length && severe[0][1].weak > buzz[0][1].weak);
});

test("Steady wind, changing the weather on pause and a stopped quad do not generate haptic spikes", async () => {
  const { MotionFeedback } = await import("./rumble.js");
  const s = new Flight(factory(), new T.Vector3(0, 10, 0), { speed: 4, az: 0 });
  const motion = new MotionFeedback(1 / 480);
  const window = (x, buzz = 0) => {
    s.wind.set(x,0,0);
    let last;
    for (let i=0;i<24;i++) {
      s.t+=1/480;
      s.vibration = (i%2 ? -1:1)*buzz;
      last = motion.sample(s);
    }
    return last;
  };
  assert.equal(window(15),null);
  assert.equal(window(15),null);
  motion.reset();
  assert.equal(window(-25),null);
  assert(window(-22).strong > .9);
  s.powered = false;
  assert.equal(window(15,.1),null);
  s.powered = true;
  assert(window(15,.1).weak > .9);
  s.crashStopped = true;
  assert.equal(window(4,.1),null);
});

test("A sharp vibration cannot interrupt even a light collision and low native strengths remain playable", async () => {
  const r = new Rumble(), p = {...pad(), rumbleMotors:2}, out=[];
  globalThis.ApexInput = {
    rumble(...args) {out.push(args);return true},
    stopRumble(){}
  };
  try {
    const texture={texture:true, strong:1, weak:0.01, duration:55};
    assert(await r.play(p,80,flightCue(.1),1));
    assert.equal(await r.play(p,100,texture,22),false);
    assert(await r.play(p,5,texture,200));
    assert.deepEqual(out[1],[p.index,13,1,55]);
    assert.equal(out.length,2);
    r.stop();
  } finally {
    delete globalThis.ApexInput;
  }
});

test("Pause vibration settings follow hot plugs, keep live input, and mute flight texture separately", async () => {
  const {feedbackMarkup,bindFeedback} = await import("./controller.js");
  const dom=new JSDOM("<main>"+feedbackMarkup()+"</main>",{url:"https://example.test"});
  globalThis.localStorage = dom.window.localStorage;
  const calls=[];
  const p={...pad(),vibrationActuator:{playEffect:(_,cue)=>{calls.push(cue);return "complete"}}};
  const doc=dom.window.document,el=(id)=>doc.getElementById(id);
  const set=(id,value)=>{
    el(id).value=String(value);
    el(id).dispatchEvent(new dom.window.Event("input"));
  };
  try {
    const c=new Controller();
    const refresh=bindFeedback(doc,c);
    assert(el("padRumble").disabled);
    c.poll([p]);
    refresh();
    assert(!el("testRumble").disabled);
    p.axes[2]=1;
    set("padRumble",65);
    set("motionIntensity",40);
    assert.equal(c.poll([p]).data.roll,1);
    assert(await c.vibrate({strong:.5,weak:1,duration:30,texture:true}));
    assert.equal(calls[0].weakMagnitude,.26);
    const saved=new Controller();
    saved.poll([p]);
    assert.equal(saved.motionStrength,40);
    assert.equal(saved.profile.rumble,65);
    set("motionIntensity",0);
    assert(!await c.vibrate({strong:1,weak:1,duration:30,texture:true}));
    assert(await c.vibrate(flightCue(8)));
    assert.equal(calls.length,2);
    c.poll([]);
    refresh();
    assert(el("testRumble").disabled);
    assert.match(el("rumbleStatus").textContent,/Pair a pad/);
  } finally {
    delete globalThis.localStorage;
    dom.window.close();
  }
});
