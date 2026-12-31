import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { Vector3 } from "three";
import { flightSound } from "./acoustics.js";
import {
  mixSettings,
  mixDefaults,
  autoTrack,
  tracks,
  ambience,
} from "./sound.js";
import { Flight, frames, factory } from "./physics.js";
import { worlds } from "./world.js";
const fpv = { active: true, chase: false, id: 0, venue: 0, floor: 0 };
const sim = (frame = 1, extra = {}) =>
  new Flight(
    { ...factory(), frame, ...extra },
    new Vector3(0, 20, 0),
    worlds[0],
  );
test("Every airframe and blade count tracks each motor shaft, blade pass and guard state", () => {
  for (const [frame, f] of frames.entries())
    for (const blades of [2, 3, 4]) {
      const s = sim(frame, { blades });
      for (let n = 0; n < 60; n++) s.step({ yaw: 0.4, roll: 0.2 });
      const patch = flightSound(s, fpv);
      assert.equal(patch.duct, f.duct);
      patch.rotors.forEach((r, i) => {
        assert.equal(r.shaft, s.rps[i]);
        assert.equal(r.blade, s.rps[i] * blades);
        assert(r.load > 0 && r.load <= 1);
      });
      const ready = flightSound(s, { ...fpv, active: false });
      assert(ready.rotors.every((r) => r.load === 0));
      assert(flightSound(s, { ...fpv, chase: true }).tone < patch.tone);
    }
  assert(!flightSound(sim(1, { guardOn: false }), fpv).duct);
});
test("Airflow panning, wake, prop damage, ground reflection, water and indoor masking", () => {
  const s = sim();
  s.air.set(-13, 1, 0);
  const a = flightSound(s, fpv);
  s.air.set(27, 0, 5);
  s.fx = { wash: 0.52 };
  s.damage[1] = 0.3;
  s.p.y = 0.6;
  const b = flightSound(s, { ...fpv, floor: -1 });
  assert(a.pan < 0 && b.pan > 0 && b.wind > a.wind);
  assert(b.turbulence > a.turbulence && b.rotors[1].fault === 0.3);
  assert(b.ground > a.ground && b.water > a.water);
  const room = flightSound(s, { ...fpv, venue: 1 });
  assert(room.space > b.space && !room.bed && !room.water);
});
test("Mix values are bounded. Music and ambience selections use local Opus assets", () => {
  assert.deepEqual(mixSettings(null), mixDefaults);
  assert.deepEqual(
    mixSettings({ track: -1, master: 101, music: NaN, fx: "oops" }),
    mixDefaults,
  );
  assert.equal(mixSettings({ music: 0 }).music, 0);
  assert.equal(autoTrack(0, 1), 1);
  assert.equal(autoTrack(1, 2), 2);
  assert.equal(autoTrack(0, 0), 0);
  assert.deepEqual(ambience(0, 1), []);
  const names = new Set([
    ...tracks.map((t) => t.file),
    ...[0, 1, 2].flatMap((id) => ambience(id, 0)),
  ]);
  assert.equal(names.size, 9);
  for (const n of names) {
    const asset = fs.readFileSync("public/audio/" + n + ".ogg");
    assert.equal(asset.toString("ascii", 0, 4), "OggS");
    assert(asset.includes("OpusHead"));
  }
});

import { passBy, rotorLayer, stems, samples, Impacts } from "./soundfield.js";
test("Doppler and pan follow the nearby vehicle, orientation and airframe velocity", () => {
  const s = sim(),
    position = s.p.clone().add(new Vector3(26, 0, 0)),
    velocity = new Vector3(-15, 0, 0);
  const actor = { position, velocity, id: "coast-speedboat" };
  const v = { ...fpv, actors: [actor], right: [1, 0, 0] };
  s.v.set(10, 0, 0);
  const approaching = passBy(s, v);
  s.v.x = -10;
  velocity.x = 15;
  const departing = passBy(s, { ...v, right: [-1, 0, 0] });
  assert(
    approaching.hz > departing.hz && approaching.pan > 0 && departing.pan < 0,
  );
  assert.equal(passBy(s, { ...v, venue: 1 }), null);
  position.x += 190;
  assert.equal(passBy(s, v), null);
  s.air.set(14, 0, 0);
  s.v.copy(s.air);
  s.wind.set(0, 0, 0);
  assert(flightSound(s, { ...v, right: [-1, 0, 0] }).pan < 0);
});
test("Rotor texture pitch is continuous, follows live RPM and drops out on a shed prop", () => {
  let last = 0;
  for (let shaft = 0; shaft < 2000; shaft++) {
    const p = { shaft, intact: 1, fault: 0, load: 1 },
      m = { wash: 0, duct: false };
    const a = rotorLayer(p, m);
    assert(a.rate >= last && a.rate <= 2.221);
    if (shaft > 0) assert(a.rate - last < 0.005);
    if (shaft === 208) assert.equal(a.rate, 1);
    if (shaft === 0) assert.equal(a.gain, 0);
    assert.equal(rotorLayer({ ...p, intact: 0 }, m).gain, 0);
    last = a.rate;
  }
});
test("Offline sound bank, isolated impact cooldowns and finite tail budget", () => {
  for (const n of stems)
    assert(fs.readFileSync("public/audio/" + n + ".ogg").includes("OpusHead"));
  const fake = {
    createBufferSource() {
      return {
        playbackRate: {},
        connect(a) {
          return a;
        },
        start() {},
        stop() {},
      };
    },
    createGain() {
      return { gain: { setTargetAtTime() {} }, connect() {} };
    },
  };
  const f = new Impacts(
    fake,
    {},
    Object.fromEntries(stems.map((n) => [n, {}])),
  );
  assert(f.trigger("brush", 1, 0));
  assert(!f.trigger("brush", 1, 0.04));
  assert(f.trigger("fuse", 1, 0.04));
  for (let i = 1; i <= 12; i++) for (const k in samples) f.trigger(k, 0.5, i);
  assert.equal(f.playing.size, 7);
  assert.equal(autoTrack(2, 0), 4);
});

import { Take, restoreFilm } from "./parks/film.js";
test("Yawed FPV camera and chase camera use world airflow exactly once", () => {
  const s = sim();
  s.v.set(3, 0, -17);
  s.wind.set(3, 0, -5);
  s.q.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2);
  s.air.copy(s.v).sub(s.wind).applyQuaternion(s.q.clone().invert());
  assert.equal(flightSound(s, { ...fpv, right: [1, 0, 0] }).pan, 0);
  assert.equal(flightSound(s, { ...fpv, right: [0, 0, -1] }).pan, 12 / 21);
  assert.equal(flightSound(s, { ...fpv, right: [0, 0, 1] }).pan, -12 / 21);
  assert.equal(
    flightSound(s, { ...fpv, active: false, right: [0, 0, 1] }).pan,
    5 / 21,
  );
});
test("Film mix follows recorded air, load and wash through rollover, import and legacy fallback", () => {
  const s = sim(),
    tape = new Take(),
    meta = { park: "alpine", revision: 2, seed: 3343, venue: 0 };
  s.fx = { wash: 0.4, wall: 0.18 };
  s.wind.set(1, 2, 3);
  s.v.set(6, 2, 3);
  for (let i = 0; i < 1500; i++) {
    s.t = i / 30;
    s.thrust[2] = i * 0.01;
    if (i === 4 || i === 600) tape.sound(s.t, "branch", 0.8);
    tape.record(s, 0.5, 0, 2);
  }
  const data = tape.toJSON(meta);
  s.fx.wash = 0;
  s.thrust[2] = 0;
  s.v.set(0, 0, 0);
  assert.deepEqual(data.sounds, [[20, "branch", 0.8]]);
  const copy = restoreFilm(data, meta).tape;
  const f = copy.at(20, s);
  assert.equal(f.thrust[2], 6);
  assert.equal(f.air.length(), 5);
  assert(Math.abs(f.fx.wash - 0.4) < 1e-6);
  assert.equal(s.thrust[2], 0);
  assert.deepEqual(copy.sounds, data.sounds);
  const legacy = restoreFilm(
    { ...data, mix: undefined, sounds: undefined },
    meta,
  ).tape;
  assert.equal(legacy.at(20, s).fx.wash, 0);
  assert(legacy.at(20, s).thrust.every(Number.isFinite));
  assert.throws(() =>
    restoreFilm({ ...data, sounds: [[20, "flash", 1]] }, meta),
  );
  assert.throws(() =>
    restoreFilm({ ...data, sounds: [[20, "fuse", 4]] }, meta),
  );
  data.mix[0][0] = 2;
  assert.throws(() => restoreFilm(data, meta));
});
