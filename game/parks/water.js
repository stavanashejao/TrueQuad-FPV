// SI throughout. The directional components live in world coordinates.
// Changing a weather preset redistributes energy, never rotates a wave
// about the map origin or resets its clock. See WATER.md for calibration.
const g = 9.81,
  tau = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
export function frequency(k, depth) {
  return Math.sqrt((g * k + (0.072 / 1000) * k * k * k) * Math.tanh(k * depth));
}
export function groupSpeed(k, depth) {
  const a = 2 * k * depth;
  return (
    ((0.5 * frequency(k, depth)) / k) *
    (1 +
      (0.144 * k * k) / (1000 * g + 0.072 * k * k) +
      (a > 50 ? 0 : a / Math.sinh(a)))
  );
}
export function refract(omega, depth) {
  let k = (omega * omega) / g;
  for (let i = 0; i < 9; i++)
    k -= (frequency(k, depth) - omega) / groupSpeed(k, depth);
  return k;
}
// USACE fetch-limited wind sea. U10 in m/s, fetch in m.
export function windSea(speed, fetch) {
  if (!(speed > 1e-8 && fetch > 0))
    return { friction: 0, height: 0, period: 0 };
  const friction = speed * Math.sqrt(0.001 * (1.1 + 0.035 * speed));
  const X = (g * fetch) / (friction * friction);
  return {
    friction,
    height: ((0.0413 * friction ** 2) / g) * Math.sqrt(X),
    period: ((0.751 * friction) / g) * Math.cbrt(X),
  };
}
export function roughness(height, length) {
  return clamp(
    1200 * height * (height / Math.max(0.01, length)) ** 4.5,
    0.00002,
    0.012,
  );
}

const bins = 8,
  count = bins + 2,
  levels = 128,
  reference = 25;
const swellLengths = [49, 29];
const waveNumber = swellLengths.map((x) => tau / x);
// Shoaling lookup for two incident periods. Integrate excess phase over
// an idealized 1:8 beach, holding frequency fixed. Rest of the map uses
// actual terrain depth to address this table. The last 12 cm are swash.
export const shelf = new Float32Array(4 * levels);
for (let j = 0; j < 2; j++) {
  const deep = waveNumber[j],
    w = frequency(deep, reference);
  let lastDepth = reference,
    last = deep,
    delta = 0;
  for (let i = levels - 1; i >= 0; i--) {
    const h = Math.max(0.12, reference * (i / (levels - 1)) ** 2);
    const k = refract(w, h);
    delta += 0.5 * (last + k - 2 * deep) * (lastDepth - h) * 8;
    shelf[i * 4 + j] = delta;
    shelf[i * 4 + j + 2] = Math.sqrt(
      groupSpeed(deep, reference) / groupSpeed(k, h),
    );
    last = k;
    lastDepth = h;
  }
}
export class WaterField {
  constructor(id, ground) {
    this.id = id;
    this.ground = ground;
    this.modes = new Float32Array(count * 4);
    this.omega = new Float64Array(count);
    this.raw = new Float64Array(count);
    this.local = {};
    this.next = -Infinity;
    this.active = false;
    const size = [2.6, 1.9, 8][id];
    for (let j = 0; j < count; j++) {
      const a = j < 2 ? [-0.37, -2.06][j] : ((j - 2) * tau) / bins + 0.14;
      const k =
        j < 2
          ? waveNumber[j]
          : tau / (size * (0.66 + (0.69 * ((j * 7) % 11)) / 10));
      this.modes[4 * j] = k * Math.cos(a);
      this.modes[4 * j + 1] = k * Math.sin(a);
      this.omega[j] = frequency(k, j < 2 ? reference : [7, 4, 16][id]);
    }
    this.setWind(0, 0);
  }
  setWind(x, z) {
    if (x === this.x && z === this.z) return;
    this.x = x;
    this.z = z;
    const u = Math.hypot(x, z);
    const sea = windSea(u, [610, 245, 8200][this.id]);
    const length = (g * sea.period ** 2) / tau;
    const a = this.modes;
    // Cap the finite bandwidth sea for stability on the adaptive wet mesh.
    this.hs = Math.min(sea.height, [0.17, 0.12, 0.36][this.id]);
    this.z0 = roughness(sea.height, length);

    let sum = 0;
    for (let j = 2; j < count; j++) {
      const k = Math.hypot(a[j * 4], a[j * 4 + 1]);
      const align = Math.max(
        0,
        (x * a[j * 4] + z * a[j * 4 + 1]) / (k * Math.max(0.001, u)),
      );
      const spread =
        align ** 3 /
        (1 + 1.5 * Math.log(Math.max(0.05, (length * k) / tau)) ** 2);
      this.raw[j] = spread;
      sum += spread ** 2;
    }
    const scale = this.hs / Math.sqrt(Math.max(1e-12, 8 * sum));
    for (let j = 2; j < count; j++) a[4 * j + 3] = scale * this.raw[j];
    a[3] = this.id === 2 ? 0.208 : 0;
    a[7] = this.id === 2 ? 0.108 : 0;
    this.time = NaN;
  }
  update(s, reset = false) {
    if (!reset && s.t + 1e-8 < this.next && s.t > this.next - 0.04) return;
    const { weather, o, director } = s,
      c = s.ext?.c;
    const angle = c?.wind
      ? ((c.SIM_WIND_DIR + 90) * Math.PI) / 180
      : weather.az + (director?.turn ?? 0) + (o.heading * Math.PI) / 180;
    const u =
      !o.windOn || weather.indoor
        ? 0
        : c?.wind
          ? c.SIM_WIND_SPD * Math.cos((c.SIM_WIND_DIR_Z * Math.PI) / 180)
          : weather.speed * o.wind * 0.01 * (director?.speed ?? 1);
    const dt = s.t - this.previous;
    const follow =
      reset || !(dt >= 0) ? 1 : -Math.expm1(-dt / [3, 2, 7][this.id]);
    this.setWind(
      this.x + follow * (u * Math.cos(angle) - this.x),
      this.z + follow * (u * Math.sin(angle) - this.z),
    );
    this.previous = s.t;
    this.next = s.t + 1 / 30;
  }
  pack(t) {
    if (t !== this.time) {
      this.time = t;
      for (let j = 0; j < count; j++)
        this.modes[4 * j + 2] =
          ((j + 1) ** 2 * 1.741 - this.omega[j] * t) % tau;
    }
    return this.modes;
  }
  height(x, z, t, bed = this.ground(x, z), out = null) {
    const a = this.pack(t);
    const depth = Math.max(0, -bed);
    const fade =
      this.id === 2
        ? smooth((Math.max(Math.abs(x), Math.abs(z)) - 1150) / 350)
        : 0;
    const f = (levels - 1) * Math.sqrt(Math.min(1, depth / reference)),
      i = Math.min(levels - 2, Math.floor(f)),
      k = i * 4,
      u = f - i;
    let y = 0,
      sx = 0,
      sz = 0,
      dy = 0,
      air = 0,
      vx = 0,
      vz = 0;
    const alt = out ? Math.max(0, out.alt ?? 0) : 0;
    for (let j = fade ? 0 : 2; j < count; j++) {
      const l = 4 * j,
        kx = a[l],
        kz = a[l + 1];
      let amp = a[l + 3],
        phase = kx * x + kz * z + a[l + 2];
      if (j < 2) {
        phase += shelf[k + j] + u * (shelf[k + j + 4] - shelf[k + j]);
        amp *=
          fade * (shelf[k + j + 2] + u * (shelf[k + j + 6] - shelf[k + j + 2]));
      }
      y += amp * Math.sin(phase);
      if (out) {
        const d = amp * Math.cos(phase);
        sx += kx * d;
        sz += kz * d;
        dy -= this.omega[j] * d;
        const fall = d * Math.exp(-Math.sqrt(kx * kx + kz * kz) * alt);
        vx += kx * fall;
        vz += kz * fall;
        air -= this.omega[j] * fall;
      }
    }
    const H = Math.sqrt(this.hs ** 2 + 0.44 * fade * fade);
    const limit = Math.min(1, (0.39 * depth) / Math.max(0.001, 0.5 * H));
    const gain = Math.max(limit, 0.24 * (1 - smooth(bed / 0.14)));
    const result = clamp(y * gain, -0.65, 0.65);
    if (out) {
      out.height = result;
      out.x = sx * gain;
      out.z = sz * gain;
      out.speed = dy * gain;
      out.air = air * gain;
      out.vx = vx * gain;
      out.vz = vz * gain;
      out.breaker =
        (1 - smooth((depth / Math.max(0.001, H) - 0.7) / 1.6)) *
        smooth(H / 0.15) *
        smooth((y / Math.max(0.001, H) + 0.04) * 2.6);
    }
    return result;
  }
  // Cache one footprint per solver tick. First-order surface offsets
  // distinguish the four hubs without another four spectral evaluations.
  prepare(s, floor) {
    this.update(s);
    const p = s.p;
    this.active = floor < 0 && p.y < 12;
    if (floor >= 0) return floor;
    this.local.alt = p.y;
    const y = this.height(
      p.x,
      p.z,
      s.t + (s.trafficClock ?? 0),
      floor,
      this.active ? this.local : null,
    );
    this.local.height = y;
    return Math.max(floor, y);
  }
  offset(p, hub) {
    return this.active
      ? this.local.x * (hub.x - p.x) + this.local.z * (hub.z - p.z)
      : 0;
  }
  couple(p, hub, wind) {
    const q = this.local;
    const h = clamp(hub.y - q.height - this.offset(p, hub), 0.03, 10);

    // Kinematic boundary condition, filtered by height above the surface.
    wind.y +=
      clamp(q.air + wind.x * q.vx + wind.z * q.vz, -2, 2) *
      (1 - smooth((h - 6) / 4));
    return wind;
  }
}
