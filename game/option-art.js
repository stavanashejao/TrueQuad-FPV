// Small drawings for the option buttons, so a choice reads at a glance.
// Own line art. The colors follow the button through currentColor.
const svg = (inside, box = "0 0 64 36") =>
  `<svg class="art" viewBox="${box}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${inside}</svg>`;
// Side view of a quad at the origin, nose to the right.
const body = '<path d="M-13 0H13M-13 0v-4M13 0v-4M-19-5h12M7-5h12"/><path d="M-5 0h10l-2 5h-6z" fill="currentColor"/>';
const quad = (x, y, turn = 0, size = 1) =>
  `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${body}</g>`;
const faint = (d, more = "") => `<path d="${d}" opacity=".5" ${more}/>`;
const dash = 'stroke-dasharray="3 4"';
const ground = faint("M6 33h52");
const text = (x, y, s, size = 11) =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none">${s}</text>`;
const tip = (x, y, turn) => `<path transform="translate(${x} ${y}) rotate(${turn})" d="M-4-4L0 0l-4 4"/>`;
const sun = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const hill = "M4 32l14-15 9 9 12-16 21 22";
const screen = (w, h, inside = "") =>
  `<rect x="${32 - w / 2}" y="${18 - h / 2}" width="${w}" height="${h}" rx="2"/>${inside}`;
// Stick output against stick travel for the three response shapes.
const curve = (amount) => {
  let d = "";
  for (let i = -10; i <= 10; i++) {
    const x = i / 10, y = x * (1 - amount * (1 - x * x));
    d += `${i > -10 ? "L" : "M"}${(32 + x * 20).toFixed(1)} ${(18 - y * 14).toFixed(1)}`;
  }
  return svg(faint("M12 18h40M32 4v28") + `<path d="${d}"/>`);
};
const bars = (n) =>
  svg([0, 1, 2, 3].map((i) =>
    `<rect x="${12 + i * 11}" y="${25 - i * 6}" width="7" height="${7 + i * 6}" rx="1.5" ${i <= n ? 'fill="currentColor"' : 'opacity=".4"'}/>`).join(""));
const moon = (fill) =>
  svg(`<circle cx="32" cy="18" r="11" opacity=".5"/><path d="M32 7a11 11 0 000 22a${fill} 11 0 000-22z" fill="currentColor" stroke="none"/>`);
const pad = (x, dx, dy, spring) =>
  `<circle cx="${x}" cy="18" r="12" opacity=".5"/><circle cx="${x + dx}" cy="${18 + dy}" r="4" fill="currentColor"/>${spring ? faint(`M${x - 7} 18h14M${x} 11v14`) : ""}`;
const pads = (left, right) => svg(pad(17, 0, left ? 0 : 7, left) + pad(47, 0, right ? 0 : 7, right));
const signal = (off) =>
  svg(`<path d="M32 30V17"/><path d="M26 21a8 8 0 010-10M38 21a8 8 0 000-10"/><path d="M20 26a16 16 0 010-20M44 26a16 16 0 000-20" ${off ? "" : 'opacity=".35" stroke-dasharray="2 4"'}/>${off ? text(56, 22, "∞", 16) : ""}`);
const toggle = (on) =>
  svg(`<rect x="18" y="9" width="28" height="18" rx="9" ${on ? 'fill="currentColor" fill-opacity=".35"' : 'opacity=".6"'}/><circle cx="${on ? 37 : 27}" cy="18" r="5" fill="currentColor"/>`);
const pace = (n, label) => svg(faint("M14 28a20 20 0 1136 0") + `<path d="M32 26l${(13 * Math.cos(n)).toFixed(1)} ${(-13 * Math.sin(n)).toFixed(1)}"/>` + text(32, 36, label, 9));

const modes = [
  // Acro: a full roll. Level: a flat quad on a fixed line.
  svg(quad(32, 20, -38, 0.8) + '<path d="M14 24A19 19 0 1149 25"/>' + tip(49, 25, 110)),
  svg(quad(32, 15) + faint("M8 26h48", dash) + '<path d="M26 26l4 4 8-8"/>'),
  svg(quad(32, 20, -18, 0.8) + faint("M6 24h52", dash) + '<path d="M16 12a18 18 0 0118-9"/>' + tip(34, 3, 0)),
  svg(quad(32, 17, -20) + faint("M10 30h44M10 30l38-15")),
  svg(quad(36, 11, 0, 0.9) + ground + '<path d="M10 9v21"/>' + tip(10, 8, -90) + tip(10, 31, 90)),
  svg(quad(32, 9, 0, 0.9) + '<path d="M32 33c-6-6-8-8-8-11a8 8 0 0116 0c0 3-2 5-8 11z"/><circle cx="32" cy="22" r="2"/>'),
  svg(quad(20, 14, 0, 0.8) + '<path d="M36 14h20" stroke-dasharray="9 4 5 4 2 9"/>' + ground),
  svg(quad(24, 18, -22, 0.9) + '<path d="M50 8v20M56 8v20"/>'),
  svg('<ellipse cx="32" cy="22" rx="24" ry="10" opacity=".5"/><circle cx="32" cy="22" r="2" fill="currentColor"/>' + quad(32, 11, 0, 0.7)),
  svg(quad(32, 9, 0, 0.9) + '<path d="M32 17v11"/>' + tip(32, 29, 90) + ground),
];
const art = {
  controlMode: modes,
  response: [curve(0.8), curve(0.45), curve(0)],
  view: [
    svg(screen(50, 30, faint("M8 24l12-9 8 6 10-10 18 13") + '<path d="M28 18h8M32 14v8"/>')),
    svg(quad(40, 15, -8, 0.8) + '<path d="M4 24h9v8H4zM13 27l5-3v8l-5-3"/>' + faint("M21 25l8-5", dash)),
  ],
  quality: [0, 1, 2, 3].map(bars),
  footage: [
    svg(screen(44, 30, '<path d="M12 11h16M30 11h22M12 17h9M26 17h26M12 23h28M44 23h8" opacity=".7"/>')),
    svg(screen(44, 30) + `<g transform="translate(9 3) scale(.72)">${`<path d="${hill}"/>${sun(50, 8, 4)}`}</g>`),
  ],
  refresh: [pace(1.57, "AUTO"), pace(1.2, "60"), pace(0.25, "120"), pace(2.5, "30")],
  meter: [svg(screen(44, 28)), svg(screen(44, 28, text(32, 22, "60")))],
  hideSticks: [pads(true, true), svg(`<g opacity=".35">${pad(17, 0, 0) + pad(47, 0, 0)}</g><path d="M14 33L50 3"/>`)],
  radioHud: [svg(screen(50, 30)), svg(screen(50, 30, '<path d="M15 20v8M11 24h8M49 20v8M45 24h8"/>'))],
  setSticks: [
    pads(true, false), pads(false, true), pads(true, true), pads(false, true),
  ],
  lens: [
    svg('<path d="M12 5Q32 0 52 5Q58 18 52 31Q32 36 12 31Q6 18 12 5z"/>' + faint("M32 3v30M8 18h48M22 3q-7 15 0 30M42 3q7 15 0 30")),
    svg(screen(46, 28) + faint("M32 4v28M9 18h46M20 4v28M44 4v28")),
  ],
  picture: [svg(screen(60, 27)), svg(screen(48, 27, text(32, 22, "16:9"))), svg(screen(36, 27, text(32, 22, "4:3")))],
  steady: [
    svg(screen(50, 30, '<path d="M9 27L55 10"/>') + '<path d="M28 18h8"/>'),
    svg(screen(50, 30, '<path d="M8 19h48"/>') + '<path d="M28 12h8"/>'),
  ],
  videoFree: [signal(false), signal(true)],
  radioFree: [signal(false), signal(true)],
  climbLimit: [
    svg(quad(32, 20, 0, 0.9) + '<path d="M32 12V3"/>' + tip(32, 3, -90) + ground),
    svg(quad(32, 20, 0, 0.9) + `<path d="M8 6h48" ${dash}/>` + ground),
  ],
  color: [0.35, 0.7, 1].map((n) => svg(`<g fill="currentColor" stroke="none"><circle cx="26" cy="21" r="9" opacity="${n * 0.6}"/><circle cx="38" cy="21" r="9" opacity="${n * 0.6}"/><circle cx="32" cy="12" r="9" opacity="${n * 0.6}"/></g>`)),
  night: [moon(-8), moon(0.01), moon(8)].map((s, i) => i === 1 ? svg('<circle cx="32" cy="18" r="11" opacity=".5"/><path d="M32 7a11 11 0 000 22z" fill="currentColor" stroke="none"/>') : svg(i ? '<circle cx="32" cy="18" r="11" fill="currentColor"/>' : '<path d="M38 8a11 11 0 100 20a13 13 0 010-20z" fill="currentColor" stroke="none"/>')),
};
for (const key of ["effects", "bloom", "contact"]) art[key] = [toggle(false), toggle(true)];

export const optionArt = (key, i) => art[key]?.[i] ?? "";

// Camera seen from the side: tilt and field of view as one picture.
export function cameraArt(tilt, fov) {
  const at = [130, 62], reach = 290;
  const ray = (deg) => {
    const a = (deg * Math.PI) / 180;
    return `${(at[0] + reach * Math.cos(a)).toFixed(1)} ${(at[1] - reach * Math.sin(a)).toFixed(1)}`;
  };
  const half = Math.min(80, fov / 2);
  const steps = [];
  for (let i = -8; i <= 8; i++) steps.push(ray(tilt + (half * i) / 8));
  return `<svg class="cameraArt" viewBox="0 0 470 124" role="img" aria-label="Camera tilt ${tilt} degrees, field of view ${fov} degrees">
  <path d="M0 62h470" stroke="#ffffff30" stroke-dasharray="4 5"/>
  <path d="M${at[0]} ${at[1]}L${steps.join("L")}z" fill="#ff6a2c26" stroke="#ff6a2c99"/>
  <path d="M${at[0]} ${at[1]}L${ray(tilt)}" stroke="#ff8c4a" stroke-width="2"/>
  <g transform="translate(38 0)"><g stroke="#d9e6ef" fill="none" stroke-width="5" stroke-linecap="round"><path d="M20 72h84M26 72v-9M98 72v-9"/><path d="M8 61h36M80 61h36" stroke-width="3" stroke="#8fc7da"/></g>
  <path d="M46 72h34l-5 15H51z" fill="#d9e6ef"/>
  <g transform="rotate(${-tilt} 90 62)"><rect x="76" y="54" width="18" height="16" rx="3" fill="#1b2833" stroke="#ff8c4a" stroke-width="2"/><path d="M94 57h6v10h-6z" fill="#ff8c4a"/></g></g>
  <g fill="#fff" font-size="13" font-weight="700"><text x="460" y="16" text-anchor="end">${fov}°</text><text x="8" y="16" fill="#ffae80">${tilt}°</text></g></svg>`;
}

// A half-circle dial. Share is 0 to 1; the middle band is the sweet spot.
export function dial(label, value, unit, share, color = "#5fd0a2") {
  const a = Math.PI * (1 - Math.min(1, Math.max(0, share)));
  const x = 50 + 36 * Math.cos(a), y = 46 - 36 * Math.sin(a);
  return `<figure class="dial"><svg viewBox="0 0 100 54" role="img" aria-label="${label} ${value}${unit}" fill="none" stroke-width="8" stroke-linecap="round"><path d="M14 46a36 36 0 0172 0" stroke="#ffffff1c"/>${share > 0.01 ? `<path d="M14 46A36 36 0 01${x.toFixed(1)} ${y.toFixed(1)}" stroke="${color}"/>` : ""}<text x="50" y="45" text-anchor="middle" font-size="19" font-weight="750" fill="#fff">${value}</text></svg><figcaption>${label}<small>${unit}</small></figcaption></figure>`;
}

// Top view of a frame, to scale with the others: arm span and prop size.
export function frameArt(frame, scale = 1) {
  const inch = frame.diam, r = Math.min(23, 5.5 + inch * 1.9) * scale, gap = r * 1.08;
  const spots = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  return `<svg class="art frameArt" viewBox="-52 -52 104 104" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round">${spots
    .map(([x, y], i) => `<path d="M0 0L${(x * gap).toFixed(1)} ${(y * gap).toFixed(1)}" stroke-width="5" opacity=".75"/><circle cx="${(x * gap).toFixed(1)}" cy="${(y * gap).toFixed(1)}" r="${r.toFixed(1)}" stroke-width="${frame.duct ? 4 : 1.4}" ${frame.duct ? "" : 'stroke-dasharray="3 3"'}/><path transform="translate(${(x * gap).toFixed(1)} ${(y * gap).toFixed(1)}) rotate(${35 + i * 90})" d="M${(-r * 0.8).toFixed(1)} 0H${(r * 0.8).toFixed(1)}" stroke="#ff8c4a" stroke-width="3.4"/>`)
    .join("")}<rect x="${-5 * scale - 2}" y="${-9 * scale - 3}" width="${10 * scale + 4}" height="${18 * scale + 6}" rx="3" fill="#22313d" stroke-width="2.4"/><circle cy="${(-9 * scale).toFixed(1)}" r="2.2" fill="#ff8c4a" stroke="none"/></svg>`;
}
