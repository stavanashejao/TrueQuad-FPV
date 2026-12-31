import {downwashDeficit} from "./wake.js";
import { Vector3 as V } from "three";
import { Flight, dt, rad } from "./physics.js";
import { contact } from "./contact.js";
import { brushTree, requestFault } from "./damage.js";
import { scenario } from "./director.js";
export const channels = {
  tracking: ["Setpoint / gyro", "°/s", ["target", "gyro"]],
  motion: ["Body angular rate", "°/s", ["trueRate"]],
  error: ["Rate error", "°/s", ["error"]],
  pid: ["P / I / D / FF", "mN·m", ["P", "I", "D", "FF"]],
  rpm: ["Rotor speed", "RPM", ["r1", "r2", "r3", "r4"]],
  output: ["Motor command", "%", ["m1", "m2", "m3", "m4"]],
  volts: ["Battery voltage", "V", ["volts"]],
  amps: ["Current", "A", ["amps"]],
  thermal: [
    "Pack / hottest motor / ESC / VTX",
    "°C",
    ["batteryTemp", "hotMotor", "escTemp", "vtxTemp"],
  ],
  motorsHeat: [
    "Motor temperatures",
    "°C",
    ["motorTemp", "motor2Temp", "motor3Temp", "motor4Temp"],
  ],
  moisture: ["Board wetness / rotor film / ice","%",["wet","film","ice"]],
  atmosphere: ["Ambient / dew point / board surface","°C",["ambient","dew","surface"]],
  electrical: ["Pack / connector / regulator load","%",["packLoad","leadLoad","railLoad"]],
  wind: ["Wind X / Y / Z", "m/s", ["windX", "windY", "windZ"]],
  induction: ["Induced speed / hover · FL FR RR RL", "%", ["ratio1", "ratio2", "ratio3", "ratio4"]],
  packHeat: ["Pack heat · series / polarization", "W", ["seriesHeat", "polarHeat"]],
  inflow: [
    "Other rotors · signed inflow",
    "m/s",
    ["flow1", "flow2", "flow3", "flow4"],
  ],
  torque: ["Motor torque", "mN·m", ["q1", "q2", "q3", "q4"]],
  damage: ["Worst blade loss", "%", ["damage"]],
  props: ["Prop loss · FL FR RR RL", "%", ["prop1", "prop2", "prop3", "prop4"]],
  drives: [
    "Motor wear · FL FR RR RL",
    "%",
    ["wear1", "wear2", "wear3", "wear4"],
  ],
  rotorLift: [
    "Rotor thrust · FL FR RR RL",
    "N",
    ["lift1", "lift2", "lift3", "lift4"],
  ],
  structure: ["Frame / worst guard damage", "%", ["frameLoss", "guardLoss"]],
  weather: ["Rain / mist / humidity", "%", ["rain", "mist", "humidity"]],
  ambient: ["Air temperature", "°C", ["ambient"]],
  cg: ["Thrust center X / Z", "mm", ["centerX", "centerZ"]],
  pressure: ["Air pressure", "hPa", ["pressure"]],
  elevation: ["Above sea level / local surface","m",["msl","agl"]],
  altitudeBand: ["Above launch / game limit","m",["abovePad","climbLimit"]],
  windProfile: ["Mean wind / horizontal gusts included","m/s",["meanWind","instantWind"]],
  blades: ["Lift offset · FL FR RR RL","mm",["offset1","offset2","offset3","offset4"]],
  sections: ["Worst wear · root / span / mount","%",["rootWear","spanWear","mountWear"]],
  roots: ["Arm wear · FL FR RR RL","%",["root1","root2","root3","root4"]],
  sea: ["Water elevation","m",["waveY"]],
  surf: ["Breaking at low altitude","%",["breaker"]],
  hover: ["Ideal hover / actual mean","RPM",["hoverRPM","avgRPM"]],
  density: ["Air density", "kg/m³", ["density"]],
  passingWake: ["Downwash pass · external load","% weight",["passingWake"]],
  wake: ["Wake exposure", "%", ["wash"]],
  accelerometer: [
    "Virtual accelerometer · body axes",
    "m/s²",
    ["accX", "accY", "accZ"],
  ],
  accel: ["World acceleration", "m/s²", ["ax", "ay", "az"]],
  imu: ["Accelerometer", "m/s²", ["imuX", "imuY", "imuZ"]],
  force: ["Thrust / drag / weight", "N", ["lift", "drag", "weight"]],
  height: ["Height", "m", ["height"]],
  speed: ["Speed", "m/s", ["speed"]],
  drift: ["Horizontal travel", "m", ["drift"]],
  vibration: ["Gyro vibration", "°/s", ["vibration"]],
  spectrum: ["Vibration spectrum", "°/s", ["amplitude"]],
};
export const scenarios = [
  "Roll step",
  "Pitch step",
  "Yaw step",
  "Drop to idle",
  "Climb and settle",
  "Vertical wake",
  "Moving descent",
  "Wind corridor",
  "Indoor gym",
  "Open field",
  "Banked hover",
  "Hard landing",
  "Near wall",
  "Near ceiling",
  "Ground cushion",
  "Bent prop · B at 0.6 s",
  "Motor failure · B at 0.6 s",
  "Passing rain · B only",
  "Leaf brush · B only",
  "Dense branch brush · B only",
  "Gravel landing · B only",
  "High wind · B at 22 m/s",
  "Highland · B at 2,500 m",
  "Heat · B at +25 °C offset",
  "Humidity · B at 95% RH",
  "Cold pack · B at −20 °C offset",
  "Freezing rain · B only",
  "Squall · B only",
  "Downwash pass · B only",
];
// Predeclare the entire channel layout once so repeated ticks can update
// existing slots without creating property names or changing row shape.
function emptySample() {
  return {
    t: 0,
    q: [0, 0, 0, 1],
    pos: [0, 0, 0],
    target: 0,
    gyro: 0,
    error: 0,
    trueRate: 0,
    firmware: 0,
    P: 0,
    I: 0,
    D: 0,
    FF: 0,
    volts: 0,
    amps: 0,
    batteryTemp: 0,
    seriesHeat: 0, polarHeat: 0,
    ratio1:100, ratio2:100, ratio3:100, ratio4:100,
    motorTemp: 0,
    motor2Temp: 0,
    motor3Temp: 0,
    motor4Temp: 0,
    hotMotor: 0,
    escTemp: 0,
    vtxTemp: 0,
    film:0, wet:0, ice:0, dew:0, surface:0, packLoad:0, leadLoad:0, railLoad:0, stopped:0, stopReason:"",
    powerLimit: false,
    windX: 0,
    windY: 0,
    windZ: 0,
    accX: 0,
    accY: 0,
    accZ: 0,
    ax: 0,
    ay: 0,
    az: 0,
    imuX: 0,
    imuY: 0,
    imuZ: 0,
    thrustVec: [0, 0, 0],
    dragVec: [0, 0, 0],
    lift: 0,
    drag: 0,
    weight: 0,
    height: 0,
    speed: 0,
    drift: 0,
    vibration: 0,
    rootWear:0,spanWear:0,mountWear:0,
    passingWake:0,
    wash: 0,
    clipped: 0,
    damage: 0,
    rain: 0,
    mist: 0,
    humidity: 0,
    ambient: 0,
    frameLoss: 0,
    guardLoss: 0,
    pressure: 0,
    abovePad:0,climbLimit:0,msl:0,agl:0,meanWind:0,instantWind:0,hoverRPM:0,avgRPM:0,
    offset1:0,offset2:0,offset3:0,offset4:0,root1:0,root2:0,root3:0,root4:0,
    waveY:0,breaker:0,
    density: 0,
    centerX: 0,
    centerZ: 0,
    center: [0, 0, 0],
    kv: 0,
    thermalLimit: false,
    prop1: 0,
    wear1: 0,
    lift1: 0,
    q1: 0,
    flow1: 0,
    m1: 0,
    r1: 0,
    prop2: 0,
    wear2: 0,
    lift2: 0,
    q2: 0,
    flow2: 0,
    m2: 0,
    r2: 0,
    prop3: 0,
    wear3: 0,
    lift3: 0,
    q3: 0,
    flow3: 0,
    m3: 0,
    r3: 0,
    prop4: 0,
    wear4: 0,
    lift4: 0,
    q4: 0,
    flow4: 0,
    m4: 0,
    r4: 0,
  };
}
export function sample(s, axis = 2, data = emptySample()) {
  const target = -s.setpoint[axis] / rad,
    gyro = -s.sensor[axis] / rad;
  const b = s.powertrain;
  data.t = s.t;
  data.q = s.q.toArray(data.q);
  data.pos = s.p.toArray(data.pos);
  data.target = target;
  data.gyro = gyro;
  data.error = target - gyro;
  data.trueRate = -s.w.getComponent(axis) / rad;
  data.firmware = Number(!!(s.tune || s.alt));
  const factor = data.firmware ? 100 : 1000;
  data.P = -s.terms[0][axis] * factor;
  data.I = -s.terms[1][axis] * factor;
  data.D = -s.terms[2][axis] * factor;
  data.FF = -s.terms[3][axis] * factor;
  data.volts = s.volts;
  data.amps = s.amps;
  data.batteryTemp = b.pack;
  data.motorTemp = b.temp[0];
  data.motor2Temp = b.temp[1];
  data.motor3Temp = b.temp[2];
  data.motor4Temp = b.temp[3];
  data.hotMotor = Math.max(b.temp[0], b.temp[1], b.temp[2], b.temp[3]);
  data.escTemp = b.esc;
  data.vtxTemp = b.vtx;
  data.wet=100*b.wet; data.film=100*b.film; data.ice=100*b.ice;
  data.surface=b.surface;
  data.dew=Math.max(-100,s.airState.dew);
  const build=s.hw?.build;
  data.packLoad=build ? 100*s.amps/(build.packLimit*s.o.capacity*.01) : 0;
  data.leadLoad=build ? 100*s.amps/build.leadLimit : 0;
  data.railLoad=build ? 100*(b.railWatts ?? build.regulator)/build.rail : 0;
  data.stopped=Number(!!s.faultEvent);
  data.stopReason=s.faultEvent?.reason ?? "";
  data.windX = s.wind.x;
  data.windY = s.wind.y;
  data.windZ = s.wind.z;
  [data.accX, data.accY, data.accZ] = s.acc;
  data.ax = s.acceleration.x;
  data.ay = s.acceleration.y;
  data.az = s.acceleration.z;
  data.imuX = s.acc[0];
  data.imuY = s.acc[1];
  data.imuZ = s.acc[2];
  data.thrustVec = s.thrustVector.toArray(data.thrustVec);
  data.dragVec = s.dragForce.toArray(data.dragVec);
  data.lift = s.thrustVector.length();
  data.drag = s.dragForce.length();
  data.weight = s.mass * 9.80665;
  data.height = s.p.y;
  data.speed = s.v.length();
  data.drift = Math.hypot(s.p.x - s.origin.x, s.p.z - s.origin.z);
  data.vibration = s.vibration / rad;
  const sections = s.sectionsWear;
  data.rootWear=100*Math.max(sections[0],sections[3],sections[6],sections[9]);
  data.spanWear=100*Math.max(sections[1],sections[4],sections[7],sections[10]);
  data.mountWear=100*Math.max(sections[2],sections[5],sections[8],sections[11]);
  data.passingWake = 100 * s.labDownwash;
  data.wash = 100 * (s.fx?.wash || 0);
  data.clipped = s.clipped || b.limited ? 1 : 0;
  data.damage = Math.max(...s.damage) * 100;
  data.rain = 100 * (s.director?.rain ?? 0);
  data.mist = 100 * (s.director?.mist ?? 0);
  data.humidity = Math.max(s.o.humidity, s.director?.humidity ?? 0);
  data.ambient = s.airState.T - 273.15;
  data.frameLoss = s.frameDamage * 100;
  data.guardLoss = Math.max(...s.guardDamage) * 100;
  data.pressure = s.airState.p / 100;
  data.density = s.rho;
  data.msl=s.weather.alt+s.o.elevation+s.p.y;
  data.abovePad=s.p.y-s.origin.y;
  data.climbLimit=s.climbLimit??0;
  data.agl=s.clearance??s.p.y;
  data.meanWind=s.meanWind??0;
  data.instantWind=Math.hypot(s.wind.x,s.wind.z);
  data.seriesHeat = s.amps * s.amps * (b.resistance ?? 0);
  data.polarHeat = b.polarHeat ?? 0;
  data.ratio1 = 100 * s.inflowRatio[0];
  data.ratio2 = 100 * s.inflowRatio[1];
  data.ratio3 = 100 * s.inflowRatio[2];
  data.ratio4 = 100 * s.inflowRatio[3];
  data.hoverRPM=s.hoverSpin*60;
  data.avgRPM=(s.rps[0]+s.rps[1]+s.rps[2]+s.rps[3])*15;
  data.waveY=s.overWater?s.water.local.height:0;
  data.breaker=s.water?.active?100*s.water.local.breaker:0;
  for(let i=0;i<4;i++){
    data["root"+(i+1)]=100*s.armDamage[i];
    data["offset"+(i+1)]=1000*s.bladeShift[i];
  }
  data.centerX = s.centerThrust.x * 1000;
  data.centerZ = s.centerThrust.z * 1000;
  data.center = s.centerThrust.toArray(data.center);
  data.kv = s.kv;
  data.thermalLimit = b.thermalLimit;
  data.powerLimit = b.limited;

  data.prop1 = 100 * s.damage[0];
  data.wear1 = 100 * s.motorDamage[0];
  data.lift1 = s.thrust[0];
  data.q1 = 1000 * b.torque[0];
  data.flow1 = s.wake.externalFlow[0];
  data.m1 = s.outputs[s.rotors.channel[0]] * 100;
  data.r1 = s.rps[0] * 60;
  data.prop2 = 100 * s.damage[1];
  data.wear2 = 100 * s.motorDamage[1];
  data.lift2 = s.thrust[1];
  data.q2 = 1000 * b.torque[1];
  data.flow2 = s.wake.externalFlow[1];
  data.m2 = s.outputs[s.rotors.channel[1]] * 100;
  data.r2 = s.rps[1] * 60;
  data.prop3 = 100 * s.damage[2];
  data.wear3 = 100 * s.motorDamage[2];
  data.lift3 = s.thrust[2];
  data.q3 = 1000 * b.torque[2];
  data.flow3 = s.wake.externalFlow[2];
  data.m3 = s.outputs[s.rotors.channel[2]] * 100;
  data.r3 = s.rps[2] * 60;
  data.prop4 = 100 * s.damage[3];
  data.wear4 = 100 * s.motorDamage[3];
  data.lift4 = s.thrust[3];
  data.q4 = 1000 * b.torque[3];
  data.flow4 = s.wake.externalFlow[3];
  data.m4 = s.outputs[s.rotors.channel[3]] * 100;
  data.r4 = s.rps[3] * 60;
  return data;
}
export function record(options, id, experiment = true, amplitude = 0.48) {
  const indoor = id === 8;
  // Leave room for inverted step responses. Ground strikes must not enter rate metrics.
  const height =
    { 0: 120, 1: 120, 2: 120, 8: 3, 11: 1.8, 13: 4.84, 14: 0.12, 20: 1.8 }[
      id
    ] ?? 25;
  const weather = {
    alt: id>=21 ? 0 : 100,
    uniform:id>=21, // Controlled lab trials specify wind at the aircraft.
    indoor,
    speed: id===28 ? 0 : id>=21 ? (experiment && id===21 ? 22 : id===27 ? 12 : 4) : id === 7 ? 5 : id === 9 || id === 17 ? 3 : 0,
    az: 0,
  };
  const s = new Flight(
    {
      ...options,
      assist: id>=21,
      ...(id>=21 ? {wind:100, heading:0, gust:0, eddy:0, shear:0, draft:0, thermal:0, squall:0,
        windOn:true, pressure:0, seed:411, elevation:id===22&&experiment?2500:0,
        temp:id===26 || (id===25&&experiment)?-20:id===23&&experiment?25:0,
        humidity:id===24&&experiment?95:0} : {}),
      ...(id === 20 ? { friction: experiment ? 105 : 40 } : {}),
    },
    new V(0, height, 0),
    weather,
  );
  if (id === 17 && experiment)
    s.director = scenario(
      { mode: "fixed", start: "shower", seed: 357, hour: 15, scale: 0 },
      3,
      false,
    );
  if (experiment && (id===26 || id===27))
    s.director=scenario({mode:"fixed",start:id===27?"squall":"shower",seed:411,strength:100,hour:9,scale:0},0,false);
  if(s.director) s.refreshAir();
  if (id === 5 || id === 6) s.v.set(id === 6 ? 8 : 0, -6, 0);
  if (id === 10) s.q.setFromAxisAngle(new V(0, 0, 1), Math.PI / 3);
  if (id === 11) s.v.y = -3;
  if (id === 20) s.v.set(3, -3, 0);
  if (id === 18 || id === 19) s.v.x = 3;
  const out = [];
  for (let i = 0; i < Math.round(2.5 / dt); i++) {
    // Same pilot command in A and B. Only B receives the selected fault.
    if (id===28 && experiment) s.labDownwash=downwashDeficit((i*dt-1.25)*.4);
    if (experiment && i === 288 && (id === 15 || id === 16))
      requestFault(s, id === 15 ? "bent" : "stop", 0);
    const rc = {};
    if (id < 3 && i >= 96 && i < 384)
      rc[["roll", "pitch", "yaw"][id]] = Number.isFinite(amplitude)
        ? Math.min(1, Math.max(0, amplitude))
        : 0.48;
    if (id === 3 || id === 11 || id === 20) rc.throttle = 0;
    if (id === 4 && i > 96 && i < 384) rc.lift = 0.65;
    if (id === 8 || id === 9) rc.pitch = i >= 96 && i < 180 ? 0.25 : 0;
    s.step(
      rc,
      0,
      id === 13 || indoor ? 5 : Infinity,
      id === 12 || id === 7 ? s.d * 1.15 : Infinity,
      -1,
      0,
    );
    if (experiment && (id === 18 || id === 19) && i >= 96 && i < 144)
      brushTree(
        s,
        { foliage: [0, height, -1], density: id === 18 ? 0.13 : 0.85 },
        dt,
      );
    const floor = s.d * 0.5;
    if (s.p.y < floor) contact(s, new V(0, 1, 0), floor - s.p.y);
    if ((id === 13 || indoor) && s.p.y > 5 - floor)
      contact(s, new V(0, -1, 0), s.p.y - 5 + floor);
    out.push(sample(s, id === 1 ? 0 : id === 2 ? 1 : 2));
  }
  return out;
}
export function summary(rows, step = false) {
  const rms = (k) =>
    Math.sqrt(rows.reduce((a, r) => a + r[k] ** 2, 0) / rows.length);
  const max = (k) => Math.max(...rows.map((r) => r[k]));
  // For the 0.2–0.8 s stick step, use a fixed trailing plateau as the
  // reference, even if setpoint filtering causes a transient peak.
  const pulse = step ? rows.slice(96, 384) : [];
  const plateau = pulse.slice(-24);
  const peak =
    plateau.reduce((n, r) => n + r.target, 0) / Math.max(1, plateau.length);
  const start = pulse.findIndex((r) => r.target > 0.01 * peak);
  const response = peak > 1 && start >= 0 ? pulse.slice(start) : [];
  const last = response.findLastIndex(
    (r) => Math.abs(r.gyro - peak) > 0.05 * peak,
  );
  const low = response.findIndex((r) => r.gyro >= 0.1 * peak);
  const high = response.findIndex((r) => r.gyro >= 0.9 * peak);
  const tail = rows.slice(-192);
  return {
    rise:
      low >= 0 && high > low
        ? (response[high].t - response[low].t) * 1000
        : null,
    residual: Math.sqrt(
      tail.reduce((n, r) => n + r.trueRate ** 2, 0) / tail.length,
    ),
    rms: rms("error"),
    vibration: rms("vibration"),
    wake: max("wash"),
    propLoss: max("damage"),
    motorLoss: Math.max(...[1, 2, 3, 4].map((i) => max("wear" + i))),
    maxWind: Math.max(
      ...rows.map((r) => Math.hypot(r.windX, r.windY, r.windZ)),
    ),
    rain: max("rain"),
    travel: rows.at(-1).drift ?? 0,
    peakAmps: max("amps"),
    peakWet: max("wet"),
    peakIce: max("ice"),
    clip: (100 * rows.filter((r) => r.clipped).length) / rows.length,
    overshoot: response.length
      ? Math.max(0, 100 * (Math.max(...response.map((r) => r.gyro)) / peak - 1))
      : null,
    settling:
      response.length && last >= -1 && last + 1 < response.length - 24
        ? (response[last + 1].t - response[0].t) * 1000
        : null,
  };
}
// Iterative radix-2 transform for the live 512-sample view. Keep the exact
// sample spacing for short arbitrary-length selections (no zero padding).
function transform(real) {
  const n = real.length, imag = new Float64Array(n);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (bit & j) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tmp = real[i];
      real[i] = real[j];
      real[j] = tmp;
    }
  }
  for (let width = 2; width <= n; width *= 2) {
    const half = width / 2;
    const cos = Math.cos(2 * Math.PI / width), sin = Math.sin(2 * Math.PI / width);
    let c = 1, s = 0;
    for (let j = 0; j < half; j++) {
      for (let i = j; i < n; i += width) {
        const k = i + half;
        const x = real[k] * c - imag[k] * s;
        const y = real[k] * s + imag[k] * c;
        real[k] = real[i] - x;
        imag[k] = imag[i] - y;
        real[i] += x;
        imag[i] += y;
      }
      const next = c * cos - s * sin;
      s = s * cos + c * sin;
      c = next;
    }
  }
  return imag;
}

// Hann-windowed single-sided amplitude spectrum. Samples are taken at solver rate.
export function spectrum(rows, end = rows.length) {
  const n = Math.min(512, rows.length),
    start = Math.max(0, Math.min(rows.length - n, end - n));
  if (n < 4) return [];
  const window = new Float64Array(n);
  let scale = 0,
    avg = 0;
  for (let j = 0; j < n; j++) avg += rows[start + j].vibration / n;
  for (let j = 0; j < n; j++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (n - 1));
    window[j] = (rows[start + j].vibration - avg) * w;
    scale += w;
  }
  const bin = (k, x, y) => ({
    t: k / (n * dt),
    amplitude: (Math.hypot(x, y) / scale) * (k && 2 * k !== n ? 2 : 1),
  });
  if ((n & (n - 1)) === 0) {
    const imag = transform(window);
    return Array.from({ length: n / 2 + 1 }, (_, k) => bin(k, window[k], imag[k]));
  }
  return Array.from({ length: Math.floor(n / 2) + 1 }, (_, k) => {
    let x = 0,
      y = 0,
      angle = (2 * Math.PI * k) / n,
      c = Math.cos(angle),
      s = Math.sin(angle),
      re = 1,
      im = 0;
    for (const value of window) {
      x += value * re;
      y += value * im;
      const next = re * c - im * s;
      im = im * c + re * s;
      re = next;
    }
    return bin(k, x, y);
  });
}
export class Recorder {
  constructor(size = 1920) {
    this.size = size;
    this.rows = [];
    this.cursor = 0;
  }
  push(s) {
    const i = this.cursor++ % this.size;
    this.rows[i] = sample(s, 2, this.rows[i]);
  }
  snapshot() {
    return this.view().map((row) => ({
      ...row,
      q: row.q.slice(),
      pos: row.pos.slice(),
      center: row.center.slice(),
      dragVec: row.dragVec.slice(),
      thrustVec: row.thrustVec.slice(),
    }));
  }
  view(limit = this.size) {
    const count = Math.min(this.cursor, this.size, limit),
      start = (this.cursor - count) % this.size;
    if (start + count <= this.size)
      return this.rows.slice(start, start + count);
    return this.rows
      .slice(start)
      .concat(this.rows.slice(0, start + count - this.size));
  }
}
