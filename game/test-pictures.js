import test from "node:test";
import assert from "node:assert/strict";
import { cameraArt, dial, frameArt, optionArt } from "./option-art.js";
import { flightModes, responses } from "./flight-controls.js";
import { filterGain, slot, wording, pieces } from "./tuning/visuals.js";

const clean = (markup) => {
  assert.ok(markup.length > 20);
  assert.doesNotMatch(markup, /NaN|undefined|Infinity/);
  assert.equal((markup.match(/<svg/g) ?? []).length, (markup.match(/<\/svg>/g) ?? []).length);
  assert.equal((markup.match(/<g[ >]/g) ?? []).length, (markup.match(/<\/g>/g) ?? []).length);
};
test("Every flight mode and stick response has its own drawing", () => {
  for (const [key, names] of [["controlMode", flightModes], ["response", responses]]) {
    const all = names.map((_, i) => optionArt(key, i));
    all.forEach(clean);
    assert.equal(new Set(all).size, names.length);
  }
  for (const [key, n] of Object.entries({ quality: 4, refresh: 4, view: 2, lens: 2, picture: 3, steady: 2, night: 3, color: 3, setSticks: 4, videoFree: 2, climbLimit: 2 }))
    for (let i = 0; i < n; i++) clean(optionArt(key, i));
  assert.equal(optionArt("unknown", 0), "");
});
test("The camera drawing follows tilt and field of view over the full range", () => {
  for (const tilt of [-30, 0, 30, 65]) for (const fov of [25, 94, 120]) {
    const art = cameraArt(tilt, fov);
    clean(art);
    assert.match(art, new RegExp(`tilt ${tilt} degrees, field of view ${fov} degrees`));
  }
  assert.notEqual(cameraArt(10, 90), cameraArt(40, 90));
});
test("Dials clamp and frame drawings scale with the prop", () => {
  for (const share of [-1, 0, 0.5, 1, 4]) clean(dial("Hover", "8.0", "min", share));
  const radius = (diam) => +frameArt({ diam }).match(/ r="([\d.]+)"/)[1];
  assert.ok(radius(1.2) < radius(3) && radius(3) < radius(5));
  clean(frameArt({ diam: 3.5, duct: true }));
});
test("Firmware pictures have a place on the page and readable names", () => {
  for (const kind of ["rates", "throttle", "filters", "pid", "battery", "failsafe", "gps", "vtx", "modes"])
    assert.match(slot(kind), new RegExp(`data-viz="${kind}"`));
  for (const k of ["model", "channels", "motors"]) assert.ok(pieces[k]);
  assert.notEqual(wording("gyro_lpf1_static_hz"), "gyro_lpf1_static_hz");
});
