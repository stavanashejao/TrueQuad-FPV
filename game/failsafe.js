// What the flight controller does when the radio link dies or the quad leaves
// its fence. Stage one holds the last input for a quarter of a second, then
// centers the sticks (rf.js). Stage two starts here after the firmware delay.
import { resolve } from "./firmware/registry.js";
import { familyOf } from "./firmware/registry.js";
import { policy } from "./navigation.js";

const names = { land: "Landing", rth: "Return to home", drop: "Motors off", none: "Keep flying" };
export function plan(o, hasFix, distance = 0) {
  const f = familyOf(o);
  if (!f) return null;
  const c = resolve(f, o.extensions?.[f]);
  if (f === "bf") {
    const kind = ["land", "drop", "rth"][c.failsafe_procedure];
    return {
      // Without a usable fix the rescue falls back to the landing.
      kind: kind === "rth" && !hasFix ? "land" : kind,
      after: c.failsafe_delay / 10, back: c.failsafe_recovery_delay / 10,
      // Betaflight lands blind: level, at one fixed throttle.
      throttle: Math.max(0, (c.failsafe_throttle - 1000) / 1000),
      most: c.failsafe_landing_time, stick: c.failsafe_stick_threshold / 100,
    };
  }
  if (f === "inav") {
    const kinds = ["land", "drop", "rth", "none"];
    const near = c.failsafe_min_distance > 0 && distance * 100 < c.failsafe_min_distance;
    const kind = kinds[near ? c.failsafe_min_distance_procedure : c.failsafe_procedure];
    return {
      kind: kind === "rth" && !hasFix ? "land" : kind,
      after: c.failsafe_delay / 10, back: c.failsafe_recovery_delay / 10,
      land: { fast: c.nav_emerg_landing_speed / 100, slow: c.nav_emerg_landing_speed / 100, low: 0 },
      most: Infinity, off: c.failsafe_off_delay / 10 || Infinity,
      stick: c.failsafe_stick_threshold / 500,
    };
  }
  if (!c.FS_THR_ENABLE) return { kind: "none", after: 1, back: 0, stick: 0 };
  return {
    kind: c.FS_THR_ENABLE === 3 || !hasFix ? "land" : "rth",
    after: 1, back: 0, land: copterLanding(o), most: Infinity, stick: 0.12,
  };
}
export function copterLanding(o) {
  const c = resolve("ap", o.extensions?.ap), r = policy(o).return ?? {};
  return {
    fast: (r.LAND_SPEED_HIGH || r.WPNAV_SPEED_DN || 150) / 100,
    slow: (r.LAND_SPEED ?? 50) / 100, low: c.LAND_ALT_LOW / 100,
  };
}
export class Failsafe {
  constructor(sim, home) {
    this.sim = sim;
    this.home = home;
    this.reset();
  }
  reset() {
    this.active = null;
    this.good = 0;
    this.fence = 0;
    this.message = null;
  }
  say(text, tone = "warning") {
    this.message = [text, tone];
  }
  take() {
    const m = this.message;
    this.message = null;
    return m;
  }
  begin(p, why) {
    const { sim, home } = this;
    this.active = { ...p, since: sim.t };
    this.good = 0;
    if (p.kind === "rth" && !home.start()) {
      this.active.kind = "land";
      this.say(why + " · " + (home.reason || "No return path") + " · Landing");
    } else this.say(why + " · " + names[this.active.kind]);
    if (this.active.kind === "land") {
      sim.hold.reset();
      sim.aid.resetBlend();
      if (this.active.throttle === undefined) sim.hold.landing = this.active.land;
    }
  }
  end(text) {
    if (this.active?.kind === "land") this.sim.hold.reset();
    this.active = null;
    if (text) this.say(text, null);
  }
  // silent: seconds since the last good radio packet.
  // Returns "drop" when the motors must stop.
  step(input, silent, h) {
    const { sim, home } = this;
    if (!sim.armed || !sim.powered) {
      if (this.active) this.reset();
      return null;
    }
    const a = this.active;
    if (a) {
      if (a.why === "link" && a.kind !== "none") {
        this.good = silent < 0.05 ? this.good + h : 0;
        const moved = Math.max(Math.abs(input.roll), Math.abs(input.pitch)) > a.stick;
        if (this.good > a.back && moved) {
          if (home.phase) home.stop();
          this.end("Link back · Pilot control");
          return null;
        }
      } else if (silent < 0.05 && (a.why === "link" ||
          Math.max(Math.abs(input.roll), Math.abs(input.pitch)) > 0.2)) {
        if (home.phase) home.stop();
        this.end(a.why === "link" ? "Link back" : "Pilot control");
        return null;
      }
      if (a.kind === "rth" && !home.phase) this.end();
      else if (a.kind === "land") {
        const spent = sim.t - a.since;
        if (spent > a.most || (a.off && spent > a.off && sim.landed)) return this.drop();
      }
      return null;
    }
    if (silent > 0.25) {
      const p = plan(sim.o, home.installed && home.ready, home.fix?.distance);
      if (p && silent >= p.after && !sim.landed) {
        if (p.kind === "drop") return this.drop("Link lost");
        this.begin({ ...p, why: "link" }, "Link lost");
      }
      return null;
    }
    return this.check();
  }
  drop(why) {
    this.active = null;
    this.say((why ? why + " · " : "Failsafe · ") + "Motors off");
    return "drop";
  }
  check() {
    const { sim, home } = this, o = sim.o, f = familyOf(o);
    if (!f || f === "inav" || sim.landed || home.phase) return null;
    const c = resolve(f, o.extensions?.[f]), fix = home.fix;
    const high = sim.p.y - sim.origin.y, far = fix?.distance ?? 0;
    let breach = 0, kind;
    if (f === "bf") {
      // Betaflight only watches the distance while it is navigating.
      if (!c.ap_max_distance_from_home || !(o.hold > 2)) return null;
      breach = far - c.ap_max_distance_from_home;
      kind = c.ap_geofence_action ? "rth" : "land";
    } else {
      if (!c.FENCE_ENABLE) return null;
      const over = c.FENCE_TYPE & 1 ? high - c.FENCE_ALT_MAX : -Infinity;
      breach = Math.max(over, c.FENCE_TYPE & 2 ? far - c.FENCE_RADIUS : -Infinity);
      kind = ["none", "rth", "land", "rth", "land"][c.FENCE_ACTION];
      // RTL needs a position. Landing always works.
      if (kind === "rth" && !home.ready) kind = c.FENCE_ACTION === 3 ? "none" : "land";
    }
    if (breach <= 0) {
      if (breach < -2) this.fence = 0;
      return null;
    }
    // After a breach the next fence stands 20 m further out.
    if (breach < this.fence) return null;
    this.fence = 20 * (Math.floor(breach / 20) + 1);
    if (kind === "none") this.say("Fence breached");
    else this.begin({ kind, why: "fence", stick: 0.2, back: 0, most: Infinity,
      land: f === "ap" ? copterLanding(o) : { fast: 1.5, slow: 0.5, low: 7 } }, "Fence breached");
    return null;
  }
  // Fly the landing through the ordinary flight controller for one tick.
  fly(step) {
    const o = this.sim.o, a = this.active;
    if (a?.kind !== "land") return step(null);
    const { assist, aid, hold } = o;
    const blind = a.throttle !== undefined;
    Object.assign(o, { assist: true, aid: 0, hold: blind ? 1 : 7 });
    try {
      step({ throttle: blind ? a.throttle : undefined, lift: 0, pitch: 0, roll: 0, yaw: 0 });
    } finally {
      Object.assign(o, { assist, aid, hold });
    }
  }
}
