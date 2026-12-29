// Feedback is a presentation effect. Never feed actuator state or wall time
// back into the solver. These envelopes are game design, not force estimates.
export const defaultStrength = 75;
export const testCue = { strong: 0.8, weak: 0.6, duration: 220 };

export function flightCue(speed, incident, water = false) {
  if (water) return { strong: 0.85, weak: 0.48, duration: 250 };
  const damage = incident?.kind === "impact";
  const fault = incident?.kind === "fault" ? incident.loss : 0;
  if (damage) speed = Math.max(speed, incident.speed);
  if (!(speed > 0 || fault > 0)) return null;
  const hit = Math.min(1, speed / 16);
  if (fault > hit) {
    // A brief, high-frequency shudder, longer for a failed rotor.
    return {
      strong: 0.22 + 0.42 * fault,
      weak: 0.65 + 0.35 * fault,
      duration: Math.round(110 + 130 * fault),
    };
  }
  // Light taps favor the small motor. Impacts that cause wear add a rasp.
  return {
    strong: 0.12 + 0.88 * hit,
    weak: Math.min(1, 0.27 + 0.47 * hit + (damage ? 0.26 : 0)),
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
      !(this.texture && !cue.texture) &&
      peak < this.peak + 0.12 &&
      !(cue.strong === 1 && this.peak < 1)
    )
      return false;
    try {
      const output = actuator(p);
      if (!output) return false;
      const strong = (cue.strong * strength) / 100,
        weak = (cue.weak * strength) / 100,
        duration = cue.duration;
      this.until = now + Math.max(95, duration);
      this.peak = peak;
      this.texture = !!cue.texture;
      let result;
      if (output.native) {
        const api = globalThis.ApexInput;
        this.cancel = () => api.stopRumble(p.index);
        result = api.rumble(
          p.index,
          Math.round(255 * strong),
          Math.round(255 * weak),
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
    if (wake < 0.12) return null;
    const load = Math.min(1, s.thrustVector.length() / (s.mass * 9.80665));
    if (load < 0.08) return null;
    const magnitude = wake * Math.sqrt(load);
    this.next = s.t + 0.32 - 0.19 * magnitude;
    return {
      texture: true,
      strong: 0.07 + 0.32 * magnitude,
      weak: 0.16 + 0.56 * magnitude,
      duration: Math.round(23 + 49 * magnitude),
    };
  }
}
