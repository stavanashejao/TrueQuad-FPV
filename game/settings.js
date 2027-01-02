// Each entry is a virtual experiment control. Intervals bound the teaching
// scenarios, never firmware limits. UI and validation consume the same data.
export const controls = [
  [
    "Wind and air",
    [
      [
        "wind",
        "Wind scale",
        "%",
        100,
        0,
        230,
        "Sets the background wind at 10 m above the surface, before added shear and gusts.",
      ],
      [
        "heading",
        "Rotate wind",
        "°",
        0,
        -180,
        180,
        "Rotate the map wind in the horizontal plane.",
      ],
      [
        "gust",
        "Gust strength",
        "%",
        40,
        0,
        120,
        "Adds a repeatable varying component to the mean wind.",
      ],
      [
        "squall",
        "Gust pulse",
        "m/s",
        0,
        0,
        10,
        "A short crosswind arrives after one second.",
      ],
      [
        "shear",
        "Extra wind shear",
        "m/s per 10 m",
        0,
        -2,
        2,
        "Adds to the natural wind profile up to 50 m. Negative values can weaken wind aloft.",
      ],
      [
        "eddy",
        "Turbulence",
        "%",
        0,
        0,
        100,
        "Adds small eddies varying with position and time.",
      ],
      [
        "draft",
        "Vertical wind",
        "m/s",
        0,
        -6,
        6,
        "Positive values lift air. Negative values push it down.",
      ],
      [
        "thermal",
        "Thermal core",
        "m/s",
        0,
        0,
        8,
        "A localized rising column fades away from the start.",
      ],
      [
        "temp",
        "Temperature offset",
        "°C",
        0,
        -20,
        25,
        "Warm air is less dense at fixed pressure.",
      ],
      [
        "pressure",
        "Pressure offset",
        "hPa",
        0,
        -55,
        55,
        "Changes air density at the same altitude.",
      ],
      [
        "humidity",
        "Relative humidity",
        "%",
        0,
        0,
        100,
        "Vapor displaces heavier dry air.",
      ],
      [
        "elevation",
        "Altitude offset",
        "m",
        0,
        0,
        2500,
        "Adds height above sea level to the entire environment.",
      ],
    ],
  ],
  [
    "Frame and props",
    [
      [
        "weight",
        "Mass",
        "%",
        100,
        75,
        135,
        "A heavier craft needs more thrust to climb.",
      ],
      [
        "spread",
        "Mass radius",
        "%",
        100,
        75,
        130,
        "Moving mass outwards increases rotational inertia.",
      ],
      [
        "span",
        "Wheelbase",
        "%",
        100,
        92,
        130,
        "Changes the lever arm of each rotor and inertia.",
      ],
      [
        "cg",
        "Lateral CG",
        "mm",
        0,
        -7,
        7,
        "Sideways mass offsets create a roll moment.",
      ],
      [
        "batteryShift",
        "Battery offset",
        "mm",
        0,
        -15,
        15,
        "Slides the modeled pack fore or aft. Positive moves forward.",
      ],
      [
        "cameraShift",
        "Camera offset",
        "mm",
        0,
        -12,
        12,
        "Moves the modeled camera and changes pitch balance.",
      ],
      [
        "area",
        "Body drag area",
        "%",
        100,
        60,
        160,
        "Changes resistance to motion in air.",
      ],
      [
        "diameter",
        "Prop diameter",
        "%",
        100,
        90,
        110,
        "Changes disk area, tip speed and rotational inertia.",
      ],
      [
        "pitch",
        "Prop pitch",
        "%",
        100,
        75,
        125,
        "Changes loading and attainable rotor speed.",
      ],
      [
        "propMass",
        "Prop mass",
        "%",
        100,
        60,
        150,
        "Heavier blades change acceleration and reaction torque.",
      ],
      [
        "blades",
        "Blade count",
        "blades",
        3,
        2,
        4,
        "A synthetic solidity change affects torque and thrust.",
      ],
      [
        "profile",
        "Blade profile load",
        "%",
        100,
        80,
        120,
        "Scales a nominal blade section load.",
      ],
      [
        "elastic",
        "Blade compliance",
        "%",
        0,
        0,
        100,
        "Represents a softer material that unloads under thrust.",
      ],
      [
        "imbalance",
        "Rotor imbalance",
        "%",
        0,
        0,
        100,
        "Excites the mount at rotor frequency.",
      ],
      [
        "fault",
        "Front-left blade loss",
        "%",
        0,
        0,
        35,
        "Simulates an unequal loss of lift and additional vibration.",
      ],
      [
        "stiffness",
        "Frame stiffness",
        "%",
        100,
        50,
        160,
        "Moves the natural frequency of the frame.",
      ],
      [
        "mount",
        "Mount transmission",
        "%",
        100,
        0,
        150,
        "Changes the vibration reaching the gyro.",
      ],
      [
        "loose",
        "Loose component",
        "%",
        0,
        0,
        100,
        "Adds a low-frequency structural disturbance.",
      ],
      [
        "flex",
        "Frame excitation",
        "%",
        40,
        0,
        100,
        "Rotor forcing excites a damped frame mode.",
      ],
    ],
  ],
  [
    "Power system",
    [
      [
        "kv",
        "Motor KV scale",
        "%",
        100,
        75,
        120,
        "Changes available RPM per volt for this motor.",
      ],
      [
        "lag",
        "Motor lag",
        "%",
        100,
        60,
        160,
        "Higher values slow the response to a speed request.",
      ],
      [
        "brake",
        "Spin-down time",
        "%",
        100,
        45,
        170,
        "Changes motor braking independently of spin-up.",
      ],
      [
        "esc",
        "ESC time constant",
        "ms",
        0,
        0,
        12,
        "Filters the four virtual speed commands.",
      ],
      [
        "motorSpread",
        "Motor variation",
        "%",
        0,
        0,
        12,
        "Creates unequal speed gains around the frame.",
      ],
      [
        "bearing",
        "Bearing losses",
        "%",
        0,
        0,
        100,
        "Increases friction and vibration in one drive.",
      ],
      [
        "efficiency",
        "Drive efficiency",
        "%",
        80,
        55,
        95,
        "Lower efficiency needs more current for the same work.",
      ],
      [
        "charge",
        "Starting charge",
        "%",
        100,
        20,
        100,
        "A lower open-circuit voltage reduces headroom.",
      ],
      [
        "resistance",
        "Cell resistance",
        "mΩ",
        6,
        1,
        40,
        "Resistance causes immediate voltage sag under load.",
      ],
      [
        "capacity",
        "Battery capacity",
        "%",
        100,
        50,
        160,
        "Changes stored charge at fixed simulated mass.",
      ],
    ],
  ],
  [
    "Radio, sensors and PID",
    [
      [
        "rate",
        "Full-stick rate",
        "°/s",
        550,
        180,
        900,
        "Sets the maximum Acro roll and pitch rate.",
      ],
      [
        "expo",
        "Expo",
        "%",
        57,
        0,
        90,
        "Softens stick response near center in Acro.",
      ],
      [
        "deadband",
        "Stick deadband",
        "%",
        0,
        0,
        20,
        "Ignores small centered inputs before the rate curve.",
      ],
      [
        "rcLag",
        "RC delay",
        "ms",
        0,
        0,
        50,
        "Delays stick commands before the controller.",
      ],
      [
        "jitter",
        "RC timing variation",
        "ms",
        0,
        0,
        12,
        "Varies the sample arrival times while preserving order.",
      ],
      ["P", "Proportional", "%", 100, 50, 150, "Corrects current rate error."],
      [
        "I",
        "Integral",
        "%",
        100,
        0,
        160,
        "Accumulates persistent errors within a cap.",
      ],
      [
        "D",
        "Damping",
        "%",
        100,
        0,
        160,
        "Responds to measured rate changes and vibration.",
      ],
      [
        "feed",
        "Feedforward",
        "%",
        60,
        0,
        100,
        "Adds torque for changes in requested rate.",
      ],
      [
        "filter",
        "Gyro low-pass",
        "Hz",
        75,
        20,
        190,
        "Reduces fast noise at a cost in delay.",
      ],
      ["latency", "Sensor latency", "ms", 2, 0, 10, "Delays gyro readings."],
      [
        "processing",
        "Processing delay",
        "ms",
        1,
        0,
        8,
        "Delays the motor correction.",
      ],
      [
        "noise",
        "Sensor noise",
        "%",
        20,
        0,
        100,
        "Adds deterministic noise to the motion sensors.",
      ],
      [
        "bias",
        "Gyro bias",
        "°/s",
        0,
        -5,
        5,
        "A false roll reading causes a real correction.",
      ],
      [
        "drift",
        "Gyro drift",
        "°/s per minute",
        0,
        -12,
        12,
        "Slowly changes the sensor zero point.",
      ],
      [
        "electrical",
        "Electrical pickup",
        "%",
        0,
        0,
        100,
        "Links sensor disturbance to current draw.",
      ],
    ],
  ],
  [
    "Contact and view",
    [
      [
        "bounce",
        "Restitution",
        "%",
        20,
        0,
        80,
        "Fraction of normal speed retained after impact.",
      ],
      [
        "friction",
        "Contact friction",
        "%",
        42,
        0,
        100,
        "Limits tangential impulse while sliding.",
      ],
      [
        "tilt",
        "FPV camera tilt",
        "°",
        12,
        -30,
        65,
        "Raises the FPV view without changing thrust.",
      ],
      [
        "fov",
        "Vertical field of view",
        "°",
        71,
        25,
        120,
        "Wider perspective changes apparent speed.",
      ],
      ["video", "Video delay", "ms", 3, 0, 150, "Displays an older FPV pose."],
      [
        "cameraVib",
        "Camera vibration",
        "%",
        0,
        0,
        100,
        "Couples frame vibration to the FPV image.",
      ],
      [
        "blur",
        "Motion blur",
        "%",
        0,
        0,
        100,
        "FPV edge blur above 60 km/h with effects on High or Ultra.",
      ],
    ],
  ],
];
export const switches = {
  wakeOn: "Wake and recirculation",
  crossOn: "Rotor interference",
  groundOn: "Ground effect",
  wallOn: "Wall effect",
  ceilingOn: "Ceiling effect",
  translationOn: "Translational lift",
  airframeOn: "Frame obstruction",
  guardOn: "Duct effects on guarded frames",
  bodyOn: "Body drag",
  rotorOn: "Rotor drag and flapping",
  gyroOn: "Rotor gyroscopic moment",
  dampOn: "Rotational damping",
  vibrationOn: "Mechanical vibration",
  windOn: "Wind field",
  shelterOn: "Obstacle airflow",
  heatOn: "Thermal response",
  sagOn: "Battery sag",
  antiWindup: "Integral protection",
  damageOn: "Impact damage and persistent fault wear",
};
export const fields = controls.flatMap((x) => x[1]);
export const initial = Object.fromEntries([
  ...fields.map(([k, , , v]) => [k, v]),
  ...Object.keys(switches).map((k) => [k, true]),
]);
import { cleanDrive } from "./personal-drive.js";
import { clean } from "./firmware/registry.js";
import { navigation } from "./navigation.js";
import { cleanLayout } from "./firmware/layout.js";
// Saves from before 1.20 kept the old stick defaults and a default tune
// without feedforward. Move untouched values only. Chosen ones stay.
export function refreshFeel(saved) {
  if (!saved || typeof saved !== "object" || saved.feel === 2) return saved;
  const next = { ...saved, feel: 2 };
  if (saved.feed === 0 && saved.P === 100 && saved.D === 100) next.feed = 60;
  if (!saved.stickMode && !saved.throttleCenter) {
    next.stickMode = 1;
    next.throttleCenter = 2;
  }
  return next;
}
export function validated(o, n) {
  const result = { ...initial, ...o };
  for(const key of ["videoNoise","radioNoise","polarization","djiRegion"]){
    if(!Number.isInteger(result[key])||result[key]<0||result[key]>(key==="djiRegion"?1:2))result[key]=0;
  }
  if(![0,1,2,3].includes(result.packetMode))result.packetMode=0;
  result.djiGoggles = result.djiGoggles===1?1:0;
  if(![0,1].includes(result.rcPower))result.rcPower=0;
  if(o.navigation)result.navigation=navigation(o.navigation);
  if(o.osd)result.osd=cleanLayout(o.osd);
  if (o.extensions) result.extensions = clean(o.extensions);
  for (const [key, , , def, min, max] of fields) {
    const v = result[key];
    result[key] = Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : def;
  }
  for (const key in switches) result[key] = result[key] !== false;
  if (!Number.isInteger(result.frame) || result.frame < 0 || result.frame >= n)
    result.frame = 0;
  result.personalDrive = result.parts ? null : cleanDrive(o.personalDrive, result.frame);
  result.fawkesDrive = !result.personalDrive && result.frame === 5 && !result.parts && o.fawkesDrive === true;
  result.vxDrive = !result.personalDrive && result.frame === 1 && !result.parts && o.vxDrive === true;
  result.learnedFlow =
    result.frame === 1 && !result.parts && o.learnedFlow === true;
  result.neuralLag = result.vxDrive && o.neuralLag === true;
  if ("view" in result) result.view = +(result.view === 1);
  if (![0, 1, 2].includes(result.throttleCenter)) result.throttleCenter = 0;
  if (![0, 1, 2, 3].includes(result.stickMode)) result.stickMode = 0;
  result.stickGrab = result.stickGrab === 0 ? 0 : 1;
  if (![0, 1, 2].includes(result.stickTravel)) result.stickTravel = 1;
  result.feel = 2;
  if (![0, 1, 2, 3].includes(result.refresh)) result.refresh = 0;
  for (const [k, def] of Object.entries({
    response: 1,

    resolution: 0,
    night: 1,
    color: 1,
    aid: 0,
  })) {
    if (k in result && ![0, 1, 2].includes(result[k])) result[k] = def;
  }
  result.bloom = result.bloom === 0 ? 0 : 1;
  result.climbLimit = result.climbLimit === 1 ? 1 : 0;
  result.videoFree = result.videoFree === 1 ? 1 : 0;
  result.radioFree = result.radioFree === 1 ? 1 : 0;
  result.steady = result.steady === 1 ? 1 : 0;
  result.lens = result.lens === 1 ? 1 : 0;
  if (![0, 1, 2].includes(result.picture)) result.picture = 0;
  result.footage = result.footage === 1 ? 1 : 0;
  // Brake, Circle and Land are for the moment, never to start a flight in.
  if (![0, 1, 2, 3].includes(result.hold))
    result.hold = [4, 5, 6, 7].includes(result.hold) && !result.bf && result.altTune?.family === "ap" && result.hold === 4 ? 4
      : result.hold > 3 ? 3 : 0;
  result.contact = result.contact === 0 ? 0 : 1;
  if (![0, 1, 2, 3].includes(result.ledMode)) result.ledMode = 0;
  for(const [k,def] of Object.entries({quality:1,reflections:1,shadows:0,foliage:0}))
    if(![0,1,2,3].includes(result[k]))result[k]=def;
  for (const k of ["meter", "radioHud", "hideSticks","effects"])
    if (k in result) result[k] = +!!result[k];
  delete result.latch;
  return result;
}
