import {slantFactor} from "./range-delay.js";
import { controls, returns, returnFields } from "./return-profile.js";
import { rotorMap } from "./garage/rotors.js";
// Simulator-only equipment and policies. Acquisition time follows the
// specific receiver configurations documented in PRESETS.md.
export const receivers = [
  ["M10 nano", 3, 56, 0.25, "M10", false, 10],
  ["M10 + compass", 11, 88, 0.62, "M10", true, 10],
  ["M8 nano", 6, 42, 0.32, "M8", false, 5],
  ["M8 + compass", 10, 66, 0.45, "M8", true, 5],
  ["M10 patch", 7, 72, 0.42, "M10", false, 10],
  ["M10 shielded + compass", 15, 98, 0.68, "M10", true, 10],
  ["M8 micro", 4, 39, 0.28, "M8", false, 5],
  ["M8 patch + compass", 14, 76, 0.59, "M8", true, 5],
];
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const family = (o) => (o.bf ? "bf" : (o.altTune?.family ?? "basic"));
const fields = {
  bf: ["gps_rescue_min_sats", 8, 5, 50],
  inav: ["gps_min_sats", 6, 5, 10],
  ap: ["Minimum satellites · Sim", 6, 4, 32],
  basic: ["Minimum satellites", 6, 4, 32],
};
export function navigation(raw) {
  const out = {};
  for (const [f, [, def, min, max]] of Object.entries(fields)) {
    const r = raw?.[f];
    if (!r) continue;
    out[f] = {
      ...(r.return ? {return:returns(f,r.return)} : {}),
      ...(r.rotors ? {rotors: rotorMap(f,r.rotors)} : {}),
      require: r.require === true,
      min: Number.isInteger(r.min) ? clamp(r.min, min, max) : def,
      hdop: Number.isInteger(r.hdop) ? clamp(r.hdop, 100, 900) : 140,
    };
  }
  return out;
}
export function policy(o) {
  const f = family(o);
  return { require: false, min: fields[f][1], hdop: 140, ...o.navigation?.[f] };
}
export function gpsEditor(o, save) {
  const gps = receivers[Number(o.parts?.gps?.split("-")[1]) - 1];
  const f = family(o),
    [label, , min, max] = fields[f],
    gate = policy(o);
  const el = document.createElement("dialog");
  el.className = "layoutEditor gpsEditor";
  document.body.append(el);
  el.innerHTML = `<form><h3>${gps?.[0] ?? "No GPS fitted"}</h3>
 <p>${gps ? (gps[5] ? "Compass fitted" : "GPS course only") + " · " + gps[6] + " Hz" : "Shop → Control → GPS"}</p>
 <label>Ground launch<select name="require"><option value="0">Allow without fix</option><option value="1">Require GPS fix</option></select></label>
 <label>${label}<input required type="number" name="min" min="${min}" max="${max}" value="${gate.min}"></label>
 ${f === "ap" ? `<label>GPS_HDOP_GOOD × 100<input type="number" required name="hdop" min="100" max="900" value="${gate.hdop}"></label>` : ""}
 ${controls(f,gate.return)}
 <p>Simulation only. A fix needs open sky. A stricter minimum can prevent launch. Indoor practice has no GPS.</p>
 <footer><button type="button">Cancel</button><button id="applyOSD">Apply</button></footer></form>`;
  const form = el.querySelector("form");
  form.elements.require.value = String(+gate.require);
  form.onsubmit = (e) => {
    e.preventDefault();
    const a = form.elements;
    save(
      navigation({
        ...o.navigation,
        [f]: {
          ...gate,
          return: Object.fromEntries(Object.keys(returnFields[f]??{}).map(k=>
            [k,a[k].tagName==="SELECT"?a[k].value:+a[k].value])),
          require: !!+a.require.value,
          min: +a.min.value,
          hdop: +a.hdop?.value,
        },
      }),
    );
    el.close();
  };
  el.querySelector('button[type="button"]').onclick = () => el.close();
  el.onclose = () => el.remove();
  el.showModal();
}

// Local horizontal, vertical and position dilution from (HᵀH)⁻¹.
// Equal range variance with a receiver clock unknown. See ESA Navipedia.
const noGeometry = Object.freeze({ hdop: Infinity, vdop: Infinity, pdop: Infinity });
export function geometryDop(rays, projection = null) {
  if (projection) projection.length = 0;
  if (rays.length < 4) return noGeometry;
  const a = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) =>
      j < 4 ? rays.reduce((v, row) => v + row[i] * row[j], 0) : +(i + 4 === j),
    ),
  );
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++)
      if (Math.abs(a[j][i]) > Math.abs(a[i][i])) [a[i], a[j]] = [a[j], a[i]];
    const scale = a[i][i];
    if (Math.abs(scale) < 1e-8) return noGeometry;
    for (let j = i; j < 8; j++) a[i][j] /= scale;
    for (let k = 0; k < 4; k++)
      if (k !== i) {
        const d = a[k][i];
        for (let j = i; j < 8; j++) a[k][j] -= d * a[i][j];
      }
  }
  const horizontal = a[0][4] + a[1][5];
  const vertical = a[2][6];
  if (!(horizontal >= 0 && vertical >= 0)) return noGeometry;
  // H has positive sight vectors in game X,Z,Y order. Invert the
  // sign for receiver displacement, keeping the clock column positive.
  if (projection) for (const ray of rays) {
    const column = a.map((r,i)=>(i===3 ? 1 : -1)*
       (r[4]*ray[0]+r[5]*ray[1]+r[6]*ray[2]+r[7]));
    projection.push(column);
  }
  return {
    hdop: Math.sqrt(horizontal),
    vdop: Math.sqrt(vertical),
    pdop: Math.sqrt(horizontal + vertical),
  };
}
export function dilution(rays) {
  return geometryDop(rays).hdop;
}
// Index canopy once per map. Terrain and solid objects block rays. Tree
// crowns mask a subset of rays, with deterministic gaps in the foliage.
export function skyMask(ground, boxes = [], trees = []) {
  const cells = new Map(),
    key = (x, z) => x * 10000 + z;
  for (const tree of trees) {
    const [x, y, z, h] = tree,
      k = key(Math.floor(x / 32), Math.floor(z / 32));
    if (!cells.has(k)) cells.set(k, []);
    cells
      .get(k)
      .push([
        x,
        y + h * 0.58,
        z,
        (tree.width ?? 0.2) * h,
        h * 0.42,
        (tree.width ?? 0.2) * h,
        true,
      ]);
  }
  return (p, time, count) => {
    const nearby = boxes.filter(
      ([x, , z, w, , d]) =>
        Math.abs(x - p.x) < 90 + w && Math.abs(z - p.z) < 90 + d,
    );
    for (let x = Math.floor(p.x / 32) - 2; x <= Math.floor(p.x / 32) + 2; x++)
      for (
        let z = Math.floor(p.z / 32) - 2;
        z <= Math.floor(p.z / 32) + 2;
        z++
      ) {
        const bin = cells.get(key(x, z));
        if (bin) nearby.push(...bin);
      }
    const rays = [];
    outer: for (let i = 0; i < count; i++) {
      const az = i * 2.39996323 + time / (4900+137*(i%9)),
        el = ((12 + ((i * 37) % 65) + 5*(Math.sin(time/3300+i)-Math.sin(i))) * Math.PI) / 180;
      const dx = Math.cos(az) * Math.cos(el),
        dz = Math.sin(az) * Math.cos(el),
        dy = Math.sin(el);
      for (let d = 3; d <= 1536; d *= 2)
        if (ground(p.x + dx * d, p.z + dz * d) > p.y + dy * d) continue outer;
      for (const [x, y, z, w, h, b, leaf] of nearby) {
        if (y + h <= p.y || (leaf && i % 3 === 0)) continue;
        const a = (x - p.x) / (dx || 1e-10),
          c = (z - p.z) / (dz || 1e-10);
        const u = w / Math.abs(dx || 1e-10),
          v = b / Math.abs(dz || 1e-10);
        if (
          Math.max(0, a - u, c - v, (y - h - p.y) / dy) <
          Math.min(a + u, c + v, (y + h - p.y) / dy)
        )
          continue outer;
      }
      const ray = [dx, dz, dy, 1];
      ray.sv = i;
      rays.push(ray);
    }
    return rays;
  };
}

// Linearized code residuals in metres. Positive excess path from a
// nearby surface plus slowly varying, satellite-specific range error.
// Reuse the geometry projection at each fix until the next sky update.
export function solveRanges(projection, residuals, result = new Float64Array(4)) {
  result.fill(0);
  for(let i=0;i<projection.length;i++)
    for(let j=0;j<4;j++) result[j]+=projection[i][j]*residuals[i];
  return result;
}
export class Receiver {
  constructor(mask, hot = false) {
    this.mask = mask;
    this.rays = [];
    this.projection = [];
    this.errors = new Float64Array(32);
    this.solution = new Float64Array(4);
    this.hot = hot;
    this.next = 0;
    this.last = 0;
    this.locked = false;
    this.progress = 0;
    this.sats = 0;
    Object.assign(this, noGeometry);
    this.lastLock = -Infinity;
  }
  displacement(s, now, modern) {
    const scale = modern ? .45 : .65;
    // Synthetic residual zenith delay in metres after receiver correction.
    const zenith=.06*Math.sin(.018*now)*(1+(s.o.humidity??0)/100);
    for(let j=0;j<this.projection.length;j++){
      const ray=this.rays[j], id=ray.sv??j;
      const phase=id*2.39996323+now*(.08+.013*(id%11));
      const normal=Math.abs(ray[0]*(s.reflectX??0)+ray[1]*(s.reflectZ??0));
      const reflection=(s.reflection??0)*normal*(modern?.6:1.2);
      this.errors[j]=zenith*slantFactor(ray[2])+scale*(Math.SQRT2*Math.sin(phase)+reflection*(1+Math.cos(phase*3)));
    }
    return solveRanges(this.projection,this.errors,this.solution);
  }
  sample(s, now) {
    const part = s.hw?.p.gps;
    const c = s.ext?.f === "ap" ? s.ext.c : null;
    if (!part?.g || s.ledger?.gps?.[0]>=1 || s.hw?.build?.gpsOff || s.weather.indoor || c?.SIM_GPS_DISABLE) {
      this.sats = this.progress = 0;
      this.rays = [];
      this.projection.length=0;
      Object.assign(this, noGeometry);
      this.locked = false;
      this.last = now;
      this.next = now;
      return;
    }
    if (now + 1e-9 < this.next) return;
    const elapsed = now - this.last;
    this.next = now + 0.25;
    this.last = now;
    const max = (part.generation === "M10" ? 24 : 16) +
      ({"gps-5":2,"gps-6":3,"gps-7":-2,"gps-8":2}[part.id] ?? 0);
    const visible = this.mask(s.p, now, max);
    if (c) visible.length = Math.min(visible.length, c.SIM_GPS_NUMSATS);
    const seen = visible.length;
    const quality = Math.min(1, seen / Math.min(12, max));
    const cold = part.generation === "M10" ? 23 : 26;
    const duration = this.hot || now - this.lastLock < 60 ? 1 : cold;
    this.progress =
      seen < 4
        ? 0
        : Math.min(1, this.progress + (elapsed * quality) / duration);
    this.sats = Math.floor(seen * Math.min(1, 1.3 * this.progress));
    this.rays = visible.slice(0,this.sats);
    Object.assign(this, geometryDop(this.rays,this.projection));
    this.locked =
      this.progress >= 0.999999 &&
      this.sats >= 4 &&
      this.hdop < 10 &&
      now >= (c?.SIM_GPS_LOCKTIME ?? 0);
    if (this.locked) {
      this.lastLock = now;
      this.hot = false;
    }
  }
}
