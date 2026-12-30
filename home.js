// Local game coordinates only. X east, -Z north, Y up.
import { Receiver, skyMask, policy } from "./navigation.js";
const clamp = (x, max) => Math.max(-max, Math.min(max, x));
const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
export class HomeFlight {
  constructor(sim, ground, mask = skyMask(ground), hot = false) {
    this.rx = new Receiver(mask, hot);
    this.zero = null;
    this.sim = sim;
    this.ground = ground;
    this.phase = "";
    this.next = 0;
    this.fix = null;
    this.command = {};
    this.sample();
  }
  get installed() {
    return !!this.sim.hw?.p.gps.g;
  }
  get dual() {
    return this.sim.hw?.p.gps.hz === 10;
  }
  get ready() {
    const s = this.sim,
      p = policy(s.o);
    return (
      !!this.fix &&
      this.rx.sats >= p.min &&
      (s.o.altTune?.family !== "ap" || this.rx.hdop <= p.hdop / 100)
    );
  }
  get blocked() {
    return this.installed && policy(this.sim.o).require && !this.ready;
  }
  sample() {
    const { p, origin, v, t, ext, powertrain } = this.sim;
    const now = t + powertrain.idleTime;
    this.rx.sample(this.sim, now);
    this.sim.satCount = this.rx.sats;
    this.sim.hdop = this.rx.hdop;
    const ap = ext?.f === "ap",
      fix = ap ? ext.nav.fix : null;
    if (!this.rx.locked || (ap && !fix)) {
      this.fix = null;
      this.next = now;
      this.sim.homeFix = null;
      return;
    }
    if (now + 1e-9 < this.next && this.fix) return;
    this.next = now + 1 / this.sim.hw.p.gps.hz;
    const pos = fix ?? {
      east: p.x - origin.x,
      north: origin.z - p.z,
      height: p.y - origin.y,
      ve: v.x,
      vn: -v.z,
      up: v.y,
    };
    // Slowly varying correlated position error. Relative position cancels
    // common offset at the mat. Multipath is only a proxy.
    const sigma = (this.dual ? 0.45 : 0.65) * Math.min(5, this.rx.hdop);
    const biasX = sigma * Math.sin(now * 0.13),
      biasZ = sigma * Math.cos(now * 0.17);
    this.zero ??= [biasX, biasZ];
    const east = pos.east + biasX - this.zero[0],
      north = pos.north + biasZ - this.zero[1];
    this.fix = {
      ...pos,
      east,
      north,
      distance: Math.hypot(east, north),
      speed: Math.hypot(pos.ve, pos.vn),
    };
    this.sim.homeFix = this.fix;
  }
  label() {
    const f = this.fix;
    if (!this.installed) return "Fit GPS in Shop → Control";
    if (!f)
      return this.sim.weather.indoor
        ? "GPS · Indoors"
        : "SAT " + this.rx.sats + " · No fix";
    if (!this.ready) return "SAT " + this.rx.sats + " · Weak fix";
    const angle = Math.atan2(-f.east, -f.north) + this.sim.heading.y;
    const arrow =
      f.distance < 1
        ? "●"
        : arrows[(Math.round((angle * 4) / Math.PI) + 16) % 8];
    return (
      (this.phase || "SAT " + this.rx.sats) +
      "  " +
      arrow +
      " " +
      Math.round(f.distance) +
      " m" +
      (this.dual ? " · " + f.speed.toFixed(1) + " m/s" : "")
    );
  }
  start() {
    this.sample();
    if (!this.ready || this.sim.crashStopped || !this.sim.powered) return false;
    const { origin, p } = this.sim;
    // Sample the game heightfield once per request. Does not predict trees
    // or buildings. Keep normal impacts and battery drain during the return.
    let top = Math.max(origin.y + 6, p.y);
    const count = Math.max(1, Math.ceil(this.fix.distance / 3));
    for (let i = 0; i <= count; i++) {
      const a = i / count;
      top = Math.max(
        top,
        this.ground(p.x + (origin.x - p.x) * a, p.z + (origin.z - p.z) * a) +
          12,
      );
    }
    if (top > 970) return false;
    this.top = top;
    this.phase = "Climb";
    this.nextCommand = 0;
    this.ix = this.iz = 0;
    this.until =
      this.sim.t +
      60 +
      this.fix.distance / 3 +
      2 * (top - Math.min(origin.y, p.y));
    return true;
  }
  stop() {
    this.phase = "";
    const q = this.sim.receiver;
    q.samples.length = 0;
    q.last = {};
  }
  // Use Level inputs through the existing flight model. No pose edits or
  // forced motor speeds. The inner loop remains the pilot's chosen tune.
  update() {
    this.sample();
    const { t, p, origin, v, heading, crashStopped, powered } = this.sim;
    if (!this.phase) return;
    if (
      !this.ready ||
      crashStopped ||
      !powered ||
      (t > this.until && this.phase !== "Home")
    ) {
      this.stop();
      return;
    }
    if (t < this.nextCommand) return;
    this.nextCommand = t + 0.04;
    const { east, north, distance, speed } = this.fix;
    if (this.phase === "Climb" && p.y >= this.top - 1) this.phase = "Return";
    if (this.phase === "Return" && distance < 1.6 && speed < 1.2)
      this.phase = "Descend";
    if (
      this.phase === "Descend" &&
      distance < 1.6 &&
      Math.abs(p.y - origin.y) < 0.55 &&
      Math.abs(v.y) < 0.8
    )
      this.phase = "Home";
    if (this.phase === "Home" && distance > 4) this.phase = "Return";
    const climbing = this.phase === "Climb";
    const high = climbing || this.phase === "Return";
    const gain = climbing ? 0 : Math.min(0.62, 10 / Math.max(0.1, distance));
    // Steady wind can require a sustained small lean at the home point.
    if (!climbing && distance < 4) {
      this.ix = clamp(this.ix - east * 0.002, 0.14);
      this.iz = clamp(this.iz + north * 0.002, 0.14);
    }
    const x = -east * gain * 0.164 - v.x * 0.118 + this.ix;
    const z = north * gain * 0.164 - v.z * 0.118 + this.iz;
    const c = Math.cos(heading.y),
      s = Math.sin(heading.y);
    this.command = {
      pitch: clamp(-s * x - c * z, 0.65),
      roll: clamp(c * x - s * z, 0.65),
      yaw: 0,
      lift: clamp(
        ((high ? this.top : origin.y) - p.y) * 0.13,
        high ? 0.7 : 0.42,
      ),
    };
  }
  step(input, info) {
    const sim = this.sim;
    if (this.installed || this.phase) this.update();
    const manual = sim.o.assist;
    if (this.phase) sim.o.assist = true;
    try {
      sim.step(
        this.phase ? this.command : input,
        Math.max(info.floor, 0),
        info.ceiling,
        info.wall,
        info.wx,
        info.wz,
      );
    } finally {
      sim.o.assist = manual;
    }
  }
}
