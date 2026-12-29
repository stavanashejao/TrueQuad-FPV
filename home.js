// Game coordinates only, X east, -Z north, Y up. Home is the airborne
// spawn (often over water). Never use phone position or hardware protocols.
const clamp = (x, max) => Math.max(-max, Math.min(max, x));
const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
export class HomeFlight {
  constructor(sim, ground) {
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
    return this.sim.hw?.p.gps.id === "gps-2";
  }
  sample() {
    const { p, origin, v, t, weather, ext } = this.sim;
    const ap = ext?.f === "ap";
    if (!this.installed || weather.indoor || (ap && !ext.nav.fix)) {
      this.fix = null;
      this.next = t;
      return;
    }
    if (t < this.next && this.fix) return;
    this.next = t + (this.dual ? 0.1 : 0.2);
    const fix = ap
      ? ext.nav.fix
      : {
          east: p.x - origin.x,
          north: origin.z - p.z,
          height: p.y - origin.y,
          ve: v.x,
          vn: -v.z,
          up: v.y,
        };
    this.fix = {
      ...fix,
      distance: Math.hypot(fix.east, fix.north),
      speed: Math.hypot(fix.ve, fix.vn),
    };
  }
  label() {
    const f = this.fix;
    if (!this.installed) return "Fit GPS in Shop → Control";
    if (!f) return this.sim.weather.indoor ? "GPS · Indoors" : "GPS · No fix";
    const angle = Math.atan2(-f.east, -f.north) + this.sim.heading.y;
    const arrow =
      f.distance < 1
        ? "●"
        : arrows[(Math.round((angle * 4) / Math.PI) + 16) % 8];
    return (
      (this.phase || "GPS") +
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
    if (!this.fix || this.sim.crashStopped || !this.sim.powered) return false;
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
      !this.fix ||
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
