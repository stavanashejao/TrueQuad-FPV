// Distant silhouettes on the menu sky. The game loop owns the clock, so
// there is no independent timer or canvas work during a flight.
export function skyFlock(canvas, rand = Math.random) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let ctx,
    birds = [],
    next = 0,
    last,
    elapsed = 0,
    direction,
    height,
    speed;
  return (now, visible) => {
    if (!visible || reduce?.matches) {
      if (reduce?.matches && birds.length) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        birds = [];
      }
      last = undefined;
      return;
    }
    if (last == null) {
      last = now;
      return;
    }
    if (now - last < 32) return;
    elapsed += Math.min(80, now - last);
    last = now;
    if (elapsed < next) return;
    if (!birds.length) {
      const w = canvas.clientWidth;
      if (!w) return;
      const scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      ctx = canvas.getContext("2d");
      if (!ctx) {
        next = Infinity;
        return;
      }
      ctx.scale(scale, scale);
      direction = rand() < 0.5 ? -1 : 1;
      height = 0.42 + 0.34 * rand();
      speed = 9000 + rand() * 7000;
      birds = Array.from({ length: 2 + Math.floor(rand() * 8) }, (_, i) => ({
        lag: i * 0.017 + rand() * 0.01,
        dy: (i % 2 ? 1 : -1) * i * 2.3 + rand() * 6,
        span: Math.min(12, Math.max(5, w * 0.009)) * (0.65 + rand() * 0.6),
        phase: rand() * 6.28,
      }));
    }
    const t = elapsed - next,
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    if (t / speed > 1.24) {
      birds = [];
      next = elapsed + 2400 + rand() * 12000;
      return;
    }
    ctx.fillStyle = "rgba(20,36,51,0.8)";
    for (const b of birds) {
      const f = t / speed - b.lag - 0.02;
      const x = w * (direction > 0 ? f : 1 - f),
        y =
          h * height +
          b.dy +
          Math.sin(f * 6.28) * h * 0.12 +
          2 * Math.sin(t * 0.002 + b.phase);
      const reach = b.span / 2,
        tip =
          reach *
          (0.27 +
            0.48 *
              Math.sin(b.phase + t * 0.015) *
              Math.max(0, Math.sin(t * 0.0018 + b.phase)));
      ctx.beginPath();
      ctx.moveTo(x - reach, y - tip);
      ctx.quadraticCurveTo(x - reach * 0.48, y - tip - 1, x, y);
      ctx.quadraticCurveTo(x + reach * 0.48, y - tip - 1, x + reach, y - tip);
      ctx.quadraticCurveTo(x + reach * 0.35, y - tip + 0.5, x, y + 1.6);
      ctx.quadraticCurveTo(x - reach * 0.35, y - tip + 0.5, x - reach, y - tip);
      ctx.fill();
    }
  };
}
