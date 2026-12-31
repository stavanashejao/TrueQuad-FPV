// A last-resort moving map, drawn with Canvas2D independently of WebGL.
// It uses the same collision geometry and interpolated position as the FPV camera.
export function blankFrame(gl) {
  if (gl.isContextLost() || !gl.drawingBufferWidth || !gl.drawingBufferHeight)
    return true;
  const pixel = new Uint8Array(4);
  for (const [x, y] of [
    [0.5, 0.75],
    [0.5, 0.25],
    [0.25, 0.5],
    [0.75, 0.5],
  ]) {
    gl.readPixels(
      Math.floor(x * gl.drawingBufferWidth),
      Math.floor(y * gl.drawingBufferHeight),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixel,
    );
    if (pixel[0] + pixel[1] + pixel[2] > 6) return false;
  }
  return true;
}

export function backupView(canvas, land, world, boxes, indoor) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const span = indoor ? 80 : 400;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 480;
  const map = tile.getContext("2d");
  const scale = tile.width / span;
  let cx = Infinity,
    cz = Infinity;
  function rebuild(x, z) {
    cx = x;
    cz = z;
    const img = map.createImageData(tile.width, tile.height);
    for (let j = 0, k = 0; j < tile.height; j++)
      for (let i = 0; i < tile.width; i++) {
        const a = cx + i / scale - span / 2,
          b = cz + j / scale - span / 2;
        const h = land.ground(a, b);
        const shade = Math.max(
          -36,
          Math.min(48, 10 * (land.ground(a + 2, b + 2) - h) + h * 0.22),
        );
        img.data[k++] = h <= 0 ? 16 : 61 + shade;
        img.data[k++] = h <= 0 ? 90 : 110 + shade;
        img.data[k++] = h <= 0 ? 127 : 87 + shade;
        img.data[k++] = 255;
      }
    map.putImageData(img, 0, 0);
    map.save();
    map.translate(tile.width / 2, tile.height / 2);
    map.scale(scale, scale);
    map.translate(-cx, -cz);
    map.fillStyle = "#204536";
    for (const [x, , z, h] of world.items) {
      if (Math.abs(x - cx) > span / 2 || Math.abs(z - cz) > span / 2) continue;
      map.beginPath();
      map.arc(x, z, h * 0.18, 0, 2 * Math.PI);
      map.fill();
    }
    map.fillStyle = "#cfaa82";
    for (const [x, , z, w, , d] of boxes)
      if (!indoor || w * d < 450) map.fillRect(x - w, z - d, 2 * w, 2 * d);
    map.strokeStyle = "#ffffff29";
    const grid = indoor ? 5 : 20;
    for (let a = 0; a < 2; a++) {
      const origin = a ? cz : cx;
      for (
        let n = Math.floor((origin - span / 2) / grid) * grid;
        n < origin + span / 2;
        n += grid
      ) {
        map.beginPath();
        map.moveTo(a ? cx - span / 2 : n, a ? n : cz - span / 2);
        map.lineTo(a ? cx + span / 2 : n, a ? n : cz + span / 2);
        map.stroke();
      }
    }
    map.restore();
  }
  return (p, heading, home, target) => {
    if (Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz)) > span * 0.14)
      rebuild(p.x, p.z);
    const w = canvas.width,
      h = canvas.height,
      m = Math.max(w, h) / (span * 0.65);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.drawImage(
      tile,
      (cx - p.x - span / 2) * m,
      (cz - p.z - span / 2) * m,
      span * m,
      span * m,
    );
    for (const [pos, color] of [
      [home, "#7affdd"],
      [target, "#ff9942"],
    ]) {
      if (!pos) continue;
      const x = (pos.x - p.x) * m,
        y = (pos.z - p.z) * m;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.rotate(-heading);
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(13, 15);
    ctx.lineTo(0, 9);
    ctx.lineTo(-13, 15);
    ctx.closePath();
    ctx.fillStyle = "#ff6e19";
    ctx.strokeStyle = "white";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    ctx.font = "bold 13px sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#061421ee";
    ctx.fillRect(w / 2 - 100, h * 0.27 - 15, 200, 23);
    ctx.fillStyle = "#fff";
    ctx.fillText("Backup view   ·   North ↑", w / 2, h * 0.27 + 1);
  };
}
