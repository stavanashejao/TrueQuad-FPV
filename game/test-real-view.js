// Flight modes, camera optics, sun path, gates and ground types.
import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { Flight, factory, dt } from "./physics.js";
import { refreshProps } from "./damage.js";
import { HomeFlight } from "./home.js";
import { account, checkout, equip } from "./garage/store.js";
import { restoreTune } from "./tuning/presets.js";
import { autoThrottle, flightMode, flightModes, modeHints, modeLabels, modeSettings } from "./flight-controls.js";
import { validated } from "./settings.js";
import { envelope, setParkLimit } from "./envelope.js";
import { bend, curvature, curveFor, diagonal, gather, jello, pictureSize, sharpness, sourceFov, spread } from "./fpv-lens.js";
import { daylight, latitudeOf, solar } from "./solar.js";
import { Director, directorOptions, sunAt } from "./director.js";
import { crossed, raceGate, upright } from "./parks/race.js";
import { groundType, openGround } from "./ground-types.js";
import { Take } from "./parks/film.js";

const still = { pitch: 0, roll: 0, yaw: 0, lift: 0 };
const pilot = (mode, family = "bf", wind = 0, frame = "frame-0") => {
  const build = equip(factory(), checkout(account(), { frame, gps: "gps-2" }));
  const o = { ...restoreTune(build, family), ...modeSettings(mode), windOn: wind > 0 };
  const s = new Flight(o, new Vector3(0, 40, 0), { speed: wind, az: 0.6, alt: 0 });
  s.armed = true;
  s.origin.set(0, 0, 0);
  s.powertrain.idleTime = 40;
  const h = new HomeFlight(s, () => 0);
  return {
    s,
    run(seconds, input, each) {
      for (let i = 0; i < seconds / dt; i++) {
        h.step(typeof input === "function" ? input(s) : input, { floor: 0, ceiling: Infinity, wall: Infinity, wx: 0, wz: 0 });
        each?.(s);
      }
    },
  };
};
const degrees = (s) => (Math.acos(Math.min(1, s.up.y)) * 180) / Math.PI;
const hover = (s) => Math.max(0, Math.min(1, s.trim + (40 - s.p.y) * 0.06 - s.v.y * 0.12));

test("Flight modes keep their names, hints and throttle type", () => {
  assert.equal(flightModes.length, 10);
  assert.equal(modeHints.length, 10);
  assert.equal(modeLabels.length, 10);
  for (let i = 0; i < 10; i++) assert.equal(flightMode(modeSettings(i)), i);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((i) => !!autoThrottle(modeSettings(i))), [false, true, false, false, true, true]);
});

test("Angle mode holds the stick's angle, levels on release and keeps coasting", () => {
  const { s, run } = pilot(3);
  run(3, (x) => ({ ...still, pitch: 0.6, throttle: hover(x) }));
  const tilt = degrees(s), speed = Math.hypot(s.v.x, s.v.z);
  assert(tilt > 20 && tilt < 60, "tilt " + tilt);
  run(1.5, (x) => ({ ...still, throttle: hover(x) }));
  assert(degrees(s) < 3);
  // Real Angle mode has no brakes. Only air drag slows the quad.
  assert(Math.hypot(s.v.x, s.v.z) > speed * 0.45);
});

test("Altitude hold keeps height but drifts with the wind", () => {
  const { s, run } = pilot(4, "bf", 8);
  run(3, still);
  let low = Infinity, high = -Infinity;
  run(10, still, (x) => ((low = Math.min(low, x.p.y)), (high = Math.max(high, x.p.y))));
  assert(high - low < 1.5, "band " + (high - low));
  assert(Math.hypot(s.p.x, s.p.z) > 15);
});

test("Position hold stays over one spot in wind for every firmware", () => {
  for (const family of ["bf", "inav", "ap"]) {
    const { s, run } = pilot(5, family, 8);
    run(8, still);
    const from = s.p.clone();
    let far = 0;
    run(12, still, (x) => (far = Math.max(far, Math.hypot(x.p.x - from.x, x.p.z - from.z))));
    assert(far < 4, family + " " + far);
  }
});

test("The climb limit is off by default and returns when switched on", () => {
  assert.equal(validated(factory()).climbLimit, 0);
  assert.equal(validated({ ...factory(), climbLimit: 1 }).climbLimit, 1);
  const { s } = pilot(1);
  setParkLimit(s, 900);
  assert.equal(s.heightLimit, null);
  s.o.climbLimit = 1;
  setParkLimit(s, 900);
  assert.equal(s.heightLimit, s.origin.y + envelope(s.hw.frame, s.hw).climb);
});

test("View options start real and reject bad saves", () => {
  const o = validated(factory());
  assert.deepEqual([o.steady, o.lens, o.picture], [0, 0, 0]);
  const bad = validated({ ...factory(), steady: 7, lens: "x", picture: 9 });
  assert.deepEqual([bad.steady, bad.lens, bad.picture], [0, 0, 0]);
});

test("The FPV lens keeps the vertical view and squeezes the corners", () => {
  for (const fov of [60, 77, 95, 120])
    for (const aspect of [4 / 3, 16 / 9, 20 / 9]) {
      const s = curveFor(fov, aspect);
      assert(Math.abs(spread(1, fov, s) - Math.tan((fov * Math.PI) / 360)) < 1e-9);
      for (const r of [0.1, 0.7, 1.3]) assert(Math.abs(gather(spread(r, fov, s), fov, s) - r) < 1e-9);
      // The flat render always covers the corner, and the centre stays clear.
      const corner = Math.hypot(aspect, 1);
      assert(Math.tan((sourceFov(fov, aspect, s) * Math.PI) / 360) * corner >= spread(corner, fov, s) - 1e-9);
      assert(sharpness(fov, aspect, s) > 0.74);
      assert(s > 0.25 && s <= curvature);
      assert(diagonal(fov, aspect, s) > diagonal(fov, aspect, 0) && diagonal(fov, aspect, s) < 172);
    }
  assert.equal(curveFor(77, 4 / 3), curvature);
});

test("Markers land where the curved picture shows their target", () => {
  const fov = 95, aspect = 16 / 9, s = curveFor(fov, aspect);
  const tall = Math.tan((sourceFov(fov, aspect, s) * Math.PI) / 360);
  for (const [x, y] of [[0, 0.5], [0.6, 0.3], [-0.8, -0.7]]) {
    // Follow the shader from a screen point to the flat render, then back.
    const px = x * aspect, r = Math.hypot(px, y), k = spread(r, fov, s) / r;
    const back = bend({ x: (px * k) / (tall * aspect), y: (y * k) / tall }, fov, aspect, s);
    assert(Math.abs(back.x - x) < 1e-9 && Math.abs(back.y - y) < 1e-9);
  }
});

test("Picture shapes fit wide and tall screens", () => {
  assert.deepEqual(pictureSize(0, 800, 360), [800, 360]);
  assert.deepEqual(pictureSize(1, 800, 360), [640, 360]);
  assert.deepEqual(pictureSize(2, 800, 360), [480, 360]);
  assert.deepEqual(pictureSize(2, 360, 800), [360, 270]);
});

test("A chipped prop bends the picture a little, a broken one clearly, a good one not", () => {
  const shake = (loss, options = {}) => {
    const s = new Flight({ ...factory(), ...options }, new Vector3());
    s.propWear[2] = loss;
    refreshProps(s);
    s.rps = s.rps.map(() => s.maxSpin * 0.4);
    return jello(s, 0.004);
  };
  assert.equal(shake(0).amount, 0);
  const chipped = shake(0.1), broken = shake(0.5);
  assert(chipped.amount > 0.0005 && chipped.amount < 0.004);
  assert(broken.amount > chipped.amount * 2 && broken.amount <= 0.018);
  // Several bands cross the picture at once.
  assert(broken.waves > 2 * Math.PI);
  assert.equal(shake(0.5, { lens: 1 }).amount, 0);
  assert(shake(1).amount < broken.amount / 2);
});

test("The sun rises in the east and follows each park's latitude and season", () => {
  const near = (a, b, e = 1e-9) => assert(Math.abs(a - b) < e, a + " vs " + b);
  for (const latitude of [51.5, 1.35, -22.9])
    for (const season of [0, 1, 2])
      for (const hour of [4, 9, 12, 17]) {
        const d = solar(hour, latitude, season);
        near(Math.hypot(d.x, d.y, d.z), 1);
        if (hour < 12) assert(d.x > 0);
        if (hour > 12) assert(d.x < 0);
      }
  // Noon in London stands in the south, in Rio in the north.
  assert(solar(12, 51.5).z > 0 && solar(12, -22.9).z < 0);
  const noon = (latitude, season) => (Math.asin(solar(12, latitude, season).y) * 180) / Math.PI;
  near(noon(51.5, 0), 38.5, 0.01);
  near(noon(51.5, 1), 61.94, 0.01);
  near(noon(51.5, 2), 15.06, 0.01);
  assert(noon(-22.9, 1) > noon(-22.9, 2));
  near(daylight(51.5, 0), 12);
  assert(daylight(51.5, 1) > 16 && daylight(51.5, 2) < 8 && daylight(64.5, 1) > 20);
  assert(latitudeOf(8) === 51.5 && latitudeOf(5) < 0 && latitudeOf(-2) === 46.6);
});

test("Weather keeps the season and latitude through edits", () => {
  assert.equal(directorOptions({}).season, 0);
  assert.equal(directorOptions({ season: 2 }).season, 2);
  assert.equal(directorOptions({ season: 5 }).season, 2);
  const a = new Director({ hour: 12, season: 2 }, 0, 0, null, 51.5);
  assert(Math.abs(a.sun - sunAt(12, 51.5, 2)) < 1e-9);
  const b = new Director({ hour: 12, season: 1 }, 0, 5, a);
  assert.equal(b.latitude, 51.5);
  assert(b.sun > a.sun + 0.5);
});

test("A real gate is a 1.52 m square and a miss outside it does not count", () => {
  const centre = new Vector3(0, 2, 0), normal = new Vector3(0, 0, 1), inside = raceGate - 0.11;
  const pass = (x, y, square = true) =>
    crossed(new Vector3(x, 2 + y, -0.3), new Vector3(x, 2 + y, 0.3), centre, normal, inside, square);
  assert.equal(raceGate * 2, 1.524);
  assert(pass(0, 0) && pass(0.6, 0.6));
  assert(!pass(0.7, 0) && !pass(0, -0.7));
  // The same corner is outside a round ring of that radius.
  assert(!pass(0.6, 0.6, false));
  // Gates stand upright on a climbing route, and a vertical dive stays a dive.
  const climb = upright(new Vector3(0.6, 0.5, -0.6).normalize());
  assert(climb.y === 0 && Math.abs(climb.length() - 1) < 1e-9);
  assert.equal(upright(new Vector3(0, -1, 0)).y, -1);
  // A turned gate keeps its own sides.
  const turned = new Vector3(1, 0, 0);
  assert(crossed(new Vector3(-0.3, 2.5, 0.5), new Vector3(0.3, 2.5, 0.5), centre, turned, inside, true));
  assert(!crossed(new Vector3(-0.3, 2, 0.9), new Vector3(0.3, 2, 0.9), centre, turned, inside, true));
});

test("Every park has a real ground type", () => {
  const types = new Set(["soil", "dirt", "sand", "snow", "asphalt", "wood", "floor", "concrete", "rock"]);
  for (let id = 0; id < 39; id++)
    assert(types.has(openGround(id > 2 ? { n: id - 2, id } : { id })), "park " + id);
  assert.equal(openGround({ n: 19 }), "snow");
  assert.equal(groundType("soil", 4, 1), "solid");
  assert.equal(groundType("soil", 0.4, 0.4, true), "shore");
});

test("Films replay the same sun as the live flight", () => {
  const s = new Flight(factory(), new Vector3(0, 20, 0));
  s.director = new Director({ hour: 8, season: 1 }, 0, 0, null, -22.9);
  const take = new Take();
  take.record(s, 0, 0, 0);
  const shown = take.at(0, s).director.solar;
  for (const k of ["x", "y", "z"]) assert(Math.abs(shown[k] - s.director.solar[k]) < 1e-5);
});
