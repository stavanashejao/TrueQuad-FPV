import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { audit, flight } from "./checks/extension-audit.mjs";
import {
  clean,
  pack,
  unpack,
  registry,
  resolve,
  video,
} from "./firmware/registry.js";
import { panelFor } from "./firmware/panel.js";
import { display, screen, paint } from "./firmware/display.js";
import {
  FlightLog,
  archiveLog,
  copyLog,
  download,
  totals,
} from "./firmware/records.js";
import { current, slots } from "./tuning/profile.js";
import { specs } from "./garage/firmware.js";
import { versions } from "./tuning/profile.js";
import { canStart } from "./firmware/flight.js";
import { sample } from "./telemetry.js";
test("Every virtual systems field reaches a measured result under its test conditions", () => {
  const { results, missed } = audit();
  assert.deepEqual(missed, []);
  assert.equal(results.length, 927);
  assert.equal(results.filter((r) => r[2] === "derived").length, 1);
});
test("Both control editors expose normalized, persistent values for all 926 inputs", () => {
  const dom = new JSDOM("<main></main>"),
    root = dom.window.document.querySelector("main");
  let count = 0;
  for (const f of ["bf", "ap", "inav"]) {
    const panel = panelFor(f, {});
    root.innerHTML = panel.markup();
    const controls = new Map(
      [...root.querySelectorAll("[data-option]")].map((el) => [
        el.dataset.option,
        el,
      ]),
    );
    const configured = resolve(f);
    for (const [key, [seed, l, h]] of Object.entries(registry[f])) {
      assert(!Object.hasOwn(f === "bf" ? versions[current] : specs[f], key));
      const el = controls.get(key);
      if (key === "VTX_FREQ") {
        assert(!el && root.querySelector("[data-freq]"));
        continue;
      }
      assert(el, key);
      assert(el.validity.valid, key);
      assert.equal(el.value, String(configured[key]), key);
      const next =
        typeof seed === "string"
          ? "CINE"
          : Array.isArray(l)
            ? configured[key]
              ? 0
              : 1
            : configured[key] === l
              ? h
              : l;
      el.value = String(next);
      assert(el.validity.valid, key);
      assert(panel.change(el), key);
      assert.equal(panel.draft[f][key], next, key);
      count++;
    }
    assert.deepEqual(
      clean(JSON.parse(JSON.stringify(panel.draft))),
      panel.draft,
    );
  }
  assert.equal(count, 926);
  dom.window.close();
});
test("Synthetic OSD changes preserve motion, clocks, sensor history and PID state in flight", () => {
  for (const f of ["bf", "ap", "inav"]) {
    const a = flight(f, {}),
      b = flight(f, { overlay: 1 });
    for (let i = 0; i < 240; i++) {
      const sticks = { pitch: 0.14, roll: i < 70 ? 0.18 : 0, throttle: 0.45 };
      a.step(sticks);
      b.step(sticks);
      if (i === 96) a.retune({ extensions: { [f]: { overlay: 1 } } });
      if (i === 125) b.retune({ extensions: { [f]: { overlay: 0 } } });
      if (i % 24 === 0) assert.deepEqual(sample(a), sample(b), f + " at " + i);
    }
    assert(display(a).length > 0);
    assert.equal(display(b).length, 0);
  }
});
test("Screen fields obey profile bits, HD X, clip bounds and half-open PWM ranges", () => {
  for (let n = 0; n <= 65535; n++) assert.equal(pack(...unpack(n)), n);
  const c = resolve("ap", {
    OSD1_CHAN_MAX: 1500,
    OSD2_ENABLE: 1,
    OSD2_CHAN_MIN: 1500,
  });
  assert.equal(screen(c), "OSD2_");
  c.pwm = 1499;
  assert.equal(screen(c), "OSD1_");
  const s = flight("bf", {
    overlay: 1,
    osd_profile: 2,
    osd_ah_pos: pack(42, 19, 1),
  });
  assert(!display(s).some((w) => w.key === "ah"));
  s.ext.c.osd_profile = 1;
  assert.equal(display(s).find((w) => w.key === "ah").x, 42 / 64);
  assert.deepEqual(
    clean({
      ap: { OSD1_ALTITUDE_X: 600, VTX_FREQ: 123, anything: 7 },
      bf: { pilot_name: '<x>"' },
    }),
    { ap: { OSD1_ALTITUDE_X: 59 }, bf: { pilot_name: "x" } },
  );
});
test("Profiles choose the matching cell count in preference to the next available fallback", () => {
  const bank = slots(null, current);
  bank.cellProfiles = [6, 0, 4, 0];
  bank.data.PID[2].p_roll = 80;
  const s = flight(
    "bf",
    { auto_profile_cell_count: 6 },
    { banks: { [current]: bank } },
  );
  assert.equal(s.o.banks[current].PID, 2);
  assert.equal(s.o.bf.p_roll, 80);
  assert.equal(bank.PID, 0);
  s.retune({ noise: 4 });
  assert.equal(s.o.bf.p_roll, 80);
});
test("Virtual VTX power affects electrical load. ADC scale cannot change physical charge", () => {
  assert.equal(
    video(resolve("ap", { video: 1, VTX_BAND: 4, VTX_CHANNEL: 7 }), "ap").mhz,
    5917,
  );
  const a = flight("bf", { video: 1, vtx_power: 1 }),
    b = flight("bf", { video: 1, vtx_power: 7 }),
    d = flight("bf", { video: 1, vtx_power: 7, ibata_scale: 800 });
  for (let i = 0; i < 150; i++)
    for (const s of [a, b, d]) s.step({ throttle: 0.45 });
  assert(b.powertrain.videoWatts > a.powertrain.videoWatts);
  assert.equal(b.energy, d.energy);
  assert.equal(b.meter.used / 2, d.meter.used);
});
test("Blackbox sampling and flags change export, bounded storage and Android handoff", () => {
  const s = flight("bf", {
    blackbox_sample_rate: 2,
    blackbox_disable_rc: 1,
    blackbox_disable_gyro: 1,
    stats_min_armed_time_s: 3,
  });
  const log = new FlightLog(8);
  for (let i = 0; i < 80; i++) {
    s.step({ roll: 0.3 });
    log.push(s, true);
  }
  assert.equal(log.total, 20);
  assert.equal(log.view().length, 8);
  assert(!("gyro" in log.view()[0]));
  assert(!("rc" in log.view()[0]));
  assert("motors" in log.view()[0]);
  assert.deepEqual(totals(s), {});
  const store = [];
  for (let i = 0; i < 5; i++) archiveLog(log, { LOG_MAX_FILES: 2 }, store);
  assert.equal(store.length, 2);
  let payload;
  try {
    globalThis.ApexPhotos = {
      saveTelemetry(x) {
        payload = JSON.parse(x);
      },
    };
    download(log);
  } finally {
    delete globalThis.ApexPhotos;
  }
  assert(payload.synthetic);
  assert.equal(payload.samples.length, 8);
});
test("Navigation sensor artifacts leave true motion intact and the ready check respects tilt", () => {
  const a = flight("ap", { overlay: 1 }),
    b = flight("ap", { SIM_GPS_GLITCH_X: 3, SIM_BARO_GLITCH: 5 });
  for (let i = 0; i < 180; i++) {
    a.step({ throttle: 0.48 });
    b.step({ throttle: 0.48 });
  }
  assert.equal(a.p.distanceTo(b.p), 0);
  assert(Math.abs(b.ext.nav.fix.north - a.ext.nav.fix.north - 3) < 1e-6);
  assert.equal(b.ext.nav.alt - a.ext.nav.alt, 5);
  const f = flight("bf", { small_angle: 10 });
  f.q.setFromAxisAngle(f.up.set(1, 0, 0), 0.3);
  assert(!canStart(f));
});
test("Ready uses board inclination, including before the first gyro sample", () => {
  for (const f of ["bf", "inav"]) {
    const s = flight(f, { small_angle: 15 });
    const key = "align_board_pitch";
    if (f === "bf") s.retune({ bf: { ...s.o.bf, [key]: 20 } });
    else
      s.retune({
        altTune: {
          ...s.o.altTune,
          values: { ...s.o.altTune.values, [key]: 200 },
        },
      });
    assert(!canStart(s), f);
    s.ext.c.small_angle = 25;
    assert(canStart(s), f);
  }
  const c = resolve("ap", { OSD1_ENABLE: 1, OSD4_ENABLE: 1 });
  assert.equal(screen(c), "OSD4_");
});
test("INAV logs the requested powered idle interval separately from flight and replay", () => {
  for (const seconds of [-1, 0, 1, 3]) {
    const s = flight("inav", { blackbox_arm_control: seconds });
    const log = new FlightLog();
    log.push(s, false);
    assert.equal(log.total, seconds < 0 ? 1 : 0);
    s.step({ throttle: 0.5 });
    log.push(s, true);
    const before = sample(s),
      n = log.total,
      temp = s.powertrain.temp.slice();
    log.finish(s);
    log.finish(s);
    const post = log.view().slice(n);
    assert.equal(post.length, Math.max(0, seconds) * 20);
    assert.deepEqual(sample(s), before);
    assert.deepEqual(s.powertrain.temp, temp);
    if (seconds > 0) {
      assert.equal(post.at(-1).armed, false);
      assert.deepEqual(post.at(-1).rpm, [0, 0, 0, 0]);
      assert(post.at(-1).bat[1] > post[0].bat[1]);
      assert(Math.abs(post.at(-1).time - s.t - seconds) < 1e-6);
    }
  }
});
test("Android 1.5 can copy synthetic logs without a native JSON file picker", async () => {
  const dom = new JSDOM("<main></main>");
  const root = dom.window.document.querySelector("main");
  const json = JSON.stringify({ synthetic: true, samples: [{ time: 0.1 }] });
  let written;
  copyLog(root, json, {
    writeText: async (text) => {
      written = text;
    },
  });
  assert.equal(written, undefined);
  await root.querySelector("button").onclick();
  assert.equal(written, json);
  copyLog(root, json, undefined);
  assert.equal(root.querySelectorAll("textarea").length, 1);
  await root.querySelector("button").onclick();
  const text = root.querySelector("textarea");
  assert(text.readOnly);
  assert.equal(text.value.slice(text.selectionStart, text.selectionEnd), json);
  dom.window.close();
});

test("The firmware reticle replaces the default sight only while visible", () => {
  const dom = new JSDOM("<div></div>");
  const root = dom.window.document.querySelector("div");
  for (const f of ["bf", "inav", "ap"]) {
    const s = flight(f, { overlay: 1 });
    s.step({ throttle: 0.5 });
    paint(root, s);
    assert(root.classList.contains("hasReticle"), f);
    s.ext.c.overlay = 0;
    paint(root, s);
    assert(!root.classList.contains("hasReticle"));
  }
  dom.window.close();
});
