// Virtual link margins. Distances are ideal endpoints in metres, not field predictions.
// [FCC scenario, CE scenario, reference mW, fade span dB, recovery seconds]
import {outputMW} from "./video-supply.js";
export const videoModels = {
  "vtx-0": [4000, 4000, 1000, 32, 0],
  "vtx-1": [4800, 4800, 1600, 34, 0],
  "vtx-2": [10000, 6000, 100, 13, 0.42],
  "vtx-3": [15000, 8000, 100, 12, 0.42],
  "vtx-4": [4000, 4000, 100, 15, 0.28],
  "vtx-5": [6000, 6000, 100, 21, 0.12],
  "vtx-6": [1600, 1600, 100, 22, 0.12],
  "vtx-7": [2600, 2600, 100, 16, 0.28],
  "vtx-8": [10000, 6000, 100, 12, 0.42],
};
export const radios = {
  "ELRS 2.4 GHz": [12000, 2.4],
  "ELRS 900 MHz": [20000, 0.915],
  Crossfire: [24000, 0.868],
  "4-in-1": [1800, 2.4],
};
const unit = (x) => Math.min(1, Math.max(0, x));
const cell = 48,
  key = (x, z) => x * 65536 + z;

// Index once per park. Traverse crossed cells only, testing each solid once.
export function pathSampler(ground, boxes, trees, rocks = []) {
  const grid = new Map();
  let serial = 0;
  function add([x, y, z, w, h, d], wood = false) {
    const box = {
      min: [x - w, y - h, z - d],
      max: [x + w, y + h, z + d],
      wood,
      last: 0,
    };
    for (
      let i = Math.floor((x - w) / cell);
      i <= Math.floor((x + w) / cell);
      i++
    )
      for (
        let j = Math.floor((z - d) / cell);
        j <= Math.floor((z + d) / cell);
        j++
      ) {
        const k = key(i, j);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(box);
      }
  }
  for (const b of boxes) add(b);
  for (const tree of trees) {
    const [x, y, z, h] = tree,
      r = (tree.width ?? 0.2) * h;
    add([x, y + h * 0.59, z, r, h * 0.41, r], true);
    add([x, y + h * 0.09, z, 0.016 * h, 0.09 * h, 0.016 * h], true);
  }
  for (const [x, y, z, r] of rocks)
    add([x, y, z, 0.78 * r, 0.52 * r, 0.78 * r]);
  // A shared scratch profile avoids resampling terrain for each band.
  const heights = new Float64Array(1025);
  return function trace(a, b) {
    serial++;
    const origin = [a.x, a.y, a.z],
      v = [b.x - a.x, b.y - a.y, b.z - a.z];
    const distance = Math.hypot(...v);
    let foliage = 0,
      solid = 0,
      walls = 0,
      ridge = 0,
      buried = 0;
    let x = Math.floor(a.x / cell),
      z = Math.floor(a.z / cell);
    const sx = Math.sign(v[0]),
      sz = Math.sign(v[2]);
    let tx = sx ? ((x + (sx > 0)) * cell - a.x) / v[0] : Infinity;
    let tz = sz ? ((z + (sz > 0)) * cell - a.z) / v[2] : Infinity;
    for (;;) {
      const entries = grid.get(key(x, z));
      if (entries)
        for (const obj of entries) {
          if (obj.last === serial) continue;
          obj.last = serial;
          let lo = 0,
            hi = 1;
          for (let j = 0; j < 3; j++) {
            const l = obj.min[j] - origin[j],
              h = obj.max[j] - origin[j];
            if (!v[j]) {
              if (l > 0 || h < 0) {
                hi = -1;
                break;
              }
            } else {
              lo = Math.max(lo, (v[j] > 0 ? l : h) / v[j]);
              hi = Math.min(hi, (v[j] > 0 ? h : l) / v[j]);
            }
          }
          if (hi <= lo) continue;
          if (obj.wood) foliage += (hi - lo) * distance;
          else {
            walls++;
            solid += (hi - lo) * distance;
          }
        }
      if (Math.min(tx, tz) >= 1) break;
      if (tx < tz) {
        x += sx;
        tx += cell / Math.abs(v[0]);
      } else {
        z += sz;
        tz += cell / Math.abs(v[2]);
      }
    }
    const steps = Math.min(1024, Math.ceil(Math.hypot(v[0], v[2]) / 3));
    // ITU-R P.526-15 eq. 26. Keep the strongest normalized obstruction,
    // including near misses. Factor out wavelength for the separate links.
    let edge = -Infinity, peak = 0;
    const horizontal = Math.hypot(v[0],v[2]);
    for (let i = 1; i < steps; i++) {
      const f = i / steps,
        depth = ground(a.x + v[0] * f, a.z + v[2] * f) - (a.y + v[1] * f);
      const clearance = depth * horizontal / distance;
      heights[i]=clearance;
      const normalized = clearance * Math.sqrt(2/(distance*f*(1-f)));
      if(normalized>edge){ edge=normalized; peak=i; }
      if (depth > 0) {
        ridge = Math.max(depth, ridge);
        buried += distance / steps;
      }
    }
    const d = distance || 1;
    return {
      distance,
      foliage,
      walls,
      solid,
      ridge,
      buried,
      edge: Number.isFinite(edge) ? edge : null,
      pair: edge>0 ? isolatedPair(heights, steps, peak, distance) : null,
      dx: v[0] / d,
      dy: v[1] / d,
      dz: v[2] / d,
    };
  };
}

// ITU-R P.526-15 eq. 31, dB. Positive values of nu obscure the ray.
// asinh(x) = ln(x + sqrt(1+x^2)), also well conditioned near grazing.
export function diffraction(nu) {
  return nu <= -0.78 ? 0 : 6.9 + 20 * Math.LOG10E * Math.asinh(nu - 0.1);
}
// P.526-15 §4.3 Fig.11, distances projected along the direct path.
// Restrict to two distinct obstructions separated by a clear valley.
// Do not count adjacent samples of one ridge as multiple edges.
function isolatedPair(h, steps, peak, distance) {
  let spans=0, second=0, best=0;
  for(let i=1;i<steps;i++) {
    if(h[i]<=0) continue;
    if(i===1 || h[i-1]<=0) spans++;
    if(spans>2) return null;
  }
  if(spans!==2) return null;
  let l=peak, r=peak;
  while(l>1 && h[l-1]>0)l--;
  while(r<steps-1 && h[r+1]>0)r++;
  for(let i=1;i<steps;i++) {
    if(i>=l && i<=r) continue;
    const v=h[i]/Math.sqrt(i*(steps-i));
    if(v>best){best=v;second=i;}
  }
  const i=Math.min(peak,second), j=Math.max(peak,second);
  const ds=distance/steps, a=i*ds, b=(j-i)*ds, c=(steps-j)*ds;
  return {
    left:(h[i]-h[j]*a/(a+b))*Math.sqrt(2*(a+b)/(a*b)),
    right:(h[j]-h[i]*c/(b+c))*Math.sqrt(2*(b+c)/(b*c)),
    correction:10*Math.log10((a+b)*(b+c)/(b*distance)),
  };
}
export function terrainLoss(path, ghz) {
  if (path.edge == null) return 0;
  const k=Math.sqrt(ghz / 0.299792458), pair=path.pair;
  if(pair) {
    const l=diffraction(pair.left*k), r=diffraction(pair.right*k);
    if(l>15 && r>15) return l+r+pair.correction;
  }
  return diffraction(path.edge*k);
}

function margin(path, range, ghz, noise, rain, tilt, video = false) {
  const { distance, foliage, walls, solid } = path;
  const penetration = Math.pow(ghz / 5.8, 0.52);
  const terrain = terrainLoss(path,ghz);
  // Visual tuning only. Collision envelopes include air around branches
  // and corners. Thin cover should cost less than a full building crossing.
  // Multiple trim panels, poles or rails can occupy less material
  // than one wall. Avoid charging 11 dB for every small sliver. Keep
  // full attenuation on deep paths and leave RC propagation unchanged.
  const depth = solid / Math.max(1, walls);
  const wallCost = video && walls > 1
    ? 11 - 7 * unit(1 - depth / 3) / (1 + (distance / 55) ** 2)
    : 11;
  const shadow = video
    ? (foliage * (1.22 + rain * 0.75) + walls * wallCost + solid * 0.86) *
        penetration + terrain * 0.92
    : (foliage * (1.45 + rain * 0.85) + walls * 15 + solid * 0.95) *
        penetration + terrain;
  const ripple =
    unit(distance / 60) *
    (0.5 + 0.5 * Math.sin(distance * ghz * 0.7)) *
    (1.2 + Math.min(5, walls + foliage * 0.4));
  return (
    20 * Math.log10(range / Math.max(1, distance)) -
    shadow -
    ripple -
    noise -
    rain * distance * 0.00025 * penetration -
    tilt
  );
}

// ExpressLRS Signal Health, standard LoRa modes. Use the differences
// in sensitivity only. The game's reference distances remain scenarios.
const elrs={
  "rx-0": {hz:[250,50,150,250], dbm:[-108,-115,-112,-108]},
  "rx-1": {hz:[100,50,100,250], dbm:[-117,-120,-117,-111]},
};
export function packetProfile(id,mode=0){
  const model=elrs[id];
  if(model) return {rate:model.hz[mode], sensitivity:model.dbm[mode],
    loss:model.dbm[mode]-model.dbm[0]};
  const rate=[0,50,150,250][mode] || (id==="rx-3"?50:150);
  return {rate,sensitivity:null,loss:mode?5*Math.log10(rate/150):0};
}

// Each limit can be switched off. Range, obstacles, interference and the radio
// or VTX setup then stop mattering. Parts broken in a crash still cut the link.
export function evaluate(path, s, tx) {
  const result = budget(path, s, tx),
    { videoFree, radioFree } = s.o;
  if (videoFree === 1) {
    result.video = Math.max(s.ledger?.camera?.[0] ?? 0, s.ledger?.vtx?.[0] ?? 0) >= 1 ? 0 : 1;
    result.recovery = 0;
  }
  if (radioFree === 1) {
    result.rc = result.telemetry = s.ledger?.rx?.[0] >= 1 ? 0 : 1;
    result.backoff = 0;
  }
  return result;
}
function budget(path, s, tx) {
  const parts = s.hw?.p,
    o = s.o,
    build = s.hw?.build;
  const model = videoModels[parts?.vtx.id] ?? videoModels["vtx-0"];
  const mw = s.powertrain.videoHold > 0 ? 0 : outputMW(parts,tx);
  const ghz = tx?.mhz ? tx.mhz / 1000 : o.band === 2.4 ? 2.4 : 5.8;
  const rain = unit(s.director?.rain ?? 0);
  const tilt = s.t ? 1 - unit(Math.abs(s.up?.y ?? 1)) : 0;
  const [range, band] = radios[parts?.rx.link] ?? radios["ELRS 2.4 GHz"];
  const noise = [0, 10, 24][o.videoNoise] ?? 0;
  const polarization = [0, 3, 20][o.polarization] ?? 0;
  const antenna =
    (build?.signal ?? 1) *
    (1 - (s.ledger?.vtx[0] ?? 0)) *
    s.powertrain.videoScale;
  const reach =
    ((model[+(o.djiRegion === 1)] * Math.sqrt(mw / model[2]) * 5.8) / ghz) *
    antenna;
  const alignment = unit(
    Math.abs(
      (path.dx ?? 0) * (s.up?.x ?? 0) +
        (path.dy ?? 0) * (s.up?.y ?? 0) +
        (path.dz ?? 0) * (s.up?.z ?? 0),
    ),
  );
  const nullDb =
    unit(path.distance / 30) *
    Math.min(18, -10 * Math.log10(Math.max(0.01, 1 - alignment * alignment)));
  const air = parts?.antenna, goggles = parts?.ground;
  // Directional antennas look where the pilot faced at take-off.
  let beam = 0;
  if (goggles?.beam) {
    const way = s.armYaw ?? 0;
    const off = Math.acos(Math.max(-1, Math.min(1,
      -(path.dx ?? 0) * Math.sin(way) - (path.dz ?? 0) * Math.cos(way)))) * 180 / Math.PI;
    beam = Math.max(0, goggles.beam - 12 * (off / goggles.cone) ** 2);
  }
  const hollow = (air?.hollow ?? 1) * (goggles?.hollow ?? 1);
  // Without a capacitor the ESC switching spikes show up as analog snow.
  const spikes = parts?.vtx.type === "Analog"
    ? 2.5 * unit((s.amps ?? 0) / 80) * (1 - 2.5 * (1 - (parts.cap.calm ?? 1))) : 0;
  const reward = (air?.gain ?? 0) + (goggles?.rx ?? 0) + beam;
  const diversity = parts?.rx.id === "rx-1" && nullDb > 3;
  const packet=packetProfile(parts?.rx.id,o.packetMode);
  const videoMargin = margin(
    path,
    reach,
    ghz,
    noise + polarization + Math.max(0, spikes) - reward,
    rain,
    tilt * 7 * (air?.tilt ?? 1) + nullDb * hollow,
    true,
  );
  const radioMargin = margin(
    path,
    range,
    band,
    ([0, 12, 30][o.radioNoise] ?? 0) +
      (Math.abs(ghz - band) < 0.09 && mw > 0 ? 8 : 0),
    rain,
    tilt * 4 +
      (diversity ? 3 : nullDb) +
      packet.loss,
  );
  // A modest receiver margin for normal video power, never for pit mode.
  // Keep both ends of the fade curve fixed. Analog benefits more because
  // the snow layer progressively obscures even a partially usable picture.
  const analog = !parts || parts.vtx.type === "Analog";
  // Antenna tilt and partial shadow can coincide during a close orbit.
  // Compress their combined penalty near launch, tapering smoothly to
  // the regular link budget. Keep deep terrain and wall losses intact.
  const near = 1 / (1 + (path.distance / 55) ** 2);
  const local = Math.min(12, (tilt * 7 + nullDb) * 0.6 +
    Math.min(5, path.foliage * 0.42 + path.walls * 2));
  const reserve = mw > 1 ? (analog ? 2.35 : 1.7) + near * (2.9 + local) : 0;
  const q = unit((videoMargin + reserve) / model[3]);
  const video =
    build?.videoOK === false || !reach || s.powertrain.videoHold>0
      ? 0
      : (q + (analog ? 0.55 : 0.3) * q * (1 - q)) *
        s.powertrain.videoScale *
        (1 - (s.ledger?.camera[0] ?? 0)) *
        antenna ** 0.35;
  const lostRC = build?.controlOK === false || s.ledger?.rx?.[0]>=1;
  const telemetry =
    lostRC ? 0 : unit((radioMargin - 6) / 14);
  const backoff =
    o.rcPower === 1 && telemetry > 0.8
      ? Math.min(12, Math.max(0, radioMargin - 18))
      : 0;
  const rc =
    lostRC ? 0 : unit((radioMargin - backoff) / 14);
  return {
    video,
    rc,
    recovery: model[4],
    telemetry,
    rate: packet.rate,
    sensitivity: packet.sensitivity,
    antenna: diversity ? 2 : 1,
    backoff,
  };
}

// Fixed solver clock for packet delivery, independent of rendering and HUD.
const safe = { lift: -1, throttle: 0, pitch: 0, roll: 0, yaw: 0 };
export class ReceiverLink {
  next = 0;
  last = -Infinity;
  held = safe;
  sample = {};
  sequence = 0;
  seed = 317;
  lost = false;
  reset() {
    this.next = 0;
    this.lost = false;
    this.seed = 317;
    this.sequence = 0;
    this.last = -Infinity;
    this.held = safe;
  }
  capture(input) {
    const x = this.sample;
    x.lift = input.lift;
    x.throttle = input.throttle;
    x.pitch = input.pitch;
    x.yaw = input.yaw;
    x.roll = input.roll;
    this.held = x;
  }
  read(input, t, quality, rate = 0) {
    if (!rate && quality === 1) {
      this.last = t;
      this.lost = false;
      this.capture(input);
      this.next = t;
      return input;
    }
    if (t >= this.next) {
      const period = 1 / (rate || 100);
      this.next = (t - this.next >= period ? t : this.next) + period;
      // Correlated two-state loss. Preserve steady-state delivery probability.
      this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
      this.sequence = this.seed / 4294967296;
      const memory = Math.exp(-period / 0.018);
      this.lost =
        quality <= 0 ||
        (quality < 1 &&
          this.sequence >= quality * (1 - memory) + (this.lost ? 0 : memory));
      if (!this.lost) {
        this.capture(input);
        this.last = t;
      }
    }
    return t - this.last > 0.25 ? safe : this.held;
  }
}
