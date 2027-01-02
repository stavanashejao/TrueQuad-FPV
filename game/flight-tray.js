// The view stays clear in flight. Options wait behind one corner button and
// slide away again when the pilot goes back to flying.
export function flightTray(play, button, changed) {
  let timer = 0;
  const tray = {
    open: false,
    set(on) {
      tray.open = on;
      clearTimeout(timer);
      play.classList.toggle("tray", on);
      button.setAttribute("aria-expanded", String(on));
      if (on) timer = setTimeout(() => tray.set(false), 7000);
      changed();
    },
    dispose() {
      clearTimeout(timer);
      button.onclick = null;
      play.classList.remove("tray");
      play.removeEventListener("pointerdown", stay);
    },
  };
  // Using the tray keeps it open. Touching a stick closes it.
  function stay(e) {
    if (!tray.open) return;
    if (e.target.closest("#sticks")) tray.set(false);
    else if (e.target.closest(".bar,#returnHome,#plotPanel")) {
      clearTimeout(timer);
      timer = setTimeout(() => tray.set(false), 7000);
    }
  }
  play.classList.remove("tray");
  button.onclick = () => tray.set(!tray.open);
  play.addEventListener("pointerdown", stay);
  return tray;
}
const clamp = (x) => Math.max(0, Math.min(1, x || 0));
const tone = (x, low = 0.25, mid = 0.5) =>
  x <= low ? "#ff6a55" : x <= mid ? "#ffc15a" : "#eafff6";
const bars = (x, left, label) => {
  const lit = Math.ceil(clamp(x) * 4 - 0.02);
  return (
    [0, 1, 2, 3]
      .map(
        (i) =>
          `<rect x="${left + i * 4.4}" y="${13 - 3 * i}" width="3.2" height="${4 + 3 * i}" rx=".8" fill="${i < lit ? tone(x) : "#fff4"}"/>`,
      )
      .join("") +
    `<text x="${left - 2}" y="8" text-anchor="end" font-size="7" font-weight="800" fill="#fffc">${label}</text>`
  );
};
// Battery, video and radio as pictures. A damaged quad adds its own outline
// with the hurt corners coloured.
export function flightGauges(el, { pack, stage, video, radio, damage, hot }) {
  const key = [
    pack == null ? -1 : Math.round(pack * 50), stage,
    video == null ? -1 : Math.ceil(video * 4), Math.ceil(radio * 4),
    hot, ...Array.from(damage, (x) => Math.ceil(x * 10)),
  ].join();
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  const level = clamp(pack),
    color = pack == null || stage === 2 ? "#ff6a55" : stage ? "#ffc15a" : tone(level, 0.15, 0.3);
  const hurt = Math.max(...damage) > 0.001;
  const shade = (x) => (x > 0.4 ? "#ff4b3b" : x > 0.001 ? "#ffb04a" : "#fffa");
  // Rotor order is front left, front right, rear right, rear left.
  const corners = [[5, 3], [17, 3], [17, 15], [5, 15]];
  let x = hurt || hot ? 30 : 4;
  const quad = hurt || hot
    ? `<g transform="translate(0 1)"><path d="M5 3 17 15M17 3 5 15" stroke="${hot ? "#ff6a55" : "#fffa"}" stroke-width="2"/>${corners
        .map(([a, b], i) => `<circle cx="${a}" cy="${b}" r="3.4" fill="${shade(damage[i])}"/>`)
        .join("")}</g>`
    : "";
  const signals = (video == null ? "" : bars(video, x + 20, "VID")) + bars(radio, x + (video == null ? 18 : 62), "RC");
  x += video == null ? 42 : 86;
  el.innerHTML =
    `<svg viewBox="0 0 ${x + 36} 20" height="20">${quad}${signals}` +
    `<rect x="${x}" y="4" width="30" height="13" rx="2.5" fill="#0006" stroke="#fffd" stroke-width="1.2"/><rect x="${x + 31}" y="8" width="2.4" height="5" rx="1" fill="#fffd"/>` +
    `<rect x="${x + 2}" y="6" width="${26 * level}" height="9" rx="1" fill="${color}"/>` +
    `<text x="${x + 15}" y="13.6" text-anchor="middle" font-size="8.5" font-weight="800" fill="#fff" stroke="#000a" stroke-width="1.6" paint-order="stroke">${pack == null ? "!" : Math.round(level * 100)}</text></svg>`;
}
