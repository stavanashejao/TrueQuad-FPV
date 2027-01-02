import { autoThrottle, responseCurve, stickLayout } from "./flight-controls.js";

// Touch gimbals, a spring-return gamepad and digital inputs all feed this
// state. Retain commands here, never in the aircraft or the attitude solver.
export const layouts = [
  ["Right hold", "Left centers"],
  ["Radio", "Throttle holds"],
  ["Spring", "Both center"],
  ["Left hold", "Right centers"],
];
export const curves = [
  ["Hover trim", "Initial estimate"],
  ["Zero", "Center = 0%"],
  ["Midpoint", "Center = 50%"],
];
export function layoutDescription(mode, assist, curve = 0) {
  if (assist)
    return "Both sticks center. Level, Altitude hold and Position hold request zero climb at center. Acro, Horizon and Angle use manual throttle.";
  const release = [
    "Throttle and yaw center. Pitch and roll stay where you release them and keep commanding rotation.",
    "Throttle stays where you leave it. Yaw, pitch and roll center. Select Midpoint for a conventional full throttle range.",
    "Both sticks center. A centered rotation axis requests zero angular rate.",
    "Throttle and yaw stay where you leave them. A held yaw command keeps turning the quad. Pitch and roll center.",
  ][mode];
  const mapping = [
    "Center returns to initial hover trim. Tilt and battery sag still affect altitude.",
    "Center and below give zero throttle. Use the upper half for 0–100%. Idle and stabilization can still spin the props.",
    "Bottom is 0%, center is 50% and top is 100%.",
  ][curve];
  return (
    release +
    " " +
    mapping +
    (mode === 2
      ? ""
      : " Nudge a held axis with your gamepad. Tap Center, press H or click R3 to reset the held axes.")
  );
}
export function stickThrottle(position, curve, trim) {
  const y = clip(position);
  if (curve === 1) return Math.max(0, y);
  if (curve === 2) return (1 + y) / 2;
  return trim + y * (y > 0 ? 1 - trim : trim);
}
const clip = (x, lo = -1, hi = 1) => Math.min(hi, Math.max(lo, x));
// A gimbal gate is square: full roll and full pitch fit together.
const gate = (x, y) => [clip(x), clip(y)];
// Rest zone around the center that starts from zero, with no step at its edge.
const rest = 0.025;
const settle = (x) => Math.sign(x) * Math.max(0, Math.abs(x) - rest) / (1 - rest) || 0;
export const grabs = [
  ["Fixed center", "The pad center is the stick center"],
  ["Where you touch", "No jump when your thumb lands"],
];
export const travels = [
  ["Short", "Quick, less precise"],
  ["Medium", "All-round"],
  ["Long", "Finest control"],
];
// Full deflection as a fraction of the pad width.
const reach = [0.27, 0.35, 0.47];
export class StickState {
  constructor(mode, trim, curve = 0, assist = false) {
    this.assist = assist;
    this.curve = assist ? 0 : curve;
    this.mode = assist ? 2 : mode;
    this.trim = trim;
    this.reset();
  }
  reset() {
    this.left = false;
    this.right = false;
    this.blocked = false;
    this.leftBlocked = false;
    this.x = 0;
    this.y = this.bottoms ? -1 : 0;
    this.pitch = 0;
    this.roll = 0;
  }
  // A throttle that stays put and runs bottom to top rests at the bottom.
  get bottoms() {
    return !this.assist && this.curve === 2 && (this.mode === 1 || this.mode === 3);
  }
  // A bottom-resting throttle goes down on the ground and to hover in flight.
  center(grounded = true) {
    if (this.mode === 0) {
      this.pitch = 0;
      this.roll = 0;
      this.blocked = true;
    }
    if (this.mode === 1 || this.mode === 3) {
      this.x = 0;
      this.y = !this.bottoms ? 0 : grounded ? -1 : clip(2 * this.trim - 1);
      this.leftBlocked = true;
    }
  }
  touch(right, x, y) {
    if (right) {
      this.right = true;
      [this.roll, this.pitch] = gate(x, y);
      this.blocked = false;
    } else {
      this.left = true;
      this.leftBlocked = false;
      this.x = clip(x);
      this.y = clip(y);
    }
  }
  release(right, cancel = false) {
    if (right) {
      this.right = false;
      if (this.mode !== 0 || cancel) this.roll = this.pitch = 0;
    } else {
      this.left = false;
      if (cancel || this.mode !== 3) this.x = 0;
      if (cancel || (this.mode !== 3 && this.mode !== 1)) this.y = 0;
      if (cancel) this.leftBlocked = false;
    }
  }
  read(pad, key, seconds) {
    const elapsed = clip(seconds, 0, 0.075);
    // A hobby radio over USB has its own gimbals. Use them as they stand.
    if (pad.radio) {
      if (!this.left) {
        this.y = clip(pad.lift);
        this.x = clip(pad.yaw);
      }
      if (!this.right) [this.roll, this.pitch] = gate(pad.roll, pad.pitch);
      return this.command();
    }
    if (!this.left) {
      const yaw = clip(pad.yaw + key.yaw),
        lift = clip(pad.lift + key.lift);
      if (!lift && !yaw) this.leftBlocked = false;
      if (this.mode === 3 || this.mode === 1) {
        if (!this.leftBlocked) {
          this.y = clip(this.y + lift * elapsed * 1.6);
          this.x = this.mode === 3 ? clip(this.x + yaw * elapsed * 2.6) : yaw;
        }
      } else {
        this.x = yaw;
        this.y = lift;
      }
    }
    if (!this.right) {
      const radius = Math.hypot(pad.roll, pad.pitch);
      const moving = radius > 0.035;
      if (!moving && !key.roll && !key.pitch) this.blocked = false;
      if (this.mode === 0) {
        // Xbox thumbsticks physically spring back. Treat deflection as
        // velocity of the retained stick. Returning through center causes
        // no jump and the player can keep adjusting from the last position.
        if (!this.blocked) {
          if (moving) {
            const step = (elapsed * 3.6 * (radius - 0.035)) / (0.965 * radius);
            [this.roll, this.pitch] = gate(
              this.roll + pad.roll * step,
              this.pitch + pad.pitch * step,
            );
          }
          if (key.roll || key.pitch)
            [this.roll, this.pitch] = gate(
              this.roll + key.roll * elapsed * 2.7,
              this.pitch + key.pitch * elapsed * 2.7,
            );
        }
      } else {
        this.roll = clip(pad.roll + key.roll);
        this.pitch = clip(pad.pitch + key.pitch);
      }
    }
    return this.command();
  }
  command() {
    return {
      lift: this.y,
      yaw: this.x,
      roll: this.roll,
      pitch: this.pitch,
      throttle: this.assist
        ? undefined
        : stickThrottle(this.y, this.curve, this.trim),
    };
  }
}
export function attachSticks(sim) {
  const sticks = new StickState(
    stickLayout(sim.o),
    sim.trim,
    sim.o.throttleCenter,
    autoThrottle(sim.o),
  );
  const left = document.getElementById("throttle"),
    right = document.getElementById("steer"),
    zero = document.getElementById("centerSteer");
  const pointers = [null, null], anchors = [null, null];
  const travel = () => reach[sim.o.stickTravel ?? 1] ?? 0.35;
  // The knob is 30% of the pad wide. Keep its full travel inside the pad.
  const span = 100;
  const digital = { roll: 0, pitch: 0, yaw: 0, lift: 0 };
  function configure() {
    const oldMode = sticks.mode;
    sticks.trim = sim.trim;
    sticks.assist = autoThrottle(sim.o);
    sticks.mode = stickLayout(sim.o);
    sticks.curve = sticks.assist ? 0 : sim.o.throttleCenter;
    // Keep captured fingers under control. Drop any latched commands
    // when crossing from a hold axis to a spring axis or vice versa.
    if (oldMode !== sticks.mode) {
      if (!sticks.left) {
        sticks.release(false, true);
        // Hand over at hover, not at half or zero throttle.
        if (sticks.bottoms) sticks.y = sim.armed === false ? -1 : 2 * sim.trim - 1;
      }
      if (!sticks.right) sticks.release(true, true);
      sticks.blocked = sticks.leftBlocked = false;
    }
    display();
  }
  function show(el, x, y) {
    const transform =
      "translate(" + (x * span).toFixed(2) + "%," + (-y * span).toFixed(2) + "%)";
    if (el.firstElementChild.style.transform !== transform)
      el.firstElementChild.style.transform = transform;
  }
  function display() {
    show(left, sticks.x, sticks.y);
    show(right, sticks.roll, sticks.pitch);
    const rightHeld =
      sticks.mode === 0 &&
      !sticks.right &&
      Math.hypot(sticks.roll, sticks.pitch) > 0.001;
    const leftHeld =
      !sticks.left &&
      ((sticks.mode === 3 && Math.hypot(sticks.x, sticks.y) > 0.001) ||
        (sticks.mode === 1 && !sticks.bottoms && Math.abs(sticks.y) > 0.001));
    zero.hidden = !(rightHeld || leftHeld);
    zero.classList.toggle("leftReset", leftHeld);
    left.classList.toggle("held", leftHeld);
    right.classList.toggle("held", rightHeld);
  }
  const elements = [left, right];
  function end(i, cancel) {
    pointers[i] = anchors[i] = null;
    sticks.release(i === 1, cancel);
    display();
  }
  elements.forEach((el, i) => {
    function move(e) {
      if (pointers[i] !== e.pointerId) return;
      const b = el.getBoundingClientRect();
      let x = ((e.clientX - b.left) / b.width - 0.5) / travel();
      let y = (0.5 - (e.clientY - b.top) / b.height) / travel();
      if (!Number.isFinite(x + y)) return;
      if (sim.o.stickGrab === 1) {
        // The stick starts from where it stands. Past the gate the thumb
        // drags its starting point along, so turning back answers at once.
        const a = anchors[i] ??= i
          ? [x - sticks.roll, y - sticks.pitch] : [x - sticks.x, y - sticks.y];
        const over = (v) => v - clip(v);
        a[0] += over(x - a[0]);
        a[1] += over(y - a[1]);
        x -= a[0];
        y -= a[1];
      }
      // A throttle that stays where you leave it needs no rest zone.
      const held = !i && (sticks.mode === 1 || sticks.mode === 3);
      sticks.touch(i === 1, settle(x), held ? y : settle(y));
      display();
    }
    el.onpointerdown = (e) => {
      if (pointers[i] !== null) return;
      pointers[i] = e.pointerId;
      anchors[i] = null;
      el.setPointerCapture(e.pointerId);
      move(e);
    };
    el.onpointermove = move;
    el.onpointerup = (e) => {
      if (e.pointerId === pointers[i]) end(i, false);
    };
    el.onpointercancel = el.onlostpointercapture = (e) => {
      if (e.pointerId === pointers[i]) end(i, true);
    };
  });
  function center() {
    if (sticks.mode === 1 || sticks.mode === 3) {
      pointers[0] = null;
      sticks.left = false;
    } else if (sticks.mode === 0) {
      pointers[1] = null;
      sticks.right = false;
    }
    sticks.center(!sim.armed);
    display();
  }
  function clear() {
    pointers.fill(null);
    anchors.fill(null);
    sticks.reset();
    for (const k in digital) digital[k] = 0;
    display();
  }
  zero.onclick = center;
  display();
  return {
    configure,
    get idleThrottle() {
      return stickThrottle(0, sticks.curve, sim.trim);
    },
    clear,
    center,
    peek: () => ({ roll: sticks.roll, pitch: sticks.pitch }),
    read(pad, keys, elapsed) {
      const preset = sim.o.response;
      const rise = preset === 0 ? 0.12 : preset === 1 ? 0.08 : 0;
      // Ramp digital rotation keys on press only. Release is immediate.
      for (const k in digital) {
        const x = keys[k];
        if (!rise || !x || k === "lift") digital[k] = x;
        else {
          const start = Math.max(0, x * digital[k]);
          digital[k] = x * Math.min(1, start + elapsed / rise);
        }
      }
      const out = sticks.read(pad, digital, elapsed);
      // Betaflight, INAV and ArduPilot bring their own rates and expo.
      const own = !!(sim.o.bf || sim.o.altTune), curve = own && preset === 1 ? 2 : preset;
      out.roll = responseCurve(out.roll, curve);
      out.pitch = responseCurve(out.pitch, curve);
      out.yaw = responseCurve(out.yaw, curve);
      display();
      return out;
    },
    dispose() {
      clear();
      zero.onclick = null;
      for (const el of elements)
        el.onpointerdown =
          el.onpointermove =
          el.onpointerup =
          el.onpointercancel =
          el.onlostpointercapture =
            null;
    },
  };
}
