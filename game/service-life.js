import {flexFactor} from "./fracture.js";
// Game-only degradation models. No hardware thresholds or lifetime predictions.
import { refreshProps } from "./damage.js";
const unit = (x) => Math.max(0, Math.min(1, x));
// Fit NASA B0005 first 80 discharges, cap beyond the measured range.
// LiPo remains a separate game curve. No cell reaches negative capacity.
export function retained(cycles, ion) {
  return ion
    ? 1 - Math.min(0.3, Math.max(0, cycles) * 0.00170891408)
    : 1 - 0.21 * unit(cycles / 300);
}
export class Pack {
  constructor(s) {
    this.cycles = Number.isFinite(s.o.packCycles)
      ? Math.min(2000, Math.max(0, s.o.packCycles))
      : 0;
    this.ion = s.hw?.p.pack.chemistry === "Li-ion";
    this.cells = new Float64Array(s.f.cells);
    this.age = unit(
      this.cycles / (s.hw?.p.pack.chemistry === "Li-ion" ? 600 : 300),
    );
    this.retention = retained(this.cycles, s.hw?.p.pack.chemistry === "Li-ion");
    this.throughput = 0;
    this.capacity = 1;
  }
  observe(s, d, h, nominal) {
    const cold = s.o.heatOn ? unit((10 - d.pack) / 35) : 0;
    this.capacity = this.retention - (this.ion ? 0.27 : 0.23) * cold;
    this.throughput += (s.amps * h) / (3.6 * nominal);
    // Update in small batches so each solver iteration sees a stable capacity.
    if (this.throughput >= 0.01)
      this.retention = retained(this.cycles + this.throughput, this.ion);
    this.age = unit((this.cycles + this.throughput) / (this.ion ? 600 : 300));
    const n = this.cells.length,
      average = s.volts / n;
    const wear = s.ledger?.pack[0] ?? 0;
    const spread =
      n === 1
        ? 0
        : Math.min(
            average * 0.4,
            (0.004 + 0.085 * this.age + 0.14 * wear) *
              (1 + 0.7 * (1 - s.energy) + unit(s.amps / 50)),
          );
    this.low = average - spread;
    for (let i = 0; i < n; i++)
      this.cells[i] =
        average + (n === 1 ? 0 : spread * ((2 * i) / (n - 1) - 1));
    this.swelling =
      ["LiPo", "LiHV"].includes(s.hw?.p.pack.chemistry)
        ? unit(0.2 * this.age + wear * 0.55 + Math.max(0, d.pack - 55) * 0.009)
        : 0;
  }
}
// A motor turning too slowly gives the ESC no clear timing signal. Air blowing
// back through the prop, or a sudden throttle jump, can then drop it out.
// Starts below 4.5% of full speed: about 1,500 RPM on a 5-inch quad.
function stalls(s, d, h) {
  if (!s.powered) return;
  const edge = 0.045 * s.maxSpin;
  for (let i = 0; i < 4; i++) {
    const slow = 1 - s.rps[i] / edge;
    if (slow <= 0 || d.desync[i] > 0) continue;
    const back = unit(-d.axial[i] / 9),
      kick = unit((s.outputs[s.rotors?.channel[i] ?? i] - 0.3) / 0.3);
    const risk = h * (0.3 + 1.7 * slow) * (1.2 * back + 14 * kick);
    if (risk <= 0) continue;
    d.stallSeed = (Math.imul(1664525, d.stallSeed ?? 7919) + 1013904223) >>> 0;
    if (d.stallSeed / 4294967296 < risk) {
      d.desync[i] = 0.16;
      d.dropouts++;
    }
  }
}
export function fatigue(s, d, h) {
  if (!h) return;
  for (let i = 0; i < 4; i++)
    if (d.desync[i] > 0) d.desync[i] = Math.max(0, d.desync[i] - h);
  stalls(s, d, h);
  if (!s.ledger || !s.o.damageOn || !s.powered) return;
  for (let i = 0; i < 4; i++) {
    const speed = unit(s.rps[i] / s.maxSpin);
    const chip = Math.min(s.propWear[i], s.ledger.prop[i]),
      bearing = Math.min(s.motorDamage[i], s.ledger.motor[i]);
    const root=Math.min(s.armDamage[i],s.ledger.arms[i]);
    if(root>.02 && root<1){
      const growth=h*.006*root*speed**2*unit(Math.abs(s.vibration)*4);
      s.armDamage[i]+=growth*(1-s.armDamage[i]);
      if(growth) {
        // Fatigue propagates at the weakest station on this arm.
        const start=3*i;
        let k=start;
        for(let j=start+1;j<start+3;j++)
          if(s.sectionsWear[j]>s.sectionsWear[k])k=j;
        s.sectionsWear[k]=s.armDamage[i];
        s.flexFactor=flexFactor(s.sectionsWear);
        s.onLoss?.("arms",i,growth);
        s.ledger.sectionsWear[k]=s.ledger.arms[i];
      }
    }
    const stress = s.o.heatOn ? unit((d.temp[i] - 90) / 50) : 0;
    if (chip > 0.025 && chip < 1 && speed > 0.25) {
      const crack = h * chip * speed ** 3 * (0.004 + 0.03 * bearing);
      s.propWear[i] = unit(s.propWear[i] + crack * (1 - s.propWear[i]));
      s.onLoss?.("prop", i, crack);
      refreshProps(s);
    }
    if (
      speed > 0.15 &&
      (stress || bearing > 0.01 || chip > 0.1 || d.wet > 0.35)
    ) {
      const loss =
        h *
        speed *
        (stress * stress * 0.007 +
          0.00045 * bearing +
          0.00015 * chip +
          0.0003 * d.wet);
      s.motorDamage[i] = unit(s.motorDamage[i] + loss * (1 - s.motorDamage[i]));
      s.onLoss?.("motor", i, loss);
    }

    if (
      !d.desync[i] &&
      s.o.heatOn &&
      d.esc > 85 &&
      bearing > 0.18 &&
      s.outputs[i] > 0.8 &&
      speed < 0.4
    ) {
      d.desync[i] = 0.11;
      d.dropouts++;
    }
  }
  if (s.ledger.frame[0] > 0.03 && s.frameDamage > 0) {
    const loss = h * 0.003 * s.frameDamage * unit(Math.abs(s.vibration) * 4);
    if (loss > 0) {
      s.frameDamage += loss * (1 - s.frameDamage);
      s.onLoss?.("frame", 0, loss);
    }
  }
  if (d.wet > 0.4) s.onLoss?.("fc", 0, h * 0.0005 * d.wet);
}

// Equivalent Li-ion source voltage in V/cell at 5% increments. Interior
// knots from the NASA B0005 reference-load fit in checks/cell-study.py.
// This is not open-circuit lab data. Apply the pack resistance only once.
const ionCurve = [
  3, 3.4255, 3.5644, 3.6143, 3.6437, 3.6655, 3.6837, 3.7, 3.7172,
  3.7366, 3.759, 3.7841, 3.8119, 3.842, 3.8742, 3.9085, 3.9446, 3.9861,
  4.0312, 4.0846, 4.2,
];
export function ionVoltage(charge) {
  const x = 20 * unit(charge);
  const i = Math.min(19, Math.floor(x));
  return ionCurve[i] + (x-i) * (ionCurve[i+1]-ionCurve[i]);
}
// Fit B0005 21–80, saturating beyond the observed age range.
export const ionResistanceFactor = cycles =>
  1 + Math.min(132, Math.max(0, cycles)) * 0.0015936484;
