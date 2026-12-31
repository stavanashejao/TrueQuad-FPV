// Simulator controls are independent of the firmware's own OSD switch.
const groups = {
  "Top bar": {
    objective: "Free Flight / objective",
    progress: "Progress / GPS prompt",
    flightModes: "Flight mode switch",
    acroButton: "Acro",
    levelButton: "Level",
    horizonButton: "Horizon",
    link: "VTX signal",
    bat: "Battery",
    pause: "Pause",
    motorSwitch: "Arm / disarm",
    cam: "Switch camera",
    restart: "Restart",
    snap: "Shutter",
  },
  "Navigation & controls": {
    returnHome: "Return to home",
    homeStatus: "Satellite status",
    marker: "Target marker",
    crosshair: "Center dot",
    throttle: "Left stick",
    steer: "Right stick",
    centerSteer: "Center button",
    stickLabels: "Stick labels",
    flightRadio: "Gamepad gimbals",
  },
  "Instruments & alerts": {
    speed: "Speed",
    altitude: "Altitude",
    mode: "Mode / throttle",
    wind: "Wind",
    weather: "Weather / time",
    damage: "Damage",
    hint: "Control hints",
    toast: "Flight messages",
    videoWarning: "Video warning",
    frameRate: "FPS / latency",
  },
  "Live graph": {
    scope: "Graph button",
    plotPanel: "Live graph",
    liveSelect: "Signal / setpoint selector",
    legend: "Graph legend",
    setpointTrace: "Setpoint trace",
    gyroTrace: "Gyro trace",
  },
};
const keys = Object.assign({}, ...Object.values(groups));
export function cleanHud(raw) {
  return Object.fromEntries(
    Object.keys(keys)
      .filter((k) => typeof raw?.[k] === "boolean")
      .map((k) => [k, raw[k]]),
  );
}
export function visible(o, k) {
  if (k === "frameRate") return !!o.meter;
  if (k === "flightRadio") return !!o.radioHud;
  if (o.hideSticks && ["throttle", "steer", "centerSteer"].includes(k))
    return false;
  return o.osd?.hud?.[k] ?? k !== "plotPanel";
}
export function hudOptions(o) {
  return `<details class="hudOptions"><summary>Flight HUD</summary>
 <div class="hudActions"><button type="button" data-preset-hud="off">Hide all</button><button type="button" data-preset-hud="on">Show all</button><button type="button" data-preset-hud="reset">Defaults</button></div>
 <p>Double-tap open sky to pause with the button hidden. Firmware instruments have separate switches.</p>
 ${Object.entries(groups)
   .map(
     ([name, group]) =>
       `<h4>${name}</h4><div class="hudGrid">${Object.entries(group)
         .map(
           ([k, label]) =>
             `<label><input type="checkbox" data-hud="${k}" ${visible(o, k) ? "checked" : ""}>${label}</label>`,
         )
         .join("")}</div>`,
   )
   .join("")}</details>`;
}
export function bindHud(root, o) {
  const el = root.querySelector(".hudOptions");
  if (!el) return;
  function set(k, on) {
    if (k === "frameRate") o.meter = +on;
    else if (k === "flightRadio") o.radioHud = +on;
    else {
      const hud = { ...o.osd?.hud };
      if (
        o.hideSticks &&
        on &&
        ["throttle", "steer", "centerSteer"].includes(k)
      ) {
        hud.throttle = hud.steer = hud.centerSteer = false;
        o.hideSticks = 0;
      }
      hud[k] = on;
      o.osd = { ...o.osd, hud };
    }
  }
  el.onchange = (e) => {
    const k = e.target.dataset.hud;
    if (k) set(k, e.target.checked);
  };
  el.onclick = (e) => {
    const cmd = e.target.dataset.presetHud;
    if (!cmd) return;
    o.hideSticks = 0;
    for (const n of el.querySelectorAll("[data-hud]")) {
      const k = n.dataset.hud;
      n.checked = cmd === "reset" ? visible({}, k) : cmd === "on";
      set(k, n.checked);
    }
  };
}
export function applyHud(play, o) {
  for (const k of Object.keys(keys)) {
    const n = play.querySelector("#" + k);
    if (n && k !== "plotPanel") n.classList.toggle("hudOff", !visible(o, k));
  }
  play.classList.toggle("noStickLabels", !visible(o, "stickLabels"));
  const gps = play.querySelector("#returnHome");
  // Keep satellite status visible as a readout when RTH is switched off.
  gps.classList.toggle(
    "hudOff",
    !visible(o, "returnHome") && !visible(o, "homeStatus"),
  );
  gps.classList.toggle("readOnly", !visible(o, "returnHome"));
  gps
    .querySelector("#homeAction")
    .classList.toggle("hudOff", !visible(o, "returnHome"));
  gps.setAttribute(
    "aria-label",
    visible(o, "returnHome") ? "Toggle Return to Home" : "Satellite status",
  );
  const modes = play.querySelector("#flightModes");
  modes.classList.toggle(
    "hudOff",
    !visible(o, "flightModes") ||
      Array.from(modes.children).every((n) => n.classList.contains("hudOff")),
  );
  const bar = play.querySelector(".bar");
  bar
    .querySelector(".target")
    .classList.toggle(
      "hudOff",
      !visible(o, "objective") && !visible(o, "progress"),
    );
  bar
    .querySelector(".readings")
    .classList.toggle("hudOff", !visible(o, "link") && !visible(o, "bat"));
  bar.classList.toggle(
    "hudOff",
    Array.from(bar.children).every(
      (n) => n.hidden || n.classList.contains("hudOff"),
    ),
  );
}
