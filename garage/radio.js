// Original twin-gimbal display. No transition or interpolation on the dots.
export function transmitter(root, style = 1, compact = false) {
  const gimbal = '<div class="well"><i></i><b></b></div>';
  root.innerHTML =
    '<div class="transmitter tx' +
    style +
    (compact ? " mini" : "") +
    '"><div class="txbody">' +
    '<div class="switchbank">' +
    Array.from({ length: 8 }, () => "<i></i>").join("") +
    "</div>" +
    '<div class="gimbals">' +
    gimbal +
    '<div class="txbadge">TRUEQUAD<br><small>TX / ' +
    ["S", "M", "XL"][style] +
    "</small></div>" +
    gimbal +
    "</div>" +
    '<div class="txscreen"><span>YAW</span><span>LIFT</span><span>ROLL</span><span>PITCH</span></div></div></div>';
  const dots = root.querySelectorAll(".well b"),
    rings = root.querySelectorAll(".well i"),
    readout = root.querySelectorAll(".txscreen span"),
    lights = root.querySelectorAll(".switchbank i");
  const labels = ["Yaw", "Lift", "Roll", "Pitch"];
  let last = [],
    positions = new WeakMap();
  function draw(a, data) {
    const axes = [data.yaw, data.lift, data.roll, data.pitch];
    for (let j = 0; j < 2; j++) {
      const x = axes[j * 2],
        y = axes[j * 2 + 1];
      let prev = positions.get(a[j]);
      if (!prev) {
        prev = {};
        positions.set(a[j], prev);
      }
      if (prev.x !== x) a[j].style.left = 50 + 42 * x + "%";
      if (prev.y !== y) a[j].style.top = 50 - 42 * y + "%";
      prev.x = x;
      prev.y = y;
    }
    if (!compact && a === dots)
      for (let j = 0; j < 4; j++) {
        const pct = Math.round(axes[j] * 100);
        if (last[j] !== pct)
          readout[j].textContent = labels[j] + " " + pct + "%";
        last[j] = pct;
      }
  }
  return function update(data, buttons = [], pad = data) {
    draw(dots, data);
    draw(rings, pad);
    if (!compact)
      lights.forEach((el, i) => el.classList.toggle("lit", !!buttons[i]));
  };
}
