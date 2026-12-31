import { Vector3 as V } from "three";

// A bounded convected wake history. A sample describes one volume of moving
// air, not a discrete vortex or a computed circulation field. All distances m.
const period = 1 / 120,
  history = 0.25;
const limit = (x) => Math.max(0, Math.min(1, x));
export function inducedSpeed(thrust, d, rho) {
  return Math.sqrt(Math.max(0, thrust) / (2 * rho * Math.PI * (d / 2) ** 2));
}
export class Wake {
  constructor(d, seed = 419) {
    this.d = d;
    this.seed = seed >>> 0;
    this.next = 0;
    this.write = 0;
    this.samples = Array.from(
      { length: 4 * Math.ceil(history / period) },
      () => ({
        p: new V(),
        dir: new V(),
        wind: new V(),
        t: -Infinity,
        vi: 0,
        source: 0,
        evaluated: NaN,
        distance: 0,
        radius2: 0,
        spread: 0,
      }),
    );
    this.externalFlow = new Float64Array(4);
    this.exposure = new Float64Array(4);
    this.amplitude = new Float64Array(4);
    this.hubs = Array.from({ length: 4 }, () => new V());
    this.shed = false;
    this.nearby = new Array(this.samples.length);
    this.nearbyCount = 0;
    this.prepared = NaN;
  }
  start(t) {
    this.shed = t + 1e-9 >= this.next;
    if (this.shed) {
      // A wake created during a mid-flight retune starts at the current
      // time. Never catch up missed emissions at the 480 Hz solver rate.
      if (t - this.next >= period) this.next = t;
      this.next += period;
    }
  }
  emit(i, p, up, wind, t, vi) {
    if (!this.shed) return;
    const seg = this.samples[this.write++ % this.samples.length];
    seg.p.copy(p);
    seg.dir.copy(up);
    seg.wind.copy(wind);
    seg.t = t;
    seg.evaluated = NaN;
    seg.vi = vi;
    seg.source = i;
  }
  // All four hubs share the same vertical rejection test. Only carry
  // packets that could intersect at least one hub into the inner loop.
  prepare(t) {
    const d = this.d;
    let low = Infinity, high = -Infinity;
    for (const hub of this.hubs) {
      low = Math.min(low, hub.y);
      high = Math.max(high, hub.y);
    }
    this.prepared = t;
    this.nearbyCount = 0;
    for (const seg of this.samples) {
      const age = t - seg.t;
      if (age > history || age < period * 1.5 || seg.vi < 0.08) continue;
      // A packet convects once per tick, regardless of which hub encounters
      // it. Keep hub coordinates and summation order unchanged for replay.
      if (seg.evaluated !== t) {
        const travel = age * seg.vi;
        const ratio = travel / (4 * d);
        seg.distance = travel * (1 + 0.22 * (1 - Math.exp(-ratio)));
        // Core spreading weakens older rings. Account for separation
        // from the tilted axis when projecting the induced velocity.
        const radius = 0.53 * d + 0.13 * seg.distance;
        seg.core = d * Math.sqrt(.15**2 + .20*age);
        seg.radius2 = radius * radius;
        seg.spread = (1 + ratio) ** 2;
        seg.evaluated = t;
      }
      const offset = -seg.wind.y * age + seg.distance * seg.dir.y;
      const bottom = low - seg.p.y + offset;
      const top = high - seg.p.y + offset;
      const nearest = Math.max(0, bottom, -top);
      if (nearest * nearest <= 12 * seg.radius2 + 1e-10)
        this.nearby[this.nearbyCount++] = seg;
    }
  }
  // Moving down a rotor wake near its convection speed increases the overlap
  // with old samples. Crossflow and rapid changes in attitude move it away.
  encounter(i, p, t, up, vi, h, localEnvelope, cross = true) {
    const d = this.d;
    let own = 0,
      other = 0,
      air = 0;
    const prepared = this.prepared === t && this.hubs[i] === p;
    const list = prepared ? this.nearby : this.samples;
    const count = prepared ? this.nearbyCount : list.length;
    if (!prepared) this.prepare(t);
    for (let index = 0; index < count; index++) {
      const seg = list[index];
      if (seg.evaluated !== t) continue;
      const age = t - seg.t;
      const distance = seg.distance;
      const y = p.y - seg.p.y - seg.wind.y * age + distance * seg.dir.y;
      // A packet already beyond the outer kernel vertically cannot
      // contribute, even if it is centered exactly beneath this hub.
      if (y * y > 12 * seg.radius2) continue;
      const x = p.x - seg.p.x - seg.wind.x * age + distance * seg.dir.x;
      const z = p.z - seg.p.z - seg.wind.z * age + distance * seg.dir.z;
      const norm2 = x * x + y * y + z * z;
      const r2 = norm2 / seg.radius2;
      if (cross && seg.source !== i && r2 < 12) {
        // The assigned circulation is a proxy using the induced speed and
        // distance shed per packet. Project both ring components onto the receiving shaft.
        const zeta = x * seg.dir.x + y * seg.dir.y + z * seg.dir.z;
        const radial = Math.sqrt(
          Math.max(0, norm2 - zeta * zeta),
        );
        const gamma = (seg.vi * seg.vi * period) / seg.spread;
        air +=
          ringAxial(radial, zeta, 0.5 * d, gamma, seg.core,seg.dir.dot(up),
            radial>1e-8?(x*up.x+y*up.y+z*up.z-zeta*seg.dir.dot(up))/radial:0);
      }
      if (r2 > 12) continue;
      const axial = (x*up.x+y*up.y+z*up.z)**2/seg.radius2;
      const mean = discOverlap(r2, axial, .25*d*d/seg.radius2);
      const alignment = Math.max(0, seg.dir.dot(up));
      const overlap =
        (mean * alignment * period * seg.vi) /
        d /
        seg.spread;
      if (seg.source === i) own += overlap;
      else if (cross) other += overlap;
    }
    this.externalFlow[i] +=
      (1 - Math.exp(-h / Math.max(0.025, d / vi))) *
      (Math.max(-vi * 0.3, Math.min(vi * 0.3, air)) - this.externalFlow[i]);
    const target = limit(
      localEnvelope * (1 - Math.exp(-own * 2.6)) +
        0.45 * (1 - Math.exp(-other * 1.4)),
    );
    const time = Math.max(0.008, d / Math.max(vi, 0.6));
    // During escape, entrained flow clears over a longer interval.
    const clearing=target<this.exposure[i]?1+this.exposure[i]:1;
    this.exposure[i] += (1 - Math.exp(-h / (time*clearing))) * (target - this.exposure[i]);
    // A separate noise stream prevents changes in the wake from resampling the gyro.
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    const decay = Math.exp(-h / (2 * time));
    this.amplitude[i] =
      decay * this.amplitude[i] +
      Math.sqrt(3 * (1 - decay ** 2)) * (this.seed / 2147483648 - 1);
    return this.exposure[i];
  }
}

// Regularized circular filament projected onto a receiving shaft. Both
// kernels depend only on cos(theta). Integrate over [0, pi] by 12-point
// Gauss-Legendre, evaluating reflected nodes together. The old 12-point
// full-circle midpoint rule repeated six cosines and missed the near core.
// Values are cos((1+x)pi/2) and w/2 for the six negative Legendre roots.
const azimuth = [
  0.9995805585427681, 0.9886793973997658, 0.9353899810114457,
  0.7971480302878088, 0.5461726500440457, 0.19544990129661527,
];
const weights = [
  0.023587668193255706, 0.05346966299765953, 0.08003916427167321,
  0.10158371336153287, 0.1167462682691773, 0.12457352290670134,
];
// Circulation in m²/s. All lengths in metres. Result in m/s.
export function ringAxial(r, z, radius, circulation, core, axial = 1, radial = 0) {
  const base = r * r + radius * radius + z * z + core * core;
  const scale = 2 * r * radius;
  const a = radius * axial;
  const b = z * radial - r * axial;
  let sum = 0;
  for (let j = 0; j < 6; j++) {
    const c = azimuth[j];
    const u = base - scale * c;
    const v = base + scale * c;
    sum += weights[j] * (
      (a + b * c) / (u * Math.sqrt(u)) +
      (a - b * c) / (v * Math.sqrt(v))
    );
  }
  return 0.5 * circulation * radius * sum;
}

// Mean of a Gaussian packet over a circular receiving rotor. In-plane
// separation² and disc radius² are normalized by the packet width².
// Uniform samples in squared radius integrate area. Build once, off the
// physics tick. The packet width always exceeds the receiving radius.
const stride=12*16+1;
const discMean=new Float32Array(17*stride);
for(let k=0;k<=16;k++)for(let j=0;j<stride;j++){
  let sum=0;
  for(let r=0;r<8;r++){
    const v=k*(r+.5)/128;
    const a=2*Math.sqrt(v*j/16);
    for(let i=0;i<8;i++)sum+=Math.exp(-v-j/16+a*Math.cos(Math.PI*(i+.5)/8));
  }
  discMean[k*stride+j]=sum/64;
}
export function discOverlap(total, axial, radius2){
  const x=Math.min(stride-1,16*Math.max(0,total-axial));
  const z=Math.min(16,16*radius2);
  const i=Math.min(stride-2,Math.floor(x)), k=Math.min(15,Math.floor(z));
  const a=k*stride+i, b=a+stride;
  const low=discMean[a]+(x-i)*(discMean[a+1]-discMean[a]);
  const high=discMean[b]+(x-i)*(discMean[b+1]-discMean[b]);
  return Math.exp(-axial)*(low+(z-k)*(high-low));
}

// External disturbance in g for the controlled two-vehicle lab pass.
// Fit to Neural-Swarm small/small random walk 04, 0.2–0.7 m below.
// No scaling from the measured pair to an arbitrary rotor or self-wake.
export function downwashDeficit(metres){
  return .25175062*Math.exp(-((metres/.08343707)**2));
}
