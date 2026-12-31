// Replay decoded Fawkes commands, never measured rates.
import { Flight, factory, rad, dt } from "../physics.js";
import { current } from "../tuning/profile.js";
import { Vector3 } from "three";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { basename } from "node:path";
import { fitDrive } from "../personal-drive.js";
const personalDrive = process.env.DRIVE_CSV
  ? fitDrive(readFileSync(process.env.DRIVE_CSV, "utf8"), {
      frame: 5,
      poles: 14,
      cells: 6,
      voltage: 3.7,
    }).drive
  : null;
// Freeze a separately screened lift correction before scoring further flights.
const liftFactor = Number(process.env.CHECK_LIFT);
if (liftFactor)
  assert(personalDrive && liftFactor >= 0.65 && liftFactor <= 1.55);
const axes = ["roll", "pitch", "yaw"];
const slots = [2, 0, 1];
function settings(file) {
  const header = readFileSync(file).subarray(0, 9000).toString("latin1");
  const field = (k) =>
    header
      .match(new RegExp("^H " + k + ":([^\\n]+)", "m"))[1]
      .split(",")
      .map(Number);
  const high = field("blackbox_high_resolution")[0];
  assert(high === 0 || high === 1);
  const scale = high ? 10 : 1;
  for (const [name, value] of Object.entries({
    rates_type: 3,
    rc_smoothing_rx_smoothed: 150,
    thr_expo: 0,
    thr_hover: 0,
    thr_mid: 0,
  }))
    assert.equal(field(name)[0], value);
  const bf = {
    v: current,
    rates_type: "ACTUAL",
    simplified_pids_mode: "OFF",
    min_check: 1000,
    deadband: 0,
    yaw_deadband: 0,
  };
  for (const k of [
    "thr_mid",
    "thr_hover",
    "thr_expo",
    "rc_smoothing_auto_factor",
    "rc_smoothing_auto_factor_throttle",
    "tpa_rate",
    "tpa_breakpoint",
    "feedforward_smooth_factor",
    "feedforward_boost",
    "d_max_gain",
    "d_max_advance",
    "motor_idle",
    "feedforward_jitter_factor",
    "anti_gravity_gain",
    "iterm_relax_cutoff",
    "dyn_notch_min_hz",
    "dyn_notch_max_hz",
    "dyn_notch_q",
    "dyn_notch_count",
  ])
    bf[k] = field(k)[0];
  for (const [i, a] of axes.entries()) {
    const gains = field(a + "PID");
    for (const [j, k] of ["p", "i", "d"].entries()) bf[k + "_" + a] = gains[j];
    for (const [k, name] of Object.entries({
      rc_rate: "rc_rates",
      srate: "rates",
      expo: "rc_expo",
    }))
      bf[a + "_" + k] = field(name)[i];
    bf["d_max_" + a] = field("d_max")[i];
    bf["f_" + a] = field("ff_weight")[i];
  }
  for (const group of ["gyro", "dterm"]) {
    for (const n of [1, 2]) {
      const key = group + "_lpf" + n;
      bf[key + "_type"] = ["PT1", "BIQUAD", "PT2", "PT3"][
        field(key + "_type")[0]
      ];
      bf[key + "_static_hz"] = field(key + "_static_hz")[0];
      for (const suffix of ["hz", "cutoff"])
        bf["gyro_notch" + n + "_" + suffix] = field("gyro_notch_" + suffix)[
          n - 1
        ];
    }
    const [low, high] = field(group + "_lpf1_dyn_hz");
    bf[group + "_lpf1_dyn_min_hz"] = low;
    bf[group + "_lpf1_dyn_max_hz"] = high;
  }
  return {
    bf,
    scale,
    divisors: axes.map(
      (a) =>
        scale * (500 - field(a === "yaw" ? "yaw_deadband" : "deadband")[0]),
    ),
  };
}
function samples(file, divisors, scale) {
  const [head, ...rows] = readFileSync(file, "utf8").trim().split("\n");
  const fields = head.split(",").map((s) => s.trim());
  const indices = [
    "time (us)",
    ...["rcCommand", "setpoint", "gyroADC"].flatMap((k) =>
      Array.from(
        { length: k === "gyroADC" ? 3 : 4 },
        (_, i) => k + "[" + i + "]",
      ),
    ),
  ].map((k) => fields.indexOf(k));
  assert(fields.at(-5).startsWith("flightModeFlags"));
  assert(indices.every((i) => i >= 0));
  return rows.map((line) => {
    const row = line.split(",");
    const [time, r, p, y, t, sr, sp, sy, st, gr, gp, gy] = indices.map((i) =>
      Number(row[i]),
    );
    // This decoder calls mask bit 0 ANGLE_MODE. Betaflight logs
    // rcModeActivationMask, where bit 0 alone means ARM only.
    return {
      acro: row.at(-5).trim() === "ANGLE_MODE",
      time,
      input: {
        roll: r / divisors[0],
        pitch: p / divisors[1],
        yaw: y / divisors[2],
        throttle: t / (1000 * scale) - 1,
      },
      target: [sr / scale, sp / scale, sy / scale],
      gyro: [gr / scale, gp / scale, gy / scale],
      throttle: st / 1000,
    };
  });
}
assert(process.argv.length > 2, "Pass decoded Fawkes .bbl paths");
console.log(
  "log,model,windows,scored_ticks,roll_rmse_dps,pitch_rmse_dps,yaw_rmse_dps,command_roll_rmse_dps,command_pitch_rmse_dps,command_yaw_rmse_dps,throttle_rmse,recorded_roll_rms,recorded_pitch_rms,recorded_yaw_rms",
);
for (const file of process.argv.slice(2)) {
  const { bf, divisors, scale } = settings(file);
  const rows = samples(file.replace(/\.bbl$/, ".01.csv"), divisors, scale);
  const windows = [];
  let start = 1;
  for (let i = 1; i < rows.length; i++) {
    const gap = rows[i].time - rows[i - 1].time;
    if (
      !rows[i].acro ||
      gap <= 0 ||
      gap > 2500 ||
      rows[i].input.throttle < 0.08
    ) {
      start = i + 1;
      continue;
    }
    if (
      rows[start]?.acro &&
      i > start &&
      rows[i].time - rows[start].time >= 1250000
    ) {
      windows.push(start);
      start = i + 1;
    }
  }
  assert(windows.length > 0);
  for (const [model, extra] of Object.entries(
    personalDrive
      ? {
          personal: { packetMode: 2, personalDrive },
          ...(liftFactor
            ? {
                twin: {
                  packetMode: 2,
                  personalDrive: { ...personalDrive, liftFactor },
                },
              }
            : {}),
        }
      : {
          legacy: { packetMode: 0 },
          receiver: { packetMode: 2 },
          fitted: { packetMode: 2, fawkesDrive: true },
        },
  )) {
    const sums = new Float64Array(10);
    let ticks = 0;
    for (const start of windows) {
      const sim = new Flight(
        {
          ...factory(),
          frame: 5,
          assist: false,
          aid: 0,
          bf,
          rcLag: 0,
          jitter: 0,
          ...extra,
        },
        new Vector3(0, 100, 0),
      );
      let j = start;
      for (let k = 0; k < 600; k++) {
        const stamp = rows[start].time + k * dt * 1e6;
        while (rows[j + 1].time <= stamp) j++;
        sim.step(rows[j].input);
        // The command is sampled at the start. Motion is evaluated at the end.
        const command = rows[j];
        let end = j;
        while (end + 1 < rows.length && rows[end + 1].time <= stamp + dt * 1e6)
          end++;
        const actual = rows[end];
        if (k < 120) continue;

        for (const [i, slot] of slots.entries()) {
          sums[i] += (-sim.w.getComponent(slot) / rad - actual.gyro[i]) ** 2;
          sums[3 + i] += (-sim.setpoint[slot] / rad - command.target[i]) ** 2;
          sums[7 + i] += actual.gyro[i] ** 2;
        }
        sums[6] += (sim.throttle - command.throttle) ** 2;
        ticks++;
      }
    }
    assert(sums.every(Number.isFinite));
    console.log(
      [
        basename(file),
        model,
        windows.length,
        ticks,
        ...Array.from(sums, (v) => Math.sqrt(v / ticks).toFixed(5)),
      ].join(","),
    );
  }
}
