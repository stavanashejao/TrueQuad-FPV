import { solar } from "./solar.js";
import { predict } from "./intelligence/models.js";
// Offline utility AI. These dimensionless preferences and synthetic weather
// envelopes are game design parameters, not measured climatology.
export const fronts = {
  breeze: ["Fair skies", 0.45, 0, 0.25, 0, 0, 0, 0, 0, 1, 0],
  cross: ["Crosswind", 1.35, 80, 0.9, 0.22, 0, 0.09, 0, -1, -1, 0],
  mist: ["Valley fog", 0.48, 25, 0.3, 0.04, 0, 1, 0, -3, 0, 0],
  thermal: ["Thermal lift", 0.86, -18, 0.6, 0.34, 0, 0.07, 0, 4, -1, 3.6],
  shower: ["Passing rain", 1.1, -34, 0.96, 0.2, -0.6, 0.45, 0.68, -3, -4, 0],
  squall: ["Squall", 1.85, 51, 1.55, 0.78, -1.85, 0.68, 1, -5, -7, 0],
};
// Columns after name: speed factor, veer (deg), gust factor, turbulence
// (m/s), vertical flow (m/s), mist, rain, temperature (K), pressure (hPa),
// updraft (m/s). A front is a target, never an instantaneous force impulse.
export const biomes = ["Alpine", "Desert", "Coast", "Field"];
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const integer = (v, d, a, b) => (Number.isInteger(v) ? clamp(v, a, b) : d);
export function directorOptions(o) {
  return {
    mode: ["off", "adaptive", "fixed", "sequence"].includes(o?.mode)
      ? o.mode
      : "off",
    start:
      typeof o?.start === "string" && Object.hasOwn(fronts, o.start)
        ? o.start
        : "breeze",
    hour: integer(o?.hour, 16, 0, 23),
    season: integer(o?.season, 0, 0, 2),
    scale: [0, 1, 60, 300].includes(o?.scale) ? o.scale : 60,
    seed: integer(o?.seed, 357, 1, 999999),
    interval: integer(o?.interval, 30, 10, 120),
    strength: integer(o?.strength, 75, 10, 100),
  };
}
export function clock(hour) {
  const mins = Math.floor(hour * 60 + 1e-7) % 1440;
  return [Math.floor(mins / 60), mins % 60]
    .map((i) => String(i).padStart(2, "0"))
    .join(":");
}
export function sunAt(hour, latitude = 0, season = 0) {
  return solar(hour, latitude, season).y;
}
function entry(s, key, reason) {
  const f = fronts[key],
    v = s.options.strength / 100;
  const factor = 0.85 + 0.3 * s.random();
  s.before = s.values.slice();
  s.target = [
    1 + (f[1] - 1) * v * factor,
    f[2] * v * factor,
    1 + (f[3] - 1) * v,
    f[4] * v * factor,
    f[5] * v * factor,
    f[6] * v,
    f[7] * v,
    f[8] * v,
    f[9] * v,
    f[10] * v * factor,
  ];
  s.phase = 0;
  s.key = key;
  s.reason = reason;
  s.history.unshift({ t: s.now, key, reason });
  s.history.length = Math.min(s.history.length, 8);
}
const quiet = [1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
export class Director {
  constructor(opts, biome = 0, now = 0, previous = null, latitude = 0) {
    const o = (this.options = directorOptions(opts));
    this.biome = integer(biome, 0, 0, 3);
    this.latitude = previous?.latitude ?? latitude;
    this.now = now;
    this.epoch = now;
    this.seed = o.seed;
    this.history = previous?.history.slice() || [];
    this.values = previous?.values.slice() || quiet.slice();
    this.phase = 0;
    this.pressure = 0;
    this.gustTime = 0;
    this.initialHour = this.options.hour;
    this.stress = 0;
    this.decideAt = now + o.interval;
    this.sampleAt = now;

    this.wet = previous?.wet ?? null;
    this.windX = previous?.windX ?? 0;
    this.windZ = previous?.windZ ?? 0;
    entry(this, o.start, "Selected starting weather");
    // At launch the scenario is already present. Mid-flight edits blend in.
    if (!previous && !now) this.phase = 1;
    this.update(0);
  }
  random() {
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  // Only the weather policy can see aircraft workload. It cannot change
  // stick commands, controller gains, damage, motor outputs or flight path.
  decide() {
    const o = this.options;
    this.decideAt = this.now + o.interval;
    if (o.mode === "sequence") {
      const keys = Object.keys(fronts).filter((k) => k !== this.key);
      return entry(
        this,
        keys[Math.floor(this.random() * keys.length)],
        "Seeded sequence",
      );
    }
    if (this.strain) {
      if (this.key !== "breeze") entry(this, "breeze", this.strain);
      else this.reason = this.strain;
      return;
    }
    const day = clamp(this.sun * 1.4),
      coast = this.biome === 2,
      arid = this.biome === 1;
    const weight = {
      breeze: 0.44,
      cross: coast ? 1.25 : 0.78,
      mist: arid ? 0.08 : 0.5 + (1 - day) * 0.95,
      thermal: day * (arid ? 1.7 : 0.92),
      shower: arid ? 0.16 : coast ? 1.22 : 0.77,
      squall: this.key === "shower" ? 0.97 : 0.21,
    };
    const climate = [
      day,
      Math.max(this.rain, this.mist),
      Number(coast),
      Number(arid),
    ];
    for (const k of Object.keys(weight))
      weight[k] *= 1 + 0.4 * predict(k, climate);
    // Seeded utility selection with a penalty on repeating a recent scene.
    let best = -1,
      choice = "breeze";
    for (const [key, w] of Object.entries(weight)) {
      if (key === this.key || !w) continue;
      const score =
        w * (0.18 + this.random()) * (this.history[1]?.key === key ? 0.4 : 1);
      if (score > best) {
        best = score;
        choice = key;
      }
    }
    entry(
      this,
      choice,
      biomes[this.biome] +
        " · " +
        (day > 0.6 ? "daylight" : "low sun") +
        " · manageable load",
    );
  }
  observe(s, floor, dt) {
    this.now = s.t;
    const o = this.options;
    if (o.mode === "adaptive") {
      const strained = s.clipped || s.powertrain.limited || s.up.y < 0.35;
      this.stress +=
        (Number(strained) - this.stress) * (1 - Math.exp(-dt / 1.5));
      if (this.now + 1e-8 >= this.sampleAt) {
        this.sampleAt = this.now + 0.25;
        const serious = Math.max(...s.damage, ...s.motorDamage) >= 0.2;
        this.strain = serious
          ? "Easing wind after component damage"
          : s.energy < 0.18
            ? "Easing wind for low charge"
            : this.stress > 0.47
              ? "Easing wind after sustained clipping or steep bank"
              : s.p.y - floor < 1.2
                ? "Easing wind close to the surface"
                : "";
        if (this.strain && this.key !== "breeze") this.decide();
      }
    }
    if (o.mode !== "fixed" && this.now + 1e-8 >= this.decideAt) this.decide();
    this.update(dt);
    s.groundWet = this.wet;
    this.windX += s.wind.x * dt;
    this.windZ += s.wind.z * dt;
  }
  update(dt) {
    this.phase = Math.min(1, this.phase + dt / 6);
    const u = this.phase ** 2 * (3 - 2 * this.phase);
    for (let i = 0; i < this.values.length; i++)
      this.values[i] = this.before[i] + (this.target[i] - this.before[i]) * u;
    const o = this.options;
    this.hour =
      (this.initialHour + ((this.now - this.epoch) * o.scale) / 3600) % 24;
    this.solar = solar(this.hour, this.latitude, o.season);
    this.sun = this.solar.y;
    [
      this.speed,
      this.turn,
      this.gust,
      this.eddy,
      this.draft,
      this.mist,
      this.rain,
      this.temp,
      this.pressure,
      this.thermal,
    ] = this.values;
    this.temp += 4 * Math.sin((Math.PI * (this.hour - 9)) / 12);
    this.humidity = Math.max(this.rain, this.mist) * 95;
    // Rain soaks the ground within a minute. Afterwards puddles shrink over
    // an hour or two of park time, sooner in sun and wind.
    this.wet ??= this.rain;
    if (this.rain > this.wet)
      this.wet += (this.rain - this.wet) * (1 - Math.exp(-dt / 25));
    else {
      const dry = (Math.max(20, o.scale) / 7200) * (0.45 + 1.7 * clamp(this.sun) + 0.35 * clamp(this.speed - 0.4));
      this.wet = Math.max(this.rain, this.wet - dt * dry);
    }
    // Cold air drains into the hollows overnight and holds mist there until
    // the sun has climbed. Rain or a fresh wind clears it.
    this.morning =
      this.hour < 12
        ? smooth(-0.22, -0.02, this.sun) *
          (1 - smooth(0.16, 0.5, this.sun)) *
          (1 - clamp(this.rain * 2)) *
          (1 - smooth(0.9, 1.5, this.speed)) *
          (this.biome === 1 ? 0.12 : 1)
        : 0;
    this.turn *= Math.PI / 180;
    this.gustTime = this.now + (o.seed % 97);
  }
}
export function scenario(opts, biome, indoor, now = 0, previous = null, latitude = 0) {
  const config = directorOptions(opts);
  return indoor || config.mode === "off"
    ? null
    : new Director(config, biome, now, previous, latitude);
}
