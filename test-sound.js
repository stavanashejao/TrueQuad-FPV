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
  assert.equal(names.size, 7);
  for (const n of names) {
    const asset = fs.readFileSync("public/audio/" + n + ".ogg");
    assert.equal(asset.toString("ascii", 0, 4), "OggS");
    assert(asset.includes("OpusHead"));
  }
});
