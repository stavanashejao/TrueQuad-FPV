import { parks } from "./catalog.js";

// Six-metre central grid, 12 m shoulders, then a skyline outside the
// flight square. The water shader uses this same inverse on both axes.
export const core = 192;
export const edge = (id) =>
  core + Math.ceil((parks[id].half + 96 - core * 6) / 12);
export const size = (id) => 2 * (edge(id) + 20);
export function coordinate(i, id) {
  const a = Math.abs(i);
  return (
    Math.sign(i) *
    (6 * a + 6 * Math.max(0, a - core) + 6 * Math.max(0, a - edge(id)) ** 2)
  );
}
export function cell(x) {
  return x / 6 - (Math.sign(x) * Math.max(0, Math.abs(x) - core * 6)) / 12;
}
const smooth = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const bump = (x, z, w, d) => Math.exp(-((x / w) ** 2 + (z / d) ** 2));
// Frost and gravity take the tops off mountains. Rock steeper than it can
// stand slides down and builds a fan at the foot, and lone spikes wear round.
// Only the high ground moves. Valley, launch sites and districts keep their
// surveyed height, and the result is the one height field for sight and contact.
function weather(h, coords, districts) {
  const side = coords.length,
    free = new Float32Array(side * side);
  for (let j = 1; j < side - 1; j++)
    for (let i = 1; i < side - 1; i++) {
      let w = smooth((h[j * side + i] - 105) / 70);
      if (w)
        for (const p of districts)
          w *= smooth((Math.max(Math.abs(p.x - coords[i]), Math.abs(p.z - coords[j])) - 170) / 90);
      free[j * side + i] = w;
    }
  for (let pass = 0; pass < 26; pass++) {
    for (let j = 1; j < side - 1; j++)
      for (let i = 1; i < side - 1; i++) {
        const k = j * side + i;
        if (!free[k]) continue;
        const dx = coords[i + 1] - coords[i],
          dz = coords[j + 1] - coords[j];
        // Exposed crests stand steeper than the fans below them.
        const stand = 1.02 + 0.2 * Math.sin(coords[i] * 0.021 + coords[j] * 0.013);
        for (const [n, run] of [[k - 1, dx], [k + 1, dx], [k - side, dz], [k + side, dz]]) {
          const over = h[k] - h[n] - stand * run;
          if (over <= 0) continue;
          h[k] -= over * 0.2 * free[k];
          h[n] += over * 0.2 * free[n];
        }
        // Round what still sticks out above all its surroundings.
        const mean = (h[k - 1] + h[k + 1] + h[k - side] + h[k + side]) / 4,
          proud = h[k] - mean - 0.05 * dx;
        if (proud > 0) h[k] -= proud * 0.3 * free[k];
      }
  }
}
export function heightsFor(id, coords, original, noise) {
  const side = coords.length,
    heights = new Float32Array(side * side);
  const { districts } = parks[id];
  for (let j = 0; j < side; j++) {
    const z = coords[j],
      nearby = districts.filter((p) => Math.abs(p.z - z) < 250);
    for (let i = 0; i < side; i++) {
      const x = coords[i],
        r = Math.max(Math.abs(x), Math.abs(z));
      const t = smooth((r - 1116) / 300);
      let h = t === 1 ? 0 : original(id, x, z);
      if (t > 0) {
        const n = noise(0.004 * x, 0.004 * z),
          f = noise(0.018 * x, 0.018 * z),
          a = noise(0.075 * x, 0.075 * z);
        let y;
        if (id === 0) {
          const spine = bump(x + 220, z + 1710, 1050, 450);
          const channel = Math.abs(x - 225 * Math.sin(z * 0.004));
          y =
            65 +
            spine * 535 +
            (1 - spine) * Math.min(290, channel * 0.228) +
            (n - 0.5) * 289 +
            (f - 0.5) * 54 +
            (a - 0.5) * 11 +
            Math.sin(z * 0.023 + n * 5) * 26;
          y += 190 * bump(x - 1550, z + 640, 530, 1080);
          if (z > 1130) y -= 120 * bump(x, z - 1450, 1100, 420);
        } else if (id === 1) {
          const slot = Math.abs(
            x - 82 * Math.sin(z * 0.009) - 242 * Math.sin(z * 0.003),
          );
          const cliff = smooth((slot - 64) / 80);
          y =
            -4 +
            Math.min(1, slot / 90) * 48 +
            cliff * (32 + 135 * smooth((n - 0.35) / 0.44) + 32 * f) +
            (f - 0.5) * 12 +
            3 * a;
          if (z > 1250)
            y +=
              (39 + 14 * Math.sin(x * 0.043 + z * 0.019) + n * 12 - y) *
              smooth((z - 1250) / 350);
        } else {
          const west = 1 - smooth((x + 1760 + 95 * Math.sin(z * 0.006)) / 280);
          const north = 1 - smooth((z + 1710 + 60 * Math.sin(x * 0.007)) / 260);
          const land = Math.max(west, north * (1 - smooth((x - 1700) / 480)));
          y =
            -31 +
            (55 + 94 * n + 20 * f) * land +
            8 * f +
            2 * a +
            102 * bump(x - 1990, z - 1460, 420, 220) +
            65 * bump(x + 1250, z - 1660, 950, 250);
          // Deep-water transport corridor along the south-east shore.
          if (x > 1100 && z > 2250) y -= 45 * smooth((z - 2250) / 200);
        }
        // Geometry displacement is baked into the canonical outer height
        // field, so the rendered relief also affects contact and flight.
        const ridge =
          1 - Math.abs(2 * noise(0.026 * x + 0.029 * z, 0.051 * z) - 1);
        const erosion = (ridge - 0.48) * (id === 1 ? 8 : 14) + 5 * (a - 0.5);
        y += smooth((y - 25) / 105) * erosion;
        h += (y - h) * t;
        for (const p of nearby) {
          const dx = Math.abs(x - p.x),
            dz = Math.abs(z - p.z);
          if (dx > 230 || dz > 230) continue;
          const dist = Math.hypot(dx, dz);
          // Preserve the surveyed approaches. Break up circular aprons
          // outside them with windward spurs and a lower leeward shoulder.
          const upland = id === 0 && p.y > 300 && p.style !== "lake";
          const flat = p.style === "meadow" ? 117 : 95;
          const shoulder = upland ? 85 + n * 30 + f * 13 : id === 2 ? 60 : 111;
          const w = 1 - smooth((dist - flat) / shoulder);
          // Keep the pad dry. A winding inlet reaches the first arch
          // and opens into the sea at the north end of Sea Organ Caves.
          let target = p.y;
          if (upland) {
            const mask = smooth((dist - 84) / 32);
            const az = Math.atan2(z - p.z, x - p.x);
            target +=
              mask *
              ((f - 0.48) * 102 +
                (a - 0.47) * 33 +
                22 * Math.cos(az * 6 + n * 4) +
                12 * Math.sin(az * 11) -
                17);
          }
          if (id === 2 && p.style === "cave") {
            const along = z - p.z,
              side = x - p.x;
            const channel = Math.abs(side + 3 * Math.sin(along * 0.083));
            const inlet =
              (1 - smooth((channel - 7) / 14)) *
              (1 - smooth((along - 16) / 18));
            target -= inlet * 8;
            if (along < 0) target -= smooth((-along - 42) / 44) * 12;
            target +=
              9 *
              smooth((channel - 32) / 46) *
              (1 - smooth((along - 12) / 31)) *
              n;
          }
          h += (target - h) * w * smooth((r - 1116) / 40);
        }
      }
      heights[j * side + i] = h;
    }
  }
  if (id === 0) weather(heights, coords, districts);
  return heights;
}
