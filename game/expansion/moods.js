import * as T from "three";

// One photographic treatment per park, in catalog order. Shadow and highlight
// tints are normalised to equal luminance before use, so they move hue only.
// shadow highlight contrast haze-density haze-colour damp-ground
const rows = [
  "cdd2ff ffe3f0 1.07 1.25 2b2763 .66", // Neon Nights
  "e0eaff fff3e0 1.06 1.00 b9cbdc 0", // Concrete Jungle
  "d8f0ff fff0dc 1.05 .90 ffe0c8 0", // Skyline Rush
  "ffe9dc ffe3bf 1.04 1.55 e3b18a .12", // Mumbai Madness
  "e6f0ff fff6e0 1.04 .80 cfe6f5 0", // Hillside Streets
  "e6ecef fff1da 1.08 1.30 cdbfa8 .18", // The Bando
  "d8e6ec ffe6d2 1.10 1.60 8d829a .28", // Forgotten Mansion
  "dae9ea fff0d2 1.08 1.20 bfc4ba .08", // Dead Industry
  "daeae4 f6f4e2 1.05 1.40 b9c6bd .15", // Ghost Town
  "e3e6f5 ffe4c2 1.06 1.15 e0ad88 .10", // Unfinished Heights
  "e9e5e0 fff0d2 1.08 1.00 dbc8a4 0", // The Scrapyard
  "dff2ef fff2dc 1.03 1.05 f2dac2 .06", // Lost Paradise
  "e0dcf6 ffe6d6 1.07 .95 cda4a8 0", // Drift Paradise
  "f4e8de fff2da 1.05 1.15 f0dab2 0", // Desert Rally
  "f0e5dc fff0da 1.06 1.05 e8cdb0 .05", // Motocross Madness
  "e2e6f7 ffe9d2 1.06 .85 e2b9a6 0", // Grand Prix
  "cfdcff ffe9cc 1.08 1.10 1c2c4c .34", // Mountain Touge
  "e2ebf6 fff4e6 1.05 1.05 d6dce2 .12", // Highway Pursuit
  "dae7ff fff0ec 1.05 1.05 e9cfcf 0", // Glacier Cirque
  "dee9ff fffaf0 1.06 .60 cfe2f7 0", // Himalayan Odyssey
  "e0f4f3 fff5e2 1.03 .95 f6dfc4 0", // Tropical Escape
  "d8eee0 fff0d2 1.06 1.90 a3bba6 .42", // Emerald Rainforest
  "f1e3e0 fff0dc 1.08 .80 f3d2ae 0", // Canyon Dive
  "dde4f3 ffeedf 1.10 1.15 b9c0cc .22", // Land of Fire & Ice
  "ede5f3 fff0ec 1.03 1.15 f3cfd0 .04", // The Central Garden
  "e8eefa fffae8 1.03 .70 cfe4f6 0", // Suburban Playground
  "e6edf6 fff3dc 1.04 .90 f0dcc4 0", // University Campus
  "e4e0f5 ffe8de 1.06 1.00 d9b8bd .06", // Skatepark Sessions
  "e9f0e8 fff8de 1.03 .75 d6e6ee 0", // The Countryside
  "dee9f1 fff2e2 1.07 1.10 d4dad9 .24", // Container Chaos
  "e0e8f1 ffe9d6 1.07 1.30 d8b9a4 .20", // The Mega Dam
  "e8e6ea fff2da 1.05 1.05 d9d3c4 .06", // Railway Kingdom
  "f3e9df fff2e0 1.03 1.00 e6d8c6 0", // Home Alone
  "dcd9ff ffe0f2 1.06 1.00 2c2850 0", // After Hours
  "e6eef5 fbfaf2 1.04 1.00 dbe2e6 0", // Corporate Chaos
  "e2eef9 fff4e6 1.04 .90 dfe6ea .05", // TrueQuad Academy
];
// The three surveyed parks, graded around their own rock, soil and water.
const first = [
  "dceaff fff4e6 1.05 1 ffffff 0",
  "f2e4de fff0d8 1.06 1 ffffff 0",
  "def0f8 fff6e4 1.04 1 ffffff 0",
];

const tint = (hex) => {
  const c = new T.Color(parseInt(hex, 16));
  const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return new T.Vector3(c.r / y, c.g / y, c.b / y);
};
// Global catalog index: 0-2 are the original parks, 3-38 the expansion.
export function mood(id) {
  const row = id < 3 ? first[id] : rows[id - 3];
  const [shade, glow, contrast, haze, colour, damp] = row.split(" ");
  return {
    shade: tint(shade),
    glow: tint(glow),
    contrast: +contrast,
    haze: +haze,
    colour: new T.Color(parseInt(colour, 16)),
    damp: +damp,
  };
}
