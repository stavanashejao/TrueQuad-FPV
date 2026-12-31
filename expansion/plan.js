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
  const chain = [0, 2, 4, 6].map(gap);
  const tour = [gap(0), gap(5), gap(8), stop(1)];
  const signature = {
    frame: [shot(), gap(2), shot(), gap(4), shot()],
    photo: [snap(0), snap(2), snap(4), stop(1)],
    reveal: [snap(1), gap(2), snap(5)],
    dive: [0, 2, 4].flatMap((i) => [
      { p: gaps[i].p.clone().add(new V(0, 22, 0)), r: 7, label: "Climb" },
      { p: gaps[i].p, r: 5, label: "Dive", down: 2 },
      {
        p: gaps[i].p.clone().add(new V(0, 0, 10)),
        r: 6,
        label: "Recover",
        level: true,
      },
    ]),
    surf: [low(0), low(2), low(4), stop(1)],
    chain,
    low: [...chain, gap(8)],
    land: [stop(1), stop(2), stop(0)],
    tour,
    combo: [
      gap(0),
      {
        p: gaps[0].p.clone().add(new V(0, 8, 0)),
        r: 15,
        label: "Roll",
        axis: 2,
      },
      gap(1),
    ],
  }[data.kind];
  add(
    meta.challenge,
    data.kind === "frame" ? "Cinematography" : "Signature",
    signature.map((s) => s.label).join(" → ") +
      (data.kind === "surf"
        ? " · Cross southbound 2–16 m above terrain."
        : "") +
      (data.kind === "combo" ? " · Use Acro." : ""),
    signature,
  );
  add(
    "Through the keyholes",
    "Precision",
    "Clear both faces of each span and the offset shortcut.",
    [gap(0), gap(3), gap(6)],
  );
  add(
    "Contact sheet",
    "Cinematography",
    "Steady the marker in the centre and tap the shutter at three viewpoints.",
    [snap(1), snap(3), snap(5)],
    1,
  );
  add(
    "Bring it home",
    "Survival",
    "Pass the marked spans and land with at least 15% battery.",
    [gap(4), gap(7), { ...stop(0), reserve: 0.15 }],
    2,
  );
  if (count > 4)
    add(
      "Subject lock",
      "Cinematography",
      "Frame the " + meta.actor + " for 1.5 s. Clear the span and reacquire.",
      [shot(), gap(0), shot()],
    );
  if (count > 5)
    add(
      "The long way",
      "Exploration",
      "Visit the outer spans before settling on the second pad.",
      [gap(10), gap(14), gap(18), stop(1)],
      3,
    );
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
