// Hold, landing, failsafe, fence and flip behaviour against the firmware documents.
import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { copterLanding } from "./failsafe.js";
import { startFlip } from "./flight-flip.js";
import { flipUpright, modeSettings, modesFor } from "./flight-controls.js";
import { clean, navFields, resolve } from "./firmware/registry.js";
import { panelFor } from "./firmware/panel.js";
import { validated } from "./settings.js";
import { JSDOM } from "jsdom";
import { builds, center, craft, push } from "./checks/mode-trials.mjs";

const speed = (s) => Math.hypot(s.v.x, s.v.z);
test("Loiter glides, then brakes. Brake stops sooner. Both end still", () => {
  const go = (mode) => {
    const q = craft("ap", 6).run(1).run(5, push("pitch", 1));
    const from = q.s.p.clone(), top = speed(q.s);
    Object.assign(q.s.o, modeSettings(mode));
    if (mode !== 6) q.s.hold.reset();
    let t = 0;
    while (speed(q.s) > 0.4 && t < 15) { q.run(0.1); t += 0.1; }
    q.run(3);
    return { top, t, far: q.s.p.distanceTo(from), rest: speed(q.s) };
  };
  const loiter = go(6), brake = go(7);
  assert(loiter.top > 6 && loiter.top < 12.6, "speed " + loiter.top);
  assert(loiter.t > brake.t + 1, loiter.t + " " + brake.t);
  assert(loiter.far > brake.far * 1.5);
  assert(loiter.rest < 0.5 && brake.rest < 0.5);
});
test("Circle keeps its radius and looks at the middle", () => {
  const q = craft("ap", 8).run(20);
  const c = q.s.hold.circle;
  for (let i = 0; i < 20; i++) {
    q.run(1);
    const dx = q.s.p.x - c.x, dz = q.s.p.z - c.z;
    assert(Math.abs(Math.hypot(dx, dz) - 10) < 1.5, "radius " + Math.hypot(dx, dz));
    const look = Math.atan2(dx, dz) - q.s.heading.y;
    assert(Math.abs(Math.atan2(Math.sin(look), Math.cos(look))) < 0.35);
  }
});
test("Land slows down for the last 10 metres", () => {
  const q = craft("ap", 9);
  q.s.hold.landing = copterLanding(q.s.o);
  q.run(6);
  assert(Math.abs(q.s.v.y + 1.5) < 0.3, "fast " + q.s.v.y);
  q.run(25);
  assert(Math.abs(q.s.v.y + 0.5) < 0.2 && q.s.p.y < 10, "slow " + q.s.v.y);
});
test("Optical flow holds place near the ground without GPS, not high up or in the dark", () => {
  for (const f of ["bf", "inav", "ap"]) {
    const far = (x, dark) => {
      const q = craft(f, 5, {}, { gps: false, flow: true, range: 4, wind: 5, ...x });
      q.s.dark = dark;
      q.run(10);
      return Math.hypot(q.s.p.x, q.s.p.z);
    };
    assert(far({ high: 2 }) < 3, f + " " + far({ high: 2 }));
    assert(far({ high: 20 }) > 10);
    assert(far({ high: 2 }, true) > 10);
  }
});
test("Link loss follows each firmware's default", () => {
  const lose = (f, set, x) => craft(f, 4, set, x).run(1).run(3, center, false);
  const bf = lose("bf");
  assert(!bf.s.powered);
  assert(craft("bf", 4).run(1).run(1.2, center, false).s.powered, "1.5 s stage one");
  const inav = lose("inav", {}, { high: 60 });
  assert(inav.s.powered && Math.abs(inav.s.v.y + 5) < 0.8, "emergency landing " + inav.s.v.y);
  const ap = lose("ap");
  assert(ap.home.phase, "RTL");
  const blind = lose("ap", {}, { gps: false });
  assert(!blind.home.phase && blind.safe.active.kind === "land");
  const rescue = lose("bf", { failsafe_procedure: 2 });
  assert(rescue.home.phase);
  // The pilot gets the quad back by moving the stick once the link is good.
  rescue.run(1);
  assert(rescue.home.phase);
  rescue.run(0.2, push("roll", 0.6));
  assert(!rescue.home.phase && rescue.notes.at(-1).includes("Pilot control"));
  assert(lose("ap", { FS_THR_ENABLE: 0 }).notes.length <= 1);
});
test("Flip turns once around and comes back level near its height", () => {
  for (const [input, axis] of [[push("roll", 1), 2], [push("pitch", -1), 0], [center, 2]]) {
    const q = craft("ap", 4).run(1), s = q.s;
    assert.equal(startFlip(s, input), null);
    assert.equal(s.flip.axis, axis);
    let over = 1, t = 0;
    while (s.flip && t < 3) { q.run(0.02); t += 0.02; over = Math.min(over, s.up.y); }
    assert(over < -0.9, "went over " + over);
    assert(t < 2.4, "took " + t);
    q.run(2);
    assert(s.up.y > 0.98 && Math.abs(s.p.y - 40) < 5, "height " + s.p.y);
  }
  assert(startFlip(Object.assign(craft("ap", 4).s, { landed: true })));
});
test("Crash flip follows its rate limit and can arm again by itself", () => {
  const turn = (set) => {
    const { s } = craft("bf", 0, set, { high: 0.08 });
    s.q.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI);
    s.step(center);
    s.v.set(0, 0, 0); s.w.set(0, 0, 0); s.p.y = 0.08;
    flipUpright(s, 0);
    let top = 0;
    for (let i = 0; i < 1400; i++) { s.step({ ...center, roll: 1, throttle: 0 }); s.p.y = 0.08; s.v.set(0, 0, 0); top = Math.max(top, Math.abs(s.w.z)); }
    return [top, s.powered];
  };
  const [slow, off] = turn({ crashflip_rate: 10 }), [fast] = turn({ crashflip_rate: 90 });
  assert(fast > slow * 1.3, slow + " " + fast);
  assert.equal(off, false, "motors wait for a new arm");
  assert.equal(turn({ crashflip_auto_rearm: 1 })[1], true);
});
test("New settings survive saving, reject bad values and appear in the editor", () => {
  const dom = new JSDOM("<main></main>"), root = dom.window.document.querySelector("main");
  for (const f of ["bf", "inav", "ap"]) {
    root.innerHTML = panelFor(f, {}).markup();
    for (const k in navFields[f]) assert(root.querySelector('[data-option="' + k + '"]'), k);
    const bad = Object.fromEntries(Object.keys(navFields[f]).map((k) => [k, 1e9]));
    const good = clean({ [f]: bad })[f];
    for (const [k, [d, l, h]] of Object.entries(navFields[f]))
      assert(Array.isArray(l) ? good[k] === d : good[k] === h, k);
    assert.equal(resolve(f, {}).headfree ?? 0, 0);
  }
  dom.window.close();
  const ap = validated({ ...builds.ap, ...modeSettings(6) });
  assert.equal(ap.hold, 4);
  assert.equal(validated({ ...ap, hold: 7 }).hold, 3);
  assert.deepEqual(modesFor(builds.bf), [0, 1, 2, 3, 4, 5]);
  assert(modesFor(builds.ap).includes(8));
});
test("Every hold and failsafe setting starts on a value its own input accepts", () => {
  for (const [family, fields] of Object.entries(navFields))
    for (const [k, [value, min, max, step = 1]] of Object.entries(fields)) {
      if (Array.isArray(min)) { assert(min[value] != null, family + " " + k); continue; }
      const n = (value - min) / step;
      assert(value >= min && value <= max && Math.abs(n - Math.round(n)) < 1e-6, family + " " + k);
    }
});
