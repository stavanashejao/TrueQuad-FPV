// Altitude and position hold the way flight controllers do them: from a
// drifting barometer and an intermittent GPS fix, never from the true pose.
// Gains, climb rates and the lean bound are simulator values. The default
// climb rates follow the firmware defaults (see FIRMWARE.md).
import { randomSource } from "./firmware/sensors.js";
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const g = 9.80665;
// Betaflight alt_hold_climb_rate 50, INAV nav_mc_manual_climb_rate 200 cm/s,
// Copter PILOT_SPEED_UP 250 cm/s.
export const climbRates = { bf: 5, inav: 2, ap: 2.5, basic: 3 };
const family = (s) => (s.o.bf ? "bf" : (s.o.altTune?.family ?? "basic"));

export class Hold {
  constructor(seed = 6215) {
    this.random = randomSource(seed >>> 0);
    this.noise = 0;
    this.reset();
  }
  // Called on every mode change. Nothing from an earlier hold carries over.
  reset() {
    this.target = null;
    this.climbI = 0;
    this.anchor = null;
    this.ix = this.iz = 0;
    this.fix = null;
    this.dx = this.dz = 0;
    this.locked = false;
  }
  // Vertical acceleration demand, m/s². lift is the spring-centred stick.
  climb(s, lift, h) {
    // About 8 cm of wandering barometer noise on top of the heat and
    // airflow errors kept by the power model.
    this.noise += (-this.noise * h) / 1.5 + this.random() * 0.16 * Math.sqrt(h);
    const nav = s.ext?.f === "ap" ? s.ext.nav : null;
    const height = nav
      ? nav.alt + this.noise
      : s.p.y - s.origin.y + (s.powertrain.baroError ?? 0) + this.noise;
    const rate = climbRates[family(s)], stick = Math.abs(lift);
    let wanted;
    if (stick > 0.1) {
      wanted = (Math.sign(lift) * rate * (stick - 0.1)) / 0.9;
      this.target = null;
    } else {
      // Stop first, then hold the height where the quad came to rest.
      if (this.target === null && Math.abs(s.v.y) < 0.35) this.target = height;
      wanted = this.target === null ? 0 : clamp(1.1 * (this.target - height), -rate, rate);
    }
    const error = wanted - s.v.y;
    this.climbI = clamp(this.climbI + 1.2 * error * h, -4, 4);
    return clamp(4 * error + this.climbI, -0.7 * g, 1.5 * g);
  }
  // Forward and right lean in radians, or null without a usable position.
  lean(s, pitch, roll, h) {
    const fix = s.homeFix;
    this.locked = !!fix && (s.satCount ?? 0) >= 6;
    if (!this.locked) {
      this.anchor = null;
      this.ix = this.iz = 0;
      return null;
    }
    // Carry the last fix forward with the inertial velocity.
    if (fix !== this.fix) {
      this.fix = fix;
      this.dx = this.dz = 0;
    }
    this.dx += s.v.x * h;
    this.dz += s.v.z * h;
    const x = fix.east + this.dx, z = -fix.north + this.dz;
    if (Math.hypot(pitch, roll) > 0.05) {
      // The pilot leans the quad directly. Wind trim fades slowly.
      this.anchor = null;
      const keep = Math.exp(-h / 3);
      this.ix *= keep;
      this.iz *= keep;
      return null;
    }
    const speed = Math.hypot(s.v.x, s.v.z);
    if (!this.anchor && speed < 0.8) this.anchor = [x, z];
    let vx = 0, vz = 0;
    if (this.anchor) {
      vx = this.anchor[0] - x;
      vz = this.anchor[1] - z;
      const far = Math.max(1, Math.hypot(vx, vz) / 3);
      vx /= far;
      vz /= far;
    }
    const ex = vx - s.v.x, ez = vz - s.v.z;
    if (speed < 6) {
      this.ix = clamp(this.ix + 0.9 * ex * h, -7, 7);
      this.iz = clamp(this.iz + 0.9 * ez * h, -7, 7);
    }
    let ax = 1.9 * ex + this.ix, az = 1.9 * ez + this.iz;
    const over = Math.max(1, Math.hypot(ax, az) / (g * Math.tan(0.61)));
    ax /= over;
    az /= over;
    const c = Math.cos(s.heading.y), d = Math.sin(s.heading.y);
    return [Math.atan((-ax * d - az * c) / g), Math.atan((ax * c - az * d) / g)];
  }
}
