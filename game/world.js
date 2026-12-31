import {models} from "./expansion/plan.js";
import {extendRoute} from "./parks/districts.js";
import {parks} from "./parks/catalog.js";
import {cell,coordinate,size,heightsFor} from "./parks/terrain.js";
import { surveyGrid } from "./survey.js";
import { exploration } from "./routes.js";
import { Vector3 as V } from "three";
import { clamp } from "./physics.js";
export const worlds = [
  {
    name: "Alpine Valley",
    region: "Swiss Alps",
    sun: "Golden hour",
    speed: 2.4,
    az: 0.28,
    alt: 1480,
    roughness: .075,
    sky: "kloppenheim_06_puresky",
    fog: 0xc3d4dc,
    water: 0x146e78,
    ground: "aerial_grass_rock",
    rock: "rock_face_03",
    places: ["Summit Bridge", "Cedar Lodge", "Wind Pass", "Mirror Lake"],
  },
  {
    name: "Red Canyon",
    region: "Utah",
    sun: "Sunset",
    speed: 4.1,
    az: -1,
    alt: 1240,
    roughness: .035,
    sky: "qwantani_sunset_puresky",
    fog: 0xfac9a4,
    water: 0x396b68,
    ground: "red_sand",
    rock: "cliff_side",
    places: ["Sunset Arch", "Twin Buttes", "Radio Mesa", "Copper Bend"],
  },
  {
    name: "Pacific Coast",
    region: "North Pacific",
    sun: "Midday",
    speed: 5.6,
    az: 2.8,
    alt: 8,
    roughness: .018,
    sky: "kloofendal_48d_partly_cloudy_puresky",
    fog: 0xb5d8ef,
    water: 0x057ba1,
    ground: "aerial_grass_rock",
    rock: "rock_face_03",
    places: ["Cape Light", "Rock Gate", "Turbine Point", "Gull Island"],
  },
];
export const tasks = [
  [
    "Free Flight",
    "Compass",
    "Discover four landmarks within 45 m. Use the map to find gaps, then fly through both faces of an opening.",
  ],
  [
    "Time Trial",
    "Timer",
    "Fly through ten gates in sequence. The clock starts on your first input.",
  ],
  [
    "Water Rush",
    "Waves",
    "Skim 350 m over water below 5 m at more than 18 km/h.",
  ],
  [
    "Photo Run",
    "Camera",
    "Center each marked sight in the frame at 15–145 m and tap the shutter.",
  ],
  [
    "Freestyle",
    "Rotate3d",
    "In Acro, chain a full roll, a pitch flip and a yaw spin. Climb first.",
  ],
  [
    "Precision Landing",
    "CircleDot",
    "Set down on the orange pad under 2.5 m/s within 3 m of center.",
  ],
];
export function rng(n) {
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
const { abs, sin, min, max, hypot, floor } = Math;
function hash(x, y) {
  let n = Math.imul(x, 456793) + Math.imul(y, 192839);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {
  let i = floor(x),
    j = floor(z),
    u = x - i,
    v = z - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return (
    (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) +
    (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v
  );
}
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const river = (z) =>
  sin((z - 240) * 0.006) * 55 + sin((z - 240) * 0.016) * 12;
export const HALF = 1100;
export function elevation(id, x, z) {
  const n = noise(x * 0.005 + 11, z * 0.005 + 6),
    m = noise(x * 0.013, z * 0.013 + 9),
    r = noise(x * 0.035, z * 0.035),
    s = noise(x * 0.097, z * 0.097),
    h = 0.62 * n + 0.24 * m + 0.1 * r + 0.04 * s;
  const side = abs(x - river(z)),
    d = side + (m - 0.5) * 25 + (r - 0.5) * 13 + (s - 0.5) * 5;
  let a;
  if (id === 0) {
    let fade = ease((d - 45) / 300);
    a =
      (min(1340, d) - 67) * 0.28 +
      fade * ((h - 0.48) * 420 + 25) +
      h * 32 -
      12 +
      min(720, max(0, abs(z) - 650)) * 0.33;
    a +=
      ease((Math.hypot(x, z) - 650) / 930) * (80 + 375 * (1 - abs(2 * n - 1)));
    a += ease((d - 65) / 135) * (4 * (s - 0.5) + 11 * (r - 0.5));
    a += ease((d - 250) / 200) * Math.sin(x * 0.049 + z * 0.033) * 14;
  } else if (id === 1) {
    let f = ease((d - 43 + 18 * (r - 0.4)) / 20);
    a =
      (d - 39) * 0.137 +
      f * (14 + h * 19) +
      ease((d - 65 + 65 * (h - 0.47)) / 13) * (40 + 24 * m) +
      ease((d - 103) / 50) * (h - 0.45) * 90;
    a +=
      ease((d - 100) / 50) *
      (ease((n - 0.46) / 0.09) * 87 + ease((n - 0.72) / 0.08) * 65);
    a +=
      f *
      (4 * (s - 0.45) + 1.1 * Math.sin(a * 0.47) + 1.5 * Math.sin(a * 0.22));
    a += ease((abs(z) - 770) / 185) * 180 * h + max(0, d - 490) * 0.06;
  } else {
    a =
      ((n - 0.55) * 170 + (m - 0.47) * 53 + (r - 0.5) * 18 + (s - 0.55) * 7) *
        ease((d - 32) / 62) -
      9;
    for (let [cx, cz, width, height] of [
      [72, 108, 69, 34],
      [-115, 26, 72, 48],
      [230, -202, 110, 80],
      [-195, -265, 64, 59],
      [195, 405, 145, 85],
      [-200, 324, 90, 53],
    ]) {
      const t = hypot(x - cx, z - cz);
      a = max(
        a,
        height * (1 - (t / width) ** 3.2) +
          (h - 0.52) * 39 +
          10 * (s - 0.5) +
          9 * (r - 0.5),
      );
    }
  }
  return a;
}
export function makeLand(id, raw, prepared) {
  if(models.has(id)){
    const ground=models.get(id).ground;
    return {ground,N:ground.N,coords:ground.coords,heights:ground.heights,real:false};
  }
  const N=raw?504:size(id);
  const coords=Array.from({length:N+1},(_,i)=>{
    const k=i-N/2;
    return raw ? Math.sign(k)*(6*Math.abs(k)+.87*Math.max(0,Math.abs(k)-190)**2) : coordinate(k,id);
  });
  const heights=raw?surveyGrid(id,raw,N+1):prepared??heightsFor(id,coords,elevation,noise);
  function ground(x, z) {
    let u = clamp((raw?x/6:cell(x)) + N / 2, 1, N - 1),
      v = clamp((raw?z/6:cell(z)) + N / 2, 1, N - 1),
      i = floor(u),
      j = floor(v),
      index = j * (N + 1) + i,
      h = heights;
    u -= i;
    v -= j;
    const a = h[index],
      b = h[index + 1],
      c = h[index + N + 1],
      d = h[index + N + 2];
    return u + v <= 1
      ? a + (b - a) * u + (c - a) * v
      : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  ground.half=raw?HALF:parks[id].half;
  ground.ceiling=raw?980:parks[id].ceiling;
  return { real: !!raw, N, heights, coords, ground };
}
export function course(id, ground) {
  if(models.has(id))return {...models.get(id).path};
  const start = new V(0, 19, 240);
  let markers = [
    [-3, 17, 199],
    [-19, 16, 158],
    [-32, 14, 96],
    [-27, 15, 22],
    [-49, 12, -37],
    [-41, 9, -108],
    [-17, 11, -182],
    [20, 12, -251],
    [35, 16, -309],
    [24, 25, -390],
  ].map(([x, y, z], i) => new V(i ? river(z) : x, y, z));
  markers.forEach((p) => {
    p.y = max(p.y, ground(p.x, p.z) + 12);
  });
  let sites = [
    [
      [river(109), 33, 109],
      [-137, 14, 0],
      [282, 32, -213],
      [river(-490), 24, -490],
    ],
    [
      [river(109), 32, 109],
      [-190, 15, 0],
      [312, 36, -158],
      [river(-474), 20, -474],
    ],
    [
      [72, 21, 108],
      [-115, 16, 26],
      [230, 26, -202],
      [-195, 15, -265],
    ],
  ][id].map(([x, y, z], i) => ({
    p: new V(x, y + max(ground(x, z), 0), z),
    name: worlds[id].places[i],
  }));
  return extendRoute(id,{
    start,
    markers,
    sites,
    ...exploration(id, sites, river, start),
    pad: new V(river(163), 2, 163),
  });
}
