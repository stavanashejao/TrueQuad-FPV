// Shared trial flights for test-modes*.js.
import { Vector3 } from "three";
import { Flight, factory, dt } from "../physics.js";
import { HomeFlight } from "../home.js";
import { Failsafe, copterLanding } from "../failsafe.js";
import { flyFlip } from "../flight-flip.js";
import { account, checkout, equip } from "../garage/store.js";
import { restoreTune } from "../tuning/presets.js";
import { modeSettings } from "../flight-controls.js";

export const center = { pitch: 0, roll: 0, yaw: 0, lift: 0 };
export const builds = {};
export function craft(f, mode, set = {}, { wind = 0, high = 40, range = 0, flow = false, gps = true, ground = () => 0 } = {}) {
  const o = { ...(builds[f] ??= restoreTune(equip(factory(), checkout(account(), { frame: "frame-0", gps: "gps-2" })), f)),
    ...modeSettings(mode), windOn: wind > 0, gust: 0, extensions: { [f]: { ...set } } };
  const s = new Flight(o, new Vector3(0, high, 0), { speed: wind, az: 0.6, alt: 0 });
  Object.assign(s.o, modeSettings(mode));
  s.armed = true;
  s.origin.set(0, 0, 0);
  s.hw = { ...s.hw, range, flow };
  s.powertrain.idleTime = 40;
  const home = new HomeFlight(s, () => 0), safe = new Failsafe(s, home);
  if (!gps) { home.rx.sample = () => {}; home.rx.locked = false; home.rx.sats = 0; home.sample(); }
  let silent = 0;
  const track = [], notes = [];
  return {
    s, home, safe, track, notes,
    run(seconds, input = center, link = true) {
      for (let i = 0; i < seconds / dt; i++) {
        silent = link ? 0 : silent + dt;
        const wish = typeof input === "function" ? input(s) : input;
        const command = silent > 0.25 ? { ...center, lift: -1, throttle: 0 } : wish;
        if (safe.step(command, silent, dt) === "drop") s.armed = s.powered = false;
        const m = safe.take();
        if (m) notes.push(m[0]);
        const info = { floor: ground(s.p.x, s.p.z), ceiling: Infinity, wall: Infinity, wx: 0, wz: 0 };
        const fly = (order) => home.step(s.armed ? order ?? command : { ...center, throttle: 0, lift: -1 }, info);
        if (s.flip) flyFlip(s, fly, dt); else safe.fly(fly);
        if (s.p.y < info.floor + 0.05) { s.p.y = info.floor + 0.05; s.v.set(0, 0, 0); s.landed = true; }
        if (i % 48 === 0) track.push([s.p.x, s.p.y, s.p.z, s.heading.y * 3]);
      }
      return this;
    },
  };
}
export const apart = (a, b) => Math.max(...a.map((p, i) => Math.hypot(...p.map((x, k) => x - (b[i]?.[k] ?? 0)))));
export const push = (k, v) => ({ ...center, [k]: v });
export const slope = (x, z) => Math.max(0, -z * 0.08);

// What each group of settings is flown through.
const flights = {
  climb: (q) => q.run(1).run(1.5, push("lift", 0.3)).run(1.5, push("lift", 1)).run(2.5).run(1.5, push("lift", -1)).run(2),
  move: (q) => q.run(2).run(0.8, push("pitch", 0.04)).run(2.5, push("pitch", 1)).run(7).run(0.25, push("roll", 0.6)).run(3),
  turn: (q) => { q.s.armYaw = 1; return q.run(1).run(1, { ...center, yaw: 0.4 }).run(1).run(2, push("pitch", 0.5)).run(2); },
  lost: (q) => q.run(1.5, push("pitch", 0.5)).run(4, center, false).run(3).run(2, push("roll", 0.4)),
  gone: (q) => q.run(1).run(16, center, false),
};
export const plans = {
  bf: {
    headfree: ["turn", 5, 1], alt_hold_climb_rate: ["climb", 4, 20], alt_hold_deadband: ["climb", 4, 50],
    pos_hold_deadband: ["move", 5, 0], poshold_position_source: ["move", 5, 2], ap_max_velocity: ["move", 5, 1500],
    poshold_opticalflow_max_range: ["move", 5, 100, { high: 2, range: 4, flow: true, gps: false, wind: 5 }],
    ap_max_angle: ["move", 5, 12, { set: { ap_max_velocity: 2000 } }],
    ap_altitude_p: ["climb", 4, 4], ap_altitude_i: ["climb", 4, 200], ap_altitude_d: ["climb", 4, 5],
    ap_position_p: ["move", 5, 120, { wind: 9 }], ap_position_i: ["move", 5, 0, { wind: 9 }], ap_position_d: ["move", 5, 8],
    failsafe_procedure: ["lost", 4, 0], failsafe_delay: ["lost", 4, 45], failsafe_recovery_delay: ["lost", 4, 45, { set: { failsafe_procedure: 0, failsafe_throttle: 1200 } }],
    failsafe_landing_time: ["gone", 4, 2, { set: { failsafe_procedure: 0, failsafe_throttle: 1250 }, high: 300 }],
    failsafe_throttle: ["gone", 4, 1300, { set: { failsafe_procedure: 0 }, high: 300 }],
    failsafe_stick_threshold: ["lost", 4, 50, { set: { failsafe_procedure: 0, failsafe_throttle: 1200 } }],
    ap_max_distance_from_home: ["move", 5, 4], ap_geofence_action: ["move", 5, 1, { set: { ap_max_distance_from_home: 4 } }],
  },
  inav: {
    headfree: ["turn", 4, 1], heading_hold: ["turn", 4, 1, { wind: 9 }],
    nav_mc_heading_p: ["turn", 4, 5, { set: { heading_hold: 1 }, kick: true }], heading_hold_rate_limit: ["turn", 4, 10, { set: { heading_hold: 1 }, kick: true }],
    nav_mc_manual_climb_rate: ["climb", 4, 500], alt_hold_deadband: ["climb", 4, 200], nav_max_altitude: ["climb", 4, 4050],
    nav_user_control_mode: ["move", 5, 1], nav_manual_speed: ["move", 5, 300, { set: { nav_user_control_mode: 1 } }],
    pos_hold_deadband: ["move", 5, 40], nav_mc_bank_angle: ["move", 5, 15, { set: { nav_user_control_mode: 1 } }],
    nav_mc_pos_z_p: ["climb", 4, 200], nav_mc_vel_z_p: ["climb", 4, 20], nav_mc_vel_z_i: ["climb", 4, 250],
    nav_mc_pos_xy_p: ["move", 5, 200], nav_mc_vel_xy_p: ["move", 5, 10], nav_mc_vel_xy_i: ["move", 5, 100, { wind: 8 }],
    nav_mc_braking_speed_threshold: ["move", 5, 1000, { light: true }],
    nav_mc_braking_disengage_speed: ["move", 5, 900], nav_mc_braking_timeout: ["move", 5, 150],
    nav_mc_braking_boost_factor: ["move", 5, 0], nav_mc_braking_boost_timeout: ["move", 5, 0],
    nav_mc_braking_boost_speed_threshold: ["move", 5, 1000, { light: true }], nav_mc_braking_bank_angle: ["move", 5, 15],
    terrain_follow: ["move", 5, 1, { high: 2, range: 4, ground: slope }],
    nav_max_terrain_follow_alt: ["move", 5, 300, { set: { terrain_follow: 1 }, high: 2, range: 4, ground: slope }],
    failsafe_procedure: ["lost", 4, 1], failsafe_delay: ["lost", 4, 25], failsafe_recovery_delay: ["lost", 4, 45],
    failsafe_off_delay: ["gone", 4, 20, { high: 3, power: true }], failsafe_stick_threshold: ["lost", 4, 300],
    failsafe_min_distance: ["lost", 4, 30000, { set: { failsafe_procedure: 2 } }],
    failsafe_min_distance_procedure: ["lost", 4, 0, { set: { failsafe_procedure: 2, failsafe_min_distance: 30000 } }],
    nav_emerg_landing_speed: ["gone", 4, 150, { high: 200 }],
  },
  ap: {
    SIMPLE_MODE: ["turn", 5, 1], PILOT_SPEED_UP: ["climb", 4, 400], PILOT_SPEED_DN: ["climb", 4, 80],
    PILOT_ACCEL_Z: ["climb", 4, 60], THR_DZ: ["climb", 4, 250], PILOT_TKOFF_ALT: ["climb", 4, 500, { high: 0.1, ground0: true }],
    LOIT_SPEED: ["move", 6, 200], LOIT_ACC_MAX: ["move", 6, 110], LOIT_ANG_MAX: ["move", 6, 8],
    LOIT_BRK_ACCEL: ["move", 6, 30], LOIT_BRK_JERK: ["move", 6, 5000], LOIT_BRK_DELAY: ["move", 6, 0],
    PHLD_BRAKE_RATE: ["move", 5, 4], PHLD_BRAKE_ANGLE: ["move", 5, 4500, { set: { PHLD_BRAKE_RATE: 12 }, angle: 4500 }],
    CIRCLE_RADIUS: ["move", 8, 400], CIRCLE_RATE: ["move", 8, -40], LAND_ALT_LOW: ["gone", 9, 3000, { land: true }],
    PSC_POSZ_P: ["climb", 4, 3], PSC_VELZ_P: ["climb", 4, 1], PSC_ACCZ_I: ["climb", 4, 0],
    PSC_POSXY_P: ["move", 8, 2], PSC_VELXY_P: ["move", 6, 0.3], PSC_VELXY_I: ["move", 5, 0.02, { wind: 8 }],
    SURFTRAK_MODE: ["move", 6, 0, { high: 2, range: 6, ground: slope }],
    FS_THR_ENABLE: ["gone", 4, 3],
    FENCE_ENABLE: ["move", 6, 1, { set: { FENCE_RADIUS: 30, FENCE_ALT_MAX: 20 } }],
    FENCE_TYPE: ["move", 6, 2, { set: { FENCE_ENABLE: 1, FENCE_ALT_MAX: 20 } }],
    FENCE_ALT_MAX: ["climb", 4, 42, { set: { FENCE_ENABLE: 1 } }], FENCE_RADIUS: ["far", 6, 30, { set: { FENCE_ENABLE: 1 } }],
    FENCE_MARGIN: ["climb", 4, 9, { set: { FENCE_ENABLE: 1, FENCE_ALT_MAX: 46 } }],
    FENCE_ACTION: ["move", 6, 0, { set: { FENCE_ENABLE: 1, FENCE_ALT_MAX: 20 } }],
  },
};
flights.far = (q) => q.run(1).run(7, push("pitch", 1)).run(2);

// Largest difference between the default and a changed setting, per field.
export function sweep(f) {
  const same = [];
  for (const [k, [name, mode, value, x = {}]] of Object.entries(plans[f])) {
    const fly = (set) => {
      const q = craft(f, mode, { ...x.set, ...set }, x);
      if (x.angle) q.s.alt.axes[0].max = q.s.alt.axes[2].max = 45 * Math.PI / 180;
      if (x.ground0) q.s.landed = true;
      if (x.land) q.s.hold.landing = copterLanding(q.s.o);
      if (x.light) return q.run(2).run(0.7, push("pitch", 0.5)).run(4).track;
      if (x.kick) q.run(0.5).s.hold.course = 1;
      const out = flights[name](q);
      if (x.power) out.track.push([0, out.s.armed ? 9 : 0, 0, 0]);
      return out.track;
    };
    const d = apart(fly({}), fly({ [k]: value }));
    if (!(d > 0.12)) same.push(k + " " + d.toFixed(3));
  }
  return same;
}
