import { Vector3 } from "three";
// Local surveyed lines for the ten types of course. Elevation changes and lateral offsets
// are measured from the district's surveyed pad, in metres.
const paths = [
  [
    [0, 17, 40],
    [34, 27, 32],
    [58, 29, 0],
    [34, 27, -32],
    [0, 25, -38],
    [-34, 22, -32],
    [-62, 18, 0],
    [-32, 16, 28],
    [0, 14, 10],
    [0, 20, -38],
  ],
  [
    [0, 15, 36],
    [-29, 20, 28],
    [-62, 21, 12],
    [-65, 25, -23],
    [-34, 28, -39],
    [0, 28, -46],
    [39, 32, -39],
    [67, 26, 0],
    [39, 25, 34],
    [0, 22, 43],
  ],
  [
    [0, 23, 31],
    [0, 42, -21],
    [-25, 57, -44],
    [-54, 57, -25],
    [-65, 37, 0],
    [-55, 24, 25],
    [-25, 17, 40],
    [0, 22, 48],
    [23, 31, 45],
    [54, 48, 23],
  ],
  [
    [0, 8, 38],
    [0, 6, 9],
    [0, 6, -14],
    [0, 6, -42],
    [33, 16, -51],
    [60, 27, -22],
    [58, 23, 21],
    [31, 20, 45],
    [0, 12, 40],
    [0, 8, 14],
  ],
  [
    [-18, 16, 42],
    [-48, 24, 33],
    [-61, 48, 8],
    [-46, 40, -29],
    [-13, 29, -46],
    [12, 52, -32],
    [55, 58, -16],
    [52, 39, 28],
    [11, 26, 43],
    [-9, 14, 25],
  ],
  [
    [0, 23, 46],
    [16, 44, 32],
    [22, 60, 4],
    [11, 63, -30],
    [0, 47, -52],
    [0, 20, -36],
    [0, 5, -14],
    [0, 5, 6],
    [0, 8, 28],
    [-17, 17, 46],
  ],
  [
    [0, 9, 40],
    [27, 7, 30],
    [47, 12, 13],
    [57, 23, -17],
    [38, 27, -44],
    [15, 18, -53],
    [-15, 11, -45],
    [-51, 8, -29],
    [-62, 14, 7],
    [-51, 10, 35],
  ],
  [
    [-12, 49, 45],
    [-36, 84, 31],
    [-60, 108, 0],
    [-23, 110, -46],
    [22, 88, -53],
    [58, 60, -23],
    [48, 39, 5],
    [57, 22, 31],
    [17, 13, 46],
    [0, 8, 24],
  ],
  [
    [0, 12, 37],
    [26, 16, 24],
    [49, 13, 11],
    [57, 12, -21],
    [30, 9, -40],
    [0, 13, -43],
    [-35, 16, -43],
    [-54, 8, -17],
    [-53, 10, 23],
    [-26, 9, 43],
  ],
  [
    [0, 16, 39],
    [-34, 25, 21],
    [-52, 33, 1],
    [-30, 24, -31],
    [0, 21, -43],
    [33, 24, -30],
    [54, 33, 4],
    [24, 22, 35],
    [0, 14, 22],
    [0, 14, -31],
  ],
];
export function gateNormal(route, i, start) {
  const incoming = route[i]
    .clone()
    .sub(route[i - 1] || start)
    .normalize();
  if (i === route.length - 1) return incoming;
  return incoming
    .add(route[i + 1].clone().sub(route[i]).normalize())
    .normalize();
}
export function raceLine(race) {
  if(race.gates)return race.gates;
  const { x, y, z, style } = race.place;
  const high = [
    "factory",
    "city",
    "hotel",
    "crane",
    "tank",
    "dome",
    "tower",
    "shaft",
    "turbine",
    "wheel",
    "spire",
  ].includes(style);
  const path = paths[race.layout];
  return path.map(
    ([u, v, w], i) =>
      new Vector3(x + u, y + (high ? 69 : 20) + v + (i % 2) * 3, z + w),
  );
}
// Inside of a MultiGP race gate, 5 x 5 feet.
export const raceGate = 0.762;
// Race gates stand upright even where the route climbs or dives.
export function upright(direction) {
  if (Math.hypot(direction.x, direction.z) < 0.15) return direction;
  direction.y = 0;
  return direction.normalize();
}
export function crossed(from, to, centre, normal, radius, square = false) {
  const a =
    (from.x - centre.x) * normal.x +
    (from.y - centre.y) * normal.y +
    (from.z - centre.z) * normal.z;
  const b =
    (to.x - centre.x) * normal.x +
    (to.y - centre.y) * normal.y +
    (to.z - centre.z) * normal.z;
  if (a >= 0 || b < 0 || from.distanceToSquared(to) > 4) return false;
  const u = a / (a - b);
  if (square) {
    // A real gate is a square frame. Its sides are level and upright.
    const flat = Math.hypot(normal.x, normal.z) || 1;
    const x = from.x + (to.x - from.x) * u - centre.x,
      y = from.y + (to.y - from.y) * u - centre.y,
      z = from.z + (to.z - from.z) * u - centre.z;
    return Math.abs((x * normal.z - z * normal.x) / flat) < radius &&
      Math.abs(y * flat - ((x * normal.x + z * normal.z) / flat) * normal.y) < radius;
  }
  return (
    (from.x + (to.x - from.x) * u - centre.x) ** 2 +
      (from.y + (to.y - from.y) * u - centre.y) ** 2 +
      (from.z + (to.z - from.z) * u - centre.z) ** 2 <
    radius ** 2
  );
}
