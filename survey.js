import { Vector3 } from "three";

// Local tangent-plane approximation. North = -Z. The photo and the heights
// use the same Web Mercator center and ground scale. See LANDSCAPES.md.
export const areas = [
  {
    name: "Oeschinen Lake",
    region: "Bernese Alps · Switzerland",
    alt: 1575.1,
    width: 3367.509,
    credit: "©swisstopo",
    water: 0x104157,
    spots: [
      ["West shore", -850, 52, -158, 1.34],
      ["East cirque", 462, 65, -130, 4.8],
      ["South forest", -516, 80, 590, 0.49],
      ["High meadow", -72, 100, -870, 3.05],
    ],
    points: [
      ["Forest spit", -858, 0],
      ["North beach", -236, -487],
      ["East wall", 719, 62],
      ["Scree fan", 261, 439],
      ["Rock shelf", -747, 601],
      ["Alpine trail", 265, -812],
      ["Upper basin", 898, -565],
      ["South face", 517, 912],
    ],
  },
  {
    name: "Colorado Bend",
    region: "Utah · United States",
    alt: 1201.15,
    width: 3824.334,
    credit: "USGS · USDA",
    water: 0x484637,
    spots: [
      ["River approach", -879, 46, 808, 0.68],
      ["North bend", 127, 44, -93, 2.25],
      ["East rim", 814, 95, 615, 5.81],
      ["High desert", -706, 80, -582, 2.18],
    ],
    points: [
      ["Gravel bar", -862, 682],
      ["West cliff", -821, 298],
      ["River elbow", 173, -128],
      ["Side canyon", 161, -735],
      ["Pale ridge", 817, -431],
      ["Sandbank", 837, 413],
      ["Shadow wall", 521, 938],
      ["Inner mesa", -184, 638],
    ],
  },
  {
    name: "Ecola Coast",
    region: "Oregon · United States",
    alt: 1.88,
    width: 3402.887,
    credit: "USGS · USDA",
    water: 0x0e424f,
    spots: [
      ["South cove", -176, 47, 950, 0.56],
      ["Surf line", -152, 18, 269, 0.12],
      ["North point", -571, 87, -917, 2.65],
      ["Forest ridge", 776, 90, 111, 4.6],
    ],
    points: [
      ["Outer rocks", -335, 775],
      ["South point", 142, 703],
      ["Driftwood beach", 148, 175],
      ["North cove", 73, -560],
      ["Basalt point", -234, -756],
      ["Coast forest", 724, -743],
      ["Lookout ridge", 739, 173],
      ["Valley trail", 857, 730],
    ],
  },
];
export const lighting = ["Golden hour", "Sunset", "Midday", "Coastal mist"];
export function surveyPath(id, ground) {
  const { spots, points } = areas[id];
  const site = (name, x, z, h) => ({
    name,
    p: new Vector3(x, Math.max(ground(x, z), 0) + h, z),
  });
  const launches = spots.map(([name, x, h, z, heading]) => ({
    ...site(name, x, z, h),
    heading: -heading,
  }));
  return {
    start: launches[0].p,
    launches,
    sites: points.map(([name, x, z]) => site(name, x, z, 25)),
    gaps: [],
    markers: [],
    pad: new Vector3(5000, 0, 5000),
  };
}
export async function loadSurvey(id) {
  const r = await fetch("/land/area" + id + ".bin");
  if (!r.ok) throw new Error("The elevation file could not be opened.");
  return new Uint16Array(await r.arrayBuffer());
}

// DEMs describe the water surface. Give the renderer a shallow virtual bed
// based on distance to shore. Never use this as measured bathymetry.
export function surveyGrid(id, raw, size) {
  if (raw.length !== size * size) throw new Error("Incomplete elevation file");
  const h = Float32Array.from(raw, (q) => q * 0.1 - areas[id].alt);
  const dist = new Uint8Array(h.length);
  for (let i = 0; i < h.length; i++) {
    if (id === 0 && i % size < 82 && h[i] < 0)
      h[i] = Math.min(-h[i] * 0.14 + 1, 60);
    if (h[i] <= 0) dist[i] = 32;
  }
  for (let i = size; i < h.length; i++)
    if (dist[i])
      dist[i] = Math.min(dist[i], 1 + dist[i - size], 1 + dist[i - 1]);
  for (let i = h.length - size - 1; i >= 0; i--)
    if (dist[i])
      dist[i] = Math.min(dist[i], 1 + dist[i + size], 1 + dist[i + 1]);
  for (let i = 0; i < h.length; i++)
    if (dist[i]) h[i] = -Math.min(19, dist[i] * [1.15, 0.72, 0.46][id]);
  return h;
}
