import { Vector3 as V } from "three";
import catalog from "./catalog.json" with { type: "json" };
export { catalog };
export const models = new Map();
export const profile = {
  I: [3, 6, 12, 4, 2, 3, 4],
  C: [4, 8, 16, 5, 3, 4, 5],
  O: [5, 10, 20, 6, 3, 5, 6],
};
export function compile(meta, data) {
  const { id, side, profile: type, n, water } = meta,
    [pads, areas, , secrets, races, lines, count] = profile[type];
  if (
    data.id !== id ||
    data.rev !== meta.rev ||
    data.schema !== 1 ||
    data.areas.length < areas ||
    !Array.isArray(data.circuits) ||
    data.circuits.length !== races ||
    data.circuits.some((v) => !Number.isInteger(v) || v < 0 || v >= 320) ||
    data.finds.length !== secrets
  )
    throw Error("Incompatible park");
  const u = side / 20,
    half = side / 2,
    small = side <= 180,
    room = type === "I",
    wide = side >= 780;
  const height = small ? 2.65 : room ? 4.5 : wide ? 8 : 5,
    width = small ? 1.45 : room ? 3 : wide ? 6 : 4;
  const offset = small ? 3.65 : room ? 7 : wide ? 16 : 10,
    approach = Math.min(38, 1.6 * u),
    seed = data.seed;
  const districts = data.areas.map(([name, a, b], i) => {
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      Math.max(Math.abs(a), Math.abs(b)) > 7
    )
      throw Error("Invalid area");
    return {
      name,
      id: id + ".a" + i,
      x: a * u,
      z: b * u,
      width,
      rise: height,
      trickReach: Math.min(18, u * 1.55),
      trickRise: room ? -height * 0.48 : 9,
      style: data.style,
    };
  });
  const spec = {
    ...meta,
    ...data,
    half,
    ceiling: room ? 36 : small ? 85 : wide ? 465 : 225,
    revision: meta.rev,
    room,
    small,
    wide,
    u,
    width,
    height,
    offset,
    approach,
    districts,
    starts: [],
    races: [],
  };
  const ground = grid(spec);
  const gaps = [],
    launches = [],
    destinations = [],
    finds = [];
  for (const [i, d] of districts.entries()) {
    d.y = Math.max(0.8, ground(d.x, d.z));
    const p = new V(d.x, d.y + height * 0.5, d.z);
    destinations.push({ ...d, p });
    for (const slot of [false, true]) {
      const g = p.clone();
      if (slot) {
        g.x -= offset;
        g.y += height * (i % 2 ? 0.48 : -0.14);
      }
      gaps.push({
        id: d.id + (slot ? "-slot" : "-main"),
        name: d.name + (slot ? " · shortcut" : " · span"),
        p: g,
        w: slot ? width * 0.57 : width,
        h: height * (slot ? 0.32 : 0.5),
        d: Math.min(approach * 0.37, slot ? 1.25 : 3.2),
      });
    }
    if (i < secrets) {
      const x = d.x + offset,
        z = d.z - approach * 0.44;
      finds.push({
        id: d.id + "-find",
        name: data.finds[i],
        p: new V(x, Math.max(d.y, ground(x, z)) + height * 0.4, z),
      });
    }
    const z = d.z + approach,
      y = Math.max(d.y, ground(d.x, z));
    launches.push({
      p: new V(d.x, y, z),
      aim: p,
      heading: 0,
      name: d.name,
      id: id + ".pad" + i,
    });
  }
  const highest = launches.reduce((a, b) => (a.p.y > b.p.y ? a : b));
  if (!launches.slice(0, pads).includes(highest))
    launches.splice(
      pads - 1,
      0,
      ...launches.splice(launches.indexOf(highest), 1),
    );
  spec.starts = n === 36 ? launches : launches.slice(0, pads);
  const pad = spec.starts[1].p.clone();
  for (let i = 0; i < races; i++) {
    const start = spec.starts[i],
      r = small ? 1 : room ? 1.6 : 3 + i * 0.25;
    // Offline-selected offsets keep the full pad-to-finish polyline clear.
    const j = data.circuits[i];
    const phase = j ? j * 2.399963 : n * 0.43 + i * 1.7;
    const shift = Math.floor(j / 24) * (small ? 0.5 : 6);
    const gates = Array.from({ length: 10 }, (_, k) => {
      const a = (2 * Math.PI * k) / 10 + phase;
      const x = half * (0.57 * Math.cos(a) + 0.11 * Math.sin(3 * a + n));
      const z =
        half * (i === 1 ? 0.56 * Math.sin(2 * a) : 0.61 * Math.sin(a)) +
        0.05 * half * Math.cos(n * a);
      return new V(
        x,
        Math.max(ground(x, z), 1) +
          (small ? 18 : room ? 26 : n === 2 || n === 3 ? 170 : wide ? 58 : 27) +
          shift +
          i * (small ? 2 : 6) * Math.cos(a * 3),
        z,
      );
    });
    spec.races.push({
      id: id + ".race" + i,
      place: {
        x: start.p.x,
        y: start.p.y,
        z: start.p.z - 58,
        name: start.name,
      },
      name: [
        districts[0].name + " loop",
        districts[3].name + " slalom",
        meta.challenge + " GP",
      ][i],
      radius: r,
      gates,
      night: i === 2,
    });
  }
  const path = {
    launches: spec.starts,
    start: launches[0].p,
    pad,
    sites: destinations.slice(0, 4),
    destinations,
    gaps,
    secrets: finds,
    markers: spec.races[0].gates,
  };
  const tasks = [],
    tricks = [];
  const add = (title, group, brief, stages, at = 0, pair = null) => {
    const d = districts[at],
      list = pair ? tricks : tasks;
    list.push({
      id: id + (pair ? ".line" : ".m") + list.length,
      name: title,
      group,
      area: d.name,
      place: d,
      brief,
      limit: 300,
      compact: true,
      pair,
      start: launches.find((l) => l.aim === destinations[at].p),
      stages,
    });
  };
  const gap = (i) => ({ label: gaps[i].name, gap: gaps[i], p: gaps[i].p });
  const stop = (i) => ({
    label: launches[i].name + " · land",
    land: true,
    p: launches[i].p,
    r: small ? 0.95 : 2,
    reserve: 0.05,
  });
  const snap = (i) => ({
    label: districts[i].name,
    p: destinations[i].p,
    frame: true,
    photo: true,
    seconds: 0.35,
  });
  const shot = () => ({
    actor: "lead",
    p: new V(),
    label: meta.actor,
    seconds: 1.5,
    frame: true,
  });
  const low = (i) => ({ ...gap(i), gap: null, surf: true, r: width });
  // G main span, X offset window, P photo, F/B lead/trailing subject,
  // D dive, S low pass, H precision hover, R roll, A flip, L landing.
  const route = [
    "F G0 X2 B G9 F",
    "D0 D1 D8 L0",
    "P0 F G3 P8 F",
    "P0 G1 P4 B P7",
    "F G2 P4 X6 F L0",
    "G0 R X1 A P2",
    "P0 X1 P4 G5 P7 L0",
    "D0 G3 X7 D2 G4",
    "P1 G2 P3 X5 P9 L0",
    "D0 X2 D4 G6 F",
    "X1 X4 G5 X7",
    "P0 G1 P2 X5 P6",
    "T G1 T X5 F",
    "F G2 F P6 F G8",
    "J G2 B G4 J G7",
    "G0 F X4 B G7 F",
    "F G1 F X3 F G9",
    "B G1 F G3 B X7 F",
    "F P1 G2 F P4",
    "F S2 B S6 F G8",
    "F G1 P3 F G5 P6 L0",
    "W P1 X3 W P8 W",
    "S2 S6 S8 L0",
    "P0 G1 P3 X5 P7",
    "G0 G1 X2 G3 G4 X5 G6 X7 H4",
    "X1 G2 X3 G5 X7",
    "G0 H1 X2 G4 H6 G9 L0",
    "F X1 F G2 R F",
    "P0 F X1 P3 G7 P9",
    "G0 X3 G5 X6 G8 L1",
    "S1 S2 S3 X5 S8 H9",
    "F X1 B G2 T G5",
    "H0 L0 H1 L1 H2 L2",
    "P0 G1 P2 P4 P5 G3",
    "H0 G1 L1 H3 X5 L2",
    "H0 G1 X2 R G4 D6 F G10 L0",
  ][n - 1];
  function stages(script) {
    return script.split(" ").flatMap((token) => {
      const cmd = token[0],
        i = Number(token.slice(1)),
        g = gaps[i * 2];
      const pos = (dy, dz = 0) => g.p.clone().add(new V(0, dy, dz));
      switch (cmd) {
        case "T":
          return { ...shot(), both: true, label: "Keep both in frame" };
        case "J":
          return {
            ...shot(),
            jump: true,
            seconds: 1.75,
            label: "Film takeoff through landing",
          };
        case "W":
          return {
            ...shot(),
            photo: true,
            seconds: 0.5,
            label: "Photograph bird",
          };
        case "F":
          return shot();
        case "B":
          return { ...shot(), actor: "tail", label: "Trailing " + meta.actor };
        case "G":
          return gap(i * 2);
        case "X":
          return gap(i * 2 + 1);
        case "S":
          return {
            ...low(i * 2),
            label: districts[i].name + " · south 2–16 m",
          };
        case "P":
          return snap(i);
        case "L":
          return stop(i);
        case "H":
          return {
            p: pos(0, approach * 0.66),
            hover: true,
            seconds: 2,
            r: small ? 0.8 : 1.8,
            label: "Hover level · 2 s",
          };
        case "R":
        case "A":
          return {
            p: pos(9, approach * 0.45),
            r: 15,
            label: cmd === "R" ? "Roll" : "Flip",
            axis: cmd === "R" ? 2 : 0,
          };
        case "D":
          return [
            { p: pos(25, 14), r: 6, label: "Climb above " + districts[i].name },
            { p: pos(1, 14), r: 4, label: "Dive >2 m/s", down: 2 },
            { p: pos(0, 8), r: 3, label: "Level out", level: true },
          ];
        default:
          throw Error(token);
      }
    });
  }
  const signature = stages(route);
  const select = (i) => (i + n) % districts.length;
  const clean = [11, 22].includes(n);
  const maxAgl = n === 26 ? 6 : null;
  const rule = clean
    ? " · Avoid all obstacle contact."
    : maxAgl
      ? " · Stay below 6 m."
      : "";

  add(
    meta.challenge,
    data.kind === "frame" ? "Cinematography" : "Signature",
    signature.map((s) => s.label).join(" → ") +
      (data.kind === "surf"
        ? " · Cross southbound 2–16 m above terrain."
        : "") +
      (signature.some((s) => s.axis !== undefined) ? " · Use Acro." : "") +
      rule,
    signature,
  );
  Object.assign(tasks[0], { clean, maxAgl });
  add(
    districts[select(3)].name + " keyholes",
    "Precision",
    "Clear both faces of each span and the offset shortcut.",
    [gap(0), gap(2 * select(1) + 1), gap(2 * select(3))],
  );
  add(
    districts[select(5)].name + " portfolio",
    "Cinematography",
    "Steady the marker in the centre and tap the shutter at three viewpoints.",
    [
      snap(1),
      snap(2 + (n % (districts.length - 2))),
      snap(2 + ((n + 2) % (districts.length - 2))),
    ],
    1,
  );
  add(
    districts[2].name + " reserve run",
    "Survival",
    "Pass the marked spans and land with at least 15% battery.",
    [gap(4), gap(2 * select(6) + 1), { ...stop(0), reserve: 0.15 }],
    2,
  );
  if (count > 4)
    add(
      meta.actor + " tracking",
      "Cinematography",
      "Frame the " + meta.actor + " for 1.5 s. Clear the span and reacquire.",
      [shot(), gap(2 * select(0)), shot()],
    );
  if (count > 5)
    add(
      districts[9].name + " traverse",
      "Exploration",
      "Visit the outer spans before settling on the second pad.",
      [gap(10), gap(14), gap(18), stop(1)],
      3,
    );
  if (n === 36) {
    const drills = [
      "H0 L0",
      "G1 X1 G1",
      "X2 H2",
      "G3 X3",
      "X4 G4 X4",
      "R5 A5",
      "D6 G6",
      "H7 G7 H7",
      "F G8 F",
      "X9 H9",
      "G10 X10 G10",
      "H11 R11 H11",
      "P12 G12 L0",
    ];
    drills.forEach((script, i) =>
      add(
        "Lesson " + (i + 1) + " · " + districts[i].name,
        "Academy",
        [
          "Brake gently. Hold level below 0.65 m/s for two seconds, then land.",
          "Cross the span, reverse through the slot, then cross the span again.",
          "Centre the narrow gap. Stop inside the hover marker.",
          "Align early and carry momentum to the smaller window.",
          "Alternate openings. Keep both edges of the truss in sight.",
          "Use Acro. Complete one roll then one pitch flip in the marked zone.",
          "Climb, descend at more than 2 m/s and level out before the gate.",
          "Hold station, cross the span and brake back into the hover zone.",
          "Keep the pacer centred for 1.5 seconds before and after the span.",
          "Use a small quad. Clear both faces and brake into a hover.",
          "Chain three crossings. Practise the turn between each approach.",
          "Compare settling before and after an Acro roll. Repeat with another tune.",
          "Frame the marker, tap the shutter, clear the span and return to base.",
        ][i],
        stages(script),
        i,
      ),
    );
  }
  const names = [
    "Roll",
    "Yaw",
    "Split-S",
    "Power loop",
    "Flip",
    "Matty flip",
    "Dive",
    "Orbit",
  ];
  for (let i = 0; i < lines; i++) {
    const pair = room
      ? [
          [0, 1],
          [4, 0],
          [1, 4],
        ][i]
      : [
          [0, 1],
          [2, 0],
          [4, 6],
          [3, 0],
          [7, 5],
        ][i];
    add(
      names[pair[0]] + " + " + names[pair[1]],
      "Freestyle",
      "Acro · Pass the main span, link the two tricks and leave upright via the narrow opening.",
      null,
      i,
      pair,
    );
  }
  return { spec, ground, path, tasks, tricks };
}
function grid(s) {
  const { half: H, n, water, districts, approach, offset } = s;
  const N = s.small ? 64 : 160,
    step = (H * 2) / N,
    coords = Array.from({ length: N + 1 }, (_, i) => step * i - H);
  const heights = new Float32Array((N + 1) ** 2);
  function raw(x, z) {
    const a = x / H,
      b = z / H,
      r = Math.hypot(a, b),
      wave = Math.sin(a * 9 + n) * Math.cos(b * 7 - n),
      bend = Math.abs(a - 0.22 * Math.sin(b * 8));
    const shore = water ? Math.min(0, (0.69 - b) * 48) : 0;
    let y = 1.5;
    switch (n) {
      case 5:
      case 12:
      case 17:
        y =
          4 +
          Math.max(0, 0.65 - b) * (n === 17 ? 74 : 44) * (1 + a * 0.24) +
          wave * 4;
        break;
      case 13:
      case 15:
        y = 20 - 14 * b + wave * 6 + Math.sin(33 * b) * 1.2;
        break;
      case 14:
        y = 28 + Math.sin(a * 11 + b * 7) * 15 + wave * 9;
        break;
      case 19:
        y = -5 + Math.max(0, r - 0.24) ** 2 * (200 + wave * 60);
        break;
      case 20:
        y = -2 + Math.pow(bend, 1.5) * 114 + (1 - b) * 40 + wave * 11;
        break;
      case 21:
        y =
          -5 + Math.max(0, 1 - Math.abs(r - 0.59) * 3) ** 2 * (55 + wave * 45);
        break;
      case 22:
        y = -4 + Math.min(1, bend * 6) * (15 + wave * 8);
        break;
      case 23:
        y =
          -3 +
          Math.max(0, Math.tanh((bend - 0.12) * 5)) * 95 +
          Math.floor(bend * 6) * 8;
        break;
      case 24:
        y = 5 + Math.max(0, 1 - r) * 92 + wave * 12;
        break;
      case 28:
        y = 6 + 3 * Math.cos(14 * a) * Math.sin(19 * b);
        break;
      case 31:
        y =
          2 +
          Math.min(1, Math.max(0, (-b + a * a * 0.24) * 8)) * 101 +
          Math.abs(a) ** 4 * 90;
        break;
      default:
        if (water) y += 1.5 * wave;
    }
    if (water && b > 0.64)
      y += (Math.min(-4, shore) - y) * Math.min(1, (b - 0.64) * 8);
    return Math.max(water ? -10 : 1, y);
  }
  const flat = districts.map((d) => raw(d.x, d.z));
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      let y = raw(coords[i], coords[j]);
      for (let k = 0; k < districts.length; k++) {
        const d = districts[k],
          distance = Math.max(
            Math.abs(coords[i] - d.x) - offset,
            Math.abs(coords[j] - d.z) - approach,
          );
        if (distance < step * 4)
          y += (flat[k] - y) * Math.min(1, (step * 4 - distance) / (step * 2));
      }
      heights[j * (N + 1) + i] = y;
    }
  function ground(x, z) {
    const a = Math.max(0, Math.min(N - 0.00001, (x + H) / step)),
      b = Math.max(0, Math.min(N - 0.00001, (z + H) / step)),
      i = Math.floor(a),
      j = Math.floor(b),
      u = a - i,
      v = b - j,
      k = j * (N + 1) + i;
    const A = heights[k],
      B = heights[k + 1],
      C = heights[k + N + 1],
      D = heights[k + N + 2];
    return u + v <= 1
      ? A + (B - A) * u + (C - A) * v
      : D + (C - D) * (1 - u) + (B - D) * (1 - v);
  }
  return Object.assign(ground, {
    half: H,
    ceiling: s.ceiling,
    N,
    coords,
    heights,
    compact: true,
  });
}
