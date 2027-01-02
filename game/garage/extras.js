// Add-on parts. Generic class examples. Weights, areas and gains follow
// published products of each class, effects on flight are computed from them.
import { packOhms } from "../motor-losses.js";
const big = [0, 1, 2, 5, 6], open = [0, 2, 4, 5, 6];
export function extras(db, add) {
  const none = (k, name = "None", details = "No extra load") =>
    add(k, "off", name, 0, 0, details, { stock: true });
  // cda = area facing the wind × drag factor, m². nose = mm ahead of centre.
  none("action");
  [
    ["Thumb cam", 39, 0.0012, 0, 300, "Clip-on · own battery", [0, 1, 2, 4, 5, 6]],
    ["Naked 4K", 31, 0.0016, 4.5, 260, "No case · runs on flight battery", [0, 1, 2, 4, 5, 6]],
    ["Mini action cam", 133, 0.0029, 0, 330, "TPU mount · own battery", big],
    ["Full action cam", 159, 0.0038, 0, 400, "TPU mount · own battery", big],
    ["360 cam", 180, 0.0041, 0, 450, "Two lenses · own battery", big],
  ].forEach(([name, g, cda, watts, price, text, bases], i) =>
    add("action", i + 1, name, price, g, text, { cda, watts, bases }));

  none("guard", "None", "Bare arms");
  [
    ["Arm bumpers", 9, 24, "TPU motor caps · softer hits", { impact: 0.84, drag: 1.02 }, [0, 2, 5, 6]],
    ["Landing skids", 5, 12, "TPU feet · softer landings", { impact: 0.93, drag: 1.01 }, [0, 2, 4, 5, 6]],
    ["Prop guards", 34, 30, "Half rings · props survive bumps", { impact: 0.9, wear: 0.4, drag: 1.3 }, [0, 5]],
    ["Light prop guards", 9, 20, "Half rings · props survive bumps", { impact: 0.9, wear: 0.4, drag: 1.28 }, [4]],
    ["Canopy", 1.3, 9, "Covers camera and board", { impact: 0.82, drag: 1.04 }, [3]],
  ].forEach(([name, g, price, text, effect, bases], i) =>
    add("guard", i + 1, name, price, g, text, { effect, bases }));

  // Filters the switching spikes of the ESC. calm scales gyro and video noise.
  none("cap", "None", "Spikes reach gyro and video");
  [
    ["330 µF · 35 V", 1.1, 4, 0.88, [1, 3, 4]],
    ["470 µF · 35 V", 2.4, 6, 0.82, [0, 1, 2, 4, 5, 6]],
    ["1000 µF · 35 V", 5.2, 9, 0.72, big],
    ["2 × 1000 µF · 50 V", 13, 18, 0.65, [2, 6]],
  ].forEach(([name, g, price, calm, bases], i) =>
    add("cap", i + 1, name, price, g, "Low ESR · " + Math.round(100 - calm * 100) + "% less electrical noise", { calm, bases }));

  // gain in dB, hollow = depth of the blind spot above and below.
  add("antenna", "0", "Stock whip", 0, 0, "Came with the transmitter", { gain: 0, hollow: 1, stock: true });
  [
    ["Linear dipole", 0.5, 5, -3, 1.15, 1, "Lightest · half the range"],
    ["Stubby", 1.9, 15, -0.5, 0.85, 0.9, "Circular · hard to break"],
    ["Long tube", 9.5, 22, 0.8, 0.8, 0.55, "Circular · sits clear of the carbon"],
    ["Axial high gain", 8, 32, 2.2, 1.35, 0.8, "Circular · far, weak overhead"],
  ].forEach(([name, g, price, gain, hollow, tilt, text], i) =>
    add("antenna", i + 1, name, price, g, text + " · " + (gain > 0 ? "+" : "") + gain + " dB", { gain, hollow, tilt }));

  // Ground side. cone = half-power angle of a directional antenna, degrees.
  add("ground", "0", "Stock goggles", 0, 0, "Two omni antennas", { rx: 0, lag: 0, stock: true });
  [
    ["Box goggles", 70, -3, 12, 0, 0, "One receiver · slower screen"],
    ["Diversity module", 130, 2, 0, 0, 0.6, "Picks the better of two antennas"],
    ["Patch and omni", 95, 0, 0, 7, 0.8, "Far ahead of you, normal behind", 75],
    ["Helical and omni", 140, 0, 0, 11, 0.8, "Very far in a narrow beam", 45],
    ["Ground station", 420, 3, 2, 8, 0.45, "Four receivers on a tripod", 70],
  ].forEach(([name, price, rx, lag, beam, hollow, text, cone], i) =>
    add("ground", i + 1, name, price, 0, text + (beam ? " · +" + beam + " dB" : rx ? " · " + (rx > 0 ? "+" : "") + rx + " dB" : ""),
      { rx, lag, beam, cone, hollow: hollow || 1 }));

  none("flow", "None", "GPS and barometer only");
  [
    ["1", "Flow + lidar 2 m", 1.6, 42, 2, true, 0.2, "Holds place indoors and without GPS"],
    ["2", "Flow + lidar 8 m", 3.2, 75, 8, true, 0.4, "Holds place indoors and without GPS"],
    ["3", "Lidar 8 m", 5, 38, 8, false, 0.35, "Exact height · terrain following"],
    ["4", "Lidar 50 m", 11.5, 145, 50, false, 0.75, "Exact height · terrain following"],
  ].forEach(([id, name, g, price, range, flow, watts, text]) =>
    add("flow", id, name, price, g, text, { range, flow, watts }));

  // More packs per class. LiHV charges to 4.35 V per cell.
  for (let base = 0; base < 7; base++) {
    const ref = db.pack.find((x) => x.id === "pack-" + base + "-0");
    const cells = ref.cells;
    const pack = (id, n, share, mass, chemistry, text) => {
      const capacity = Math.round(ref.capacity * share / 10) * 10;
      add("pack", base + "-" + id, n + "S · " + capacity + " mAh", Math.round(50 + 20 * share + (chemistry === "LiHV" ? 12 : 0)),
        +(ref.g * mass).toFixed(1), chemistry + " · " + text,
        { base, cells: n, chemistry, capacity, resistance: Math.round(packOhms(chemistry === "LiHV" ? 5.6 : 6, capacity) * 10) / 10 });
    };
    pack("hv-0", cells, 1.1, 1.03, "LiHV", "4.35 V per cell");
    pack("hv-1", cells, 0.7, 0.68, "LiHV", "light punch");
    if (base !== 3) pack("race-1", cells, 0.62, 0.66, "LiPo", "race");
    if (base !== 3) pack("xl-2", cells, 1.7, 1.63, "LiPo", "heavy endurance");
    if (base === 0 || base === 5) pack("four-0", 4, 1.15, 0.8, "LiPo", "4S · slower, softer");
    if (base === 1) pack("six-0", 6, 0.68, 1.02, "LiPo", "6S · needs low KV");
    if (base === 2) pack("ion-3", cells, 2, 1.3, "Li-ion", "long range 21700");
  }
  for (const [i, [capacity, g]] of [[300, 7.6], [450, 11.6]].entries())
    add("pack", "3-hv1s-" + i, "1S · " + capacity + " mAh", 36 + i * 6, g, "LiHV · micro",
      { base: 3, cells: 1, chemistry: "LiHV", capacity, resistance: Math.round(packOhms(5.6, capacity) * 10) / 10 });

  const size = [5, 3.5, 7, 1.6, 3, 5, 10];
  const row = (k, base, j) => db[k].find((x) => x.id === k + "-" + base + "-" + j);
  for (let base = 0; base < 7; base++) {
    const ref = row("prop", base, 0);
    for (const [id, blades, share, mass, text] of [
      ["cruise-1", 2, 1.12, 0.78, "Two-blade · long glide"],
      ["soft-0", 3, 0.84, 0.95, "Low pitch · quick and smooth"],
      ["five-3", 5, 0.95, 1.5, "Five-blade · grip and quiet"],
    ]) {
      const pitch = Math.round(ref.nominalPitch * share * 10) / 10;
      add("prop", base + "-" + id, size[base] + " × " + pitch + " × " + blades, 28 + blades, +(ref.g * mass).toFixed(2),
        text + " · polycarbonate", { base, blades, nominalPitch: ref.nominalPitch, pitch: Math.round(pitch / ref.nominalPitch * 100) });
    }
  }
  // name, base, cells, KV, set g, lag
  for (const [id, name, base, cells, kv, g, lag, text] of [
    ["0-four-0", "2207", 0, 4, 2450, 128, 100, "High KV · 4S"],
    ["0-power-2", "2407", 0, 6, 1850, 146, 92, "Power · 6S"],
    ["0-long-1", "2306", 0, 6, 1600, 124, 104, "Smooth · 6S"],
    ["1-six-0", "2006", 1, 6, 2150, 76, 102, "Low KV · 6S"],
    ["2-long-1", "2809", 2, 6, 1100, 218, 108, "Efficient · 6S"],
    ["4-four-2", "1505", 4, 4, 3900, 34, 96, "Punch · 4S"],
    ["5-four-0", "2306", 5, 4, 2650, 116, 98, "High KV · 4S"],
    ["5-race-2", "2207", 5, 6, 2100, 118, 88, "Race · 6S"],
  ]) add("motor", id, name + " · " + kv + " KV", 118 + Math.round(g / 4), g, text, { base, cells, kv, lag });
}
