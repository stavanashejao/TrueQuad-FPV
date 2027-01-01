import test from "node:test";
import assert from "node:assert/strict";
import { Vector3, Quaternion, Group } from "three";
import { PoseBuffer, cameraSettings } from "./flight-camera.js";
import { Pacer } from "./pacing.js";
import { factory, Flight, frames, dt, rad } from "./physics.js";
import { profile, current } from "./tuning/profile.js";
import { mixFirmware, copterDrive, copterThrust } from "./tuning/mixer.js";
import { account, purchase, needsSetup } from "./garage/store.js";
import { fit, hardware, catalog } from "./garage/parts.js";
import { alternate, starter } from "./garage/firmware.js";
import { displayCraft, displayPose, release } from "./menu-quad.js";
import { shopScale } from "./garage/preview.js";
import { record, summary } from "./telemetry.js";
import { grass } from "./grass.js";
const near = (a, b, e = 1e-8) =>
  assert(Math.abs(a - b) < e, `${a} differs from ${b}`);
test("Fractional FPV delay starts still and stays continuous through wraps and irregular refresh", () => {
  for (const hz of [60, 90, 120, 144]) {
    const s = { p: new Vector3(), q: new Quaternion(), vibration: 0 };
    const poses = new PoseBuffer(s, dt);
    const p = new Vector3(),
      q = new Quaternion(),
      axis = new Vector3(0, 1, 0);
    let n = 0;
    for (let i = 1; i <= hz * 2; i++) {
      const t = i / hz + Math.sin(i * 2.1) * 0.001;
      while ((n + 1) * dt <= t) {
        n++;
        s.p.x = n * dt * 25;
        s.q.setFromAxisAngle(axis, n * dt * 6);
        s.vibration = n * dt;
        poses.push(s);
      }
      for (const delay of [0, 3, 22.5, 150]) {
        poses.sample(p, q, t / dt - n, delay);
        const expected = Math.max(0, t - dt - delay * 0.001);
        near(p.x, 25 * expected);
        near(poses.heading, 6 * expected, 1e-6);
        near(poses.vibration, expected);
        near(
          Math.abs(
            q.dot(new Quaternion().setFromAxisAngle(axis, expected * 6)),
          ),
          1,
        );
      }
    }
  }
});
test("Vertical flips and rolls keep a continuous chase heading", () => {
  for (const axis of [new Vector3(1, 0, 0), new Vector3(0, 0, 1)]) {
    const awal = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 2.5);
    const s = { p: new Vector3(), q: awal.clone(), vibration: 0 };
    const poses = new PoseBuffer(s, dt);
    for (let j = 1; j <= 360; j++) {
      s.q.setFromAxisAngle(axis, rad * j).premultiply(awal);
      poses.push(s);
      poses.sample(new Vector3(), new Quaternion(), 1);
      near(poses.heading, 2.5);
    }
  }
});
test("120 Hz timestamps with ±0.62 ms jitter do not drop a draw, 60 mode holds its cap", () => {
  for (const mode of [0, 1, 2]) {
    const pace = new Pacer(mode);
    let draws = 0;
    for (let i = 0; i < 720; i++)
      draws += +pace.due((i * 1000) / 120 + 0.62 * Math.cos(i * 3));
    assert.equal(draws, mode === 1 ? 360 : 720);
  }
});
test("Camera controls validate only lens fields and preserve unrelated flight settings", () => {
  const next = cameraSettings(
    { tilt: 77, fov: 0, view: 4, video: Infinity, weight: 125 },
    factory(),
  );
  assert.deepEqual(next, {
    tilt: 65,
    fov: 25,
    view: 0,
    video: 3,
    blur: 0,
    cameraVib: 0,
  });
});
test("Checkout before setup, optional tuning on existing FC, permanent per-controller profiles", () => {
  const fresh = fit({ frame: "frame-1" });
  const { next, equipped } = purchase(
    account({ credits: 0 }),
    factory(),
    fresh,
  );
  assert(next.pending && next.owned.includes(fresh.fc) && next.credits === 0);
  assert(account(JSON.parse(JSON.stringify(next))).pending);
  next.pending = false;
  const first = {
    ...equipped,
    bf: null,
    altTune: alternate("inav", { mc_p_roll: 64 }),
    fov: 41,
    video: 9,
  };
  const upgrade = purchase(next, first, {
    ...fresh,
    led: "led-1",
    prop: "prop-1-1",
  });
  assert(!upgrade.next.pending);
  assert.equal(upgrade.equipped.altTune.values.mc_p_roll, 64);
  assert.equal(upgrade.equipped.fov, 41);
  assert.equal(upgrade.equipped.video, 9);
  const second = purchase(upgrade.next, upgrade.equipped, {
    ...fresh,
    fc: "fc-1-1",
  });
  assert(!second.next.pending);
  assert.equal(second.equipped.altTune.family,"inav");
  second.next.pending = false;
  const third = purchase(
    account(JSON.parse(JSON.stringify(second.next))),
    second.equipped,
    fresh,
  );
  assert(!third.next.pending);
  assert.equal(third.equipped.altTune.values.mc_p_roll, 64);
  third.next.wear[fresh.fc] = [0.3, 0.3, 0.3, 0.3];
  assert(!needsSetup(third.next, fresh, [fresh.fc]));
  const fixed = purchase(third.next, third.equipped, fresh, [fresh.fc]);
  assert(!fixed.next.pending);
  assert.equal(fixed.equipped.altTune.values.mc_p_roll,64);
  assert(!needsSetup(third.next, fresh, [fresh.prop]));
});
test("Shop geometry matches simulated motor spacing and propeller sweep at one scale", () => {
  for (const { id: frame } of catalog.frame) {
    const hw = hardware({ frame, led: "led-0", paint: "paint-0" });
    const f = { ...frames[hw.base], ...hw.frame };
    const quad = displayCraft(f, { ...factory(), ...hw.settings });
    const r = quad.userData.rotors,
      scale = shopScale(f) * 100;
    near(r[0].position.distanceTo(r[3].position) * scale, f.span);
    const pos = r[0].children[0].geometry.attributes.position;
    let max = 0;
    for (let j = 0; j < pos.count; j++)
      max = Math.max(max, Math.hypot(pos.getX(j), pos.getZ(j)));
    near(2 * max * scale, f.diam * 25.4, 1e-4);
    assert(quad.getObjectByName("LED glow")?.isPoints);
    const lit = quad.children.filter((o) => o.material?.emissiveIntensity > 1);
    assert.equal(lit.length, 1);
    const faces = quad.children
      .flatMap((o) => o.geometry?.attributes?.position?.count || 0)
      .reduce((n, k) => n + k, 0);
    assert(faces > 500);
    release(quad);
  }
});
test("Worn rotors on the menu lose individual blades and stop spinning", () => {
  const quad = displayCraft(frames[1], {
    ...factory(),
    wear: { prop: [1, 0, 0.65, 0], motor: [0, 0.1, 0, 0] },
  });
  displayPose(quad, 0, 0, 0, true);
  const r = quad.userData.rotors;
  assert(!r[3].visible);
  assert(!r[0].children[0].visible);
  displayPose(quad, 0.1, 0, 1, true);
  near(r[0].rotation.y, 0);
  near(r[1].rotation.y, 0.8);
  assert(r[2].rotation.y > 1.6);
  release(quad);
});
test("Moving vegetation fills incrementally, reuses fixed cells, and bounds each frame", () => {
  let samples = 0;
  const scene = new Group();
  const step = grass(
    scene,
    0,
    () => {
      samples++;
      return 5;
    },
    2,
    {},
    () => 1,
  );
  const p = new Vector3(5, 6, 20);
  // The meadow is complete within half a second at 60 frames a second.
  for (let j = 0; j < 30; j++) {
    samples = 0;
    step(p);
    assert(samples <= 24 * 64 * 3 + 1);
  }
  assert.equal(samples, 1);
  const mesh = scene.children[0],
    start = mesh.count;
  assert(start > 1000);
  p.x += 6.32;
  step(p);
  assert(samples < 3000);
  p.x -= 6.32;
  step(p);
  assert.equal(mesh.count, start);
});
test("Betaflight error in degrees per second gives a direct normalized roll command and signed motor split", () => {
  for (const v of [current]) {
    const s = new Flight(
      {
        ...factory(),
        assist: false,
        bf: profile({ v, p_roll: 45, tpa_rate: 0, anti_gravity_gain: 0 }),
      },
      new Vector3(0, 30, 0),
      { speed: 0, alt: 0, az: 0 },
    );
    for (let i = 0; i < 60; i++) s.step({ roll: 0.2 });
    const error = (s.setpoint[2] - s.sensor[2]) / rad;
    assert(Math.abs(error) > 0.01);
    near(s.terms[0][2], (error * 0.032029 * 45) / 1000);
    s.throttle = 0.5;
    mixFirmware(s, [0, 0, 0.1], 1, 0.2);
    const split =
      (s.outputs[1] + s.outputs[2] - s.outputs[0] - s.outputs[3]) / 4;
    near(split, 0.1 * (1 - s.tune.idle));
  }
});
test("Copter thrust linearization inverts at both spin limits and throughout the range", () => {
  for (const e of [-1, 0, 0.5, 0.65, 1]) {
    const c = alternate("ap", { MOT_THST_EXPO: e }).values;
    for (let j = 0; j <= 100; j++)
      near(copterThrust(c, copterDrive(c, j / 100)), j / 100);
  }
});
test("Identical setups replay exactly. Changing the game preset alters measured response at equal target", () => {
  const a = purchase(account(), factory(), { frame: "frame-1" }).equipped;
  const run = (altTune) => record({ ...a, bf: null, altTune }, 0, true, 0.48);
  const first = run(starter("ap")),
    second = run(alternate("ap"));
  assert.deepEqual(first, run(starter("ap")));
  const u = summary(first, true),
    v = summary(second, true);
  // The acceleration-limited stick ramp no longer clips either mixer.
  // At 48% stick with the default 20 µs dead zone, a 400 µs
  // half-span maps to 172/380. Apply the tagged Copter expo curve.
  const stick = (0.48 * 400 - 20) / (400 - 20);
  // Acro adds a few degrees per second while it catches up the angle.
  for (const r of [first, second])
    near(r[300].target, 360 * 0.7 * stick / (1 - 0.3 * stick), 3);
  near(u.rise, 34 * 1000 * dt);
  // Measured from receiver-compensated hover, see RESPONSE.md.
  near(v.rise, 41 * 1000 * dt);
  near(u.overshoot, 23.76, 0.01);
  near(v.overshoot, 16.13, 0.01);
  assert.equal(u.clip, 0);
  assert.equal(v.clip, 0);
});

test("Owned models recover their own stack, video system and firmware after switching", () => {
  const halo = fit({ frame: "frame-1", fc: "fc-1-2", vtx: "vtx-4" });
  const a = purchase(account(), factory(), halo);
  a.next.pending = false;
  const tuned = {
    ...a.equipped, bf: null,
    altTune: alternate("inav", { mc_p_roll: 71 }),
  };
  const b = purchase(a.next, tuned, fit({frame: "frame-0"}));
  b.next.pending = false;
  const restored = account(JSON.parse(JSON.stringify(b.next)));
  const back = purchase(restored, b.equipped, restored.models[halo.frame]);
  assert.deepEqual(back.next.parts, halo);
  assert.equal(back.equipped.altTune.values.mc_p_roll, 71);
  assert.equal(back.equipped.video, 27);
  assert.equal(back.equipped.autoVideo, true);
  assert.equal(back.next.pending, false);
  for (const vtx of catalog.vtx) {
    const system = hardware({frame:"frame-0",vtx:vtx.id});
    assert.equal(system.settings.video,vtx.delay);
    assert.equal(system.p.camera.type,vtx.type);
  }
});
