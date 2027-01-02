import { modeSettings, responseCurve } from "./flight-controls.js";
import { starter } from "./garage/firmware.js";
import { current } from "./tuning/profile.js";
import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { Vector3 } from "three";
import { Flight, factory } from "./physics.js";
import { StickState, attachSticks, stickThrottle } from "./sticks.js";
import { worlds } from "./world.js";
import { StickMotion } from "./stick-feel.js";
import { refreshFeel } from "./settings.js";
import { Controller, defaults, hobbyRadio } from "./controller.js";
const idle = { lift: 0, pitch: 0, yaw: 0, roll: 0 };
test("Acro right hold retains steering while throttle and yaw center", () => {
  for (const assist of [false]) {
    const sim = new Flight(
      { ...factory(), assist, stickMode: 0, throttleCenter: 0 },
      new Vector3(0, 60, 0),
      worlds[0],
    );
    const s = new StickState(sim.o.stickMode, sim.trim);
    s.touch(false, 0.3, 0.6);
    s.touch(true, -0.3, 0.25);
    s.release(false);
    s.release(true);
    const held = s.read(idle, idle, 0.02);
    assert.deepEqual(held, {
      ...idle,
      roll: -0.3,
      pitch: 0.25,
      throttle: sim.trim,
    });
    for (let i = 0; i < 70; i++) sim.step(held);
    assert(sim.setpoint[0] < 0 && sim.setpoint[2] > 0);
    if (!assist) assert.equal(sim.throttle, sim.trim);
    s.center();
    const cleared = s.read(idle, idle, 0.02);
    for (let i = 0; i < 60; i++) sim.step(cleared);
    assert.equal(cleared.roll, 0);
    if (!assist)
      assert(
        Math.abs(sim.setpoint[0]) < 0.0001 &&
          Math.abs(sim.setpoint[2]) < 0.0001,
      );
  }
});
test("A spring gamepad can position and recenter the retained command independently of display rate", () => {
  const samples = [30, 60, 120].map((fps) => {
    const s = new StickState(0, 0.36);
    for (let i = 0; i < fps / 5; i++)
      s.read(
        { ...idle, roll: 0.55, pitch: 0.4, yaw: 0.4, lift: 0.5 },
        idle,
        1 / fps,
      );
    const held = s.read(idle, idle, 1 / fps);
    assert(held.roll > 0.25 && held.pitch > 0.2);
    assert.equal(held.yaw, 0);
    assert.equal(held.lift, 0);
    s.center();
    assert.equal(s.read({ ...idle, roll: 0.3 }, idle, 0.05).roll, 0);
    s.read(idle, idle, 0.05);
    assert(s.read({ ...idle, roll: -0.8 }, idle, 0.05).roll < 0);
    s.reset();
    assert.equal(s.read(idle, idle, 0.05).roll, 0);
    return held.roll;
  });
  assert(Math.max(...samples) - Math.min(...samples) < 1e-8);
});
test("Acro left hold retains both left axes on release and centers pitch and roll. Radio only retains power", () => {
  for (const mode of [0, 1, 2, 3])
    for (const curve of [0, 1, 2]) {
      const s = new StickState(mode, 0.31, curve);
      s.touch(false, -0.38, 0.6);
      s.touch(true, 0.15, 0.4);
      s.release(false);
      s.release(true);
      const a = s.read(idle, idle, 0.02);
      assert.equal(
        a.throttle,
        stickThrottle(mode === 1 || mode === 3 ? 0.6 : 0, curve, 0.31),
      );
      assert.equal(a.yaw, mode === 3 ? -0.38 : 0);
      assert.equal(a.pitch, mode === 0 ? 0.4 : 0);
      assert.equal(a.roll, mode === 0 ? 0.15 : 0);
      s.center();
      const b = s.read(idle, idle, 0.02);
      assert.deepEqual(b, { ...idle, ...(curve === 2 && mode % 2 ? { lift: -1, throttle: 0 } : { throttle: [0.31, 0, 0.5][curve] }) });
    }
});
test("Level ignores all stored Acro settings and releases to neutral, including gamepad", () => {
  for (const mode of [0, 1, 2, 3])
    for (const curve of [0, 1, 2]) {
      const s = new StickState(mode, 0.31, curve, true);
      s.touch(true, -0.1, 0.4);
      s.touch(false, 0.5, 0.4);
      s.release(false);
      s.release(true);
      s.read({ lift: -1, pitch: 0.2, roll: 0.5, yaw: 0.6 }, idle, 0.05);
      assert.deepEqual(s.read(idle, idle, 0.02), {
        ...idle,
        throttle: undefined,
      });
    }
});
test("Center zero throttle leaves no power command below center and the quad falls after spool down", () => {
  const s = new StickState(0, 0.31, 1);
  for (const point of [-1, -0.7, 0, 0.3, 1]) {
    s.touch(false, 0, point);
    assert.equal(s.read(idle, idle, 0.05).throttle, Math.max(0, point));
  }
  s.release(false);
  const sim = new Flight(
    { ...factory(), assist: false, throttleCenter: 1 },
    new Vector3(0, 66, 0),
    worlds[0],
  );
  for (let i = 0; i < 240; i++) sim.step(s.read(idle, idle, 0.02));
  assert.equal(sim.throttle, 0);
  assert(sim.v.y < -2);
  assert(sim.rps[0] > 0);
});
test("Virtual gamepad left hold retains independently on release and can be cleared", () => {
  const s = new StickState(3, 0.31, 1);
  const input = s.read(
    { lift: 0.83, pitch: 0.2, roll: 0.5, yaw: -0.6 },
    idle,
    0.05,
  );
  const release = s.read(idle, idle, 0.05);
  assert(input.throttle > 0 && input.yaw < 0);
  assert.equal(input.throttle, release.throttle);
  assert.equal(input.yaw, release.yaw);
  assert.equal(release.roll, 0);
  assert.equal(release.pitch, 0);
  s.center();
  assert.deepEqual(s.read(idle, idle, 0.05), { ...idle, throttle: 0 });
});
test("Two simultaneous touches, implicit loss after up, cancellation, reset and HUD match stick commands", () => {
  mountSticks();
  const ui = attachSticks({ o: { stickMode: 0 }, trim: 0.25 });
  const [r, l, button] = [...document.body.children];
  const ev = (pointerId, x = 75, y = 35) => ({
    pointerId,
    clientX: x,
    clientY: y,
  });
  for (const el of [l, r]) {
    el.setPointerCapture = () => {};
    el.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
    });
  }
  const sample = () => ui.read(idle, idle, 0.02);
  l.onpointerdown(ev(1));
  r.onpointerdown(ev(2));
  assert(sample().yaw > 0 && sample().roll > 0);
  l.onpointerup(ev(1));
  r.onpointerup(ev(2));
  r.onlostpointercapture(ev(2));
  const held = sample();
  assert(held.roll > 0 && held.pitch > 0 && !held.lift && !held.yaw);
  assert.equal(button.hidden, false);
  button.click();
  assert.equal(sample().roll, 0);
  r.onpointerdown(ev(3));
  r.onpointercancel(ev(3));
  assert.equal(sample().pitch, 0);
  r.onpointerdown(ev(4));
  ui.clear();
  assert.equal(sample().pitch, 0);
  assert(button.hidden);
  ui.dispose();
  assert.equal(r.onpointerdown, null);
});

test("Pilot response presets soften steering and preserve throttle and endpoints", () => {
  for (const x of [-1, -0.5, 0, 0.5, 1]) {
    assert.equal(responseCurve(x, 2), x);
    if (Math.abs(x) === 1 || !x)
      for (const i of [0, 1]) assert.equal(responseCurve(x, i), x);
    else {
      assert(Math.abs(responseCurve(x, 0)) < Math.abs(responseCurve(x, 1)));
      assert(Math.abs(responseCurve(x, 1)) < Math.abs(x));
    }
  }
  const sim = { o: { ...factory(), assist: false, stickMode: 2, throttleCenter: 0 }, trim: 0.35 };
  mountSticks();
  const ui = attachSticks(sim);
  for (const preset of [0, 1, 2]) {
    sim.o.response = preset;
    const input = ui.read(
      { pitch: 0.5, roll: 0.5, yaw: -0.5, lift: 0.5 },
      idle,
      1 / 60,
    );
    assert.equal(input.roll, responseCurve(0.5, preset));
    assert.equal(input.pitch, input.roll);
    assert.equal(input.yaw, -input.roll);
    assert.equal(input.throttle, stickThrottle(0.5, 0, sim.trim));
    const first = ui.read(idle, { ...idle, yaw: 1 }, 1 / 60);
    assert.equal(first.yaw === 1, preset === 2);
    for (let j = 0; j < 10; j++) ui.read(idle, { ...idle, yaw: 1 }, 1 / 60);
    assert.equal(ui.read(idle, { ...idle, yaw: 1 }, 1 / 60).yaw, 1);
    assert.equal(ui.read(idle, idle, 1 / 60).yaw, 0);
  }
  ui.dispose();
});

test("Acro can retain a touch. Horizon releases it and Level restores assisted throttle", () => {
  const sim = {
    o: { ...factory(), ...modeSettings(0), stickMode: 0, throttleCenter: 1, stickGrab: 0 },
    trim: 0.35,
  };
  mountSticks();
  const ui = attachSticks(sim);
  const stick = document.getElementById("steer");
  stick.setPointerCapture = () => {};
  stick.getBoundingClientRect = () => ({
    width: 100,
    height: 100,
    left: 0,
    top: 0,
  });
  const press = () =>
    stick.onpointerdown({ pointerId: 1, clientX: 70, clientY: 50 });
  const up = () => stick.onpointerup({ pointerId: 1 });
  const read = () => ui.read(idle, idle, 1 / 60);
  const change = (x) => {
    Object.assign(sim.o, modeSettings(x));
    ui.configure();
  };
  press();
  up();
  assert(read().roll > 0);
  change(2);
  assert.equal(read().roll, 0);
  assert.equal(read().throttle, 0);
  press();
  change(1);
  assert(read().roll > 0);
  assert.equal(read().throttle, undefined);
  up();
  change(0);
  assert.equal(read().roll, 0);
  assert.equal(sim.o.stickMode, 0);
  ui.dispose();
});

test("Horizon requests recovery from bank on all four game profiles", () => {
  for (const family of ["bf", "inav", "ap", "loaner"]) {
    const result = [];
    for (const mode of [0, 1, 2]) {
      const s = new Flight(
        {
          ...factory(),
          frame: 1,
          noise: 0,
          wind: 0,
          ...modeSettings(mode),
          bf: family === "bf" ? { v: current } : null,
          altTune: starter(family),
        },
        new Vector3(0, 60, 0),
        worlds[0],
      );
      s.q.setFromAxisAngle(new Vector3(0, 0, 1), 0.32);
      for (let i = 0; i < 30; i++) s.step({});
      result.push(s.setpoint[2]);
      if (mode) assert(s.w.z < 0, family);
    }
    assert(
      // Copter also corrects the last small attitude error in Acro.
      Math.abs(result[0]) < (family === "ap" ? 0.02 : 1e-6) && result[1] < -0.05 && result[2] < -0.05,
      family,
    );
  }
});

function mountSticks() {
  const dom = new JSDOM(
    '<div id="steer"><b></b></div><div id="throttle"><b></b></div><button id="centerSteer"></button>',
  );
  globalThis.document = dom.window.document;
}

test("Turtle mode reverses two motors and pushes the quad over, keeping wear and battery", async () => {
  const { flipUpright } = await import("./flight-controls.js");
  const { contact, reach } = await import("./contact.js");
  const up = new Vector3(0, 1, 0);
  const s = new Flight({ ...factory(), windOn: false }, new Vector3(1, 4, 3), worlds[0]);
  s.armed = false;
  s.up.set(0, -1, 0);
  s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI);
  assert(flipUpright(s, 0), "needs arming");
  s.armed = true;
  assert(flipUpright(s, 0), "needs the ground");
  s.rps.fill(0);
  s.p.y = reach(s, up);
  s.propWear[1] = 0.25;
  s.energy = 0.6;
  s.w.x = 10;
  assert(flipUpright(s, 0), "needs to lie still");
  s.w.x = 0;
  assert.equal(flipUpright(s, 0), null);
  const run = (seconds, input) => {
    let back = 0;
    for (let i = 0; i < seconds * 480; i++) {
      s.step(s.turtle ? input : {}, 0);
      const r = reach(s, up);
      if (s.p.y < r) contact(s, up, r - s.p.y, "soil");
      back = Math.min(back, ...s.thrust);
    }
    return back;
  };
  // No stick, no movement. The pilot does the flip.
  assert(run(0.5, {}) >= 0);
  assert(s.up.y < -0.9 && s.turtle);
  assert(run(2, { roll: 1 }) < 0, "props run backwards");
  assert(s.up.y > 0.97 && !s.turtle && s.landed);
  assert(s.energy < 0.6 && s.energy > 0.59);
  assert(s.propWear[1] >= 0.25);
  assert(s.p.distanceTo(new Vector3(1, s.p.y, 3)) < 1.5);
  // Raise the throttle and it flies again.
  for (let i = 0; i < 960; i++) s.step({ lift: 1 }, 0);
  assert(s.p.y > 2 && !s.landed);
});

const pad = (el, size = 100) => {
  el.setPointerCapture = () => {};
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: size, height: size });
};
function pads(o = {}) {
  mountSticks();
  const sim = { o: { ...factory(), assist: false, ...o }, trim: 0.3 };
  const ui = attachSticks(sim);
  const left = document.getElementById("throttle"), right = document.getElementById("steer");
  pad(left); pad(right);
  return { ui, left, right, sim, read: () => ui.read(idle, idle, 1 / 60) };
}
const at = (clientX, clientY, pointerId = 1) => ({ clientX, clientY, pointerId });
test("The throttle never jumps when a thumb lands on it, and turns back at once past the gate", () => {
  const { left, read } = pads();
  assert.equal(read().throttle, 0, "a radio throttle starts at the bottom");
  left.onpointerdown(at(50, 20));
  assert.equal(read().throttle, 0);
  left.onpointermove(at(50, 2.5));
  assert(Math.abs(read().throttle - 0.25) < 1e-9);
  left.onpointerup(at(50, 2.5));
  assert(Math.abs(read().throttle - 0.25) < 1e-9, "it stays where you leave it");
  left.onpointerdown(at(50, 90));
  assert(Math.abs(read().throttle - 0.25) < 1e-9);
  left.onpointermove(at(50, 200));
  assert.equal(read().throttle, 0);
  left.onpointermove(at(50, 193));
  assert(read().throttle > 0.09);
});
test("The center rest zone has no step and the gate lets full roll and pitch meet", () => {
  const { right, read } = pads({ response: 2 });
  right.onpointerdown(at(50, 50));
  let last = 0, biggest = 0;
  for (let x = 50; x <= 90; x += 0.1) {
    right.onpointermove(at(x, 50));
    const now = read().roll;
    biggest = Math.max(biggest, now - last);
    last = now;
  }
  assert.equal(last, 1);
  assert(biggest < 0.004, "biggest step " + biggest);
  right.onpointermove(at(95, 5));
  const corner = read();
  assert.equal(corner.roll, 1);
  assert.equal(corner.pitch, 1);
});
test("Firmware quads receive the stick unshaped unless Soft is chosen", () => {
  for (const o of [{ bf: { v: current } }, { altTune: starter("inav") }, { altTune: starter("ap") }]) {
    const { ui } = pads({ ...o, response: 1, stickMode: 2 });
    assert.equal(ui.read({ ...idle, roll: 0.5 }, idle, 0.02).roll, 0.5);
    ui.dispose();
  }
});
test("Thumb samples become a moving stick between frames at any display rate", () => {
  for (const steps of [4, 8, 16]) {
    const m = new StickMotion();
    m.aim({ ...idle, throttle: 0.3 }, steps);
    for (let i = 0; i < steps; i++) m.next();
    m.aim({ ...idle, roll: 0.2, throttle: 0.4 }, steps);
    let old = 0, top = 0;
    for (let i = 0; i < steps; i++) {
      const x = m.next().roll;
      top = Math.max(top, x - old);
      old = x;
    }
    assert(Math.abs(old - 0.2) < 1e-12, "the frame ends on the newest sample");
    assert(top <= 0.2 / steps + 1e-12);
  }
  // A released stick snaps back like a spring, in 20 to 60 ms.
  const m = new StickMotion();
  m.aim({ ...idle, roll: 1 }, 1);
  m.next();
  m.aim(idle, 1);
  let ms = 0;
  while (m.next().roll > 0.01) ms += 1000 / 480;
  assert(ms > 20 && ms < 60, ms + " ms");
});
test("The default controller stops a roll without bouncing on every loaner", () => {
  for (let frame = 0; frame < 7; frame++) {
    const sim = new Flight({ ...factory(), frame, assist: false, aid: 0, windOn: false, gust: 0 },
      new Vector3(0, 120, 0), { speed: 0, az: 0, alt: 0 });
    const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x ** 3 * (10 - 15 * x + 6 * x * x); };
    let peak = 0, back = 0, goal = 0;
    for (let i = 0; i < 1000; i++) {
      const t = i / 480 - 0.5;
      sim.step({ ...idle, throttle: sim.trim, roll: 0.6 * (ease(t / 0.08) - ease((t - 0.45) / 0.08)) });
      const w = -sim.w.z;
      if (t > 0 && t < 0.45) { peak = Math.max(peak, w); goal = -sim.setpoint[2]; }
      else if (t > 0.45) back = Math.min(back, w);
    }
    assert(peak / goal < 1.09, "frame " + frame + " swings past by " + peak / goal);
    assert(back / goal > -0.08, "frame " + frame + " bounces " + back / goal);
  }
});
test("An RC transmitter keeps its throttle and must start low", () => {
  const p = { id: "RadioMaster TX16S Joystick (Vendor: 1209)", index: 0, mapping: "",
    axes: [0, 0, 0.2, 0], buttons: [] };
  assert(hobbyRadio(p));
  assert(!hobbyRadio({ ...p, id: "Xbox Wireless Controller" }));
  assert.equal(defaults(p).radio, true);
  const c = new Controller();
  assert(!c.poll([p]).data.radio, "a raised throttle is not accepted at first");
  p.axes[2] = -1;
  let { data } = c.poll([p]);
  assert(data.radio && data.lift === -1);
  p.axes = [0.5, 0.4, 0.5, -0.3];
  ({ data } = c.poll([p]));
  assert(data.roll > 0.45 && data.pitch > 0.35 && data.yaw < -0.25);
  const s = new StickState(1, 0.3, 2);
  assert(Math.abs(s.read(data, idle, 1).throttle - 0.75) < 0.01);
});
test("Old default sticks and tune move over once. Chosen values stay", () => {
  const a = refreshFeel({ stickMode: 0, throttleCenter: 0, feed: 0, P: 100, D: 100 });
  assert.deepEqual([a.stickMode, a.throttleCenter, a.feed], [1, 2, 60]);
  assert.equal(refreshFeel(a), a);
  const b = refreshFeel({ stickMode: 2, throttleCenter: 1, feed: 0, P: 80, D: 100 });
  assert.deepEqual([b.stickMode, b.throttleCenter, b.feed], [2, 1, 0]);
});
test("Centering a radio-style throttle goes to the bottom on the ground and to hover in flight", () => {
  const s = new StickState(1, 0.2, 2);
  s.y = 0.7;
  s.center(true);
  assert.equal(s.command().throttle, 0);
  s.y = 0.7;
  s.center(false);
  assert(Math.abs(s.command().throttle - 0.2) < 1e-9);
});
