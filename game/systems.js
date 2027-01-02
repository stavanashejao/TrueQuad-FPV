import {outputMW,videoSupply,videoInput} from "./video-supply.js";
import { Pack, fatigue, ionVoltage, ionResistanceFactor } from "./service-life.js";
import { exposure } from "./garage/exposure.js";
import { lagFactor } from "./intelligence/lag.js";
import { evaluateTorque, slowBlade } from "./propellers.js";
import { emptyFactor, lipoVoltage, motorWatts } from "./motor-losses.js";
// Lumped electrical equivalent with polarization and first-order heat exchange.
// All R, heat capacities and losses here are synthetic comparison parameters.
const clip = (x, a, b) => Math.max(a, Math.min(b, x));
// Exact update of C dT/dt = Q - K(T - air) over one interval with
// constant heat input W, conductance W/K and thermal capacity J/K.
export function temperature(t, air, watts, conductance, capacity, h) {
  return (
    t +
    (air + watts / conductance - t) * -Math.expm1((-conductance * h) / capacity)
  );
}
// RC branch voltage v(t) = IRp + (v0 - IRp) exp(-t/tau). Integrate
// v(t)^2 / Rp exactly over the interval. Stored charge releases heat
// during recovery as well as under load. No new traction power demand.
export function polarizationWatts(v0, current, rp, h, alpha) {
  if (!(rp > 0 && h > 0)) return 0;
  const steady = current * rp;
  const d = v0 - steady;
  const k = 0.85 * alpha / h;
  return Math.max(0, (steady * steady + k * d * (2 * steady + d * (1 - 0.5 * alpha))) / rp);
}
// Bounded, monotone command curve fitted by fit-drive.py. Both endpoints
// are fixed, so voltage and output limits continue to set the speed ceiling.
export function rotorFraction(x, b) {
  return b ? (x * (1 + b)) / (1 + b * x) : x;
}
export function driveFraction(y, b) {
  return b ? y / (1 + b - b * y) : y;
}
export class Power {
  constructor(s, ambient) {
    this.ambient = ambient;
    this.pack = ambient;
    this.battery = new Pack(s);
    this.desync = new Float64Array(4);
    this.dropouts = 0;
    this.derated=false;
    this.saturation=new Float64Array(4);
    this.startTemp=ambient;
    this.gyroBias=this.baroError=this.compassError=0;
    this.surface=ambient;
    this.film=this.ice=this.wet=this.moisture=0;
    this.auxDose=this.leadDose=this.packDose=0;
    // Discharge beyond the pack rating, smoothed over the polarization time.
    this.strain=0;
    this.motorDose=new Float64Array(4);
    this.bridgeDose=new Float64Array(4);
    this.temp = new Float64Array(4).fill(ambient);
    this.esc = ambient;
    this.vtx = ambient;
    this.escHeat = 0;
    this.vtxHeat = 0;
    this.escScale = 1;
    this.videoScale = 1;
    this.idleTime = 0;
    this.thermalLimit = false;
    this.polar = 0;
    this.speeds = s.rps.slice();
    this.losses = new Float64Array(4);
    this.rotorPower = new Float64Array(4);
    this.torque = new Float64Array(4);
    this.friction = new Float64Array(4);
    this.nextSpeed = new Float64Array(4);
    this.escState = new Float64Array(4);
    this.axial = new Float64Array(4);
    this.aeroTorque = new Float64Array(4);
    this.limited = false;
  }
  motor(s, i, desired, max, h, voltage = s.volts) {
    const o = s.o;
    if (s.obstruction || s.faultEvent) return 0;
    if(this.desync[i]>0)desired=0;
    const spread = [-1, 0.4, 1, -0.4][i] * o.motorSpread * 0.01;
    const wear = s.motorDamage[i];
    const debris=s.practice?.debris[i]??0;
    const bearing = (i === 0 ? o.bearing / 100 : 0) + wear + (s.practice?.shaft[i]??0)*.55 + debris;
    const hot = o.heatOn ? clip(1 - (this.temp[i] - 70) * 0.005, 0.55, 1) : 1;
    // Quasi-static shaft power ceiling for a per-channel ESC current budget.
    // Transient acceleration current is still reflected in pack sag.
    const maxPower = s.hw
      ? s.hw.p.esc.current *
        (1 - 0.85 * s.ledger.esc[0]) *
        this.escScale *
        voltage *
        o.efficiency *
        0.01
      : Infinity;
    const powerCap = s.hw
      ? Math.cbrt(maxPower / (s.cp * s.rho * s.d ** 5))
      : Infinity;
    const limit =
      Math.min(max, powerCap) *
      (1 + spread) *
      hot *
      (s.hw ? 1 : this.escScale) *
      (1 - 0.06 * bearing) *
      (1 - wear);
    if (
      (wear > 0 || hot < 1 || this.escScale < 1 || powerCap < max) &&
      desired > limit
    )
      s.clipped = true;
    if (s.bend && max > 0 && this.steady !== "hover")
      desired = max * rotorFraction(clip(desired / max, 0, 1), s.bend);
    const command = clip(
      desired * (1 + spread) * (1 - wear) * (1-.47*debris),
      s.turtle && !desired ? 0 : (s.tune?.idle ??
        (s.alt?.ap ? s.alt.c.MOT_SPIN_MIN : (s.alt?.idle ?? 0.045))) * limit,
      limit,
    );
    const request = (this.escState[i] =
      this.speeds[i] +
      (command - this.speeds[i]) *
        (o.esc ? 1 - Math.exp(-h / (o.esc * 0.001)) : 1));
    const tau =
      s.tau *
      (s.bend && o.neuralLag
        ? lagFactor(s.rps[i], Math.min(request, limit))
        : 1) *
      (request < s.rps[i] ? o.brake / 100 : 1) *
      (1 + wear * 0.65) *
      (1 - 0.5 * s.damage[i]);
    if (this.steady) return s.powered ? command : 0;
    let next =
      s.rps[i] +
      (Math.min(request, limit) - s.rps[i]) * (1 - Math.exp(-h / tau));
    // Spin-up torque is limited by the current the winding and ESC can pass
    // for a moment. Only the largest throttle jumps reach it.
    const surge = Math.min(2.2 * s.loss.amps, s.hw ? 1.6 * s.hw.p.esc.current : Infinity);
    const torque = (surge * 30) / (Math.PI * (s.hw?.p.motor.kv ?? s.kv));
    const spare = Math.max(0.15 * torque, torque - this.aeroTorque[i]);
    next = Math.min(next, s.rps[i] +
      (spare * h) / (s.propInertia * (1 - 0.78 * s.damage[i]) * 2 * Math.PI));
    this.friction[i] = bearing * 0.06;
    return s.powered ? next : this.coast(s, i, h);
  }
  // Power off. The prop slows from its own drag and bearing friction, so a
  // disarm hands its spin to the air instead of jerking the frame.
  coast(s, i, h) {
    const n = s.rps[i];
    if (!(n > 0)) return 0;
    const moment = s.propInertia * (1 - 0.78 * s.damage[i]) * 2 * Math.PI;
    const air = (1 - s.damage[i]) * s.cp * s.rho * s.d ** 5 / (2 * Math.PI * moment);
    const rub = (s.loss.idle * 0.5 * (1 + 4 * this.friction[i])) /
      (2 * Math.PI * 12 * moment);
    return Math.max(0, n / (1 + air * n * h) - rub * h);
  }
  load(s, i, torque, rotation, previous, h, moment = s.propInertia) {
    const w = rotation * Math.PI * 2,
      old = previous * Math.PI * 2;
    const shaft = torque * w;
    const kinetic = (0.5 * moment * (w * w - old * old)) / h;
    const friction = this.friction[i] * shaft;
    const useful = Math.max(0, shaft + kinetic);
    this.torque[i] =
      torque + (moment * (w - old)) / h + torque * this.friction[i];
    // Reduced efficiency knee above the synthetic motor load rating.
    // Reuse the overload model's current proxy and split the additional
    // heat from input power. No extra battery drain outside the solve.
    const kv=s.hw?.p.motor.kv ?? s.kv;
    const load=Math.abs(this.torque[i])*kv*(Math.PI/30)/s.loss.amps;
    const knee=this.saturation[i]=clip((load-1)/.8,0,1);
    // 80% in Drive efficiency is the published motor. Scale its losses only.
    const scale=Math.max(.05,(100/s.o.efficiency-1)*4);
    const lost=motorWatts(s.loss,kv,this.torque[i],Math.max(rotation,previous),
      s.o.heatOn?this.temp[i]:25)*scale*(1+.6*knee*knee);
    // Controller ripple drives extra current through the winding. Inductance
    // (about 0.2 ms) softens it at high speed. It turns into heat, not thrust.
    const wave = s.commandNoise
      ? Math.min(0.12, s.commandNoise) * s.volts ** 2 /
        ((s.loss.ohms + 0.015) * (1 + (rotation * 1.26e-3) ** 2)) : 0;
    // A coasting motor draws nothing from the pack.
    this.rotorPower[i] = s.powered ? useful + friction + lost + wave : 0;
    this.losses[i] = s.powered ? friction + lost + wave : 0;
  }
  idle(s, h, airspeed = 0) {
    // Powered electronics, rotors stationary. Never step the rigid body
    // or overwrite the flight controller's initial hover state here.
    if (!(h > 0) || !Number.isFinite(h) || !Number.isFinite(airspeed)) return;
    this.update(s, h, Math.max(0, airspeed));
    this.idleTime += h;
  }
  supply(s) {
    const { f, o } = s;

    const parts = s.hw?.p;
    const cold = o.heatOn ? 1+.031*Math.max(0,10-this.pack) : 1;
    const ageFactor = this.battery.ion ? ionResistanceFactor(this.battery.cycles + this.battery.throughput) : 1 + .6 * this.battery.age;
    // Above the discharge rating diffusion cannot keep up and sag deepens.
    const ion = this.battery.ion;
    const resistance = o.sagOn
      ? (o.resistance * s.packOhms * 0.001 * f.cells * cold * ageFactor *
          (1 + (s.ledger?.pack[0] ?? 0)) * (1 + (ion ? .45 : .2) * this.strain) *
          emptyFactor(s.energy) + (s.hw?.build?.seriesR ?? 0))
      : 0;
    // Heat and RF share the video supply. Other accessories are counted once.
    // Loaners have generic video. A fixed wattage replaces the old fixed
    // 1.3 A load which charged six-cell quads over 30 W for electronics.
    const rated = parts ? parts.power.mw * 0.001 : 0.1;
    const tx = (s.armed ?? s.tick) ? s.ext?.radio : s.ext?.standby;
    const recovering = this.videoHold > 0;
    const rf = recovering ? 0 : outputMW(parts, tx) * 0.001;
    const video =
      tx?.mw === 0 ? 0 : recovering ? 0.2 : videoInput(parts, rf, this.videoVolts);
    const auxiliary =
      1.8 + (parts ? s.hw.watts - videoInput(parts,rated) : 0);
    const escIdle = 0.18;
    this.videoScale = o.heatOn ? clip(1 - 0.025 * (this.vtx - 68), 0.42, 1) : 1;
    if(!o.heatOn || this.esc<78)this.derated=false;
    else if(this.esc>=100)this.derated=true;
    this.escScale = o.heatOn ? clip(1 - 0.018 * (this.esc - 85), 0.38, this.derated?.73:1) : 1;
    const leakage=2.5*Math.max(0,this.wet-.2)**2;
    const electronics = auxiliary + escIdle + video * this.videoScale+leakage;
    this.electronics = electronics;
    this.videoWatts = video;
    this.rf = rf;
    this.resistance = resistance;
    // Equivalent source curves. Sag and polarization are
    // applied separately by the shared load solver.
    const cell = parts?.pack.chemistry === "Li-ion"
      ? ionVoltage(s.energy)
      : lipoVoltage(s.energy) + (parts?.pack.chemistry === "LiHV" ? .15 * s.energy ** 1.5 : 0);
    if (!o.sagOn) this.polar = 0;
    this.open = Math.max(0.1, (s.ext?.c.SIM_BATT_VOLTAGE
      ? s.ext.c.SIM_BATT_VOLTAGE * (cell / 4.2)
      : f.cells * cell) - this.polar);
  }
  // Solve U*(Uoc-U)=R*P(U) on the high-voltage branch. Frozen PID
  // commands, rotor inflow and previous state are shared by all trials.
  // No trial advances a clock, ESC, battery, noise source or thermal state.
  evaluateDrive(s, h, volts, maxPerVolt, clipped) {
    s.clipped = clipped;
    let demand = this.electronics;
    const max = maxPerVolt * volts;
    for (let i = 0; i < 4; i++) {
      const rotation = (this.nextSpeed[i] = this.motor(
        s,
        i,
        this.steady === "hover" ? s.hoverSpin : s.outputs[s.rotors?.channel[i] ?? i] * max,
        max,
        h,
        volts,
      ));
      const j = (this.axial[i] / (Math.max(rotation, 1) * s.d)) * s.advanceScale;
      const cp = (s.cp * evaluateTorque(s.curve.cp, j) *
        slowBlade(rotation, s.maxSpin)) / s.curve.cp[0];
      const moment = s.propInertia * (1 - 0.78 * s.damage[i]);
      const torque = (this.aeroTorque[i] =
        ((1 - s.damage[i]) * (1 + .075*this.film + .31*this.ice) * cp * s.rho * rotation ** 2 * s.d ** 5) /
        (2 * Math.PI));
      this.load(
        s,
        i,
        torque,
        rotation,
        this.steady ? rotation : s.rps[i],
        h,
        moment,
      );
      demand += this.rotorPower[i];
    }
    return volts * (this.open - volts) - this.resistance * demand;
  }
  solve(s, h, maxPerVolt, steady = null) {
    this.steady = steady;
    this.supply(s);
    const clipped = s.clipped;
    let low = this.open * 0.5,
      high = this.open;
    let v = this.resistance ? clip(s.volts, low, high) : high;
    let oldV, oldF;
    for (let n = 0; n < 16; n++) {
      const f = this.evaluateDrive(s, h, v, maxPerVolt, clipped);
      if (!this.resistance || Math.abs(f) < 1e-6 * this.open) break;
      if (f < 0) high = v;
      else low = v;
      const slope = n === 0 ? this.open - 2 * v : (f - oldF) / (v - oldV);
      const next = v - f / slope;
      oldV = v;
      oldF = f;
      v = next > low && next < high ? next : 0.5 * (low + high);
      if (high - low < 1e-7) break;
    }
    this.steady = null;
    this.speeds.set(this.escState);
  }
  update(s, h, idleAir) {
    const { o, f } = s,
      parts = s.hw?.p;
    const idle = idleAir !== undefined;
    this.supply(s);
    const { resistance, open, rf, videoWatts: video, electronics } = this;
    const escIdle = 0.18;
    let drive = 0;
    if (!idle) for (let i = 0; i < 4; i++) drive += this.rotorPower[i];
    const demand = drive + electronics;
    const disc = open * open - 4 * resistance * demand;
    this.limited = disc < 0;
    s.volts = (open + Math.sqrt(Math.max(0, disc))) / 2;
    s.amps = this.limited ? open / (2 * resistance) : demand / s.volts;
    const rp = 0.25 * resistance;
    const alpha = -Math.expm1(-h / 0.85);
    this.polarHeat = polarizationWatts(this.polar, s.amps, rp, h, alpha);
    this.polar += alpha * (rp * s.amps - this.polar);
    const nominal=s.ext?.c.SIM_BATT_CAP_AH*1000 || f.capacity*o.capacity*.01;
    const rate=s.amps/(nominal*.001*(this.battery.ion ? 12 : 55));
    this.strain += alpha*(clip(rate-1,0,2)-this.strain);
    videoSupply(s,this,h);
    this.battery.observe(s,this,h,nominal);
    s.energy = Math.max(
      0,
      s.energy -
        (s.amps * h) /
          (3.6 * nominal * this.battery.capacity),
    );
    this.thermalLimit = false;
    exposure(s,this,h,idle);
    if(!idle)fatigue(s,this,h);
    if(h && (idle || s.tick%16===0)){
      const hot=o.heatOn ? .22*(this.esc-this.startTemp)+.78*(this.surface-this.startTemp) : 0;
      const motion=s.air.lengthSq();
      const pressure=s.rho*.5*motion;
      this.baroError+=(hot*.013-.018*pressure/(s.rho*9.80665)-this.baroError)*-Math.expm1(-5*(idle?h:16*h));
      this.compassError=parts?.gps.compass ? 6*Math.tanh(s.amps/65)*Math.sin(s.heading.y+.45) : 0;
      this.gyroBias=o.noise>0 ? hot*.000044 : 0;
    }
    if (!o.heatOn) return;
    const air = idle ? idleAir : s.air.length();
    const ambient = this.ambient;
    const forced=s.coolingScale??1;
    // Approximate prop-driven convection by local tip speed. Sheltered
    // electronics see less forced air than an exposed motor bell.
    const motorG = parts ? parts.motor.g / 4 : f.mass * 0.048;
    const area = Math.pow(motorG / 30, 2 / 3);
    const boardG = parts ? parts.esc.g : Math.max(2, f.mass * 0.018);
    const vtxG = parts ? parts.vtx.g : 7;
    const available = this.limited
      ? clip((s.amps * s.volts - electronics) / Math.max(1e-9, drive), 0, 1)
      : 1;
    this.escHeat = escIdle;
    let wash = 0;
    for (let i = 0; i < 4; i++) {
      const tip = idle ? 0 : Math.PI * s.d * s.rps[i];
      wash += tip * 0.25;
      const current = idle ? 0 : (available * this.rotorPower[i]) / s.volts;
      // Split existing conversion losses. Never add them again to pack load.
      const lost = idle ? 0 : available * this.losses[i];
      const r =
        0.005 *
        (12 / boardG) *
        (1 + 0.004 * (this.esc - 25)) *
        (1 + (s.ledger?.esc[0] ?? 0));
      const bridge = Math.min(
        lost,
        current * current * r + 0.008 * current * s.volts,
      );
      this.escHeat += bridge;
      const cooling =
        area * (0.065 + forced*(0.092 * Math.sqrt(air) + 0.038 * Math.sqrt(tip)));
      this.temp[i] = temperature(
        this.temp[i],
        ambient,
        lost - bridge,
        cooling,
        motorG * 0.56,
        h,
      );
      if (this.temp[i] > 70) this.thermalLimit = true;
    }
    const cover=s.hw?.build?.cooling ?? 1;
    const flow = forced * Math.sqrt(air + 0.016 * wash);
    this.pack = temperature(
      this.pack,
      ambient,
      s.amps ** 2 * resistance + this.polarHeat,
      0.22 + 0.105 * flow,
      // About 1 J per gram and kelvin for a pouch or cylindrical pack.
      (parts ? parts.pack.g : f.mass * 0.34) * 0.98,
      h,
    );
    this.esc = temperature(
      this.esc,
      ambient,
      this.escHeat,
      cover * (0.062 + 0.077 * flow) * Math.pow(boardG / 10, 0.58),
      boardG * 0.77,
      h,
    );
    this.vtxHeat = this.videoScale * (video - rf);
    this.vtx = temperature(
      this.vtx,
      ambient,
      this.vtxHeat,
      cover * (0.044 + 0.082 * flow) * Math.pow(vtxG / 8, 0.45),
      vtxG * 0.73,
      h,
    );
    this.thermalLimit ||= this.videoScale < 1 || this.escScale < 1;
  }
}
export class InputQueue {
  constructor() {
    this.samples = [];
    this.last = {};
    this.seed = 5301;
  }
  read(input, t, o) {
    if (!o.rcLag && !o.jitter) return input;
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    const due = t + 0.001 * (o.rcLag + (o.jitter * this.seed) / 4294967296);
    this.samples.push({ due, input: { ...input } });
    while (this.samples[0]?.due <= t + 1e-9)
      this.last = this.samples.shift().input;
    return this.last;
  }
}
