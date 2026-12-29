import { Vector3 } from "three";
import { areas } from "./survey.js";
import { HALF } from "./world";
import { clamp } from "./physics";
const colors = [
  ["#85643d", "#536932", "#516452", "#5b6266", "#cbced0", "#fdfafa"],
  ["#9b6445", "#d58b57", "#b96d44", "#e69e67", "#c47b54", "#ffe6bd"],
  ["#bda783", "#7a9448", "#5d773c", "#3f634c", "#617164", "#929788"],
];
function mixrgb(a, b, x) {
  let av = parseInt(a.slice(1), 16),
    bv = parseInt(b.slice(1), 16);
  return [16, 8, 0].map(
    (k) => ((av >> k) & 255) * (1 - x) + ((bv >> k) & 255) * x,
  );
}
export function atlas(el, run, onPick) {
  const { path, land, id, sim, found, mode } = run;
  const w = 490,
    map = document.createElement("canvas"),
    ctx = map.getContext("2d");
  map.width = map.height = w;
  map.className = "atlas";
  let pixels = ctx.createImageData(w, w);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      let x = ((2 * i) / w - 1) * HALF,
        z = ((2 * j) / w - 1) * HALF,
        y = land.ground(x, z);
      let relief = clamp(
        0.95 + (land.ground(x + 4, z + 4) - y) * 0.065,
        0.57,
        1.37,
      );
      let a = clamp(y / (id === 2 ? 23 : 80), 0, 4.99),
        n = Math.floor(a);
      let col =
        y <= 0
          ? mixrgb("#143c52", "#429fa3", clamp(1 + y / 29))
          : mixrgb(colors[id][n], colors[id][n + 1], a - n).map(
              (c) => c * relief,
            );
      pixels.data.set([...col, 255], (j * w + i) * 4);
    }
  ctx.putImageData(pixels, 0, 0);
  if (run.photo) {
    const size = run.photo.width,
      span = (size * 2 * HALF) / areas[id].width;
    ctx.globalAlpha = 0.83;
    ctx.drawImage(
      run.photo,
      (size - span) / 2,
      (size - span) / 2,
      span,
      span,
      0,
      0,
      w,
      w,
    );
    ctx.globalAlpha = 1;
  }
  let center = (p) => [w * 0.5 * (1 + p.x / HALF), w * 0.5 * (1 + p.z / HALF)];
  function dot(p, t, color) {
    const [x, y] = center(p);
    ctx.fillStyle = color;
    ctx.strokeStyle = "#122330";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#091018";
    ctx.font = "bold 15px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(t, x, y + 5);
  }
  ctx.lineWidth = 2;
  ctx.strokeStyle = "white";
  ctx.fillStyle = "white";
  ctx.font = "bold 16px sans-serif";
  ctx.fillText("N ↑", 17, 27);
  ctx.fillRect(20, 458, 111, 3);
  ctx.fillText("500 m", 20, 450);
  if (mode === 1) {
    ctx.beginPath();
    path.markers.forEach((p) => ctx.lineTo(...center(p)));
    ctx.strokeStyle = "#ffc180";
    ctx.stroke();
  }
  if (mode === 5) dot(path.pad, "H", "#ff8a41");
  path.sites.forEach((s, i) =>
    dot(s.p, i + 1, found.has(s.name) ? "#76f9be" : "#fff3dc"),
  );
  if (mode === 0)
    path.gaps.forEach((gap, i) =>
      dot(
        gap.p,
        String.fromCharCode(65 + i),
        run.achieved.has(gap.name) ? "#76f9be" : "#87e5ff",
      ),
    );
  if (run.home) {
    ctx.save();
    ctx.strokeStyle = "#54ffda";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(...center(sim.p));
    ctx.lineTo(...center(run.home));
    ctx.stroke();
    ctx.restore();
    dot(run.home, "⌂", "#54ffda");
  }
  if (run.waypoint) dot(run.waypoint, "+", "#fc963b");
  let [x, y] = center(sim.p);
  ctx.translate(x, y);
  ctx.rotate(-sim.heading.y);
  ctx.strokeStyle = "#120d09";
  ctx.fillStyle = "#ff641f";
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(-10, 10);
  ctx.lineTo(0, 5);
  ctx.lineTo(10, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  el.appendChild(map);
  if (mode === 0)
    map.onclick = (e) => {
      let rect = map.getBoundingClientRect();
      let px = ((e.clientX - rect.left) / rect.width) * w,
        py = ((e.clientY - rect.top) / rect.height) * w;
      const nearest = run.sights
        .map((s, i) => {
          let [cx, cy] = center(s.p);
          return { i, d: Math.hypot(cx - px, cy - py) };
        })
        .sort((a, b) => a.d - b.d)[0];
      if (nearest.d < 18) onPick(nearest.i);
      else {
        const x = ((px / w) * 2 - 1) * HALF,
          z = ((py / w) * 2 - 1) * HALF;
        onPick(new Vector3(x, Math.max(0, land.ground(x, z)) + 32, z));
      }
    };
}
