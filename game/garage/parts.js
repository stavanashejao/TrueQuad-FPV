import { materials } from "../impact-materials.js";
import { packOhms } from "../motor-losses.js";
const cell = (reference, capacity, size) =>
  Math.round(packOhms(reference, capacity, size) * 10) / 10;
import {videoInput} from "../video-supply.js";
import { factory } from "./finishes.js";
import { frames } from "../airframe.js";
// All items are fictional game parts. Dimensions are class examples, not a
// wiring, fit, power or compatibility guide for physical equipment.
export const sections = {
  frame: "Frame",
  shape: "Geometry",
  fc: "Flight controller",
  esc: "ESC",
  motor: "Motors ×4",
  prop: "Propellers ×4",
  pack: "Battery",
  vtx: "Video transmitter",
  power: "Video power",
  camera: "Camera",
  rx: "Receiver",
  radio: "Radio",
  gps: "GPS",
  buzzer: "Buzzer",
  led: "LEDs",
  paint: "Finish",
  guard: "Protection",
  cap: "Capacitor",
  antenna: "Video antenna",
  ground: "Goggles",
  action: "Action camera",
  flow: "Height and flow sensor",
};
export const groups = {
  Airframe: ["frame", "shape", "guard", "paint", "led"],
  Powertrain: ["motor", "prop", "pack", "cap"],
  Stack: ["stack", "fc", "esc"],
  Video: ["vtx", "camera", "antenna", "ground", "action"],
  Control: ["rx", "radio", "gps", "flow", "buzzer"],
};
const db = Object.fromEntries(Object.keys(sections).map((k) => [k, []]));
function add(k, id, name, price, g, details, stats = {}) {
  if (k === "motor") {
    stats.statorWidth = Number(name.slice(0, 2));
    stats.statorHeight = parseFloat(name.slice(2));
  }
  db[k].push({ k, id: k + "-" + id, name, price, g, details, ...stats });
}
const fleet = [
  // base frame grams including wiring, prop size, pitch, pack g, mAh, cells, motor g, KV, model, ESC class
  [130, 5, 4, 216, 1300, 6, 32, 1750, "2207", 55],
  [82, 3.5, 2.5, 108, 950, 4, 18, 3100, "2105.5", 35],
  [195, 7, 4, 362, 2500, 6, 46, 1250, "2806.5", 60],
  [8, 1.6, 1.2, 20, 450, 2, 2.5, 10500, "1002", 12],
  [26, 3, 2.1, 46, 550, 3, 7, 5500, "1404", 20],
  [79, 5, 4, 185, 1150, 6, 28, 1950, "2306", 55],
  [490, 10, 5, 840, 6000, 6, 96, 900, "3110", 70],
];
const names = [
    "Vortex 5″",
    "Halo 3.5″",
    "Kestrel 7″",
    "Midge 1.6″",
    "Quill 3″",
    "TrueQuad 5″",
    "Atlas 10″",
  ],
  styles = [
    "Freestyle",
    "Ducted cinewhoop",
    "Long range",
    "Tiny whoop",
    "Toothpick",
    "Racing",
    "Large cruiser",
  ];
fleet.forEach(([weight, d, p, b, mah, c, m, kv, size, amps], base) => {
  const small = base === 3,
    mini = base === 4,
    mount = small ? "25.5 AIO" : mini || base === 1 ? "20 × 20" : "30 × 30";
  const forBase = {
    base,
    cells: c,
    design: 0,
    span: frames[base].span,
    motorSet: m * 4,
    propSet: [4.1, 2.2, 8.6, 0.3, 1.1, 3.6, 18][base] * 4,
    packMass: b,
  };
  add(
    "frame",
    base,
    names[base],
    [140, 130, 190, 55, 85, 150, 240][base],
    weight,
    styles[base] + " · " + mount,
    forBase,
  );
  for (let j = 0; j < 3; j++) {
    const id = base + "-" + j;
    const weight = small ? 2.2 : mini ? 3.6 : 7;
    add(
      "fc",
      id,
      ["F405", "F722", "H743"][j] + " · " + mount,
      70 + j * 47,
      weight + j * 0.22,
      ["BMI270", "ICM42688", "Dual gyro"][j] + " · " + [1.8, 1, 0.5][j] + " ms",
      { base, processing: [1.8, 1, 0.5][j], noise: [23, 17, 12][j] },
    );
    const current = Math.round(amps * [0.8, 1, 1.22][j]);
    add(
      "esc",
      id,
      current + " A · " + ["BLHeli_S", "AM32", "AM32 Pro"][j],
      80 + 38 * j,
      weight * (small ? 0.85 : 1.7) + j * 0.4,
      mount + " · " + (small ? "1–2S" : c + "S") + " · per motor",
      { base, current, esc: [3, 1.5, 0.7][j] },
    );
    const rpm = Math.round((kv * [1, 0.88, 1.13][j]) / 10) * 10;
    const stator = [
      size,
      ["2306", "2004", "2807", "1003", "1303", "2207", "3112"][base],
      ["2207.5", "2203.5", "2810", "1102", "1505", "2306.5", "3210"][base],
    ][j];
    add(
      "motor",
      id,
      stator + " · " + rpm + " KV",
      110 + 42 * j,
      4 * m * [1, 0.93, 1.12][j],
      ["All-round", "Cruise", "Sprint"][j] + " · " + c + "S",
      { base, cells: c, kv: rpm, lag: [100, 112, 91][j] },
    );
    const capacity = Math.round((mah * [1, 0.78, 1.35][j]) / 10) * 10;
    add(
      "pack",
      id,
      c + "S · " + capacity + " mAh",
      60 + 24 * j,
      Math.round(b * [1, 0.82, 1.28][j]),
      ["LiPo · endurance", "LiPo · light", "LiPo · extended"][j],
      { base, cells: c, chemistry: "LiPo", capacity, resistance: cell(6, capacity) },
    );
  }
  // Synthetic energy-oriented pack, rated for less burst current than LiPo.
  const capacity = Math.round((mah * 1.45) / 10) * 10;
  add(
    "pack",
    base + "-3",
    c + "S · " + capacity + " mAh",
    125,
    Math.round(b * 1.17),
    "Li-ion · long range",
    { base, cells: c, chemistry: "Li-ion", capacity, resistance: cell(14, capacity, 1885) },
  );
  for (let j = 0; j < 4; j++) {
    const blades = [3, 2, 3, 4][j],
      pitch = Math.round(p * [1, 0.84, 1.17, 0.92][j] * 10) / 10,
      grams = forBase.propSet;
    add(
      "prop",
      base + "-" + j,
      d + " × " + pitch + " × " + blades,
      24 + 6 * j,
      grams * [1, 0.74, 1.06, 1.28][j],
      ["Balanced", "Bi-blade", "High pitch", "Four-blade"][j] +
        " · polycarbonate",
      { base, blades, nominalPitch:p, pitch: Math.round((pitch / p) * 100) },
    );
  }
});
// Alternate chassis use the same component mounts as their class.
for (const [base, design, name, span, g, description] of [
  [4, 1, "Reed 3″", 140, 23, "Toothpick · fork arms"],
  [4, 2, "Swift 3″", 145, 29, "Toothpick · perimeter braces"],
  [1, 1, "Orbit 3.5″", 151, 74, "Cinewhoop · open cage"],
  [1, 2, "Nimbus 3.5″", 162, 94, "Cinewhoop · foam bumpers"],
  [0, 1, "Talon 5″", 230, 148, "Freestyle · truss arms"],
  [2, 1, "Meridian 7″", 328, 210, "Long range · twin rail"],
  [2, 2, "Alpine 7″", 308, 181, "Long range · split deck"],
  [6, 1, "Summit 10″", 446, 525, "Cruiser · lattice booms"],
  [6, 2, "Orion 10″", 430, 460, "Cruiser · tube arms"],
  [3, 1, "Pico 1.6″", 73, 6, "Tiny whoop · 1S"],
]) {
  const { motorSet, propSet, packMass, cells } = db.frame[base];
  add(
    "frame",
    base + "-" + design,
    name,
    db.frame[base].price + design * 12,
    g,
    description,
    {
      base,
      design,
      span,
      motorSet,
      propSet,
      packMass,
      cells: base === 3 ? 1 : cells,
    },
  );
}
for (const [i, kv] of [20500, 19200, 22800].entries()) {
  add(
    "motor",
    "3-micro-" + i,
    ["1002", "0803", "1102"][i] + " · " + kv + " KV",
    82 + i * 13,
    [9, 8, 11][i],
    "Micro · 1S",
    { base: 3, cells: 1, kv, lag: [100, 112, 91][i] },
  );
}
for (const [i, capacity] of [380, 300, 550, 650].entries()) {
  const chemistry = i === 3 ? "Li-ion" : "LiPo";
  add(
    "pack",
    "3-micro-" + i,
    "1S · " + capacity + " mAh",
    32 + i * 8,
    [10, 8, 14, 17][i],
    chemistry + " · micro",
    { base: 3, cells: 1, capacity, chemistry,
      resistance: i === 3 ? cell(14, capacity, 1885) : cell(6, capacity) },
  );
}
for (const [i, name] of ["True X", "Stretch X", "Wide X", "Deadcat"].entries())
  add(
    "shape",
    i,
    name,
    i * 12,
    0,
    ["Equal arms", "Long pitch axis", "Wide roll axis", "Swept front arms"][i],
    { aspect: [1, 0.946, 1.055, 1][i], sweep: i === 3 ? 0.055 : 0 },
  );
import { supplyLimits } from "../video-supply.js";
for (const [i, [name, type, g, delay, powers]] of [
  ["TBS UNIFY PRO32 HV class", "Analog", 3.5, 3, [25, 100, 400, 1000]],
  ["Rush Tank class", "Analog", 6, 4, [25, 400, 800, 1600]],
  ["DJI O4", "DJI", 5.1, 20],
  ["DJI O4 Pro", "DJI", 15.6, 15],
  ["Avatar HD V2", "Walksnail", 16, 27],
  ["Freestyle V2", "HDZero", 22.3, 8],
  ["Whoop Lite", "HDZero", 5, 9],
  ["Avatar Mini V3", "Walksnail", 7, 25],
  ["DJI O3", "DJI", 28, 30],
].entries()) {
  const { min, max } = supplyLimits["vtx-" + i];
  add("vtx", i, name, 50 + i * 25, g, type + " · 5.8 GHz · " + delay + " ms · " + min + "–" + max + " V", {
    type,
    delay,
    powers,
    // 6 W at the Freestyle V2 lower factory power step. The slope
    // inside its specified 6–15 W envelope remains a game assumption.
    watts: powers ? 1 : i===5 ? 6 : 4.5,
    ...(type==="DJI" ? {n3Delay:[,,24,19,,,,,30][i]} : {}),
  });
}
for (const mw of [25, 100, 400, 800, 1000, 1600])
  add("power", mw, mw + " mW", 0, 0, "Analog · " + mw / 1000 + " W", { mw });
// Keep the saved ID. Auto selects a model, never a zero-power transmitter.
add("power", "auto", "Auto", 0, 0, "Automatic simulation", {
  auto: true,
  mw: 100,
});
for (const [i, [name, type, g, fov]] of [
  ["Phoenix 2 class", "Analog", 8, 92],
  ["Nano low light", "Analog", 1.8, 86],
  ["Micro racing", "Analog", 4, 106],
  ["O4 wide", "DJI", 3.1, 96],
  ["O4 Pro wide", "DJI", 16.4, 108],
  ["Avatar nano", "Walksnail", 3, 101],
  ["Avatar micro", "Walksnail", 5, 108],
  ["HDZero nano", "HDZero", 2, 91],
  ["HDZero wide", "HDZero", 4, 104],
  ["O3 wide", "DJI", 8.4, 106],
].entries())
  add("camera", i, name, 25 + 6 * i, g, type + " · " + fov + "° game FOV", {
    type,
    fov,
  });
for (const [i, link] of [
  "ELRS 2.4 GHz",
  "ELRS 900 MHz",
  "Crossfire",
  "4-in-1",
].entries()) {
  add(
    "rx",
    i,
    ["EP-style nano", "Diversity duo", "Nano RX", "D8 micro"][i],
    40 + 10 * i,
    [0.7, 2.3, 1.5, 1][i],
    link,
    { link, delay: [2, 5, 7, 9][i] },
  );
  for (const [j, name] of ["Pocket", "Boxer", "TX16S"].entries())
    add(
      "radio",
      i + "-" + j,
      name + " style",
      85 + j * 52,
      0,
      link + " · " + ["Compact", "Box", "Full-size"][j],
      { link, style: j, delay: [5, 3, 2][j] },
    );
}
for (const k of ["gps", "led", "buzzer"])
  add(k, "off", "None", 0, 0, "No extra load", { watts: 0, color: 0 });
import { receivers } from "../navigation.js";
receivers.forEach(([name, g, price, watts, generation, compass, hz], i) =>
  add(
    "gps",
    i + 1,
    name,
    price,
    g,
    hz + " Hz · " + (compass ? "Magnetometer" : "No compass"),
    { watts, generation, compass, hz },
  ),
);
add("buzzer", 1, "Piezo", 12, 1, "Low battery reminder", { watts: 0.03 });
add("buzzer", 2, "Finder V2 class", 48, 5, "Battery and impact alerts", {
  watts: 0.08,
});
for (const [i, [name, color]] of [
  ["Tangerine", 0xff5015],
  ["Glacier", 0x18e7ff],
  ["Acid", 0xc0ff16],
  ["Ultraviolet", 0x9951ff],
  ["Candy", 0xff219a],
  ["Pearl", 0xfef9dc],
  ["Rally red", 0xfe253c],
  ["Seafoam", 0x30ffa6],
].entries()) {
  add("paint", i, name, i * 6, 0, "Shell and prop finish", { color });
  add("led", i, name + " strip", 28, 2.5, "Arm lights · 1.2 W", {
    color,
    watts: 1.2,
  });
}
import { expand } from "./fleet.js";
import { buildSpec } from "./construction.js";
expand(db,add,frames);
import { extras } from "./extras.js";
extras(db,add);
for (const k of ["prop","motor"]) for (const x of db[k]) x.diam ??= frames[x.base].diam;
// Stable card IDs are based on catalogue order, independent of sorting in Shop.
export const stacks = db.fc.map((fc,i) => fc.name + " · " + db.esc[i].current + " A");
export const stackKits = db.fc.map((fc, index) => ({
  fc, esc: db.esc[index], index, base: fc.base, name: stacks[index]
}));
export const catalog = db;
export const byId = new Map(
  Object.values(db)
    .flat()
    .map((x) => [x.id, x]),
);
// Does this part belong with the rest of the build? Motors and packs of the
// right size may also run on another voltage, as long as the two agree.
export function suits(x, parts) {
  if (x.k === "power" || options(x.k, parts).includes(x)) return true;
  if (x.k !== "motor" && x.k !== "pack") return false;
  const frame = byId.get(parts.frame), other = byId.get(parts[x.k === "motor" ? "pack" : "motor"]);
  return !frame.series && !x.series && x.base === frame.base && other?.base === frame.base && x.cells === other.cells;
}
export function options(k, parts) {
  const frame = byId.get(parts.frame),
    vtx = byId.get(parts.vtx);
  const matches = db[k].filter((x) => {
    if (k === "frame") return true;
    if (x.bases) return x.bases.includes(frame.base);
    if (x.series) return x.series === frame.series;
    if (frame.series && ["motor","pack","prop"].includes(k)) return false;
    if (["fc","esc"].includes(k))
      return frame.pair ? x.id === k+"-"+frame.pair :
        !x.id.includes("extra") && x.base === frame.base;
    if (x.base != null)
      return x.base === frame.base && (!x.cells || x.cells === frame.cells);
    if (k === "shape" && [1, 3].includes(frame.base)) return x.id === "shape-0";
    if (k === "vtx" && [3, 4].includes(frame.base)) return x.g <= 7;
    if (k === "camera")
      return (
        x.type === vtx.type &&
        (x.type !== "DJI" || +x.id.slice(-1) === +parts.vtx.slice(-1) + 1)
      );
    if (k === "power")
      return x.auto || vtx.powers?.includes(x.mw);
    if (k === "radio") return x.link === byId.get(parts.rx).link;
    return true;
  });
  return matches;
}
// Resolve parents first. External storage can only select valid catalog IDs.
export function fit(raw = {}) {
  const parts = {};
  for (const k in sections) {
    const list = options(k, parts);
    const chosen = byId.get(raw?.[k]);
    // Power is a transmitter setting. Migrate incompatible legacy choices
    // without silently changing physical parts such as a mismatched camera.
    if (k === "power") {
      parts.power = list.includes(chosen) ? chosen.id : "power-auto";
      continue;
    }
    parts[k] = (chosen?.k === k ? chosen : list[0]).id;
  }
  return parts;
}
export function resolve(raw) {
  const p = Object.fromEntries(
    Object.entries(fit(raw)).map(([k, id]) => [k, byId.get(id)]),
  );
  // Analog Auto uses the lowest advertised step unless firmware takes control.
  if (p.power.auto && p.vtx.powers)
    p.power = { ...p.power, mw: Math.min(...p.vtx.powers) };
  return p;
}
const stock = Object.create(null);
export function hardware(raw, setup = raw?.construction) {
  const p = resolve(raw);
  const base = p.frame.base;
  const build = buildSpec(p, setup);
  const mass = Object.values(p).reduce((sum, x) => sum + x.g, 0) + build.extra;
  // Reference mass for the fitted frame with stock electronics. This is
  // independent of the payload carried on the current flight.
  const reference = (stock[p.frame.id] ??= resolve({ frame: p.frame.id }));
  return {
    p,
    build,
    base,
    materials: materials(base,p.frame.design,build.cfg),
    referenceMass: Object.values(reference).reduce((sum, x) => sum + x.g, 0),
    mass,
    watts:
      videoInput(p,p.power.mw*.001) +
      p.led.watts +
      p.gps.watts +
      p.buzzer.watts +
      (p.action.watts ?? 0) +
      (p.flow.watts ?? 0),
    flow: !!p.flow.flow,
    range: p.flow.range ?? 0,
    cda: p.action.cda ?? 0,
    frame: {
      name: p.frame.name,
      duct: frames[base].duct || (base === 4 && !!build.cfg.rings),
      span: p.frame.span,
      diam: p.prop.diam,
      drag: frames[base].drag * (p.frame.span / frames[base].span) ** 1.55 * build.drag,
      res: frames[base].res * build.stiffness * frames[base].span / p.frame.span,
      cells: p.pack.cells,
      mass,
      capacity: p.pack.capacity,
      prop: p.prop.g * build.bladeMass / 4,
      aspect: p.shape.aspect,
      sweep: p.shape.sweep,
      accent: p.paint.color,
      led: p.led.color,
      gps: p.gps.g,
      base,
      visual: {
        design: p.frame.design,
        colors: Object.fromEntries(["frame","camera","pack","prop","motor","esc","fc","vtx","gps"]
          .map(k => [k, factory(p[k]) ?? 0])),
        cameraIndex: Number(p.camera.id.at(-1)),
        gpsCase: p.gps.g ? (p.gps.generation==="M10"?1:3)+Number(p.gps.compass) : 0,
        video: p.vtx.type,
        motor: [1, 0.91, 1.09][+p.motor.id.at(-1)],
        lens: 0.81 + p.camera.fov * 0.001 + p.camera.g * 0.025,
        dual: p.rx.id === "rx-1" || p.vtx.id === "vtx-3",
        pack: [1, 0.9, 1.16, 1.12][+p.pack.id.at(-1)],
        pitch: p.prop.pitch * 0.01,
        buzzer: p.buzzer.g,
        action: p.action.stock ? 0 : +p.action.id.at(-1),
        guard: p.guard.stock ? 0 : +p.guard.id.at(-1),
        guardColor: factory(p.guard) ?? 0,
        antenna: +p.antenna.id.at(-1),
        fc: +p.fc.id.at(-1),
        esc: +p.esc.id.at(-1),
      },
    },
    settings: {
      frame: base,
      pitch: p.prop.pitch,
      blades: p.prop.blades,
      lag: p.motor.lag,
      noise: +(p.fc.noise * (p.cap.calm ?? 1)).toFixed(2),
      processing: p.fc.processing,
      esc: p.esc.esc,
      resistance: p.pack.resistance,
      rcLag: p.radio.delay + p.rx.delay,
      video: p.vtx.delay + p.ground.lag,
      fov: p.camera.fov,
      band: 5.8,
    },
  };
}
