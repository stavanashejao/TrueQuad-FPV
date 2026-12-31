// Deterministic experiments using the game's fixed-step model and real store.
import { Vector3 } from "three";
import { Flight, factory, dt, rad } from "../physics.js";
import { equip, checkout, account } from "../garage/store.js";
import { profile, current } from "../tuning/profile.js";
import { starter } from "../garage/firmware.js";
import { hardware, catalog, fit } from "../garage/parts.js";
import { scenario } from "../director.js";
import { staticBench } from "../garage/bench.js";

export function rig(parts = {}, overrides = {}, family = "bf", speed = 0, front) {
  const s = new Flight({
    ...equip(factory(), checkout(account(), parts)),
    assist: true,
    bf: family === "bf" ? profile({ v: current }) : null,
    altTune: starter(family),
    seed: 411, shear: 0, eddy: 0, gust: 0,
    ...overrides,
  }, new Vector3(0, 30, 0), { speed, az: 0, alt: 0 });
  if (front) {
    s.director = scenario({
      mode: "fixed", start: front, strength: 100, hour: 9, seed: 411, scale: 0,
    }, 0, false);
    s.refreshAir();
  }
  return s;
}
function round(x) {
  if (!Number.isFinite(x)) throw new Error("Non-finite study measurement");
  return +x.toFixed(5);
}
export const weatherHeader =
  "frame,scenario,mass_g,density_kg_m3,drift_m,height_change_m,end_V,end_A,wet_fraction,ice_fraction,end_vtx_C,first_fault";
const weather = [
  ["still", 0], ["breeze", 4], ["strong", 12], ["gale", 22],
  ["highland", 4, { elevation: 2500 }], ["heat", 4, { temp: 25 }],
  ["cold", 4, { temp: -20 }], ["humidity", 4, { humidity: 95 }],
  ["rain", 4, {}, "shower"], ["ice", 4, { temp: -20 }, "shower"],
  ["squall", 12, {}, "squall"],
];
export function weatherTrials(frames = catalog.frame) {
  const rows = [];
  for (const { id: frame } of frames) {
    for (const [name, speed, opt, front] of weather) {
      const s = rig({ frame }, opt, "bf", speed, front);
      for (let j = 0; j < 2 / dt && !s.faultEvent; j++) s.step({}, 0);
      rows.push([frame, name, ...[
        s.mass * 1000, s.rho, Math.hypot(s.p.x, s.p.z), s.p.y - 30,
        s.volts, s.amps, s.powertrain.wet, s.powertrain.ice, s.powertrain.vtx,
      ].map(round), s.faultEvent?.reason || ""]);
    }
  }
  return rows;
}

export const controlHeader =
  "group,variant,seconds,mass_g,drift_m,height_change_m,peak_tilt_deg,peak_A,peak_vibration_deg_s,end_vtx_C,wet_fraction,video_scale,control_link,first_fault";
export function investigations() {
  const rows = [];
  function trial(group, variant, seconds, {
    parts, setup, speed, family, rotors, front, throttle, idle = false,
  } = {}) {
    const manual = throttle !== undefined;
    const s = rig(parts, {
      assist: !manual, construction: setup, navigation: { bf: { rotors } },
    }, family, speed, front);
    if (manual || idle) {
      s.rps.fill(0);
      s.powertrain.speeds.fill(0);
    }
    let tilt = 0, amps = 0, vibration = 0;
    const h = idle ? .05 : dt;
    for (let i = 0; i < Math.round(seconds / h) && !s.faultEvent; i++) {
      if (idle) s.powertrain.idle(s, h, 0);
      else {
        s.step(manual ? { throttle } : {}, 0);
        tilt = Math.max(tilt, Math.acos(Math.max(-1, Math.min(1, s.up.y))) / rad);
        vibration = Math.max(vibration, Math.abs(s.vibration) / rad);
      }
      amps = Math.max(amps, s.amps);
    }
    const d = s.powertrain;
    rows.push([group, variant, ...[
      s.t + d.idleTime, s.mass * 1000, Math.hypot(s.p.x, s.p.z), s.p.y - 30,
      tilt, amps, vibration, d.vtx, d.wet, s.hw.build.signal,
    ].map(round), s.hw.build.controlOK, s.faultEvent?.reason || ""]);
  }
  for (let layup = 0; layup < 4; layup++)
    trial("frame", layup, 2, { setup: { layup }, speed: 12 });
  for (let blade = 0; blade < 3; blade++)
    trial("blade", blade, 1, { setup: { blade }, throttle: .5 });
  for (let battery = 0; battery < 3; battery++)
    trial("balance", battery, 2, { setup: { battery }, speed: 12 });
  for (let lead = 0; lead < 4; lead++)
    trial("harness", lead, 1.4, { setup: { lead }, throttle: .85 });
  for (const [name, parts] of Object.entries({
    stock: {}, microPack: { pack: "pack-3-micro-0" },
    microMotor: { motor: "motor-3-micro-0" }, liIon: { pack: "pack-0-3" },
  })) trial("power", name, 1.2, { parts, throttle: 1 });
  for (const [name, parts] of Object.entries({
    stock: {}, microFC: { fc: "fc-3-0" }, microESC: { esc: "esc-3-0" },
    miniHV: { fc: "fc-extra3-0", esc: "esc-extra3-0" },
  })) trial("stack", name, 1, { parts });
  for (const [name, rotors] of Object.entries({
    stock: {}, hand: { hand: 1 }, reversed: { reversed: 1 }, inverted: { inverted: 1 },
  })) trial("corner", name, 1.6, { rotors, throttle: .42 });
  trial("link", "stock", 1);
  trial("link", "radio", 1, { parts: { radio: "radio-3-1" } });
  trial("link", "camera", 1, { parts: { camera: "camera-3" } });
  trial("link", "shared", 1, { parts: { gps: "gps-1" }, setup: { routing: 1 } });
  for (let cover = 0; cover < 3; cover++)
    trial("squall", cover, 45, { idle: true, setup: { cover }, front: "squall" });
  for (let cover = 0; cover < 3; cover++)
    trial("idle", cover, 130, {
      idle: true, setup: { cover }, parts: { vtx: "vtx-1", power: "power-1600" },
    });
  for (let antenna = 0; antenna < 3; antenna++)
    trial("antenna", antenna, 2, { setup: { antenna }, speed: 4, front: "shower" });
  for (const family of ["bf", "inav", "ap"])
    trial("profile", family, 2, { speed: 12, family });
  return rows;
}

// A selection test only. A pair may cause a fault at power-up or in flight.
export function selectionPairs() {
  const bundles = Object.entries(catalog).map(([k, items]) =>
    items.map(x => ({ [k]: x.id })));
  bundles.push(catalog.fc.map(x => ({ fc: x.id, esc: x.id.replace("fc-", "esc-") })));
  let count = 0;
  for (let i = 0; i < bundles.length; i++) {
    for (let j = i + 1; j < bundles.length; j++) {
      for (const a of bundles[i]) for (const b of bundles[j]) {
        if (Object.keys(a).some(k => k in b)) continue;
        const selected = { ...a, ...b };
        const installed = fit(selected);
        for (const k in selected) {
          // The legacy inventory included power cards. Unsupported steps
          // must migrate to Auto while physical components stay untouched.
          let expected = selected[k];
          if (k === "power") {
            const tx = catalog.vtx.find(v => v.id === installed.vtx);
            if (!tx.powers?.some(mw => "power-" + mw === expected))
              expected = "power-auto";
          }
          if (installed[k] !== expected)
            throw new Error("Unexpected selection for " + selected[k]);
        }
        count++;
      }
    }
  }
  return count;
}

export const fitHeader = "frame,prop,mass_g,thrust_N,weight_N,thrust_weight,amps,volts,block";
export function fitTrials() {
  const rows = [];
  for (const { id: frame } of catalog.frame) for (const { id: prop } of catalog.prop) {
    const hw = hardware({ frame, prop });
    const r = staticBench(hw);
    rows.push([frame, prop, ...[
      hw.mass, r.thrust, r.weight, r.ratio, r.amps, r.volts,
    ].map(round), r.blocked]);
  }
  return rows;
}

// Short, no-contact, open-loop throttle test from rest. The angular PID
// remains active. This exercise checks bounds and early faults, not hover.
export function transients(frames = catalog.frame) {
  const results = [];
  for (const { id: frame } of frames) for (const { id: prop } of catalog.prop) {
    const s = rig({ frame, prop }, { assist: false });
    s.rps.fill(0);
    s.powertrain.speeds.fill(0);
    s.outputs.fill(0);
    for (let i = 0; i < Math.round(.35 / dt) && !s.faultEvent; i++) {
      s.step({ throttle: .6 }, 0);
      if (!Number.isFinite(s.p.lengthSq() + s.w.lengthSq() + s.volts + s.amps) ||
          Math.abs(s.q.lengthSq() - 1) > 1e-5 ||
          !s.outputs.every(x => x >= 0 && x <= 1)) {
        throw new Error("Invalid state for " + frame + " / " + prop + " at step " + i);
      }
    }
    results.push([frame, prop, round(s.p.y - 30), s.faultEvent?.reason || ""]);
  }
  return results;
}

export function csv(header, rows) {
  return [header, ...rows.map(row => row.map(value => {
    const s = String(value);
    return /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }).join(","))].join("\n") + "\n";
}
