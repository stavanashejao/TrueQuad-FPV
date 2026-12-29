// Local deterministic verification with the same Flight.step and Power used in gameplay.
// Units are in the header. Measurements are synthetic. No device access.
import { Vector3 } from "three";
import { factory, Flight, frames, dt, g, rad } from "./physics.js";
import { account, checkout, equip } from "./garage/store.js";
import { profile, current } from "./tuning/profile.js";
import { starter } from "./garage/firmware.js";
import { requestFault } from "./damage.js";
import { contact } from "./contact.js";
import { inducedSpeed } from "./wake.js";
import { AirFeedback } from "./rumble.js";
import { heatTrial } from "./heat-lab.js";
import { record, summary } from "./telemetry.js";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2] || ".";
const report = (name, rows) => {
  const fields = Object.keys(rows[0]);
  const csv = [fields.join(",")];
  for (const row of rows)
    csv.push(
      fields
        .map((k) => {
          const v = row[k];
          if (v === null) return "";
          if (typeof v === "string") return v;
          if (!Number.isFinite(v)) throw Error("Invalid " + k);
          return +v.toFixed(6);
        })
        .join(","),
    );
  writeFileSync(join(dir, name + ".csv"), csv.join("\n") + "\n");
  console.log(name, rows.length);
};
const build = (frame, video = {}) =>
  equip(factory(), checkout(account(), { frame: "frame-" + frame, ...video }));
const flights = [],
  thermal = [],
  tunes = [];
const models = {
  Apex: {},
  [current]: { bf: profile({ v: current }) },
  "4.5.5": { bf: profile({ v: "4.5.5" }) },
  INAV: { altTune: starter("inav") },
  Copter: { altTune: starter("ap") },
};
for (let i = 0; i < frames.length; i++) {
  const frame = frames[i].name;
  const parts = build(i);
  for (const [name, options] of Object.entries(models)) {
    const test = (exercise, opts = {}, input = {}, seconds = 1, wind = 0) => {
      const s = new Flight(
        { ...parts, ...options, assist: false, ...opts },
        new Vector3(0, 120, 0),
        { speed: wind, az: 0, alt: 100 },
      );
      const wake = new AirFeedback();
      let pulses = 0,
        peakWash = 0,
        peakAccel = -Infinity,
        minV = s.volts,
        peakRate = 0,
        peakCurrent = 0,
        clipped = 0,
        drift = 0,
        maxJump = 0,
        impact = 0;
      if (exercise.startsWith("fall")) {
        s.powered = false;
        s.rps.fill(0);
      }
      if (exercise === "vertical" || exercise === "moving") {
        const vi = inducedSpeed((s.mass * g) / 4, s.d, s.rho);
        s.v.set(exercise === "moving" ? vi * 1.25 : 0, -vi, 0);
      }
      if (exercise === "strike") {
        s.v.set(1, -9, 0);
        impact = contact(s, new Vector3(0, 1, 0), 0);
      }
      const ticks = Math.round(seconds / dt);
      for (let j = 0; j < ticks; j++) {
        if (j === 96 && ["bent", "stop", "bearing"].includes(exercise))
          requestFault(s, exercise, 0);
        const previous = s.volts;
        s.step(input, -500);
        if (wake.sample(s)) pulses++;
        if (j >= ticks * 0.75)
          maxJump = Math.max(maxJump, Math.abs(s.volts - previous));
        peakWash = Math.max(peakWash, s.fx.wash);
        peakAccel = Math.max(peakAccel, s.acceleration.y);
        minV = Math.min(s.volts, minV);
        peakRate = Math.max(peakRate, s.w.length() / rad);
        peakCurrent = Math.max(peakCurrent, s.amps);
        clipped += +(s.clipped || s.powertrain.limited);
        drift = Math.max(drift, Math.abs(1 - s.q.length()));
        if (
          !s.outputs.every((x) => x >= 0 && x <= 1) ||
          !s.thrust.every((x) => x >= 0 && Number.isFinite(x)) ||
          s.energy < 0 ||
          s.volts <= 0
        )
          throw Error("Out of bounds " + frame + exercise);
      }
      flights.push({
        frame,
        controller: name,
        exercise,
        seconds: s.t,
        mass_g: s.mass * 1000,
        weight_N: s.mass * g,
        dy_m: s.p.y - 120,
        vy_m_s: s.v.y,
        horizontal_m: Math.hypot(s.p.x, s.p.z),
        peak_vertical_m_s2: peakAccel,
        peak_rate_deg_s: peakRate,
        end_rate_deg_s: s.w.length() / rad,
        peak_wash_percent: peakWash * 100,
        wake_pulses: pulses,
        min_V: minV,
        peak_A: peakCurrent,
        max_late_step_V: maxJump,
        limited_percent: (100 * clipped) / ticks,
        peak_prop_loss: Math.max(...s.damage),
        peak_motor_loss: Math.max(...s.motorDamage),
        impact_m_s: impact,
        quaternion_norm_error: drift,
      });
    };
    test("hover", { assist: true }, {}, 2);
    test("heavy hover", { assist: true, weight: 130 }, {}, 2);
    test("full throttle", {}, { throttle: 1 }, 0.25);
    test("heavy throttle", { weight: 130 }, { throttle: 1 }, 0.25);
    test("zero throttle", {}, { throttle: 0 }, 0.5);
    test("low battery", { charge: 25 }, { throttle: 0.75 }, 0.5);
    test("crosswind", { gust: 0 }, {}, 1, 6);
    test("gust", { gust: 105, squall: 6 }, {}, 1.5, 6);
    for (const flow of ["vertical", "moving"]) test(flow, {}, {}, 80 * dt);
    for (const fault of ["bent", "stop", "bearing", "strike"])
      test(fault, { assist: true }, {}, 0.6);
    if (name === "Apex") {
      test("fall vacuum", { bodyOn: false, rotorOn: false }, { throttle: 0 });
      test(
        "fall heavy",
        { bodyOn: false, rotorOn: false, weight: 130 },
        { throttle: 0 },
      );
      test("fall air", {}, { throttle: 0 });
    }
  }
  const profiles = {
    reference: {},
    lowP: { p_roll: 10 },
    highP: { p_roll: 105 },
    lowD: { d_roll: 0, d_max_roll: 0 },
    noFF: { f_roll: 0 },
    noI: { i_roll: 0 },
    slowFilter: {
      gyro_lpf1_static_hz: 35,
      gyro_lpf1_dyn_min_hz: 0,
      gyro_lpf1_dyn_max_hz: 0,
    },
    delayed: {},
  };
  for (const [change, edit] of Object.entries(profiles)) {
    const bf = profile({ v: current, simplified_pids_mode: "OFF", ...edit });
    for (const key in edit)
      if (bf[key] !== edit[key]) throw Error(key + " " + bf[key]);
    const rows = record(
      {
        ...parts,
        bf,
        ...(change === "delayed" ? { processing: 7, latency: 6 } : {}),
      },
      0,
      true,
      0.48,
    );
    const m = summary(rows, true);
    if (rows.some((r) => r.height < 1))
      throw Error("Ground in tune comparison");
    tunes.push({
      frame,
      change,
      target_deg_s: rows[355].target,
      rise_ms: m.rise,
      overshoot_pct: m.overshoot,
      settle_ms: m.settling,
      error_deg_s: m.rms,
      residual_deg_s: m.residual,
      limited_pct: m.clip,
    });
  }
  for (const kit of [
    { vtx: "vtx-0", power: "power-25" },
    { vtx: "vtx-0", power: "power-1000" },
    { vtx: "vtx-2" },
  ]) {
    const o = build(i, kit);
    for (const mode of ["idle", "hover", "high"])
      for (const air of [0, 10])
        for (const temp of [0, 15, 25]) {
          const r = heatTrial(o, mode, air, temp),
            end = r.rows.at(-1);
          thermal.push({
            frame,
            vtx: o.parts.vtx,
            power: o.parts.power,
            mode,
            air_m_s: air,
            ambient_C: r.ambient,
            duration_s: end.t,
            first_limit_s: r.firstLimit,
            peak_motor_C: r.maxMotor,
            peak_esc_C: r.maxEsc,
            peak_vtx_C: r.maxVtx,
            end_pack_C: end.batteryTemp,
            end_charge_pct: 100 * end.charge,
            end_vtx_power_pct: 100 * end.video,
            end_esc_limit_pct: 100 * end.esc,
          });
        }
  }
}
report("flight-trials", flights);
report("thermal-trials", thermal);
report("tune-trials", tunes);
