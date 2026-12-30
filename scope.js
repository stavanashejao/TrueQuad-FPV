import { Quaternion, Vector3 as V } from "three";
import { channels, spectrum } from "./telemetry.js";
const thermalNames = {
  hotMotor: "Hottest motor",
  motorTemp: "Motor 1",
  motor2Temp: "Motor 2",
  motor3Temp: "Motor 3",
  motor4Temp: "Motor 4",
  batteryTemp: "Pack",
  escTemp: "ESC",
  vtxTemp: "VTX",
};
const palette = [
  ["#62d7ff", "#c895ff", "#48dbab", "#ffffcc"],
  ["#ff853d", "#fec64d", "#ef89aa", "#ebe8ff"],
];
const round = (v) => (Math.abs(v) > 1000 ? v.toFixed(0) : v.toFixed(2));
export function graph(canvas, runs, key, index, width = 1, traces = null) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const isFFT = key === "spectrum";
  const [, base, allKeys] = channels[key];
  const keys = traces ? allKeys.filter((k, i) => traces[i]) : allKeys;
  if (!keys.length) {
    c.clearRect(0, 0, w, h);
    return "";
  }
  const units = key === "pid" && runs[0][index]?.firmware ? "% cmd" : base;
  const n = runs[0].length,
    span = Math.max(2, Math.round(n * width)),
    a = Math.max(0, Math.min(n - span, index - Math.round(0.5 * span)));
  const data = runs.map((r) => {
    const window = a === 0 && span >= r.length ? r : r.slice(a, a + span);
    return isFFT ? spectrum(window, index - a + 1) : window;
  });
  if (!data[0].length) {
    c.clearRect(0, 0, w, h);
    return isFFT ? "Zoom out to include at least four samples." : "";
  }
  let lo = Infinity,
    hi = -Infinity;
  for (const arr of data)
    for (const d of arr)
      for (const k of keys) {
        lo = Math.min(lo, d[k]);
        hi = Math.max(hi, d[k]);
      }
  if (hi - lo < 1e-4) {
    lo -= 0.1;
    hi += 0.1;
  }
  const x = (i) => 85 + ((w - 110) * i) / Math.max(1, data[0].length - 1);
  const y = (v) => h - 43 - ((h - 71) * (v - lo)) / (hi - lo);
  c.fillStyle = "#0c141b";
  c.fillRect(0, 0, w, h);
  c.font = "19px sans-serif";
  c.textAlign = "right";
  c.fillStyle = "#b0c4d6";
  for (let i = 0; i <= 4; i++) {
    const val = lo + ((hi - lo) * i) / 4;
    c.fillText(round(val), 78, y(val) + 6);
    c.fillStyle = "#25343f";
    c.fillRect(84, y(val), w - 110, 1);
    c.fillStyle = "#b0c4d6";
  }
  c.textAlign = "center";
  for (let i = 0; i <= 4; i++) {
    const j = Math.round(((data[0].length - 1) * i) / 4);
    c.fillText(
      data[0][j].t.toFixed(isFFT ? 0 : 2) + (isFFT ? " Hz" : " s"),
      x(j),
      h - 12,
    );
  }
  let legend = [];
  data.forEach((arr, j) => {
    c.setLineDash(j ? [9, 4] : []);
    keys.forEach((k, i) => {
      const col = palette[j][allKeys.indexOf(k)];
      c.strokeStyle = col;
      c.lineWidth = 2.7;
      c.beginPath();
      arr.forEach((d, t) => c.lineTo(x(t), y(d[k])));
      c.stroke();
      const peak = isFFT
        ? arr.slice(1).reduce((m, r) => (m[k] > r[k] ? m : r))
        : null;
      legend.push(
        '<span style="color:' +
          col +
          '">' +
          (j ? "B ┄ " : "A ━ ") +
          (peak ? peak.t.toFixed(1) + " Hz peak" : (thermalNames[k] ?? k)) +
          " " +
          round(peak ? peak[k] : arr[index - a][k]) +
          " " +
          units +
          "</span>",
      );
    });
  });
  c.setLineDash([]);
  if (!isFFT) {
    c.fillStyle = "#ffffffad";
    c.fillRect(x(index - a), 10, 2, h - 45);
  }
  return legend.join(" ");
}
export function drawPose(canvas, d, i, rows, index) {
  const c = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const q = new Quaternion(...d.q);
  c.fillStyle = "#101c26";
  c.fillRect(0, 0, w, h);
  const projection = (p) => [
    w * 0.5 + 65 * (p.x + 0.39 * p.z),
    h * 0.49 + 65 * (0.41 * p.z - 0.93 * p.y),
  ];
  function line(a, b, color, width, tip = false) {
    const [x, y] = projection(a),
      [u, v] = projection(b);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(u, v);
    c.stroke();
    if (tip && Math.hypot(x - u, y - v) > 4) {
      const angle = Math.atan2(v - y, u - x);
      c.beginPath();
      for (const side of [-1, 1]) {
        c.moveTo(u, v);
        c.lineTo(
          u - 10 * Math.cos(angle + side * 0.42),
          v - 10 * Math.sin(angle + side * 0.42),
        );
      }
      c.stroke();
    }
  }
  c.save();
  if(rows)c.filter="blur(1.1px)";
  for (let j = -8; j <= 8; j++) {
    line(new V(j, -1, -9), new V(j, -1, 9), "#21313f", 1);
    line(new V(-9, -1, j), new V(9, -1, j), "#21313f", 1);
  }
  c.restore();
  const origin = new V();
  for (let x of [-1, 1])
    for (let z of [-1, 1]) {
      const number = z < 0 ? (x < 0 ? 1 : 2) : x > 0 ? 3 : 4;
      const loss = d["prop" + number],
        wear = d["wear" + number];
      const center = new V(x, 0, z).applyQuaternion(q);
      line(origin, center, wear > 0 ? "#ff7b53" : "#a6b5c1", 11);
      let p;
      for (let a = 0; a <= 32; a++) {
        const point = new V(
          x + 0.68 * Math.sin((a * Math.PI) / 16),
          0,
          z + 0.68 * Math.cos((a * Math.PI) / 16),
        ).applyQuaternion(q);
        if (p && a <= 32 * (1 - loss / 100))
          line(
            p,
            point,
            loss > 0 ? "#ff875d" : z < 0 ? palette[i][0] : "#e1e7eb",
            4,
          );
        p = point;
      }
    }
  line(origin, new V(0, 0, -1.14).applyQuaternion(q), "#f4fbff", 13, true);
  const arrow = (v, color) =>
    line(origin, v.clampLength(0, 1.9), color, 4, true);
  arrow(new V(...d.thrustVec).divideScalar(d.weight), "#59e6b5");
  arrow(new V(0, -1, 0), "#ff707c");
  arrow(new V(...d.dragVec).divideScalar(d.weight), "#c895ff");
  arrow(new V(d.windX, d.windY, d.windZ).multiplyScalar(0.22), "#ffcb5a");
  // World-space motion trail in a separate oblique inset. Constant scale in both panes.
  if (rows) {
    const origin = rows[0].pos;
    const trail = (p) => [
      w - 62 + (p[0] - origin[0] + 0.35 * (p[2] - origin[2])) * 2.1,
      60 + ((p[2] - origin[2]) * 0.35 - (p[1] - origin[1])) * 2.1,
    ];
    c.save();
    c.beginPath();
    c.rect(w - 120, 5, 115, 110);
    c.clip();
    c.fillStyle = "#132435";
    c.fillRect(w - 120, 5, 115, 110);
    for (const [end, col] of [
      [rows.length - 1, "#556774"],
      [index, palette[i][0]],
    ]) {
      c.beginPath();
      c.strokeStyle = col;
      c.lineWidth = 3;
      for (let j = 0; j <= end; j += 5) c.lineTo(...trail(rows[j].pos));
      c.lineTo(...trail(rows[end].pos));
      c.stroke();
    }
    c.fillStyle = palette[i][0];
    c.beginPath();
    c.arc(...trail(d.pos), 4, 0, 2 * Math.PI);
    c.fill();
    c.restore();
  }
  c.font = "bold 20px sans-serif";
  c.fillStyle = palette[i][0];
  c.fillText(
    (i ? "B  Experiment" : "A  Baseline") + "   " + d.height.toFixed(2) + " m",
    14,
    27,
  );
  c.font = "18px sans-serif";
  c.fillStyle = "#c8d6e2";
  c.fillText(
    d.speed.toFixed(1) +
      " m/s  ·  " +
      d.volts.toFixed(2) +
      " V  ·  " +
      d.lift.toFixed(2) +
      " N",
    14,
    h - 14,
  );
}
