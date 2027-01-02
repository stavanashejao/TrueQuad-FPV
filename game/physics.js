import { descentDrag, verticalAreaRatio } from "./flight-loading.js";
import { packetProfile } from "./rf.js";
import {
  extensions,
  autoProfile,
  controlsChanged,
  updateDisplay,
} from "./firmware/flight.js";
import { inertial, attitude, instruments } from "./firmware/sensors.js";
import { predict } from "./intelligence/models.js";
import { alternate, RateLoop } from "./garage/firmware.js";
import { limitClimb, stopAtBoundary } from "./envelope.js";
import { altitudeLoad, shoreRoughness } from "./altitude.js";
import { dynamicInflow, liftOffset } from "./blade-sections.js";
import { mixFirmware, spin, hoverInput } from "./tuning/mixer.js";
import { AttitudeAid } from "./tuning/level.js";
import { Hold, pilotFrame } from "./flight-hold.js";
import { autoThrottle, turtleOutputs } from "./flight-controls.js";
import { hardware } from "./garage/parts.js";
import { setWear, prepareLedger, logImpact } from "./garage/store.js";
import {
  checkFault,
  initDamage,
  refreshProps,
  xs as xdir,
  zs as zdir,
} from "./damage.js";
import { Instruments } from "./tuning/instruments.js";
import { Tune, low } from "./tuning/controller.js";
import { profile } from "./tuning/profile.js";
import { atmosphere, windField } from "./air.js";
import { Power, InputQueue, driveFraction, rotorFraction } from "./systems.js";
import { initial, validated } from "./settings.js";
import {stepFragments} from "./fragments.js";
import { Wake, inducedSpeed } from "./wake.js";
import {
  integrateAttitude,
  frameResponse,
} from "./dynamics.js";
import { rotationDamping, bodyMoment } from "./body-air.js";
import { Vector3 as V, Quaternion as Q, Euler } from "three";
import { activeRotors, rotorLayout } from "./garage/rotors.js";
import { interference,hubClearance } from "./garage/construction.js";
import { airframe, frames } from "./airframe.js";
export { frames };
import { evaluate } from "./propellers.js";
export const g = 9.80665,
  dt = 1 / 480,
  rad = Math.PI / 180,
  clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sq = (x) => x * x;
// 15 Hz high-pass on the commanded rate, like Betaflight iterm_relax.
const relaxStep = 1 - Math.exp(-2 * Math.PI * 15 * dt);
// How strongly frame vibration reaches the pitch, yaw and roll gyro axes.
const shakeAxis = [1, 0.3, -0.8];
export const factory = () => ({
  ...initial,
  frame: 0,
  // As on a hobby radio: throttle stays put and runs bottom to top.
  stickMode: 1,
  stickGrab: 1,
  feel: 2,
  stickTravel: 1,
  response: 1,
  throttleCenter: 2,
  band: 5.8,
  videoNoise: 0, radioNoise: 0, polarization: 0, djiRegion: 0, djiGoggles: 0,
  assist: true,
  hold: 0,

  quality: 1,
  shadows: 0, foliage: 0, effects: 1,
  resolution: 0,
  reflections: 1,
  ledMode: 0,
  radioHud: 1, hideSticks: 0,
  refresh: 0,
  night: 1,
  color: 1,
  meter: 0,
  view: 0,
  sound: true,
});
export function density(h, offset = 0) {
  return atmosphere(h, offset).rho;
}
export function thrust(rho, n, d, ct) {
  return rho * ct * n * n * d ** 4;
}
export function signal(metres, ghz, obstructed) {
  const loss =
    20 *
    Math.log10((4 * Math.PI * Math.max(1, metres) * ghz * 1e9) / 299792458);
  return clamp((118 - loss - (obstructed ? 23 : 0)) / 22);
}
export function aero(distance, top, side, diam, descent, vi, across, up = 1) {
  // Normalized surface distances and a smooth envelope for descent through the wake.
  const floor =
    (clamp(up) * 0.18) / (1 + sq(Math.max(0, distance) / (0.5 * diam)));
  const ceiling =
    (clamp(up) * 0.23) / (1 + sq(Math.max(0, top) / (0.75 * diam)));
  const wall = clamp(1 - side / (1.6 * diam));
  const wash =
    clamp((descent / vi) * 2) *
    Math.exp(-sq((descent / vi - 0.86) / 0.55) - sq((across / vi) * 1.65));
  return { floor, ceiling, wall, wash };
}

export class Flight {
  constructor(opt, pos, weather = {}) {
    // Partial practice presets may omit altitude or wind. Preserve the live
    // weather object when supplied in full.
    if (weather.alt == null || weather.az == null || weather.speed == null)
      weather = { ...weather, alt: weather.alt ?? 0, az: weather.az ?? 0, speed: weather.speed ?? 0 };
    this.powered = true;
    opt = validated({ ...factory(), ...opt }, frames.length);
    this.origin = pos.clone();
    autoProfile(
      opt,
      opt.parts ? hardware(opt.parts).frame.cells : frames[opt.frame].cells,
    );

    if (opt.bf) opt.bf = profile(opt.bf);
    const receiverHz = opt.parts || opt.packetMode
      ? packetProfile(opt.parts?.rx, opt.packetMode).rate
      : 120;
    this.tune = opt.bf
      ? new Tune(opt.bf, dt, undefined, receiverHz)
      : null;
    opt.altTune = opt.bf
      ? null
      : alternate(opt.altTune?.family, opt.altTune?.values);
    this.ext = extensions(opt, dt);
    this.alt = opt.altTune ? new RateLoop(opt.altTune, dt) : null;
    this.aid = new AttitudeAid();
    this.hold = new Hold((opt.seed ?? 6215) ^ 5171);
    this.landed = false;
    this.turtle = null;
    this.autoThrust = autoThrottle(opt);
    this.o = opt;
    this.receiver = new InputQueue();
    initDamage(this);
    this.director = null;
    this.terms = Array.from({ length: 4 }, () => [0, 0, 0]);
    this.setpoint = [0, 0, 0];
    // Damping has to look as far ahead as the motors are slow, or the quad
    // swings past every stop. Small props on small motors need the most.
    this.lead = 0.7 * 0.51 * airframe(this.o, this.hw).tau;
    this.slowTarget = [0, 0, 0];
    this.calm = [1, 1, 1];
    this.heldCommand = [0, 0, 0];
    this.delayedCommand = [0, 0, 0];
    this.ffSpeed = [0, 0, 0];
    this.targetHistory = [0, 0, 0];
    this.centerThrust = new V();
    this.specific = new V();
    this.acceleration = new V();
    this.dragForce = new V();
    this.angularDrag=new Float64Array(3);
    this.bodyTorque=new V();
    this.bodyForce=new V();
    this.windRun=0;
    this.gustSeed=(opt.seed ?? 6215) >>> 0;
    this.bladeShift=new Float64Array(4);
    this.inflowRatio = new Float64Array(4).fill(1);
    this.flapX=new Float64Array(4);
    this.flapZ=new Float64Array(4);
    this.thrustVector = new V();
    this.angularAcceleration = new V();
    this.outputs = new Float64Array(4);
    this.rotors = activeRotors(opt);
    this.layout = rotorLayout(opt);
    const hw = opt.parts ? hardware(opt.parts, opt.construction) : null;
    this.hw = hw?.base === opt.frame ? hw : null;
    Object.assign(this, airframe(opt, this.hw));
    if (this.hw) {
      setWear(this);
      prepareLedger(this);
      this.onLoss = (k, i, loss) => logImpact(this, k, i, loss);
    }
    const f = this.f;
    this.weather = weather;
    this.p = pos.clone();
    this.v = new V();
    this.w = new V();
    this.q = new Q();
    this.up = new V();
    this.heading = new Euler(0, 0, 0, "YXZ");
    this.wind = new V();
    this.hubWind = new V();
    this.hubWinds = Array.from({ length: 4 }, () => new V());
    this.flows = Array.from({ length: 4 }, () => new V());
    this.hubAir = new V();
    this.air = new V();
    this.dragVelocity = new V();
    this.force = new V();
    this._q = new Q();
    this.t = 0;
    this.seed = (opt.seed ?? 6215) >>> 0;
    this.energy = opt.charge / 100;
    this.volts = 4.2 * f.cells;
    this.obstruction = this.hw ? interference(this,this.hw) : "";
    if (!this.hw && hubClearance(this)<=0)
      throw new RangeError(
        "These prop disks intersect. Reduce diameter or increase the wheelbase.",
      );
    this.wake = new Wake(this.d, (opt.seed ?? 6215) ^ 0x6b246e);
    this.analog = 0;
    this.labDownwash = 0;
    this.airState = atmosphere(
      weather.alt + pos.y + opt.elevation,
      opt.temp,
      opt.humidity,
      opt.pressure,
    );
    this.rho = this.airState.rho;
    altitudeLoad(this,this.rho,this.airState.T);
    this.rps = new Float64Array(4).fill(this.hoverSpin);
    // The rotor-drag constant stays fixed when payload mass changes.
    const referenceMass = this.hw?.referenceMass ?? f.mass;
    const referenceDiameter = f.diam * .0254;
    const referenceSpin = Math.sqrt(
      (referenceMass * 0.001 * g) / 4 / thrust(1.225, 1, referenceDiameter, this.curve.ct[0]),
    );
    // Lighter disc loading gives more in-plane drag per unit mass.
    // Scale the existing linear term by reference induced speed so adding
    // payload never adds extra rotor area. 6.5 m/s is the 5" reference.
    const hoverFlow = Math.sqrt(referenceMass * 0.001 * g /
      (2 * 1.225 * Math.PI * referenceDiameter ** 2));
    this.rotorDrag = clamp(6.5 / hoverFlow, 0.8, 1.4) *
      (referenceMass * 0.001 * 0.25 * (f.duct && opt.guardOn ? 0.275 : 0.21)) /
      referenceSpin * (this.d / referenceDiameter) ** 3 * (opt.blades / 3);
    this.mix = new Float64Array(4);
    this.yawLimited = 0;
    this.trim = this.hoverSpin / this.maxSpin;
    this.rotorPhase = new Float64Array(4);
    this.thrust = new Float64Array(4);
    this.I = [0, 0, 0];
    this.sensor = [0, 0, 0];
    this.der = [0, 0, 0];
    this.acc = [0, 0, 0];
    this.sensorDelay = (opt.latency * 0.001) / dt;
    this.sensorFraction = this.sensorDelay % 1;
    // Mean square of the controller output above the physics rate, per axis.
    this.commandNoise = 0;
    this.commandFraction = ((opt.processing * 0.001) / dt) % 1;
    this.gyroDelay = Array.from(
      { length: 2 + Math.floor((opt.latency * 0.001) / dt) },
      () => [0, 0, 0],
    );
    this.accQueue = this.gyroDelay.map(() => [0, g, 0]);
    this.acc = [0, g, 0];
    this.configureAccelerometer();
    this.cmdDelay = Array.from(
      { length: 2 + Math.floor((opt.processing * 0.001) / dt) },
      () => [0, 0, 0],
    );
    this.phase = 0;
    this.vib = 0;
    this.flexRate = 0;
    this.tick = 0;
    this.demand = this.mass * g;
    this.motor = this.trim;
    this.amps = 0;
    this.thrust.fill((this.mass * g) / 4);
    this.throttle = this.trim;
    this.power = 4 * this.cp * this.rho * this.hoverSpin ** 3 * this.d ** 5;
    this.vibration = 0;
    this.powertrain = new Power(this, this.airState.T - 273.15);
    this.powertrain.rotorPower.fill(this.power / (4 * opt.efficiency * 0.01));
    this.powertrain.update(this, 0);
    // Mid-air labs request a hover initial condition at the real electrical
    // load. Limit it to the loaded drive's attainable steady speed. Keep the
    // theoretical hover
    // target separate so a weak build still asks for full collective.
    let specificY = g;
    {
      const drive = this.powertrain;
      const perVolt = this.maxSpin / (4.2 * f.cells);
      const cannotStart = this.hw?.build.under || this.hw?.build.over;
      drive.solve(this, dt, cannotStart ? 0 : perVolt, "hover");
      this.rps.set(drive.nextSpeed);
      drive.speeds.set(this.rps);
      this.motor = this.rps.reduce((a,b) => a + b, 0) / (4 * this.maxSpin);
      this.power = 0;
      for (let i = 0; i < 4; i++) {
        const n = this.rps[i];
        this.thrust[i] = thrust(this.rho, n, this.d, this.ct) *
          (1 - this.damage[i]) * this.rotors.force[i] * (this.armDamage[i]>=1 ? 0 : 1);
        this.power += drive.aeroTorque[i] * 2 * Math.PI * n;
      }
      specificY = this.thrust.reduce((a,b) => a + b, 0) / this.mass;
      drive.update(this, 0);
    }
    const available = this.volts * (this.tune?.ceiling ?? 1);
    this.trim = driveFraction(
      clamp((this.trim * 4.2 * f.cells) / available),
      this.bend,
    );
    this.throttle = this.trim;
    this.outputs.fill(this.trim);
    this.trim = hoverInput(this.trim, this.tune, this.alt);
    this.specific.y = specificY;
    this.meter = new Instruments(this);
    this.ext?.setupMeter(this);
  }
  // Construct first so invalid geometry never partially mutates an active run.
  configureAccelerometer() {
    const alternate = this.o.altTune;
    const values = alternate?.values;
    const hz =
      this.o.bf?.acc_lpf_hz ?? values?.acc_lpf_hz ?? values?.INS_ACCEL_FILTER;
    const type = this.o.bf
      ? "PT2"
      : values?.acc_lpf_type === 0
        ? "PT1"
        : "BIQUAD";
    const signature = hz == null ? "" : type + hz;
    if (this.accFilterSignature === signature) return;
    this.accFilterSignature = signature;
    this.accFilter =
      hz == null ? null : this.acc.map((seed) => low(dt, hz, type, seed));
  }
  retune(changes) {
    const next = new Flight({ ...this.o, ...changes }, this.p, this.weather);
    const previous = this.o,
      o = next.o;
    if (o.frame !== previous.frame)
      throw new RangeError(
        "Choose another airframe in Hangar after this flight.",
      );
    if (
      !controlsChanged(previous, o) &&
      Object.keys({ ...previous, ...o }).every(
        (k) =>
          ["extensions", "banks", "expert", "osd"].includes(k) ||
          previous[k] === o[k] ||
          JSON.stringify(previous[k]) === JSON.stringify(o[k]),
      )
    ) {
      updateDisplay(this, next);
      this.o = o;
      return;
    }
    if (o.charge !== previous.charge) this.energy = o.charge / 100;
    if (this.d !== next.d || this.arm !== next.arm || o.wakeOn !== previous.wakeOn)
      this.wake = next.wake;
    if (this.d !== next.d || o.translationOn !== previous.translationOn)
      this.inflowRatio.fill(1);
    if (o.latency !== previous.latency) {
      this.gyroDelay = next.gyroDelay.map(() => this.sensor.slice());
      this.accQueue = next.accQueue.map(() => this.acc.slice());
    }
    if (o.processing !== previous.processing) {
      const cmd = this.cmdDelay[(this.tick + 1) % this.cmdDelay.length];
      this.cmdDelay = next.cmdDelay.map(() => cmd.slice());
    }
    if (
      controlsChanged(previous, o) ||
      JSON.stringify(o.altTune) !== JSON.stringify(previous.altTune) ||
      this.tune?.receiverHz !== next.tune?.receiverHz ||
      o.aid !== previous.aid ||
      JSON.stringify(o.bf) !== JSON.stringify(previous.bf) ||
      o.assist !== previous.assist
    ) {
      this.tune = o.bf
        ? new Tune(o.bf, dt, this.sensor, next.tune.receiverHz)
        : null;
      this.heldCommand.fill(0);
      for (const slot of this.cmdDelay) slot.fill(0);
      this.mixRange = 0;
      this.yawLimited = 0;
      this.clipped = false;
      this.alt = next.alt;
      if (this.ext && next.ext && this.ext.f === next.ext.f) {
        for (const k of [
          "distance",
          "laps",
          "peak",
          "spool",
          "raised",
          "wind",
          "rssi",
        ])
          next.ext[k] = this.ext[k];
        if (this.ext.c.launch === next.ext.c.launch)
          next.ext.launch = this.ext.launch;
      }
      this.ext = next.ext;
      if (this.meter.bf === next.meter.bf && this.meter.ap === next.meter.ap) {
        next.meter.used = this.meter.used;
        next.meter.usedWh = this.meter.usedWh;
        if (next.meter.bf) next.meter.critical = this.meter.critical;
      }
      this.meter = next.meter;
      this.aid = next.aid;
      this.I.fill(0);
      this.der.fill(0);
      this.ffSpeed.fill(0);
      this.targetHistory.fill(0);
    } else if (
      JSON.stringify(o.extensions) !== JSON.stringify(previous.extensions)
    )
      updateDisplay(this, next);
    this.powertrain.ambient = next.powertrain.ambient;
    for (const key of [
      "o",
      "layout", "rotors", "obstruction", "nominalRps", "shaftBudget", "hw", "f", "curve",
      "mass",
      "arm",
      "sections","staticCT","staticCP","reSlope","coolingScale",
      "armX",
      "armZ",
      "J",
      "cgZ",
      "d",
      "ct",
      "cp",
      "dragArea", "dragLever", "levelSpeeds", "diskDragArea", "materials",
      "kv",
      "maxSpin", "advanceScale", "loss", "packOhms",
      "bend",
      "propInertia",
      "tau",
      "hoverSpin",
      "trim",
      "rotorDrag",
      "sensorFraction", "sensorDelay",
      "commandFraction",
      "airState",
      "rho",
    ])
      this[key] = next[key];
    this.configureAccelerometer();
    if (o.fault !== previous.fault) refreshProps(this);
    if (this.director) this.refreshAir();
  }
  refreshAir() {
    const { o, p, director: sky } = this;
    this.airState = atmosphere(
      this.weather.alt + p.y + o.elevation,
      o.temp + (sky?.temp ?? 0),
      sky ? Math.max(o.humidity, sky.humidity) : o.humidity,
      o.pressure + (sky?.pressure ?? 0),
    );
    this.powertrain.ambient = this.airState.T - 273.15;
    this.rho = this.airState.rho;
    altitudeLoad(this,this.rho,this.airState.T);
  }
  rand() {
    this.seed = (1664525 * this.seed + 1013904223) >>> 0;
    return this.seed / 2147483648 - 1;
  }
  // Firmware samples the gyro several times per physics tick. Each sample is
  // taken at its own moment of the sensor delay and carries the motor and
  // frame vibration of that moment. The motors receive the average command.
  // What remains is ripple the prop cannot follow, which only heats the motor.
  controlLoops(firmware, out) {
    const { gyroDelay: buffer, gyroNoise: shake, o } = this,
      n = buffer.length,
      loops = firmware.loops;
    let ripple = 0;
    for (let a = 0; a < 3; a++) {
      let sum = 0, square = 0, last = 0;
      for (let j = 0; j < loops; j++) {
        const back = Math.max(0, this.sensorDelay - j / loops),
          k = back | 0;
        const newer = buffer[(this.tick + n - k) % n][a],
          older = buffer[(this.tick + n - k - 1) % n][a];
        const buzz = o.vibrationOn && shake
          ? shake[((j * shake.length) / loops) | 0] * shakeAxis[a] : 0;
        const x = firmware.axis(
          this, a, newer + (back - k) * (older - newer) + buzz, j === loops - 1,
        );
        sum += last = x;
        square += x * x;
      }
      // Copter updates its outputs once, on the last sample of the tick.
      out[a] = this.heldCommand[a] = firmware.ap ? last : sum / loops;
      if (!firmware.ap) ripple += Math.max(0, square / loops - (sum / loops) ** 2);
    }
    this.commandNoise += 0.04 * (ripple - this.commandNoise);
  }
  step(
    input = {},
    floor = -100,
    top = Infinity,
    wall = Infinity,
    wallX = 0,
    wallZ = 0,
    returning = false,
  ) {
    if (this.faultEvent) return;
    const { p, v, w, q, o, f, J, t } = this;
    const up = this.up.set(0, 1, 0).applyQuaternion(q);
    this.heading.setFromQuaternion(q, "YXZ");
    const ex = this.ext,
      att = this.meter.attitude(this);
    const e = (this.controlAttitude = ex ? attitude(ex, this, att) : att);
    this.meter.update(this, dt);
    if (this.pending) checkFault(this);
    const sky = this.director;
    if (sky) sky.observe(this, this.water ? Math.max(floor,0) : floor, dt);
    this.overWater=!!this.water && floor<0;
    this.localRoughness=this.water?shoreRoughness(floor,this.weather.roughness??.03,this.water.z0):undefined;
    if (this.water) floor = this.water.prepare(this, floor);
    this.clearance=p.y-(floor===-100?0:floor);
    windField(this, floor, wall, wallX, wallZ);
    this.windRun += this.meanWind * dt;
    const received = this.receiver.read(this.hw?.build.controlOK === false && o.radioFree !== 1 ? {throttle:0} : input, t, o),
      rc = ex ? ex.receive(this, received) : received;
    this.sticks = rc;
    if (ex) ex.rc = rc;
    const tune = this.tune,
      bf = o.bf;
    const axis = (k) => {
      let x = Number.isFinite(rc[k]) ? clamp(rc[k], -1, 1) : 0;
      if(k==="roll"&&this.practice.drift)x=clamp(x+.055+.01*Math.sin(t*2),-1,1);
      if (k !== "lift") {
        if (this.alt) return this.alt.input(k, x);
        if (bf) x = clamp(x + (1500 - bf.mid_rc) / 500, -1, 1);
      }
      const zone = bf
        ? k === "lift"
          ? 0
          : (k === "yaw" ? bf.yaw_deadband : bf.deadband) / 500
        : o.deadband * 0.01;
      return (Math.sign(x) * Math.max(0, Math.abs(x) - zone)) / (1 - zone);
    };
    this.hold.gap = p.y - floor;
    let pitch = axis("pitch"), roll = axis("roll");
    const simple = returning ? 0 : this.hold.read(this).simple;
    if (simple) [pitch, roll] = pilotFrame(this, simple, pitch, roll);
    const yaw = axis("yaw") * (bf?.yaw_control_reversed === "ON" ? -1 : 1),
      lift = axis("lift"),
      throttle = Number.isFinite(rc.throttle) ? rc.throttle : undefined;
    this.air.copy(v).sub(this.wind);
    const airSpeed = this.air.length();
    this.air.applyQuaternion(this._q.copy(q).conjugate());
    const across = Math.hypot(this.air.x, this.air.z);
    this.refreshAir();
    const rho = this.rho;
    const vi = Math.sqrt((this.mass * g) / (2 * rho * Math.PI * this.d ** 2));
    // GPS multipath is geometric, even with wind simulation disabled.
    this.reflection=clamp(1-wall/15);this.reflectX=wallX;this.reflectZ=wallZ;
    const fx = (this.fx = aero(
      p.y - floor,
      top - p.y,
      wall,
      this.d,
      -this.air.y,
      vi,
      across,
      up.y,
    ));
    // Rate requests in body coordinates +X nose-up, +Y left yaw, +Z left bank.
    const limit = o.rate * rad,
      curve = (a) => a * (1 - o.expo * 0.01 + o.expo * 0.01 * a * a) * limit;
    let target = tune
      ? tune.rates(pitch, yaw, roll)
      : this.alt
        ? this.alt.rates(pitch, yaw, roll, o.assist, o.aid)
        : [-curve(pitch), -curve(yaw) * 0.69, -curve(roll)];
    const outputScale = tune ? tune.ceiling * this.meter.sagScale() : 1;
    let collective;
    const auto = (this.autoThrust = autoThrottle(o, returning));
    if (o.assist) {
      const lateral = v.x * Math.cos(e.y) - v.z * Math.sin(e.y),
        fwd = -v.x * Math.sin(e.y) - v.z * Math.cos(e.y);
      const brake = f.duct && o.guardOn ? 0.075 : 0.045;
      const tilt = bf ? bf.angle_limit * rad : (this.alt?.axes[0].max ?? 0.81),
        bank = this.alt?.axes[2].max ?? tilt,
        bound = bf || this.alt ? tilt : 0.82,
        strength = bf ? bf.angle_p_gain * 0.1 : (this.alt?.axes[0].level ?? 6);
      // Only the game's Level mode and the return flight brake by leaning.
      const assistBrake = returning || !(o.hold > 0) ? brake : 0;
      const held = !returning && o.hold > 2
        ? this.hold.lean(this, pitch, roll, dt) : null;
      const a = clamp(
        held?.[0] ?? tilt * pitch - fwd * assistBrake * (1 - Math.abs(pitch)),
        -bound,
        bound,
      );
      const b = clamp(
        held?.[1] ?? bank * roll - lateral * assistBrake * (1 - Math.abs(roll)),
        this.alt ? -bank : -bound,
        this.alt ? bank : bound,
      );
      target = [
        bf?.level_race_mode === "ON"
          ? target[0]
          : clamp((-a - e.x) * strength, -5, 5),
        tune || this.alt ? target[1] : -yaw * 2.7,
        clamp((-b - e.z) * (this.alt?.axes[2].level ?? strength), -5, 5),
      ];
      const turn = returning || o.hold < 2 ? null : this.hold.turnRate(this, yaw);
      if (turn !== null) target[1] = turn;
    }
    if (this.flip?.rates) target = [...this.flip.rates];
    if (auto) {
      // Return profiles already specify their own vertical speed in m/s.
      const speed = returning ? 7 : lift < 0 ? this.levelSpeeds.down : this.levelSpeeds.up;
      const requested = lift * speed;
      // Only increase damping on excess sink. A reversal through zero
      // speed transitions continuously to the usual climb controller.
      const braking = returning ? 0 :
        this.levelSpeeds.extraDamping * Math.max(0, Math.min(requested, 0) - v.y);
      const climb = !returning && o.hold > 1
        ? this.hold.climb(this, lift, dt)
        : 3.6 * (requested - v.y) + braking;
      // Landed: the controller spools down until the stick asks for a climb.
      if (this.landed && lift > 0.05) this.landed = false;
      collective = this.landed ? 0 :
        (this.mass * clamp(g + climb, 0, 4 * g)) /
        (this.alt?.ap && !this.alt.c.ATC_ANGLE_BOOST
          ? 1
          : Math.max(0.45, up.y));
    } else {
      // Manual throttle. Copter commands thrust, other profiles command drive.
      this.throttle = clamp(
        throttle ?? this.trim + lift * (lift > 0 ? 1 - this.trim : this.trim),
      );
      // A centred touch stick asks for hover. On the ground it means idle.
      if (this.landed) {
        // A full-range throttle leaves the ground from the bottom up.
        if (o.throttleCenter === 2 && throttle !== undefined ? throttle > 0.05 : lift > 0.05)
          this.landed = false;
        else if (!o.throttleCenter) this.throttle = 0;
      }
      if (ex) ex.rawThrottle = this.throttle;
      if (tune) {
        const raw = this.throttle;
        const input = tune.receiverThrottle(raw);
        this.throttle = tune.limitRPM(
          this,
          tune.throttle(input * this.meter.cut),
          raw,
        );
      } else if (this.alt) {
        this.throttle = this.alt.throttle(this.throttle);
        // Stabilize adds thrust as it leans. Betaflight and INAV have their
        // own tilt compensation settings.
        if (o.assist && this.alt.ap && this.alt.c.ATC_ANGLE_BOOST)
          this.throttle = clamp(
            (this.throttle * clamp(10 * up.y)) / Math.max(0.1, up.y),
          );
      }
      collective =
        4 *
        thrust(
          rho,
          (this.maxSpin *
            rotorFraction(this.throttle, this.bend) *
            this.volts *
            outputScale) /
            (4.2 * f.cells),
          this.d,
          this.ct,
        );
    }
    const mean = this.rps.reduce((a, b) => a + b, 0) / 4;
    // A damped frame mode driven by rotor imbalance, sampled by the gyro.
    const sampledFrame = o.vibrationOn ? frameResponse(this, dt, mean) : 0;
    this.vibration = sampledFrame;
    // Game Horizon for loaners and Copter. Blend a leveling rate into
    // manual rates before the inner loop. BF and INAV have their own blends.
    if (!o.assist && o.aid === 1 && !bf && (!this.alt || this.alt.ap)) {
      const mix = (1 - Math.max(Math.abs(pitch), Math.abs(roll))) ** 2;
      for (const i of [0, 2]) {
        const angle = i === 0 ? e.x : e.z;
        const correction = clamp(-angle * (this.alt?.axes[i].level ?? 6), -5, 5);
        target[i] += (correction - target[i]) * mix;
      }
    }
    // Game assist, after the selected rate curve and before the attitude
    // transform. Keep fine turns linear and ease into a finite turn rate.
    if ((o.assist || o.aid === 1) && o.response !== 2) {
      const cap = (o.response === 0 ? 150 : 220) * rad;
      const speed = Math.abs(target[1]);
      if (speed > cap / 2)
        target[1] = Math.sign(target[1]) * cap * .5 *
          (1 + Math.tanh(2 * speed / cap - 1));
    }
    if (ex) ex.shape(this, target, e, pitch, roll);
    if (this.alt) this.alt.shape(this, target, pitch, roll, e);
    if (bf) this.aid.shape(this, target, pitch, roll, e, dt);
    // A delayed command consumes the previous update. Physics keeps its fixed clock.
    const late=this.practice.overload && ((this.tick*17)%43)<9;
    const updatePID = !late;
    if (tune && updatePID) tune.prepare(this, target, mean, [pitch, yaw, roll]);
    if (updatePID) this.setpoint = target;
    const firmware = tune ?? this.alt;
    const omega = [w.x, w.y, w.z],
      buffer = this.gyroDelay,
      commands = this.cmdDelay;
    let measurement = buffer[this.tick % buffer.length],
      future = commands[this.tick % commands.length];
    let cutoff = 1 - Math.exp(-2 * Math.PI * o.filter * dt);
    for (let a = 0; a < 3; a++) {
      measurement[a] =
        omega[a] + this.powertrain.gyroBias*(a===0?1:a===1?-.5:.25) +
        (a === 1 && bf ? (bf.gyro_offset_yaw * rad) / 1640 : 0) +
        (firmware ? 0 : sampledFrame * shakeAxis[a]) +
        this.rand() *
          (o.noise * 0.0005 +
            (this.ledger?.fc[0] ?? 0) * 0.075 +
            o.electrical * 0.000015 * this.amps) +
        (a === 2 ? (o.bias + (t * o.drift) / 60) * rad : 0);
    }
    if (ex) inertial(ex, this, measurement);
    this.meter.gyro(measurement);
    // Interpolate adjacent samples for delays shorter than a tick.
    const sensed = buffer[(this.tick + 2) % buffer.length],
      older = buffer[(this.tick + 1) % buffer.length];
    if (firmware && updatePID) this.controlLoops(firmware, future);
    const calm = this.calm;
    for (let a = 0; a < 3; a++) {
      if (!updatePID || firmware) {
        future[a] = this.heldCommand[a];
        continue;
      }
      let old = this.sensor[a];
      this.sensor[a] +=
        cutoff *
        (sensed[a] + this.sensorFraction * (older[a] - sensed[a]) - old);
      const err = target[a] - this.sensor[a];
      this.slowTarget[a] += (target[a] - this.slowTarget[a]) * relaxStep;
      calm[a] = Math.max(0, 1 - Math.abs(target[a] - this.slowTarget[a]) / 0.7);
      this.der[a] += 0.32 * ((this.sensor[a] - old) / dt - this.der[a]);
      const lastI = this.I[a];
      if (!o.antiWindup || !this.clipped || lastI * err < 0) {
        const limitI = o.antiWindup ? 0.38 : 3;
        // Rest the integral while the stick is moving the target. Otherwise
        // it fills up in a flick and throws the quad past the stop.
        this.I[a] = clamp(lastI + err * dt * calm[a], -limitI, limitI);
      }
      const gain = this.controlJ[a] * (a === 1 ? 0.18 : 1);
      this.ffSpeed[a] +=
        0.2 * ((target[a] - this.targetHistory[a]) / dt - this.ffSpeed[a]);
      this.targetHistory[a] = target[a];
      this.terms[0][a] = gain * o.P * 0.51 * err;
      this.terms[1][a] = gain * o.I * 1.33 * this.I[a];
      this.terms[2][a] =
        -gain * o.D * (a === 1 ? 0.00012 : this.lead) * this.der[a];
      this.terms[3][a] = gain * o.feed * 0.01 * this.ffSpeed[a];
      future[a] = this.heldCommand[a] = this.terms.reduce((a0, v) => a0 + v[a], 0);
    }
    const latest = commands[(this.tick + 2) % commands.length],
      earlier = commands[(this.tick + 1) % commands.length];
    const cmd = this.delayedCommand;
    for (let a = 0; a < 3; a++)
      cmd[a] = latest[a] + this.commandFraction * (earlier[a] - latest[a]);
    this.tick++;
    const lever = (this.d * this.cp) / (2 * Math.PI * this.ct),
      maxRps = this.powered
        ? (this.maxSpin * this.volts * outputScale) / (4.2 * f.cells)
        : 0;
    let sum = 0,
      mx = 0,
      my = 0,
      mz = 0,
      power = 0,
      rotorL = 0,
      sideForce = 0,
      diskResistance = 0,
      forwardForce = 0;
    this.clipped = false;
    const inverse = 1 / thrust(rho, 1, this.d, this.ct);
    if(this.heightLimit!=null)collective=limitClimb(this,collective,up.y);
    if (auto||this.braking)
      this.throttle = maxRps
        ? driveFraction(
            clamp(Math.sqrt((collective * inverse) / 4) / maxRps),
            this.bend,
          )
        : 0;
    const direction =
      bf?.yaw_motors_reversed === "ON" || this.alt?.c.motor_direction_inverted
        ? -1
        : 1;
    if (tune || this.alt) {
      mixFirmware(
        this,
        cmd,
        direction,
        Math.max(Math.abs(pitch), Math.abs(roll), Math.abs(yaw)),
      );
      if (ex) ex.afterMix(this);
      if (!maxRps) this.outputs.fill(0);
    } else {
      // The original TrueQuad controller commands physical torque.
      const ceilingThrust = (maxRps * maxRps) / inverse,
        idleThrust = ceilingThrust * 0.045 ** 2;

      let high = -Infinity,
        low = Infinity;
      for (let i = 0; i < 4; i++) {
        let demand =
          0.25 *
          ((-zdir[i] * cmd[0]) / this.armZ +
            (spin[i] * direction * cmd[1]) / lever +
            (xdir[i] *
              (cmd[2] +
                (cmd[1] * direction * this.arm * (f.sweep || 0)) / lever)) /
              (this.arm * (f.aspect || 1)));
        this.mix[i] = demand;
        low = Math.min(low, demand);
        high = Math.max(high, demand);
      }
      this.mixRange = (high - low) / Math.max(ceilingThrust - idleThrust, 1e-9);
      let authority = Math.min(
        1,
        (ceilingThrust - idleThrust) / Math.max(high - low, 1e-9),
      );
      const common = clamp(
        0.25 * collective,
        idleThrust - authority * low,
        ceilingThrust - authority * high,
      );
      this.clipped =
        authority < 1 || Math.abs(common - 0.25 * collective) > 0.000001;
      for (let i = 0; i < 4; i++) {
        const force = common + authority * this.mix[i];
        this.outputs[i] = maxRps
          ? driveFraction(
              clamp(Math.sqrt(Math.max(0, force) * inverse) / maxRps),
              this.bend,
            )
          : 0;
      }
    }
    // On the ground an automatic throttle idles and stops correcting.
    if (this.landed && auto && maxRps)
      this.outputs.fill(tune?.idle ?? this.alt?.idle ?? 0.045);
    if (this.turtle) turtleOutputs(this, pitch, roll, maxRps);
    this.centerThrust.set(0, 0, 0);
    this.wake.start(t);
    fx.envelope = fx.wash;
    fx.wash = 0;
    // Wall direction is a world vector. Use the actual rotor positions,
    // independent of the attitude estimate used by the controller.
    // Vertical offsets of the four hubs for near-surface inflow.
    const vx = 2 * (q.x * q.y + q.z * q.w),
      vzHub = 2 * (q.y * q.z - q.x * q.w);
    const drive = this.powertrain;
    for (let i = 0; i < 4; i++) {
      const rx = xdir[i] * this.armX[i] - o.cg * 0.001,
        rz = zdir[i] * this.armZ - this.cgZ;
      const hub = this.wake.hubs[i].set(rx, 0, rz).applyQuaternion(q).add(p);
      windField(this, floor, wall, wallX, wallZ, hub, this.hubWind);
      this.hubWinds[i].copy(this.hubWind);
      const flow = this.flows[i]
        .copy(v)
        .sub(this.hubWind)
        .applyQuaternion(this._q);
      drive.axial[i] = flow.y + w.z * rx - w.x * rz + this.wake.externalFlow[i];
    }
    if (o.wakeOn) this.wake.prepare(t);
    drive.solve(
      this,
      dt,
      this.powered ? (this.maxSpin * outputScale) / (4.2 * f.cells) : 0,
    );
    // Turtle mode runs the props backwards, at about half their thrust.
    const sense = this.turtle?.ready ? -1 : (ex?.sign ?? 1);
    for (let i = 0; i < 4; i++) {
      const x = xdir[i],
        z = zdir[i],
        s = spin[i] * this.rotors.spin[i] * sense;
      const previous = this.rps[i],
        rotation = (this.rps[i] = drive.nextSpeed[i]);
      this.rotorPhase[i] =
        (this.rotorPhase[i] - s * rotation * dt * 2 * Math.PI) % (2 * Math.PI);
      const rx = x * this.armX[i] - o.cg * 0.001,
        rz = z * this.armZ - this.cgZ;
      const hub = this.wake.hubs[i],
        flow = this.flows[i];
      this.hubWind.copy(this.hubWinds[i]);
      this.hubAir.copy(flow);
      const hubX = flow.x + w.y * rz,
        hubZ = flow.z - w.y * rx;
      const axial = drive.axial[i];
      const advance = axial / (Math.max(rotation, 1) * this.d) * this.advanceScale;
      const ct =
        (this.ct * evaluate(this.curve.ct, advance)) / this.curve.ct[0];
      const intact = 1 - this.damage[i],
        moment = this.propInertia * (1 - 0.78 * this.damage[i]);
      const torque = drive.aeroTorque[i];
      power += torque * rotation * 2 * Math.PI;
      const dragK = o.rotorOn
        ? (intact * this.rotorDrag * rotation * rho) / 1.225
        : 0;
      const hubDragX = -dragK * hubX,
        hubDragZ = -dragK * hubZ;
      sideForce += hubDragX;
      forwardForce += hubDragZ;
      my += rz * hubDragX - rx * hubDragZ;
      // Small flapping moment proportional to rotor speed and local crossflow.
      const flap = dragK * (f.duct && o.guardOn ? 0.005 : 0.003);
      // First-order blade response, longer for flexible blades at low RPM.
      const response=-Math.expm1(-dt*Math.max(30,rotation)*2*Math.PI/(1+.02*o.elastic));
      this.flapX[i]+=response*(hubX-this.flapX[i]);
      this.flapZ[i]+=response*(hubZ-this.flapZ[i]);
      mx += flap * this.flapZ[i];
      mz -= flap * this.flapX[i];

      const hoverEquivalent = intact * thrust(rho, rotation, this.d, this.ct);
      const induced = inducedSpeed(hoverEquivalent, this.d, rho);
      const exposureReference = Math.max(0.35, 0.6 * vi + 0.4 * induced);
      const localEnvelope = aero(
        Infinity,
        Infinity,
        Infinity,
        this.d,
        -axial,
        exposureReference,
        Math.hypot(hubX, hubZ),
      ).wash;
      const exposure = o.wakeOn
        ? this.wake.encounter(
            i,
            hub,
            t,
            up,
            exposureReference,
            dt,
            localEnvelope,
            o.crossOn,
          )
        : 0;
      fx.wash += 0.25 * exposure;
      const perturbation = clamp(0.085 * this.wake.amplitude[i], -0.25, 0.25);
      const dh = rx * vx + rz * vzHub;
      const wallGap=wall-wallX*(hub.x-p.x)-wallZ*(hub.z-p.z);
      const wallLocal=clamp(1-Math.max(0,wallGap)/(1.6*this.d));
      const guard=f.duct&&o.guardOn;
      const guardWear=guard?this.guardDamage[i]:0;
      const near =
        p.y - floor < 4 * this.d || top - p.y < 4 * this.d
          ? aero(
              p.y + dh - floor - (this.water?.offset(p,hub) ?? 0),
              top - p.y - dh,
              wall,
              this.d,
              -axial,
              vi,
              across,
              up.y,
            )
          : fx;
      // The UIUC curves cover axial inflow. A bounded proxy accounts for
      // the remaining transverse induced-flow relief and frame shadow.
      const localCross = Math.hypot(hubX, hubZ);
      // Use undisturbed airflow here. Wake effects already modify thrust.
      if (o.rotorOn && this.powered && rotation > 0 && this.armDamage[i] < 1)
        diskResistance += descentDrag(this.diskDragArea * intact, rho, -flow.y,
          localCross, induced);
      const ratio = this.inflowRatio[i] = o.translationOn
        ? dynamicInflow(this.inflowRatio[i], localCross, induced, this.d, dt)
        : 1;
      // The 4% limit is an empirical game scale. 1-ratio^4 recovers
      // the previous small-crossflow slope and vanishes at settled hover.
      const clean = 0.04 * (1 - sq(sq(ratio)));
      const shadow = o.airframeOn
        ? 0.034 * clamp(-(x * hubX + z * hubZ) / 13) * clamp(localCross / 6)
        : 0;
      const bend = o.elastic * 0.0012 * sq(rotation / this.maxSpin);
      // First moment of section lift sets an advancing-side offset.
      // In body XZ the positive thrust lever is perpendicular to crossflow.
      const advanceCross=localCross/Math.max(1,Math.PI*rotation*this.d);
      const shift=this.bladeShift[i]=o.rotorOn && localCross>1e-6 && rotation>1 ?
        .5*this.d*liftOffset(this.sections,advanceCross,(axial+induced*ratio)/(Math.PI*rotation*this.d)) /
          (1+o.elastic*.01) : 0;
      const scale=localCross>1e-6?s*shift/localCross:0;
      const liftX=rx-scale*hubZ, liftZ=rz+scale*hubX;
      const flexLoss=o.elastic*.001*clamp(advanceCross);
      const root=this.armDamage[i];
      const surfaceFade=1/(1+sq(localCross/Math.max(1,vi*2)));
      const aeroFactor =
        (1 +
          clean -
          shadow -
          bend - flexLoss - (this.frameDamage??0)*.02 - root*.04 +
          (o.groundOn ? near.floor*surfaceFade : 0) +
          (o.ceilingOn ? near.ceiling*surfaceFade : 0) - guardWear*.035/1.035 -
          (o.wallOn
            ? (.12+(guard?.018:0))*wallLocal
            : 0) -
          exposure * (0.135 - perturbation)) *
        (root>=1 ? 0 : intact);
      const force = (this.thrust[i] =
        thrust(rho, rotation, this.d, ct) * aeroFactor *
        this.rotors.force[i] * (1 - .055 * drive.film - drive.ice * (.22+.04*i)) *
        (this.turtle?.ready ? -0.5 : sense));
      if (o.wakeOn && force >= 0)
        this.wake.emit(
          i,
          hub,
          up,
          this.hubWind,
          t,
          inducedSpeed(force, this.d, rho),
        );
      sum += force;
      mx -= liftZ * force;
      this.centerThrust.x += liftX * force;
      this.centerThrust.z += liftZ * force;
      mz += liftX * force;
      my += s * (torque + (moment * (rotation - previous) * 2 * Math.PI) / dt);
      rotorL -= s * (previous + rotation) * Math.PI * moment;
    }
    if (sum > 0) this.centerThrust.divideScalar(sum);
    this.motor = this.rps.reduce((a, b) => a + b, 0) / (4 * this.maxSpin);
    this.demand = collective;
    this.power = power;
    this.powertrain.update(this, dt);
    if(this.faultEvent) return;
    // Euler rigid body dynamics and rotor angular momentum.

    const drag = o.bodyOn ? 0.5 * rho * this.dragArea * airSpeed : 0;
    // Optional learned crossflow correction on the VX experimental profile.
    if (o.learnedFlow && this.tick % 8 === 1) {
      this.flowInputs ??= new Float32Array(3);
      this.flowInputs[0] = Math.min(1, airSpeed / 25);
      this.flowInputs[1] = Math.abs(this.air.y) / Math.max(0.001, airSpeed);
      this.flowInputs[2] = Number(f.duct && o.guardOn);
      this.flowGain = clamp(predict("flow", this.flowInputs));
    }
    this.dragVelocity.copy(this.air);
    if (o.learnedFlow && airSpeed > 0)
      this.dragVelocity.multiplyScalar(
        1 + (0.12 * (this.flowGain ?? 0) * across) / airSpeed,
      );
    // Side area grows with longitudinal span. Preserve vertical CdA.
    const aspect=clamp(this.armZ/this.arm,.6,1.4);
    this.dragVelocity.x*=aspect;
    this.dragVelocity.z/=aspect;
    this.dragVelocity.y *= verticalAreaRatio;
    if (o.bodyOn) {
      this.bodyForce.copy(this.dragVelocity).multiplyScalar(-drag);
      bodyMoment(this.bodyTorque, this, this.air, this.bodyForce, airSpeed);
      mx += this.bodyTorque.x;
      my += this.bodyTorque.y;
      mz += this.bodyTorque.z;
    }
    // Resolve forces in the same orientation used to compute local airflow.
    this.force
      .set(sideForce, sum + diskResistance, forwardForce)
      .addScaledVector(this.dragVelocity, -drag);
    // The calibrated pass is a prescribed downward world acceleration
    // applied at the CG. Transform before sampling the virtual IMU.
    if (this.labDownwash) {
      const load=this.mass*g*this.labDownwash;
      this.force.x-=load*2*(q.x*q.y+q.z*q.w);
      this.force.y-=load*up.y;
      this.force.z-=load*2*(q.y*q.z-q.x*q.w);
    }
    this.dragForce.copy(this.force);
    this.dragForce.y -= sum;
    this.dragForce.applyQuaternion(q);
    this.thrustVector.copy(up).multiplyScalar(sum);
    this.specific.copy(this.force).divideScalar(this.mass);
    const packets = this.accQueue,
      n = packets.length;
    const current = packets[(this.tick - 1) % n],
      recent = packets[(this.tick + 1) % n],
      olderAccel = packets[this.tick % n];
    for (let a = 0; a < 3; a++) {
      current[a] =
        this.specific.getComponent(a) + this.powertrain.gyroBias*(a===0?4:-2) +
        o.noise * 0.0015 * this.rand() +
        (a === 0 ? (o.bias + (t * o.drift) / 60) * 0.005 : 0);
    }
    if (ex) {
      inertial(ex, this, current, true);
      ex.distance += v.length() * dt;
      if (ex.f === "ap") instruments(ex, this, dt);
    }
    this.meter.gyro(current);
    for (let a = 0; a < 3; a++) {
      const delayed =
        recent[a] + this.sensorFraction * (olderAccel[a] - recent[a]);
      this.acc[a] = this.accFilter
        ? this.accFilter[a](delayed)
        : this.acc[a] + cutoff * (delayed - this.acc[a]);
    }
    this.force.applyQuaternion(q);
    this.angularAcceleration.copy(w).negate();
    if (o.dampOn) rotationDamping(this.angularDrag, this, airSpeed);
    integrateAttitude(
      w,
      q,
      this._q,
      J,
      mx,
      my,
      mz,
      o.gyroOn ? rotorL : 0,
      dt,
      o.dampOn ? this.angularDrag : null,
    );
    this.angularAcceleration.add(w).divideScalar(dt);
    this.force.y -= this.mass * g;
    this.acceleration.copy(this.force).divideScalar(this.mass);
    p.addScaledVector(v, dt).addScaledVector(
      this.force,
      (0.5 * dt * dt) / this.mass,
    );
    v.addScaledVector(this.force, dt / this.mass);
    stopAtBoundary(this);
    if (
      !Number.isFinite(
        p.lengthSq() + q.lengthSq() + v.lengthSq() + w.lengthSq() + this.volts,
      )
    )
      throw new RangeError(
        "Simulation stopped outside the finite model domain.",
      );
    stepFragments(this,dt,floor);
    this.t += dt;
  }
}
