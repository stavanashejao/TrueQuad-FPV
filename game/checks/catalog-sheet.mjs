// Create a printable design index from the rendered game cards.
// Run from the project root with a destination directory as the first argument.
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { catalog, stackKits, sections } from "../garage/parts.js";
const dest = process.argv[2] ?? "artwork";
mkdirSync(dest, { recursive: true });
const items = Object.values(catalog)
  .flat()
  .filter((p) => !p.id.endsWith("-off"));
stackKits.forEach(({name,fc,esc}, i) =>
  items.push({
    id: "stack-" + i,
    k: "stack",
    name,
    details: fc.name+" + "+esc.name,
  }),
);
const info = new Map(items.map((p) => [p.id, p]));
const labels = { ...sections, stack: "Stack" };
const rows = items.map((p) => [
  "parts/" + p.id + ".png",
  labels[p.k],
  p.name,
  p.details,
  p.g == null ? "" : +p.g.toFixed(2),
  p.cells ?? "",
  p.capacity ?? "",
]);
writeFileSync(
  join(dest, "catalog.csv"),
  "File,Category,Name,Description,Grams,Cells,mAh\n" +
    rows.map((row) => row.map((v) => JSON.stringify(v)).join(",")).join("\n") +
    "\n",
);
async function sheet(title, file, cols, rows) {
  const w = cols * 344 + 76,
    h = 156 + rows.length * 310 + 50;
  const canvas = createCanvas(w, h),
    c = canvas.getContext("2d");
  c.fillStyle = "#08121d";
  c.fillRect(0, 0, w, h);
  function text(
    s,
    x,
    y,
    size,
    color,
    bold = true,
    align = "left",
    limit = 320,
  ) {
    c.font = (bold ? "bold " : "") + size + 'px "DejaVu Sans"';
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y, limit);
  }
  const orange = "#ff883d",
    white = "#eff5ff",
    pale = "#abc1d8";
  c.fillStyle = orange;
  c.fillRect(46, 40, 8, 72);
  text("TRUEQUAD   /   FPV", 72, 57, 18, orange);
  text(title, 70, 110, 44, white, true, "left", 690);
  text(
    "WORKSHOP     /     " + file.toUpperCase(),
    w - 46,
    57,
    16,
    pale,
    true,
    "right",
  );
  text("Build it. Tune it. Fly it.", w - 46, 107, 20, white, false, "right");
  for (const [i, [heading, ...parts]] of rows.entries()) {
    const y = 142 + i * 310;
    text(String(i + 1).padStart(2, "0"), 46, y + 22, 16, orange);
    text(heading, 85, y + 22, 18, white, true, "left", 510);
    for (const [j, id] of parts.entries()) {
      const p = info.get(id),
        x = 46 + 344 * j;
      const bg = c.createLinearGradient(x, y + 27, x + 320, y + 256);
      bg.addColorStop(0, "#e5edf2");
      bg.addColorStop(0.65, "#a9bccb");
      bg.addColorStop(1, "#95aabd");
      c.beginPath();
      c.roundRect(x, y + 38, 326, 256, 15);
      c.fillStyle = bg;
      c.fill();
      c.save();
      c.clip();
      c.fillStyle = "#192938";
      c.fillRect(x, y + 231, 326, 63);
      c.restore();
      const img = await loadImage("public/parts/" + id + ".png");
      c.save();
      c.shadowColor = "#111d2f50";
      c.shadowBlur = 9;
      c.shadowOffsetY = 7;
      c.drawImage(img, x + 26, y + 37, 274, 196);
      c.restore();
      text(p.name, x + 15, y + 258, 19, white, true, "left", 300);
      const meta =
        p.k === "frame"
          ? p.span + " mm  /  " + p.g + " g  /  " + p.cells + "S"
          : p.k === "pack"
            ? p.chemistry + "   /   " + p.g + " g"
            : p.k === "motor"
              ? p.statorWidth + " × " + p.statorHeight + " mm   /   Stator"
              : labels[p.k];
      text(meta, x + 15, y + 281, 15, pale, false);
    }
  }
  text(
    "Virtual components    /    Illustrative designs    /    " +
      (file === "motor"
        ? "Shared scale across all motors"
        : "Views scaled to fit"),
    46,
    h - 26,
    15,
    pale,
    false,
    "left",
    900,
  );
  writeFileSync(
    join(dest, "TrueQuad-" + file + ".png"),
    canvas.toBuffer("image/png"),
  );
}
await sheet("Frame collection", "frames", 3, [
  ["1.6″   MICRO", "frame-3-1", "frame-3"],
  ["3″   TOOTHPICK", "frame-4", "frame-4-1", "frame-4-2"],
  ["3.5″   CINEWHOOP", "frame-1", "frame-1-1", "frame-1-2"],
  ["5″   FREESTYLE  +  RACING", "frame-0", "frame-0-1", "frame-5"],
  ["7″   LONG RANGE", "frame-2", "frame-2-1", "frame-2-2"],
  ["10″   CRUISER", "frame-6", "frame-6-1", "frame-6-2"],
]);
await sheet("Inside the build", "components", 4, [
  ["FLIGHT ELECTRONICS", "fc-0-1", "esc-0-0", "stack-1", "stack-2"],
  ["MOTORS  +  PROPELLERS", "motor-4-1", "motor-6-2", "prop-1-1", "prop-5-0"],
  ["VIDEO", "camera-0", "camera-4", "vtx-1", "vtx-3"],
  ["CONTROL  +  NAVIGATION", "rx-1", "gps-2", "buzzer-2", "led-0"],
  ["RADIOS", "radio-0-0", "radio-0-1", "radio-0-2", "rx-0"],
  ["BATTERIES", "pack-3-micro-1", "pack-3-2", "pack-1-0", "pack-6-3"],
]);
await sheet(
  "Battery collection",
  "batteries",
  4,
  ["3-micro", "3", "4", "1", "0", "5", "2", "6"].map((key, i) => [
    [
      "1S   MICRO",
      "2S   MICRO",
      "3S   TOOTHPICK",
      "4S   CINEWHOOP",
      "6S   FREESTYLE",
      "6S   RACING",
      "6S   LONG RANGE",
      "6S   CRUISER",
    ][i],
    ...[0, 1, 2, 3].map((n) => "pack-" + key + "-" + n),
  ]),
);
await sheet("Cameras & navigation", "optics", 3, [
  ["ANALOG", "camera-0", "camera-1", "camera-2"],
  ["DIGITAL  /  O4", "camera-3", "camera-4"],
  ["DIGITAL  /  AVATAR", "camera-5", "camera-6"],
  ["DIGITAL  /  HDZERO", "camera-7", "camera-8"],
  ["M10  /  GPS", "gps-1", "gps-2"],
  ["M8  /  GPS", "gps-3", "gps-4"],
]);
const families = [
  ["3-micro", "1S MICRO"],
  ["3", "2S WHOOP"],
  ["4", "TOOTHPICK"],
  ["1", "CINEWHOOP"],
  ["0", "FREESTYLE"],
  ["5", "RACING"],
  ["2", "LONG RANGE"],
  ["6", "CRUISER"],
];
for (const [key, title, cols] of [
  ["motor", "Motor collection", 3],
  ["prop", "Propellers", 4],
  ["fc", "Flight controllers", 3],
  ["esc", "Speed controllers", 3],
]) {
  const row = families
    .slice(key === "motor" ? 0 : 1)
    .map(([id, label]) => [
      label,
      ...Array.from({ length: cols }, (_, i) => key + "-" + id + "-" + i),
    ]);
  if (key === "esc")
    row.push(["ASSEMBLED STACKS", "stack-0", "stack-1", "stack-2"]);
  await sheet(title, key, cols, row);
}
const series = (label, prefix, n = 4, offset = 0) => [
  label,
  ...Array.from({ length: n }, (_, i) => prefix + "-" + (i + offset)),
];
await sheet("Radios & receivers", "radios", 4, [
  series("RECEIVERS", "rx"),
  ...catalog.rx.map((r, i) => series(r.link.toUpperCase(), "radio-" + i, 3)),
  series("VIDEO TRANSMITTERS", "vtx"),
  series("VIDEO TRANSMITTERS", "vtx", 4, 4),
]);
await sheet("Finishing touches", "details", 4, [
  series("FRAME GEOMETRY", "shape"),
  series("LIGHTS", "led"),
  series("LIGHTS", "led", 4, 4),
  series("FINISH", "paint"),
  series("FINISH", "paint", 4, 4),
  ["BUZZERS", "buzzer-1", "buzzer-2"],
  ["VIDEO POWER", "power-25", "power-100", "power-400", "power-800"],
  ["VIDEO POWER", "power-1000", "power-1600", "power-auto"],
]);
