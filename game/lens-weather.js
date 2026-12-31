// Compact lens layer. Optical and light response are game approximations.
export function optics(canvas) {
  let next = -1,
    previous = -1,
    exposure = 1,
    white = 0,
    water = 0;
  canvas.hidden = true;
  return (s, time, chase, night, covered) => {
    if (chase) {
      canvas.hidden = true;
      next = -1;
      return;
    }
    if (time < next) return;
    next = time + 50;
    const h =
      previous < 0
        ? 0.05
        : Math.max(0, Math.min(0.12, (time - previous) * 0.001));
    previous = time;
    const sky = s.director,
      light = sky?.sun ?? (night ? -0.3 : 0.8);
    const low = Math.max(0, Math.min(1, 0.2 - light));
    const rain = s.weather.indoor ? 0 : (sky?.rain ?? 0);
    const camera = +(s.hw?.p.camera.id.at(-1) ?? 0);
    const damage = s.ledger?.camera[0] ?? 0;
    const gain = [1, 0.43, 1.22, 0.65, 0.45, 0.8, 0.69, 0.9, 0.77][camera] ?? 1;
    water +=
      (rain - water) *
      -Math.expm1(-h * (rain > water ? 2 : 0.23 + s.air.length() * 0.027));
    const scene = covered ? 0.32 : 1 - 0.5 * low - 0.24 * rain;
    exposure +=
      (1 / scene - exposure) * -Math.expm1(-h * (camera === 2 ? 7 : 3.8));
    white += (0.12 * low - 0.05 * rain - white) * -Math.expm1(-h * 1.9);
    const change = exposure * scene - 1;
    if (
      water < 0.02 &&
      low < 0.02 &&
      damage < 0.01 &&
      Math.abs(change) < 0.03 &&
      Math.abs(white) < 0.01
    ) {
      canvas.hidden = true;
      return;
    }
    const c = canvas.getContext("2d");
    if (!c) return;
    canvas.hidden = false;
    const w = canvas.width,
      b = canvas.height;
    c.clearRect(0, 0, w, b);
    function wash(color, a) {
      c.fillStyle = color;
      c.globalAlpha = Math.max(0, Math.min(0.65, a));
      c.fillRect(0, 0, w, b);
    }
    wash(change > 0 ? "white" : "black", Math.abs(change) * 0.55);
    wash(white > 0 ? "#acdfff" : "#ffc985", Math.abs(white));
    if (low > 0.01) {
      c.globalAlpha = 0.19 * gain * low;
      let seed = (time | 0) + 1;
      for (let i = 0; i < 600; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        c.fillStyle = i & 1 ? "white" : "black";
        c.fillRect(seed % w, (seed >>> 16) % b, 1, 1);
      }
    }
    c.globalAlpha = 0.32;
    c.lineWidth = 1;
    for (let i = 0; i < water * 28 - 0.5; i++) {
      const x = (i * 137 + 61) % w,
        y = (i * 53 + time * 0.001 * (2 + (i % 4))) % b;
      c.strokeStyle = "#dff6ff";
      c.beginPath();
      c.arc(x, y, 2 + (i % 5), 0.2, 3.3);
      c.stroke();
      c.strokeStyle = "#22303a";
      c.beginPath();
      c.arc(x, y, 2 + (i % 5), 3.3, 6.4);
      c.stroke();
    }
    if (damage > 0.01) {
      c.globalAlpha = 0.58;
      c.fillStyle = "#493326";
      c.strokeStyle = "#dde0dc";
      for (let i = 0; i < damage * 21; i++) {
        const x = (i * 157) % w,
          y = (i * 79) % b;
        c.beginPath();
        c.arc(x, y, 2 + (i % 7), 0, 6.29);
        c.fill();
        if (damage > 0.32) {
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x + 16, y - 5);
          c.lineTo(x + 38, y + 7);
          c.stroke();
        }
      }
    }
    c.globalAlpha = 1;
  };
}
