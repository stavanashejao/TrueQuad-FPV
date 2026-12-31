// Stereo listener space. The aircraft solver and park clock own all positions.
// Levels and timbres below are artistic transfer curves, not measured SPL.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const stems = [
  "rotor",
  "slip",
  "smash",
  "timber",
  "brush",
  "plunge",
  "fuse",
];
export const samples = {
  impact: ["smash", 1.12, 0.86],
  metal: ["smash", 1.14, 1.25],
  gravel: ["smash", 0.48, 0.62],
  branch: ["timber", 1.36, 0.96],
  brush: ["brush", 0.88, 1.12],
  splash: ["plunge", 1.4, 0.92],
  fuse: ["fuse", 1.05, 1],
};
export function lateral(v, right) {
  return right ? v.x * right[0] + v.y * right[1] + v.z * right[2] : v.x;
}
export function passBy(s, { listener = s.p, actors, right, venue, active }) {
  if (venue || !actors?.length) return null;
  let best = 180 ** 2,
    source;
  for (const a of actors) {
    const d = a.position.distanceToSquared(listener);
    if (d < best) {
      best = d;
      source = a;
    }
  }
  if (!source) return null;
  const { position: p, velocity: v, id } = source;
  const r = Math.max(1, Math.sqrt(best));
  const x = (p.x - listener.x) / r,
    y = (p.y - listener.y) / r,
    z = (p.z - listener.z) / r;
  const observer = active ? x * s.v.x + y * s.v.y + z * s.v.z : 0;
  const departure = x * v.x + y * v.y + z * v.z;
  const shift = clamp((343 + observer) / (343 + departure), 0.65, 1.6);
  const speed = v.length();
  const base =
    id === "dust-bowl-rally"
      ? 81
      : id === "coast-ferry"
        ? 36
        : id === "coast-speedboat"
          ? 70
          : 46;
  return {
    id,
    hz: (base + 2.4 * speed) * shift,
    level: (1 - r / 180) ** 2 / (1 + r / 22),
    pan: clamp(lateral({ x, y, z }, right), -0.9, 0.9),
  };
}
// Real-time four-motor oscillators supply the exact pitch. The sampled bed
// contains a broad motor comb near 208 Hz with a second partial at 416 Hz.
// Follow the shaft with a soft knee outside the sample’s range and fade near standstill.
export function rotorLayer(p, m) {
  const ratio = p.shaft / 208;
  const rate =
    ratio > 1.65
      ? 1.65 + 0.57 * Math.tanh((ratio - 1.65) / 0.57)
      : Math.max(0.44, ratio);
  const gain =
    p.load *
    p.intact *
    clamp(p.shaft / 90, 0, 1) *
    (m.duct ? 0.57 : 0.44) *
    (1 + 0.38 * m.wash + 0.24 * p.fault);
  return { rate, gain };
}
// Limit overlapping tails. A dense canopy must never steal a crash or short.
export class Impacts {
  constructor(c, dest, bank) {
    this.c = c;
    this.dest = dest;
    this.bank = bank;
    this.last = new Map();
    this.serial = 0;
    this.playing = new Set();
  }
  trigger(name, amount, t = this.c.currentTime) {
    const entry = samples[name];
    if (!entry) return true;
    const [key, level, pitch] = entry;
    const group = key === "smash" ? "impact" : key;
    const cooldown = key === "brush" ? 0.18 : key === "fuse" ? 0.88 : 0.105;
    if (t - (this.last.get(group) ?? -1) < cooldown) return false;
    this.last.set(group, t);
    const buffer = this.bank[key];
    if (!buffer) return true;
    if (this.playing.size >= 7) {
      const oldest = this.playing.values().next().value;
      oldest.amp.gain.setTargetAtTime(0, t, 0.006);
      oldest.src.stop(t + 0.04);
      this.playing.delete(oldest);
    }
    const src = this.c.createBufferSource(),
      amp = this.c.createGain();
    const item = { src, amp };
    const v = Math.sin(++this.serial * 2.4);
    src.buffer = buffer;
    src.playbackRate.value = pitch * (1 + 0.064 * v);
    amp.gain.value = level * (0.22 + 0.78 * Math.sqrt(clamp(amount, 0, 1)));
    src.connect(amp).connect(this.dest);
    this.playing.add(item);
    src.onended = () => {
      this.playing.delete(item);
      src.disconnect();
      amp.disconnect();
    };
    src.start(t);
    return true;
  }
}
