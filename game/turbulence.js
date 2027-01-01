// Random gusts for one flight. Octaves of smooth noise over distance, with the
// amplitude falling as scale^(1/3) for the inertial range of real turbulence.
// A seed fixes the whole field, so identical flights meet identical gusts.
const size = 4096,
  mask = size - 1;
// Eddy lengths in metres. The largest pass over a hovering quad in seconds,
// the smallest is a few prop diameters wide.
const scales = [46, 19, 8, 3.3, 1.4];
const raw = scales.map((x) => x ** (1 / 3));
const norm = 1 / Math.sqrt(raw.reduce((sum, x) => sum + x * x, 0));
const weights = raw.map((x) => x * norm);
const fine = weights.map((x, i) => (i < 2 ? 0 : x));
const fineNorm = 1 / Math.hypot(...fine);

const fields = new Map();
function field(seed) {
  let table = fields.get(seed);
  if (table) return table;
  let n = (seed ^ 0x51ed270b) >>> 0;
  const random = () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
  table = new Float32Array(size);
  let sq = 0;
  for (let i = 0; i < size; i++) {
    // Box-Muller normals. Rare strong gusts come from the tail.
    table[i] =
      Math.sqrt(-2 * Math.log(1 - random() * 0.9999)) *
      Math.cos(2 * Math.PI * random());
    sq += table[i] ** 2;
  }
  // Cubic interpolation between knots keeps about two thirds of the variance.
  const gain = 1.2 / Math.sqrt(sq / size);
  for (let i = 0; i < size; i++) table[i] *= gain;
  if (fields.size >= 4) fields.delete(fields.keys().next().value);
  fields.set(seed, table);
  return table;
}
function smooth(table, x) {
  const k = Math.floor(x),
    t = x - k;
  const a = table[(k - 1) & mask],
    b = table[k & mask],
    c = table[(k + 1) & mask],
    d = table[(k + 2) & mask];
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}
// Writes unit-variance along, up and across components. `run` is how far
// the air mass has travelled past the launch point, metres.
export function turbulence(out, seed, run, along, across, height) {
  const table = field(seed);
  out.u = out.v = out.w = out.fu = out.fv = out.fw = 0;
  for (let i = 0; i < scales.length; i++) {
    const L = scales[i];
    // Eddies larger than the height above ground cannot move air vertically.
    const lift = Math.min(1, Math.cbrt((height + 0.3) / L)) * weights[i];
    const x = (run - along) / L,
      z = across / L,
      y = height / L;
    // Three well separated lanes of the same table, sheared sideways and
    // with height so neighbouring rotors meet related, unequal gusts.
    const a = smooth(table, x + 0.63 * z + 0.41 * y + 311 * i);
    const b = smooth(table, x - 0.57 * z + 0.73 * y + 311 * i + 1439);
    const c = smooth(table, x * 0.92 + 0.81 * z - 0.49 * y + 311 * i + 2753);
    out.u += weights[i] * a;
    out.v += lift * b;
    out.w += weights[i] * c;
    if (fine[i]) {
      out.fu += fine[i] * fineNorm * a;
      out.fv += fine[i] * fineNorm * b;
      out.fw += fine[i] * fineNorm * c;
    }
  }
  return out;
}
