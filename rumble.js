// Feedback is a presentation effect. Never feed actuator state or wall time
// back into the solver. These envelopes are game design, not force estimates.
export const defaultStrength = 100;
export const testCue = { strong: 0.8, weak: 0.6, duration: 220 };

export function flightCue(speed, incident, water = false) {
  if (water) return { strong: 1, weak: 1, duration: 250 };
  const damage = incident?.kind === "impact";
  const fault = incident?.kind === "fault" ? incident.loss : 0;
  if (damage) speed = Math.max(speed, incident.speed);
  if (!(speed > 0 || fault > 0)) return null;
  const hit = Math.min(
    1,
    Math.sqrt(speed / 16) + (damage ? 0.28 * Math.sqrt(incident.loss || 0) : 0),
  );
  if (fault > hit) {
    // A brief, high-frequency shudder, longer for a failed rotor.
    return {
      strong: 0.18 + 0.82 * fault,
      weak: 0.65 + 0.35 * fault,
      duration: Math.round(110 + 130 * fault),
    };
  }
  // Light taps favor the small motor. Impacts that cause wear add a rasp.
  return {
    strong: 0.12 + 0.88 * hit,
    weak: Math.min(1, 0.2 + 0.8 * hit + (damage ? 0.1 : 0)),
    duration: Math.round(45 + 190 * hit + (damage ? 50 : 0)),
  };
}

function actuator(p) {
  if (!p || p.connected === false) return null;
  // Native input indices and browser indices are separate namespaces.
  if (p.rumbleMotors !== undefined) {
    if (
      p.rumbleMotors > 0 &&
      typeof globalThis.ApexInput?.rumble === "function"
    )
      return {
        type: p.rumbleMotors > 1 ? "Dual motor" : "Single motor",
        native: true,
      };
    return null;
  }
  const a = p.vibrationActuator;
  if (
    typeof a?.playEffect === "function" &&
    (!a.effects || a.effects.includes("dual-rumble"))
  )
    return { type: "Dual rumble", dual: a };
  const mono = typeof a?.pulse === "function" ? a : p.hapticActuators?.[0];
  return typeof mono?.pulse === "function" ? { type: "Pulse", mono } : null;
}

export function rumbleType(p) {
  try {
    return actuator(p)?.type ?? "";
  } catch {
    return "";
  }
}

export class Rumble {
  until = 0;
  peak = 0;
  cancel = null;
  texture = false;

  stop() {
    this.until = this.peak = 0;
    const cancel = this.cancel;
    this.cancel = null;
    try {
      Promise.resolve(cancel?.()).catch(() => {});
    } catch {
      // The pad may have disappeared before the disconnect event.
    }
  }

  async play(p, strength, cue, now = performance.now()) {
    if (
      !cue ||
      !Number.isFinite(cue.strong + cue.weak + cue.duration) ||
      !(strength > 0 && strength <= 100) ||
      globalThis.document?.hidden
    )
      return false;
    // Contact persists across many 480 Hz ticks. Let the pulse finish unless
    // a considerably bigger hit or a crash supersedes it.
    const peak = Math.max(cue.strong, cue.weak);
    if (
      cue !== testCue &&
      now < this.until &&
      (cue.texture
        ? !this.texture || peak < this.peak + 0.12
        : !this.texture && peak < this.peak + 0.12 &&
          !(cue.strong === 1 && this.peak < 1))
    )
      return false;
    try {
      const output = actuator(p);
      if (!output) return false;
      const strong = cue.strong * (strength / 100),
        weak = cue.weak * (strength / 100),
        duration = cue.duration;
      this.until = now + Math.max(cue.texture ? 65 : 95, duration);
      this.peak = peak;
      this.texture = !!cue.texture;
      let result;
      if (output.native) {
        const api = globalThis.ApexInput;
        this.cancel = () => api.stopRumble(p.index);
        result = api.rumble(
          p.index,
          Math.max(1, Math.round(255 * strong)),
          Math.max(1, Math.round(255 * weak)),
          duration,
        );
      } else if (output.dual) {
        const a = output.dual;
        this.cancel = () => a.reset?.();
        result = a.playEffect("dual-rumble", {
          startDelay: 0,
          duration,
          strongMagnitude: strong,
          weakMagnitude: weak,
        });
      } else {
        const a = output.mono;
        this.cancel = () =>
          typeof a.reset === "function" ? a.reset() : a.pulse(0, 0);
        result = a.pulse(Math.max(strong, weak), duration);
      }
      result = await result;
      return result === undefined || result === true || result === "complete";
    } catch {
      // Web permissions, unsupported transports and unplugging can all reject.
      return false;
    }
  }
}

// Use one output by default. An explicitly muted pad must stay muted.
export function handset() {
  try {
    const api = globalThis.ApexInput;
    if (api?.phoneAvailable) {
      if (!api.phoneAvailable()) return null;
      return {
        vibrationActuator: {
          pulse: (level, ms) =>
            api.phonePulse(Math.max(1, Math.round(level * 255)), ms),
          reset: () => api.cancelPhone(),
        },
      };
    }
    const nav = globalThis.navigator;
    if (typeof nav?.vibrate === "function")
      return {
        vibrationActuator: {
          pulse: (level, ms) =>
            nav.vibrate(Math.max(10, Math.round(ms * level))),
          reset: () => nav.vibrate(0),
        },
      };
  } catch {}
  return null;
}

// Sample simulated aerodynamics at solver time. Leave a quiet interval
// between gusts so a continuous descent never becomes one long vibration.
export class AirFeedback {
  next = 0;
  sample(s) {
    if (s.t < this.next) return null;
    this.next = s.t + 0.025;
    if (!s.powered || !s.o.wakeOn) return null;
    const wake = Math.min(1, s.fx?.wash || 0);
    if (wake < 0.035) return null;
    const load = Math.min(1, s.thrustVector.length() / (s.mass * 9.80665));
    if (load < 0.08) return null;
    const magnitude = Math.sqrt(wake * load);
    this.next = s.t + 0.27 - 0.15 * magnitude;
    return {
      texture: true,
      strong: 0.08 + 0.92 * magnitude,
      weak: 0.18 + 0.82 * magnitude,
      duration: Math.round(30 + 65 * magnitude),
    };
  }
}

// Short changes in world acceleration are felt as taps. Sample over 25 ms
// rather than differentiating noisy gyro readings on every solver tick.
export class BumpFeedback {
  next = 0;
  quietUntil = 0;
  sample(s, foliage = 0) {
    if (s.t < this.next) return null;
    this.next = s.t + 0.025;
    const a = s.acceleration;
    const jump = this.last ? a.distanceTo(this.last) : 0;
    if (!this.last) this.last = a.clone();
    else this.last.copy(a);
    if (s.t < this.quietUntil) return null;
    const brush = foliage * Math.min(1, s.v.length() / 4);
    if (brush < 0.008 && jump < 0.55) return null;
    const force = Math.min(1, Math.max(brush, jump / 18));
    this.quietUntil = s.t + 0.14;
    return {
      texture: true,
      strong: 0.08 + 0.37 * force,
      weak: 0.18 + 0.47 * force,
      duration: Math.round(26 + force * 39),
    };
  }
}

// Estimate the normal hover tone through the frame oscillator, low-pass and
// sample averaging in frameResponse. Use nominal settings so imbalance, wear
// and loose mounts still come through. This is a haptic noise gate in rad/s.
function hoverFloor(s, step) {
  const hz = s.hoverSpin, ratio = hz / s.f.res, angle = Math.PI * hz * step;
  const gain = 1 / Math.hypot(1 - ratio ** 2, 0.3 * ratio);
  const filtered = Math.abs(Math.sin(angle) / angle) / Math.hypot(1, hz / 155);
  return Math.max(0.00006, 1.35 * 0.04 * (hz / s.maxSpin) ** 2 *
    gain * filtered / Math.SQRT2);
}

// Read all solver ticks: sampling the signed frame signal just once per
// screen refresh can miss vibration entirely. Use changes in local airflow
// to distinguish buffeting from a steady headwind.
export class MotionFeedback {
  constructor(step) {
    this.step = step;
    this.window = Math.round(0.05 / step);
    this.reset();
  }
  reset() {
    this.count = this.energy = this.next = this.peakWind2 = 0;
    this.started = false;
  }
  sample(s) {
    if (!s.powered || s.crashStopped) {
      this.reset();
      return null;
    }
    const wind = s.o.windOn && !s.weather.indoor;
    if (!this.started) {
      this.lastWind ??= s.wind.clone();
      this.lastWind.copy(s.wind);
      this.windOn = wind;
      this.floor = hoverFloor(s, this.step);
      this.started = true;
    }
    // Capture short gusts even when they end within the same window.
    // Use squared distances until the window closes. A toggle re-anchors.
    if (this.windOn !== wind) {
      this.windOn = wind;
      this.lastWind.copy(s.wind);
      this.peakWind2 = 0;
    }
    if (wind) this.peakWind2 = Math.max(this.peakWind2, s.wind.distanceToSquared(this.lastWind));
    if (s.o.vibrationOn) this.energy += s.vibration * s.vibration;
    if (++this.count < this.window) return null;
    const rms = Math.sqrt(this.energy / this.count);
    this.count = this.energy = 0;
    const delta = Math.sqrt(this.peakWind2);
    this.peakWind2 = 0;
    this.lastWind.copy(s.wind);
    this.windOn = wind;
    if (s.t < this.next) return null;
    const frame = s.o.vibrationOn
      ? Math.min(1, Math.max(0, (rms - this.floor) / (0.014 + this.floor)))
      : 0;
    const gust = Math.min(1, Math.max(0, (delta - 0.04) / 1.2));
    if (!(frame > 0 || gust > 0)) return null;
    const buzz = Math.sqrt(frame), buffeting = Math.sqrt(gust);
    const level = Math.max(buzz, buffeting);
    this.next = s.t + 0.21 - 0.13 * level;
    return {
      texture: true,
      strong: 0.07 + 0.93 * Math.max(buffeting, 0.32 * buzz),
      weak: 0.12 + 0.88 * Math.max(buzz, 0.35 * buffeting),
      duration: Math.round(27 + 40 * level),
    };
  }
}
