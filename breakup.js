// Receiver-side picture only. No readPixels or full-resolution frame history.
export function artifacts(type, q) {
  const hd = type === "HDZero",
    dji = type === "DJI";
  const amount = Math.max(0, 1 - q / (hd ? 84 : dji ? 58 : 68));
  return {
    amount,
    hd,
    interval: hd ? 0 : Math.max(0, amount - 0.22) ** 2 * (dji ? 520 : 360),
    width: Math.round((dji ? 512 : 448) / (1 + amount * (dji ? 3 : 2))),
  };
}
export function decoder(canvas) {
  let due = -1, previousType, previousQuality=0;
  return (source, type, q, time) => {
    // A new receiver or recovered link must never replay an old frozen frame.
    if(type!==previousType||q-previousQuality>20)due=-1;
    previousType=type;previousQuality=q;
    if (type === "Analog" || q <= 0) {
      canvas.hidden = true;
      due = -1;
      return;
    }
    const { amount, hd, interval, width } = artifacts(type, q);
    if (!amount) {
      canvas.hidden = true;
      due = -1;
      return;
    }
    if (time < due && !canvas.hidden) return;
    due = time + Math.max(hd ? 33 : 16, interval);
    const w = hd ? 384 : 16*Math.round(width/16),
      h = Math.max(
        1,
        Math.round((w * source.height) / Math.max(1, source.width)),
      );
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    let seed = Math.floor(time / 33) + 1;
    const random = () =>
      (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (hd) {
      // Fixed-latency breakup: missing small patches, never hold the whole frame.
      const palette = ["#ffe8ee", "#1d1727", "#f32f96", "#70dfbb", "#a996ef"];
      for (let i = 0; i < Math.min(1100, (amount * amount * w * h) / 34); i++) {
        ctx.fillStyle = palette[Math.floor(random() * palette.length)];
        ctx.fillRect(
          Math.floor((random() * w) / 6) * 6,
          Math.floor((random() * h) / 3) * 3,
          6,
          3,
        );
      }
    } else {
      // Compressed feeds progressively lose detail and stall. Copy only weak frames.
      ctx.drawImage(source, 0, 0, w, h);
      const size = type === "DJI" ? 8 : 12;
      for (let i = 0; i < amount ** 2 * 95; i++) {
        const x = Math.floor((random() * w) / size) * size,
          y = Math.floor((random() * h) / size) * size;
        ctx.drawImage(canvas, x, y, size, size, x + size, y, size, size);
      }
    }
    canvas.hidden = false;
  };
}
