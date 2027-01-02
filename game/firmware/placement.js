// Screen-space rectangles, in CSS pixels. Never modify stored instrument positions.
const gap = 4;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export function place(area, used, x, y, w, h, fixed = false) {
  if (w > area.right - area.left || h > area.bottom - area.top) return null;
  const left = clamp(x, area.left, area.right - w),
    top = clamp(y, area.top, area.bottom - h);
  if (fixed && (left !== x || top !== y)) return null;
  let best = null,
    cost = Infinity;
  // A closest free rectangle touches an obstacle edge or the requested coordinate.
  function scan(t) {
    const dy = (t - top) ** 2;
    if (dy >= cost || t < area.top || t + h > area.bottom) return;
    let lo = area.left;
    function offer(hi) {
      if (hi < lo) return;
      const l = clamp(left, lo, hi);
      const d = dy + (l - left) ** 2;
      if (d < cost) {
        cost = d;
        best = { left: l, top: t, right: l + w, bottom: t + h };
      }
    }
    for (const r of used) {
      if (t >= r.bottom + gap || t + h <= r.top - gap) continue;
      offer(r.left - gap - w);
      lo = Math.max(lo, r.right + gap);
      if (lo + w > area.right || !cost) return;
    }
    offer(area.right - w);
  }
  scan(top);
  if (fixed && cost !== 0) return null;
  if (cost)
    for (const r of used) {
      scan(r.bottom + gap);
      scan(r.top - gap - h);
      if (!cost) break;
    }
  return best;
}
export function reserve(used, rect) {
  if (!rect) return;
  const i = used.findIndex((r) => r.left > rect.left);
  if (i < 0) used.push(rect);
  else used.splice(i, 0, rect);
}
const state = new WeakMap();
const isAim = (k) =>
  k === "aim" || k === "crosshairs" || k.endsWith("_CRSSHAIR");
const horizon = (k) => /^ah$|horizon|^ladder/i.test(k);
const priority = (r) =>
  isAim(r.key)
    ? 0
    : r.alarm
      ? 1
      : r.key.startsWith("ladder")
        ? 4
        : horizon(r.key)
          ? 2
          : 3;
export function arrange(root, rows) {
  const play = root.parentElement;
  const width = root.clientWidth,
    height = root.clientHeight;
  if (!width || !height || !play) return;
  const bar = play.querySelector(".bar").getBoundingClientRect();
  const area = {
    left: bar.width?bar.left:8,
    top: bar.bottom + 6,
    right: bar.width?bar.right:width-8,
    bottom: height - 8,
  };
  const used = [];
  for (const n of play.querySelectorAll(
    // Free space on a clear view includes the faint, see-through stick pads.
    play.classList.contains("tray") || !bar.width
      ? "#motorSwitch,#hudMenu,.readings,.target,#snap,#flightModes,#returnHome,#stats,#centerSteer,#plotPanel,#crosshair"
      : "#flightModes,#returnHome,#stats,#centerSteer,#plotPanel,#crosshair",
  )) {
    const box = n.getBoundingClientRect();
    if (box.width && box.height)
      reserve(
        used,
        n.matches(".stick")
          ? {
              left: box.left - 4,
              right: box.right + 4,
              top: box.top,
              bottom: box.bottom + 24,
            }
          : box,
      );
  }
  const stats = play.querySelector("#stats").getBoundingClientRect();
  const items = rows.map((r, i) => {
    const node = root.children[i],
      w = node.offsetWidth,
      h = node.offsetHeight;
    const a = (r.angle * Math.PI) / 180,
      c = Math.abs(Math.cos(a)),
      s = Math.abs(Math.sin(a));
    const bw = Math.ceil(w * c + h * s),
      bh = Math.ceil(w * s + h * c);
    const anchor = r.w || r.x < 0.28 ? 0 : r.x > 0.72 ? 1 : 0.5;
    return {
      node,
      w,
      h,
      bw,
      bh,
      x: r.x * width - anchor * bw,
      y: r.y * height - bh / 2,
      angle: r.angle,
      priority: priority(r),
      fixed: horizon(r.key),
      frame: r.w,
    };
  });
  for (const [id, x, y, p] of [
    ["videoWarning", 0.5, area.top, -1],
    ["toast", 0.5, area.top, 1],
    ["flightRadio", 0.5, stats.top || area.bottom, 2],
    ["hint", 0.5, stats.top || area.bottom, 2],
    ["frameRate", 1, area.top, 2],
  ]) {
    const node = play.querySelector("#" + id);
    const w = node.offsetWidth,
      h = node.offsetHeight;
    if (w && h)
      items.push({
        node,
        w,
        h,
        bw: w,
        bh: h,
        x: x * (width - w),
        y: y === area.top ? y : y - h - 6,
        angle: 0,
        priority: p,
      });
  }
  for (const {
    node,
    w,
    h,
    bw,
    bh,
    x,
    y,
    angle,
    fixed,
    frame,
  } of items.sort((a, b) => a.priority - b.priority)) {
    const box = frame
      ? { left: x, top: y }
      : place(area, used, x, y, bw, bh, fixed);
    if (!box && node.id === "videoWarning") {
      node.style.visibility = "";
      node.style.transform = "translate3d(" + (width-w)/2 + "px," + (height-h)/2 + "px,0)";
      continue;
    }
    node.style.visibility = box ? "" : "hidden";
    if (!box) continue;
    if (!frame) reserve(used, box);
    const transform = `translate3d(${box.left + (bw - w) / 2}px,${box.top + (bh - h) / 2}px,0) rotate(${angle}deg)`;
    if (node.style.transform !== transform) node.style.transform = transform;
  }
  state.set(root, { area, used });
}
// Projected distance changes every frame. Reuse measured bounds between HUD ticks.
export function positionCue(root, node, x, y) {
  const layout = state.get(root);
  const box =
    layout &&
    place(layout.area, layout.used, x + innerWidth / 2 - 40, y - 46, 80, 46);
  node.style.visibility = layout && !box ? "hidden" : "";
  node.style.transform = `translate3d(${box ? box.left + 40 - innerWidth / 2 : x}px,${box ? box.top : y}px,0) translateX(-50%)`;
}
