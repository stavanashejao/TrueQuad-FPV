import { Vector3 } from "three";
import { areas } from "./survey.js";
import { parks, project, unproject } from "./parks/catalog.js";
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
  const HALF = parks[id].half;
  const w = 490,
    map = document.createElement("canvas"),
    ctx = map.getContext("2d");
  map.width = map.height = w;
  map.className = "atlas";
  let pixels = ctx.createImageData(w, w);
  for (let j = 0; j < w; j++)
    for (let i = 0; i < w; i++) {
      let x = unproject(id, i, w),
        z = unproject(id, j, w),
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
          : mixrgb(colors[parks[id].biome??id][n], colors[parks[id].biome??id][n + 1], a - n).map(
              (c) => c * relief,
            );
      pixels.data.set([...col, 255], (j * w + i) * 4);
    }
  ctx.putImageData(pixels, 0, 0);
  if (run.photo && areas[id]) {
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
  const base = document.createElement("canvas");
  base.width = base.height = w;
  base.getContext("2d").drawImage(map, 0, 0);
  let zoom = 1,
    ox = 0,
    oy = 0,
    gaps = false,
    points = true;
  const center = (p) => [
    project(id, p.x, w) * zoom + ox,
    project(id, p.z, w) * zoom + oy,
  ];
  const clampView = () => {
    ox = clamp(ox, w - w * zoom, 0);
    oy = clamp(oy, w - w * zoom, 0);
  };
  function magnify(factor, x = w / 2, y = w / 2) {
    const last = zoom;
    zoom = clamp(zoom * factor, 1, 8);
    ox = x - ((x - ox) * zoom) / last;
    oy = y - ((y - oy) * zoom) / last;
    paint();
  }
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
  function paint() {
    clampView();
    ctx.save();
    ctx.drawImage(base, ox, oy, w * zoom, w * zoom);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "white";
    ctx.fillStyle = "white";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("N ↑", 17, 27);
    const length = id>=3 ? ([500,250,100,50,25,10,5,2,1].find(n=>n*zoom<=HALF*.54)??1) : zoom > 4 ? 100 : zoom > 2 ? 250 : 500;
    ctx.fillRect(20, 458, (length * w * zoom) / (2 * HALF), 3);
    ctx.fillText(length + " m", 20, 450);
    if (mode === 1 || run.route) {
      ctx.beginPath();
      (run.route || path.markers).forEach((p) => ctx.lineTo(...center(p)));
      ctx.strokeStyle = "#ffc180";
      ctx.stroke();
    }
    if (mode === 5) dot(path.pad, "H", "#ff8a41");
    if (points && (id<3 || mode!==0))
      path.sites.forEach((s, i) =>
        dot(s.p, i + 1, found.has(s.name) ? "#76f9be" : "#fff3dc"),
      );
    if (points && mode === 0)
      path.destinations.forEach((d, i) =>
        dot(d.p, i + (id>=3?1:5), run.visited.has(d.id) ? "#76f9be" : "#f4cd85"),
      );
    if (mode === 0)
      path.gaps.forEach(
        (gap, i) =>
          (gaps || i < 3) &&
          dot(
            gap.p,
            i < 3 ? String.fromCharCode(65 + i) : "G" + (i + 1),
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
    if (run.route) run.route.forEach((p,i)=>dot(p,String(i+1),"#8cf1cc"));
    for(const event of run.events||[])dot(event.anchor,"★",event.active?"#ffd082":"#98a1b5");
    if(run.saved)run.saved.forEach((point,i)=>dot({x:point[0],z:point[2]},"B"+(i+1),"#c6b6fc"));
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
    ctx.restore();
  }
  el.appendChild(map);
  const toolbar = document.createElement("div");
  toolbar.className = "mapTools";
  el.appendChild(toolbar);
  const actions = [
    ["−", () => magnify(0.5)],
    ["+", () => magnify(2)],
    [
      "Centre",
      () => {
        ox = w / 2 - zoom * project(id, sim.p.x, w);
        oy = w / 2 - zoom * project(id, sim.p.z, w);
        paint();
      },
    ],
  ];
  if (mode === 0)
    actions.push(
      [
        "Gaps",
        () => {
          gaps = !gaps;
          paint();
        },
        false,
      ],
      [
        "Sights",
        () => {
          points = !points;
          paint();
        },
        true,
      ],
    );
  for (const [label, action, state] of actions) {
    const b = document.createElement("button");
    b.textContent = label;
    if (state !== undefined) b.setAttribute("aria-pressed", String(state));
    b.onclick = () => {
      action();
      if (state !== undefined)
        b.setAttribute(
          "aria-pressed",
          String(label === "Gaps" ? gaps : points),
        );
    };
    toolbar.appendChild(b);
  }
  const active = new Map();
  const point = (e) => {
    const r = map.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * w) / r.width,
      ((e.clientY - r.top) * w) / r.height,
    ];
  };
  const spacing = () => {
    const [a, b] = active.values();
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
  };
  let moved = false,
    origin;
  map.style.touchAction = "none";
  map.onpointerdown = (e) => {
    map.setPointerCapture(e.pointerId);
    origin = point(e);
    active.set(e.pointerId, origin);
    moved = active.size > 1;
  };
  map.onpointermove = (e) => {
    const old = active.get(e.pointerId);
    if (!old) return;
    const [x, y] = point(e),
      prior = active.size === 2 ? spacing() : 0;
    if (Math.hypot(x - origin[0], y - origin[1]) > 6) moved = true;
    active.set(e.pointerId, [x, y]);
    if (prior > 0) {
      const [a, b] = active.values();
      magnify(spacing() / prior, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    } else if (moved) {
      ox += x - old[0];
      oy += y - old[1];
      paint();
    }
  };
  map.onpointercancel = map.onlostpointercapture = (e) =>
    active.delete(e.pointerId);
  map.onpointerup = (e) => {
    if (!active.delete(e.pointerId) || moved || run.route || mode !== 0) return;
    const [px, py] = point(e);
    let best = 18,
      match = -1;
    run.sights.forEach((s, i) => {
      if (s.w ? !gaps && i >= 7 : !points) return;
      const [x, y] = center(s.p),
        d = Math.hypot(x - px, y - py);
      if (d < best) {
        match = i;
        best = d;
      }
    });
    if (match >= 0) return onPick(match);
    const x = clamp(unproject(id, (px - ox) / zoom, w), -HALF, HALF);
    const z = clamp(unproject(id, (py - oy) / zoom, w), -HALF, HALF);
    onPick(new Vector3(x, Math.max(0, land.ground(x, z)) + 32, z));
  };
  map.onwheel = (e) => {
    e.preventDefault();
    magnify(e.deltaY < 0 ? 1.3 : 1 / 1.3, ...point(e));
  };
  paint();
}
