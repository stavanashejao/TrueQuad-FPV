import { transmitter } from "./garage/radio.js";
// Gamepad API and optional Android event adapter. Never talks to a radio.
import {
  Rumble,
  defaultStrength,
  testCue,
  rumbleType,
  handset,
} from "./rumble.js";
const signals = ["yaw", "lift", "roll", "pitch"];
const actions = {
  center: "Center held axes",
  motorSwitch: "Arm / disarm",
  flip: "ArduPilot flip",
  pause: "Pause / resume",
  camera: "FPV / chase",
  photo: "Take photo",
  restart: "Restart prompt",
  reset: "Reset flight immediately",
  turtle: "Flip upright on ground",
  acro: "Select Acro",
  level: "Select Level",
  horizon: "Select Horizon",
  angle: "Select Angle",
  altitudeHold: "Select Altitude hold",
  positionHold: "Select Position hold",
  up: "Pitch forward (hold)",
  down: "Pitch back (hold)",
  left: "Roll left (hold)",
  right: "Roll right (hold)",
  climb: "Throttle up (hold)",
  descend: "Throttle down (hold)",
  yawLeft: "Yaw left (hold)",
  yawRight: "Yaw right (hold)",
  map: "Open map",
  home: "Return to Home / cancel",
  flightMode: "Cycle flight modes",
  start: "Start flight",
};
const sign = [1, -1, 1, -1];
const standardButtons = [
  "A",
  "B",
  "X",
  "Y",
  "LB",
  "RB",
  "LT",
  "RT",
  "View",
  "Menu",
  "L3",
  "R3",
  "D-pad up",
  "D-pad down",
  "D-pad left",
  "D-pad right",
  "Home",
];
const axisNames = ["Left X", "Left Y", "Right X", "Right Y"];
const stickNames = ["Yaw", "Throttle", "Roll", "Pitch"];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const identity = (p) =>
  JSON.stringify([p.id, p.mapping, p.axes.length, p.buttons.length]);
const samePad = (a, b) => a.id === b.id && a.mapping === b.mapping &&
  a.axes.length === b.axes.length && a.buttons.length === b.buttons.length;
const profileKey = (p) => "apex.pad.v1." + identity(p);
// Hobby transmitters joined over USB or Bluetooth as a joystick.
export function hobbyRadio(p) {
  return p.axes.length >= 4 &&
    /edgetx|opentx|radiomaster|radio ?master|jumper|frsky|taranis|flysky|spektrum|tbs (tango|mambo)|betafpv|literadio|iflight commando|dji fpv remote/i
      .test(p.id || "");
}
export function defaults(p) {
  const map = {
    center: 11,
    motorSwitch: 4,
    pause: 9,
    camera: 3,
    photo: 0,
    restart: 8,
    map: 2,
    home: 12,
    flightMode: 13,
    start: 7,
  };
  for (const key in actions) map[key] ??= -1;
  for (const key in map) if (map[key] >= p.buttons.length) map[key] = -1;
  const radio = hobbyRadio(p);
  return {
    // EdgeTX and OpenTX send aileron, elevator, throttle and rudder. Yaw, lift,
    // pitch and roll come first here.
    axes: radio ? [3, 2, 0, 1] : [0, 1, 2, 3],
    inverted: radio ? [false, true, false, true] : [false, false, false, false],
    // Hall gimbals rest dead on center. Thumbsticks do not.
    radio,
    dead: radio ? 0.01 : 0.09,
    rumble: defaultStrength,
    ranges: Array.from(p.axes, () => [-1, 0, 1]),
    buttons: map,
  };
}
export function normalizeAxis(raw, range, dead) {
  if (!Number.isFinite(raw) || !range) return 0;
  const [lo, c, hi] = range;
  const span = raw < c ? c - lo : hi - c;
  if (!(span > 0.05)) return 0;
  const x = clamp((raw - c) / span, -1, 1);
  return Math.sign(x) * Math.max(0, (Math.abs(x) - dead) / (1 - dead)) || 0;
}
export function inputs(p, profile) {
  const out = { yaw: 0, lift: 0, pitch: 0, roll: 0 };
  if (p)
    signals.forEach((name, j) => {
      const a = profile.axes[j];
      out[name] =
        normalizeAxis(p.axes[a], profile.ranges[a], profile.dead) *
          sign[j] *
          (profile.inverted[j] ? -1 : 1) || 0;
    });
  // Its throttle has no spring: use the gimbal itself, not its speed.
  if (profile?.radio) out.radio = true;
  return out;
}
export function assign(profile, key, index) {
  if (!(key in actions)) return;
  for (const name in profile.buttons)
    if (profile.buttons[name] === index) profile.buttons[name] = -1;
  profile.buttons[key] = index;
}
export function assignAxis(profile, key, index) {
  const old = profile.axes.indexOf(index);
  if (old >= 0) profile.axes[old] = profile.axes[key];
  profile.axes[key] = index;
}
export class Calibration {
  constructor() {
    this.rest = [];
    this.ranges = null;
  }
  sampleRest(axes) {
    this.rest.push(Array.from(axes));
  }
  center(mapped) {
    if (this.rest.length < 12)
      throw Error("Keep both sticks still until the center reading finishes.");
    this.ranges = this.rest[0].map((_, i) => {
      const values = this.rest.map((s) => s[i]),
        lo = Math.min(...values),
        hi = Math.max(...values);
      const mid = values.reduce((a, b) => a + b, 0) / values.length;
      if (mapped.includes(i) && (hi - lo > 0.09 || Math.abs(mid) > 0.45))
        throw Error("Center both sticks, release them, then try again.");
      return [mid, mid, mid];
    });
  }
  sampleSweep(axes) {
    this.ranges.forEach((r, i) => {
      r[0] = Math.min(r[0], axes[i]);
      r[2] = Math.max(r[2], axes[i]);
    });
  }
  finish(profile) {
    const ranges = this.ranges;
    if (
      !ranges ||
      profile.axes.some(
        (i) =>
          !ranges[i] ||
          ranges[i][1] - ranges[i][0] < 0.35 ||
          ranges[i][2] - ranges[i][1] < 0.35,
      )
    )
      throw Error(
        "Move both sticks to all four edges. Check your axis assignments.",
      );
    profile.ranges = ranges.map(([a, c, b]) =>
      c - a > 0.35 && b - c > 0.35 ? [a, c, b] : [-1, 0, 1],
    );
  }
}

export function devices() {
  const native = globalThis.apexControllers;
  if (native && Object.keys(native).length) return Object.values(native);
  try {
    return Array.from(globalThis.navigator?.getGamepads?.() || []).filter(
      (p) => p && p.connected !== false,
    );
  } catch {
    return [];
  }
}
function pressed(p) {
  return Array.from(p?.buttons || [], (b) =>
    typeof b === "number" ? b > 0.5 : b.pressed || b.value > 0.5,
  );
}
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
export class Controller {
  constructor() {
    this.rumble = new Rumble();
    this.phone = new Rumble();
    const level = read("apex.phoneStrength", 90);
    this.phoneStrength = Number.isFinite(level) ? clamp(level, 0, 100) : 90;
    const texture = read("apex.motionStrength", 100);
    this.motionStrength = Number.isFinite(texture) ? clamp(texture, 0, 100) : 100;
    this.both = read("apex.dualFeedback", false) === true;
    this.profile = null;
    this.p = null;
    this.previous = [];
    this.preferred = read("apex.preferredPad", null);
    this.neutral = false;
    this.which = null;
  }
  vibrate(cue) {
    if (cue?.texture && this.motionStrength < 100) {
      if (!this.motionStrength) return false;
      const scale = this.motionStrength / 100;
      cue = { ...cue, strong: cue.strong * scale, weak: cue.weak * scale };
    }
    const connected = !!rumbleType(this.p);
    const pad = this.rumble.play(this.p, this.profile?.rumble, cue);
    if (cue === testCue || (connected && !this.both) || !this.phoneStrength)
      return pad;
    const phone = this.phone.play(handset(), this.phoneStrength, cue);
    return connected ? pad : phone;
  }
  stopFeedback() {
    this.rumble.stop();
    this.phone.stop();
  }
  choose(p) {
    this.stopFeedback();
    this.which = p.index;
    this.preferred = identity(p);
    save("apex.preferredPad", this.preferred);
    this.p = null;
  }
  poll(pads = devices()) {
    const old = this.p;
    let p = pads.find(
      (d) =>
        d.index === this.which &&
        (!this.preferred || (old && samePad(old, d)) || identity(d) === this.preferred),
    );
    p ??= this.preferred
      ? pads.find((d) => identity(d) === this.preferred)
      : pads[0];
    const change =
      !p !== !old ||
      (p && old && (p.index !== old.index || !samePad(p, old)));
    const lost = !!(change && old);
    if (change) this.stopFeedback();
    this.p = p || null;
    this.edges = [];
    if (!p) {
      this.previous = [];
      this.profile = null;
      return { lost, data: inputs(null), actions: [] };
    }
    const down = pressed(p);
    if (change) {
      this.which = p.index;
      const fallback = defaults(p);
      const saved = read(profileKey(p), null);
      this.profile =
        saved?.axes?.length === 4 &&
        saved.ranges?.length === p.axes.length &&
        saved.buttons &&
        saved.inverted?.length === 4
          ? saved
          : fallback;
      const strength = this.profile.rumble;
      if (!Number.isInteger(strength) || strength < 0 || strength > 100)
        this.profile.rumble = defaultStrength;
      if (this.profile.buttons.center === undefined)
        this.profile.buttons.center =
          p.buttons.length > 11 &&
          !Object.values(this.profile.buttons).includes(11)
            ? 11
            : -1;
      if (this.profile.buttons.home === undefined)
        this.profile.buttons.home = !Object.values(
          this.profile.buttons,
        ).includes(12)
          ? fallback.buttons.home
          : -1;
      if (this.profile.buttons.flightMode === undefined)
        this.profile.buttons.flightMode = Object.values(
          this.profile.buttons,
        ).includes(13)
          ? -1
          : fallback.buttons.flightMode;
      if (this.profile.buttons.motorSwitch === undefined)
        this.profile.buttons.motorSwitch = Object.values(this.profile.buttons).includes(4)
          ? -1 : fallback.buttons.motorSwitch;
      for (const key in actions) this.profile.buttons[key] ??= -1;
      this.buttonsReady = false;
      this.previous = down;
      this.neutral = false;
    }
    const data = inputs(p, this.profile);
    if (!this.neutral && signals.every((k) =>
      this.profile.radio && k === "lift" ? data.lift < -0.9 : Math.abs(data[k]) < 0.06))
      this.neutral = true;
    for (let i = 0; i < down.length; i++)
      if (down[i] && !this.previous[i]) this.edges.push(i);
    this.previous = down;
    const held = (name) => +!!down[this.profile.buttons[name]];
    const directions = {
      pitch: held("up") - held("down"),
      roll: held("right") - held("left"),
      lift: held("climb") - held("descend"),
      yaw: held("yawRight") - held("yawLeft"),
    };
    if (!this.buttonsReady && !Object.values(directions).some(Boolean))
      this.buttonsReady = true;
    const active = this.edges.length
      ? Object.keys(actions).filter((key) => this.edges.includes(this.profile.buttons[key]))
      : [];
    return {
      lost,
      data: this.neutral ? data : inputs(null),
      actions: active,
      directions: this.neutral && this.buttonsReady ? directions : undefined,
    };
  }
  commit() {
    this.neutral = false;
    this.buttonsReady = false;
    return save(profileKey(this.p), this.profile);
  }
}
export const controller = new Controller();

export function controllerPanel(root, source = controller, style = 1) {
  let chosen = "",
    cal = null,
    capture = null,
    until = 0,
    loopId = 0,
    options = "";
  const find = (id) => root.querySelector("#" + id);
  root.innerHTML =
    "<p>Pair in Bluetooth settings, press A, then center both sticks.</p>" +
    (globalThis.ApexInput
      ? '<button class="btn" id="pair">Bluetooth settings</button>'
      : "") +
    '<label class="padLabel">Controller<select id="padSelect"></select></label><p id="padStatus" role="status"></p><output id="padAge"></output><div id="txMonitor"></div><p>Ring · Pad input &nbsp; Dot · Stick command</p><div id="config"></div>';
  const radio = transmitter(find("txMonitor"), style);
  if (find("pair"))
    find("pair").onclick = () => globalThis.ApexInput.bluetooth();
  const status = (msg) => {
    find("padStatus").textContent = msg;
  };
  function refresh() {
    const p = source.p,
      profile = source.profile;
    const cfg = find("config");
    cfg.innerHTML = "";
    if (!p) {
      radio(inputs(null));
      status(
        devices().length
          ? "Choose an available controller."
          : "Waiting for a gamepad. Check pairing and press a button.",
      );
      return;
    }
    if (p.axes.length < 4) {
      status(
        "This device exposes fewer than four axes. Try its Android or Xbox mode.",
      );
      return;
    }
    const standard = p.mapping === "standard";
    const label = (i) =>
      i < 0
        ? "Unassigned"
        : standard && standardButtons[i]
          ? standardButtons[i]
          : "Button " + i;
    cfg.innerHTML =
      padRumbleMarkup +
      '<div class="padReadings">' +
      signals
        .map(
          (key, i) =>
            "<div><label>" +
            stickNames[i] +
            '<output id="axisValue' +
            i +
            '"></output></label><div class="padTrack"><i id="cursor' +
            i +
            '"></i></div><select aria-label="' +
            stickNames[i] +
            ' axis" id="axis' +
            i +
            '">' +
            Array.from(
              p.axes,
              (_, a) =>
                '<option value="' +
                a +
                '" ' +
                (profile.axes[i] === a ? "selected" : "") +
                ">" +
                ((standard && axisNames[a]) || "Axis " + a) +
                "</option>",
            ).join("") +
            '</select><label><input type="checkbox" id="invert' +
            i +
            '" ' +
            (profile.inverted[i] ? "checked" : "") +
            "> Invert</label></div>",
        )
        .join("") +
      "</div>" +
      '<label class="padLabel"><input type="checkbox" id="padRadio" ' + (profile.radio ? "checked" : "") +
      '> RC transmitter. Throttle stays where I leave it</label>' +
      '<label class="range">Dead zone <output id="deadValue">' +
      Math.round(profile.dead * 100) +
      '%</output><input id="padDead" type="range" min="0" max="30" value="' +
      Math.round(profile.dead * 100) +
      '"></label>' +
      '<div class="choices"><button class="btn" id="calibrate">' +
      (cal ? "Finish sweep" : "Calibrate sticks") +
      '</button><button class="btn" id="resetPad">Reset mapping</button></div>' +
      '<p id="rawPad"></p><h4>Button assignments</h4><p>Tap an assignment, then press a button. Reusing a button clears its previous assignment.</p>' +
      Object.entries(actions)
        .map(
          ([name, title]) =>
            '<div class="binding"><span>' +
            title +
            '</span><button class="btn" id="bind' +
            name +
            '">' +
            label(profile.buttons[name]) +
            '</button><button class="btn" id="clear' +
            name +
            '" aria-label="Clear ' +
            title +
            '">×</button></div>',
        )
        .join("");
    function commit() {
      status(
        source.commit()
          ? "Saved for this controller."
          : "Saved for this session only.",
      );
      refresh();
    }
    signals.forEach((_, i) => {
      find("axis" + i).onchange = (e) => {
        assignAxis(profile, i, +e.target.value);
        cal = null;
        capture = null;
        commit();
      };
      find("invert" + i).onchange = (e) => {
        profile.inverted[i] = e.target.checked;
        commit();
      };
    });
    const showStrength = bindPadRumble(root, source, () => !!cal, status);
    find("padRadio").onchange = (e) => {
      profile.radio = e.target.checked;
      commit();
    };
    find("padDead").oninput = (e) => {
      profile.dead = +e.target.value / 100;
      find("deadValue").textContent = e.target.value + "%";
      source.commit();
    };
    find("resetPad").onclick = () => {
      cal = null;
      capture = null;
      source.profile = { ...defaults(p), rumble: profile.rumble };
      commit();
    };
    find("calibrate").onclick = () => {
      if (cal?.ranges) {
        try {
          cal.finish(profile);
          cal = null;
          commit();
          status("Calibrated. Check the four live indicators.");
        } catch (e) {
          status(e.message);
        }
      } else {
        capture = null;
        source.stopFeedback();
        cal = new Calibration();
        showStrength();
        until = performance.now() + 850;
        status("Release the sticks now. Reading centers…");
        find("calibrate").disabled = true;
      }
    };
    for (const key of Object.keys(actions)) {
      find("bind" + key).onclick = () => {
        cal = null;
        capture = capture === key ? null : key;
        refresh();
        if (capture) {
          find("bind" + key).textContent = "Press now…";
          status(
            "Press a controller button for " +
              actions[key] +
              ". Tap again to cancel.",
          );
        } else status("Assignment cancelled.");
      };
      find("clear" + key).onclick = () => {
        capture = null;
        assign(profile, key, -1);
        commit();
      };
    }
  }
  const menu = find("padSelect");
  menu.onchange = () => {
    const p = devices().find((d) => d.index === +menu.value);
    if (p) {
      source.choose(p);
      chosen = "";
    }
  };
  let nextAge = 0;
  function tick(now) {
    if (!root.isConnected) return;
    const list = devices();
    const names = JSON.stringify(list.map((d) => [d.index, d.id]));
    source.poll(list);
    const p = source.p;
    if (!p || now >= nextAge) {
      const age = performance.now() - p?.timestamp;
      const label = p?.timestamp > 0 && age >= 0 && age < 60000
        ? "Last browser input update · " + Math.round(age) + " ms ago" : "";
      const out = find("padAge");
      if(out.textContent!==label)out.textContent=label;
      nextAge=now+200;
    }
    if (names !== options) {
      menu.replaceChildren();
      for (const d of list) {
        const opt = document.createElement("option");
        opt.textContent = d.index + 1 + " · " + d.id;
        opt.value = d.index;
        menu.append(opt);
      }
      options = names;
    }
    const key = p ? identity(p) + p.index + rumbleType(p) : "none";
    if (chosen !== key) {
      chosen = key;
      capture = null;
      cal = null;
      menu.value = p ? String(p.index) : "";
      if (p)
        status(
          p.mapping === "standard"
            ? "Connected · Xbox layout"
            : "Connected · Verify stick assignments below.",
        );
      refresh();
    }
    if (p && p.axes.length >= 4) {
      const data = inputs(p, source.profile);
      radio(data, source.previous);
      signals.forEach((name, i) => {
        const label = find("axisValue" + i), value = Math.round(data[name] * 100) + "%";
        if (label.textContent !== value) label.textContent = value;
        find("cursor" + i).style.left = 50 + data[name] * 47 + "%";
      });
      const down = [];
      source.previous.forEach((pressed, i) => { if (pressed) down.push(i); });
      const raw = find("rawPad"), label = "Buttons down · " + (down.join(", ") || "None");
      if (raw.textContent !== label) raw.textContent = label;
      if (capture && source.edges.length) {
        assign(source.profile, capture, source.edges[0]);
        capture = null;
        status(
          source.commit()
            ? "Assignment saved."
            : "Assignment active for this session.",
        );
        refresh();
      }
      if (cal?.ranges) cal.sampleSweep(p.axes);
      else if (cal) {
        cal.sampleRest(p.axes);
        if (now >= until) {
          try {
            cal.center(source.profile.axes);
            status(
              "Now move both sticks through their full circles, then tap Finish sweep.",
            );
          } catch (e) {
            status(e.message);
            cal = null;
          }
          refresh();
        }
      }
    }
    loopId = requestAnimationFrame(tick);
  }
  tick(performance.now());
  return () => {
    source.stopFeedback();
    source.neutral = false;
    cancelAnimationFrame(loopId);
  };
}

const padRumbleMarkup =
  '<div class="padRumble"><label class="range">Gamepad <output id="rumbleValue" for="padRumble"></output><input id="padRumble" type="range" min="0" max="100" step="5" aria-label="Gamepad vibration strength" aria-describedby="rumbleStatus"></label>' +
      '<div><button type="button" class="btn" id="testRumble">Test gamepad</button><span role="status" id="rumbleStatus"></span></div></div>';
function bindPadRumble(root, source, calibrating, status) {
  const find = (id) => root.querySelector("#" + id);
  const { p, profile } = source;
  const slider = find("padRumble"),
    test = find("testRumble"),
    hint = find("rumbleStatus"),
    type = rumbleType(p);
  slider.value = profile?.rumble ?? 0;
  slider.disabled = !type;
  function showStrength() {
    const label = !type
      ? "Unavailable"
      : profile.rumble
        ? profile.rumble + "%"
        : "Off";
    find("rumbleValue").textContent = label;
    slider.setAttribute("aria-valuetext", label);
    test.disabled = !type || !profile.rumble || calibrating();
    hint.textContent = !type
      ? p ? "No vibration support." : "Pair a pad and press A."
      : calibrating()
        ? "Finish calibration to test."
        : profile.rumble
          ? type + " connected"
          : "Raise strength to enable.";
  }
  showStrength();
  slider.oninput = () => {
    source.stopFeedback();
    profile.rumble = Number(slider.value);
    showStrength();
    if (!save(profileKey(p), profile)) status("Saved for this session only.");
  };
  test.onclick = async () => {
    test.disabled = true;
    hint.textContent = "Testing…";
    const ok = await source.vibrate(testCue);
    if (profile !== source.profile || !test.isConnected || !test.disabled || calibrating() || !profile.rumble) return;
    test.disabled = false;
    hint.textContent = ok
      ? "Test sent. Check the controller."
      : "Vibration unavailable or interrupted.";
  };
  return showStrength;
}

export function feedbackMarkup() {
  return `<section class="feedbackPanel">
 <div class="padRumble">
 <label class="range">Flight vibration <output id="motionLevel" for="motionIntensity"></output><input id="motionIntensity" type="range" min="0" max="100" step="5" aria-label="Flight vibration strength" aria-describedby="motionHint"></label>
 <div id="motionHint">Turbulence, propwash, bumps and frame vibration. Excludes impacts.</div>
 </div>
 ${padRumbleMarkup}
 <div class="padRumble">
 <label class="range">Phone <output id="phoneLevel"></output><input aria-label="Phone vibration strength" id="phoneIntensity" type="range" min="0" max="100" step="5"></label>
 <div><button class="btn" id="phoneTest">Test phone</button><span role="status" id="phoneHint"></span></div></div>
 <label class="together"><input id="phoneBoth" type="checkbox"> Vibrate both devices</label></section>`;
}
export function bindFeedback(root, source = controller) {
  const seek = (id) => root.querySelector("#" + id);
  const slider = seek("phoneIntensity"),
    both = seek("phoneBoth"),
    test = seek("phoneTest"),
    hint = seek("phoneHint");
  const motion = seek("motionIntensity");
  const showMotion = () => {
    motion.value = source.motionStrength;
    const label = source.motionStrength ? motion.value + "%" : "Off";
    seek("motionLevel").textContent = label;
    motion.setAttribute("aria-valuetext", label);
  };
  motion.oninput = () => {
    source.stopFeedback();
    source.motionStrength = +motion.value;
    showMotion();
    if (!save("apex.motionStrength", source.motionStrength))
      seek("motionHint").textContent = "Saved for this session only.";
  };
  showMotion();
  const device = handset();
  const sync = () => {
    slider.value = source.phoneStrength;
    seek("phoneLevel").textContent = source.phoneStrength
      ? source.phoneStrength + "%"
      : "Off";
    both.checked = source.both;
    test.disabled = !device || !source.phoneStrength;
    slider.disabled = both.disabled = !device;
    hint.textContent = !device
      ? "Unavailable on this device."
      : source.both
        ? "Both enabled."
        : "Fallback for gamepad.";
  };
  slider.oninput = () => {
    source.stopFeedback();
    source.phoneStrength = +slider.value;
    save("apex.phoneStrength", source.phoneStrength);
    sync();
  };
  both.onchange = () => {
    source.stopFeedback();
    source.both = both.checked;
    save("apex.dualFeedback", source.both);
    sync();
  };
  test.onclick = async () => {
    source.stopFeedback();
    const sent = await source.phone.play(device, source.phoneStrength, testCue);
    hint.textContent = sent ? "Test sent." : "Vibration request declined.";
  };
  sync();
  // The menu already polls the controller. Rebind only when the active
  // device or its vibration support changes, including hot plug.
  let lastProfile, lastType;
  const refresh = () => {
    const type = rumbleType(source.p);
    if (source.profile === lastProfile && type === lastType) return;
    lastProfile = source.profile;
    lastType = type;
    bindPadRumble(root, source, () => false, (msg) => {
      seek("rumbleStatus").textContent = msg;
    });
  };
  refresh();
  return refresh;
}
