// Altitude, position and speed hold the way flight controllers do them: from a
// drifting barometer, an intermittent GPS fix, a rangefinder or an optical
// flow camera, never from the true pose. Limits, speeds and delays use the
// firmware settings in firmware/nav-settings.js. Firmware gains scale the
// simulator gains, so a default value flies the reference tune.
import { randomSource } from "./firmware/sensors.js";
import { resolve } from "./firmware/registry.js";
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const g = 9.80665, rad = Math.PI / 180;
const family = (s) => (s.o.bf ? "bf" : (s.o.altTune?.family ?? "basic"));
// hold numbers beyond the saved 0-3 family.
export const LOITER = 4, BRAKE = 5, CIRCLE = 6, LAND = 7;

const base = {
  up: 3, down: 3, dead: 0.1, accZ: Infinity, zp: 1, zv: 1, zi: 1,
  xp: 1, xv: 1, xi: 1, lean: 35, deadXY: 0.05, stick: "angle", speed: 7.5,
  ceiling: 0, radius: 0, follow: 0, takeoff: 0, gps: true, flow: true,
  flowRange: 4, landFast: 1.5, landSlow: 0.5, landLow: 7,
};
// One set of units for all families: m, s, degrees and multiples of default.
export function holdSettings(f, raw) {
  if (f === "basic") return base;
  const c = resolve(f, raw);
  if (f === "bf") return {
    ...base,
    up: c.alt_hold_climb_rate / 10, down: c.alt_hold_climb_rate / 10,
    dead: c.alt_hold_deadband / 100,
    zp: c.ap_altitude_p / 30, zv: c.ap_altitude_d / 30, zi: c.ap_altitude_i / 30,
    xp: c.ap_position_p / 30, xv: c.ap_position_d / 30, xi: c.ap_position_i / 30,
    lean: c.ap_max_angle, deadXY: c.pos_hold_deadband / 100,
    // Current Betaflight turns the stick into a target speed.
    stick: "speed", speed: c.ap_max_velocity / 100,
    gps: c.poshold_position_source !== 2, flow: c.poshold_position_source !== 1,
    flowRange: c.poshold_opticalflow_max_range / 100,
    simple: +c.headfree,
  };
  if (f === "inav") return {
    ...base,
    up: c.nav_mc_manual_climb_rate / 100, down: c.nav_mc_manual_climb_rate / 100,
    dead: c.alt_hold_deadband / 500,
    zp: c.nav_mc_pos_z_p / 50, zv: c.nav_mc_vel_z_p / 100, zi: c.nav_mc_vel_z_i / 50,
    xp: c.nav_mc_pos_xy_p / 65, xv: c.nav_mc_vel_xy_p / 40, xi: c.nav_mc_vel_xy_i / 15,
    lean: c.nav_mc_bank_angle, deadXY: c.pos_hold_deadband / 500,
    stick: c.nav_user_control_mode ? "speed" : "angle", speed: c.nav_manual_speed / 100,
    ceiling: c.nav_max_altitude / 100,
    follow: c.terrain_follow ? Math.max(0.1, c.nav_max_terrain_follow_alt / 100) : 0,
    brake: {
      above: c.nav_mc_braking_speed_threshold / 100,
      until: c.nav_mc_braking_disengage_speed / 100,
      time: c.nav_mc_braking_timeout / 1000,
      boost: c.nav_mc_braking_boost_factor / 100,
      boostTime: c.nav_mc_braking_boost_timeout / 1000,
      boostAbove: c.nav_mc_braking_boost_speed_threshold / 100,
      lean: c.nav_mc_braking_bank_angle,
    },
    simple: +c.headfree,
    heading: c.heading_hold ? c.nav_mc_heading_p / 60 : 0,
    headingRate: c.heading_hold_rate_limit,
  };
  return {
    ...base,
    up: c.PILOT_SPEED_UP / 100, down: (c.PILOT_SPEED_DN || c.PILOT_SPEED_UP) / 100,
    dead: c.THR_DZ / 500, accZ: c.PILOT_ACCEL_Z / 100, takeoff: c.PILOT_TKOFF_ALT / 100,
    zp: c.PSC_POSZ_P, zv: c.PSC_VELZ_P / 5, zi: c.PSC_ACCZ_I,
    xp: c.PSC_POSXY_P, xv: c.PSC_VELXY_P / 2, xi: c.PSC_VELXY_I,
    lean: 0, deadXY: 0.04, speed: c.LOIT_SPEED / 100,
    loiter: {
      acc: c.LOIT_ACC_MAX / 100, lean: c.LOIT_ANG_MAX, brake: c.LOIT_BRK_ACCEL / 100,
      jerk: c.LOIT_BRK_JERK / 100, delay: c.LOIT_BRK_DELAY,
    },
    // PosHold leans back no further and no faster than this.
    brakeLean: c.PHLD_BRAKE_ANGLE / 100, brakeTurn: c.PHLD_BRAKE_RATE,
    circle: c.CIRCLE_RADIUS / 100, circleRate: c.CIRCLE_RATE,
    landLow: c.LAND_ALT_LOW / 100,
    follow: c.SURFTRAK_MODE ? Infinity : 0,
    ceiling: c.FENCE_ENABLE && c.FENCE_TYPE & 1 ? c.FENCE_ALT_MAX - c.FENCE_MARGIN : 0,
    radius: c.FENCE_ENABLE && c.FENCE_TYPE & 2 ? c.FENCE_RADIUS - c.FENCE_MARGIN : 0,
    simple: c.SIMPLE_MODE,
  };
}
export const climbRates = { bf: 5, inav: 2, ap: 2.5, basic: 3 };

// Headfree and Simple: the stick points the way the quad faced when armed.
// Super simple: away from the launch point, whichever way the nose looks.
export function pilotFrame(s, kind, pitch, roll) {
  const fix = s.homeFix;
  const front = kind === 2 && fix && fix.distance > 10
    ? Math.atan2(-fix.east, fix.north) : (s.armYaw ?? 0);
  const turn = s.heading.y - front, c = Math.cos(turn), d = Math.sin(turn);
  return [pitch * c - roll * d, pitch * d + roll * c];
}

export class Hold {
  constructor(seed = 6215) {
    this.random = randomSource(seed >>> 0);
    this.noise = 0;
    this.gap = Infinity;
    this.settings = base;
    this.reset();
  }
  // Called on every mode change. Nothing from an earlier hold carries over.
  reset() {
    this.target = null;
    this.climbI = 0;
    this.wanted = null;
    this.source = null;
    this.lifting = false;
    this.anchor = null;
    this.ix = this.iz = 0;
    this.fix = null;
    this.dx = this.dz = 0;
    this.drift = [0, 0];
    this.locked = false;
    this.place = "";
    this.glide = null;
    this.idle = 0;
    this.braking = 0;
    this.released = 0;
    this.flew = false;
    this.back = [0, 0];
    this.circle = null;
    this.yaw = null;
    this.course = null;
    this.landing = null;
  }
  read(s) {
    const f = family(s), raw = s.o.extensions?.[f];
    if (f !== this.family || raw !== this.raw) {
      this.family = f;
      this.raw = raw;
      this.settings = holdSettings(f, raw);
    }
    return this.settings;
  }
  ranged(s) {
    return this.gap <= (s.hw?.range ?? 0) && s.up.y > 0.8;
  }
  altitude(s) {
    const nav = s.ext?.f === "ap" ? s.ext.nav : null;
    return nav ? nav.alt + this.noise
      : s.p.y - s.origin.y + (s.powertrain.baroError ?? 0) + this.noise;
  }
  // Vertical acceleration demand, m/s². lift is the spring-centred stick.
  climb(s, lift, h) {
    const c = this.read(s);
    // About 8 cm of wandering barometer noise on top of the heat and
    // airflow errors kept by the power model.
    this.noise += (-this.noise * h) / 1.5 + this.random() * 0.16 * Math.sqrt(h);
    const ranged = this.ranged(s), above = this.altitude(s);
    const follow = c.follow && ranged && !this.landing;
    const height = follow ? this.gap : above;
    const source = follow ? "ground" : "air", stick = Math.abs(lift);
    if (source !== this.source) {
      this.source = source;
      this.target = null;
    }
    let wanted;
    if (s.landed) this.ready = true;
    else if (this.ready) {
      this.ready = false;
      this.lifting = c.takeoff > 0 && lift > 0;
    }
    if (this.landing) {
      const land = this.landing, left = ranged ? this.gap : above;
      wanted = -(left > land.low ? land.fast : land.slow);
      this.target = null;
    } else if (this.lifting && above < c.takeoff && lift > -c.dead) {
      wanted = Math.min(c.up, 0.4 + 1.5 * (c.takeoff - above));
      this.target = c.takeoff;
    } else if (stick > c.dead) {
      this.lifting = false;
      wanted = (lift > 0 ? c.up : -c.down) * (stick - c.dead) / (1 - c.dead);
      this.target = null;
    } else {
      this.lifting = false;
      // Stop first, then hold the height where the quad came to rest.
      if (this.target === null && Math.abs(s.v.y) < 0.35) this.target = height;
      if (follow && this.target !== null) this.target = Math.min(this.target, c.follow);
      wanted = this.target === null ? 0
        : clamp(1.1 * c.zp * (this.target - height), -c.down, c.up);
    }
    if (c.ceiling) wanted = Math.min(wanted, Math.max(-1, c.ceiling - above));
    if (this.wanted === null) this.wanted = s.v.y;
    this.wanted += clamp(wanted - this.wanted, -c.accZ * h, c.accZ * h);
    const error = this.wanted - s.v.y;
    this.climbI = clamp(this.climbI + 1.2 * c.zi * error * h, -4, 4);
    return clamp(4 * c.zv * error + this.climbI, -0.7 * g, 1.5 * g);
  }
  // Estimated place east and south of launch, or null.
  position(s, c, h) {
    const fix = s.homeFix;
    const gps = c.gps && !!fix && (s.satCount ?? 0) >= 6;
    // A flow camera needs the ground in view, and light to see it by.
    const flow = c.flow && !!s.hw?.flow && s.up.y > 0.75 && !s.dark &&
      this.gap < Math.min(c.flowRange, s.hw.range || 2.5);
    const place = gps ? "gps" : flow ? "flow" : "";
    if (place !== this.place) {
      this.place = place;
      this.anchor = this.circle = this.glide = null;
      this.drift.fill(0);
      this.fix = null;
    }
    if (gps) {
      // Carry the last fix forward with the inertial velocity.
      if (fix !== this.fix) {
        this.fix = fix;
        this.dx = this.dz = 0;
      }
      this.dx += s.v.x * h;
      this.dz += s.v.z * h;
      return [fix.east + this.dx, -fix.north + this.dz];
    }
    if (flow) {
      for (let i = 0; i < 2; i++) this.drift[i] += this.random() * 0.03 * Math.sqrt(h);
      return [s.p.x - s.origin.x + this.drift[0], s.p.z - s.origin.z + this.drift[1]];
    }
    return null;
  }
  // Forward and right lean in radians, or null when the pilot leans the quad.
  lean(s, pitch, roll, h) {
    const c = this.read(s), kind = s.o.hold, at = this.position(s, c, h);
    this.locked = !!at;
    this.yaw = null;
    if (!at) {
      this.anchor = null;
      this.ix = this.iz = 0;
      return null;
    }
    const [x, z] = at, v = s.v, speed = Math.hypot(v.x, v.z);
    const cos = Math.cos(s.heading.y), sin = Math.sin(s.heading.y);
    const most = (c.lean || (s.alt?.axes[0].max ?? 30 * rad) / rad);
    const size = Math.hypot(pitch, roll);
    const auto = kind === BRAKE || kind === CIRCLE;
    const mode = kind === LOITER || kind === LAND ? "loiter" : c.stick;
    const pushed = !auto && size > c.deadXY;
    let vx = 0, vz = 0, ax = 0, az = 0, limit = most, turn = Infinity, sharp = 1;
    const settle = (reach) => {
      vx = (this.anchor[0] - x) * c.xp;
      vz = (this.anchor[1] - z) * c.xp;
      const far = Math.max(1, Math.hypot(vx, vz) / reach);
      vx /= far;
      vz /= far;
    };
    if (pushed && mode === "angle") {
      // The pilot leans the quad directly. Wind trim fades slowly.
      this.anchor = null;
      this.flew = true;
      this.braking = this.released = 0;
      const keep = Math.exp(-h / 3);
      this.ix *= keep;
      this.iz *= keep;
      this.back[0] = pitch * (s.alt?.axes[0].max ?? 0.8);
      this.back[1] = roll * (s.alt?.axes[2].max ?? 0.8);
      return null;
    }
    if (kind === CIRCLE) {
      const radius = Math.max(c.circle, 0);
      this.circle ??= {
        x: x - sin * radius, z: z - cos * radius, radius, rate: 0,
        angle: Math.atan2(sin, cos), goal: c.circleRate * rad,
      };
      const q = this.circle;
      // Pitch changes the radius and roll the rate, as in Copter 4.6.
      q.radius = Math.max(0, q.radius - pitch * 2 * h);
      q.goal = clamp(q.goal + roll * 15 * rad * h, -90 * rad, 90 * rad);
      // Keep the centripetal lean within the aircraft's limit.
      const most = Math.sqrt(g * Math.tan(20 * rad) / Math.max(1, q.radius));
      q.rate += clamp(clamp(q.goal, -most, most) - q.rate, -0.15 * h, 0.15 * h);
      q.angle -= q.rate * h;
      const px = Math.sin(q.angle), pz = Math.cos(q.angle);
      this.anchor = [q.x + px * q.radius, q.z + pz * q.radius];
      settle(4);
      vx -= q.rate * q.radius * pz;
      vz += q.rate * q.radius * px;
      ax = -px * q.rate ** 2 * q.radius;
      az = -pz * q.rate ** 2 * q.radius;
      if (q.radius > 0.5) this.yaw = Math.atan2(px, pz);
      else this.yawRate = -q.rate;
    } else if (kind === BRAKE) {
      if (!this.anchor && speed < 0.5) this.anchor = [x, z];
      if (this.anchor) settle(3);
      else sharp = 1.6;
    } else if (mode === "loiter") {
      const l = c.loiter ?? { acc: 5, lean: 0, brake: 2.5, jerk: 5, delay: 0.5 };
      const pull = Math.min(l.acc, g * Math.tan((l.lean || most * 2 / 3) * rad));
      const top = kind === LAND ? 2 : c.speed;
      const go = (this.glide ??= { x: v.x, z: v.z, brake: 0 });
      if (pushed) {
        this.idle = 0;
        go.brake = 0;
        this.anchor = null;
        ax = (-pitch * sin + roll * cos) * pull;
        az = (-pitch * cos - roll * sin) * pull;
      } else this.idle += h;
      if (!this.anchor) {
        // Its own drag makes full stick settle at the chosen speed.
        ax -= pull * go.x / top;
        az -= pull * go.z / top;
        const now = Math.hypot(go.x, go.z);
        if (!pushed && this.idle > l.delay && now > 0) {
          go.brake = Math.min(l.brake, go.brake + l.jerk * h);
          const slow = Math.min(go.brake, now / h);
          ax -= slow * go.x / now;
          az -= slow * go.z / now;
        }
        go.x += ax * h;
        go.z += az * h;
        if (!pushed && Math.hypot(go.x, go.z) < 0.15 && speed < 0.8) this.anchor = [x, z];
        vx = go.x;
        vz = go.z;
      }
      if (this.anchor) {
        go.x = v.x;
        go.z = v.z;
        settle(2);
      }
    } else if (pushed) {
      this.anchor = null;
      vx = (-pitch * sin + roll * cos) * c.speed;
      vz = (-pitch * cos - roll * sin) * c.speed;
    } else if (!this.anchor) {
      this.released += h;
      const b = c.brake;
      if (b && this.flew) {
        // INAV brakes only from above a set speed. Below it, the release
        // point becomes the target and the quad swings back to it.
        if (this.released <= h * 1.5) this.braking = speed > b.above ? h : 0;
        if (this.braking && (this.braking += h) < b.time && speed > b.until) {
          if (b.boost && this.braking < b.boostTime && speed > b.boostAbove) {
            limit = b.lean;
            sharp = 1 + 0.5 * b.boost;
          }
        } else this.anchor = [x, z];
      } else {
        if (speed < 0.8) this.anchor = [x, z];
        if (c.brakeLean && this.flew) {
          limit = Math.min(limit, c.brakeLean);
          turn = c.brakeTurn * 3 * rad;
        }
      }
      if (this.anchor) this.flew = false;
    }
    if (this.anchor && !this.circle && kind !== BRAKE && mode !== "loiter") settle(3);
    if (c.radius) {
      // Ease to a stop inside the fence. Sliding along it stays possible.
      const out = Math.hypot(x, z), ex = x / (out || 1), ez = z / (out || 1);
      const most = Math.sqrt(2 * 2 * Math.max(0, c.radius - out)) - (out > c.radius ? 1 : 0);
      const push = vx * ex + vz * ez;
      if (push > most) {
        vx -= (push - most) * ex;
        vz -= (push - most) * ez;
        const ahead = Math.max(0, ax * ex + az * ez);
        ax -= ahead * ex;
        az -= ahead * ez;
        if (this.glide) Object.assign(this.glide, { x: vx, z: vz });
      }
    }
    const ex = vx - v.x, ez = vz - v.z;
    if (speed < 6 || pushed || this.circle) {
      this.ix = clamp(this.ix + 0.9 * c.xi * ex * h, -7, 7);
      this.iz = clamp(this.iz + 0.9 * c.xi * ez * h, -7, 7);
    }
    ax += 1.9 * c.xv * sharp * ex + this.ix;
    az += 1.9 * c.xv * sharp * ez + this.iz;
    const over = Math.max(1, Math.hypot(ax, az) / (g * Math.tan(limit * rad)));
    ax /= over;
    az /= over;
    const want = [Math.atan((-ax * sin - az * cos) / g), Math.atan((ax * cos - az * sin) / g)];
    for (let i = 0; i < 2; i++)
      this.back[i] = turn === Infinity ? want[i]
        : this.back[i] + clamp(want[i] - this.back[i], -turn * h, turn * h);
    return [this.back[0], this.back[1]];
  }
  // Yaw rate the hold asks for, rad/s, or null to follow the stick.
  turnRate(s, yaw) {
    if (this.yaw !== null) {
      const e = this.yaw - s.heading.y;
      return clamp(2 * Math.atan2(Math.sin(e), Math.cos(e)), -1.6, 1.6);
    }
    if (this.circle && s.o.hold === CIRCLE) return this.yawRate;
    const c = this.read(s);
    if (!c.heading || Math.abs(yaw) > 0.02) {
      this.course = null;
      return null;
    }
    this.course ??= s.heading.y;
    const e = this.course - s.heading.y, most = c.headingRate * rad;
    return clamp(3 * c.heading * Math.atan2(Math.sin(e), Math.cos(e)), -most, most);
  }
}
