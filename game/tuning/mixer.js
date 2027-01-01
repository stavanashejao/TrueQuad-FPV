// Quad X, clockwise from front left, +X right, -Z forward. See RESPONSE.md.
import { xs, zs } from "../damage.js";
import { clamp } from "./profile.js";
import { landing } from "./level.js";
export const spin = [1, -1, 1, -1];

export function copterThrust(c, speed) {
  const u = clamp((speed - c.MOT_SPIN_MIN) / (c.MOT_SPIN_MAX - c.MOT_SPIN_MIN));
  return u * (1 - c.MOT_THST_EXPO * (1 - u));
}
export function copterDrive(c, thrust) {
  const t = clamp(thrust),
    e = c.MOT_THST_EXPO;
  // Rationalized quadratic root avoids cancellation near expo=0.
  const u =
    t === 0 ? 0 : (2 * t) / (1 - e + Math.sqrt((1 - e) ** 2 + 4 * e * t));
  return c.MOT_SPIN_MIN + (c.MOT_SPIN_MAX - c.MOT_SPIN_MIN) * u;
}
// Map a hover motor command back to receiver stick travel once at setup.
// Work through the same static curves as manual flight. The live filters,
// dynamic idle, sag protection and RPM limiting still act during flight.
export function hoverInput(drive, tune, alt) {
  if (!tune && !alt) return drive;
  const idle = tune?.idle ?? alt?.idle ?? 0;
  const target = alt?.ap
    ? copterThrust(alt.c, drive)
    : clamp((drive - idle) / (1 - idle));
  const output = tune
    ? (x) => tune.motor(tune.throttle(tune.receiverThrottle(x), true))
    : (x) => alt.throttle(x, true);
  let low = 0, high = 1;
  const start = output(low), end = output(high);
  if (start === end) return 0;
  const rising = end > start;
  if (rising ? target <= start : target >= start) return low;
  // At a clipped limit use the first pulse that reaches the plateau.
  // Keep the lower stick range usable even on an underpowered build.
  const goal = rising ? Math.min(target, end) : Math.max(target, end);
  for (let i = 0; i < 20; i++) {
    const mid = (low + high) / 2;
    if (rising ? output(mid) < goal : output(mid) > goal) low = mid;
    else high = mid;
  }
  return Math.abs(output(low) - goal) <= Math.abs(output(high) - goal)
    ? low : high;
}

export function mixFirmware(s, cmd, direction, deflection) {
  const ex = s.ext;
  ex?.beforeMix(s, cmd, deflection);
  const { tune, alt, mix, outputs } = s,
    c = tune?.c,
    ap = alt?.ap,
    scale = ap ? 0.5 : 1;
  const idle = tune?.idle ?? (ap ? 0 : (alt?.idle ?? 0.045));
  const span = 1 - idle;
  let throttle = s.throttle;
  if (s.autoThrust || s.braking) {
    throttle = ap
      ? copterThrust(alt.c, throttle)
      : clamp((throttle - idle) / span);
    if (tune && c.thrust_linear) {
      // Invert the monotone normalization for the assisted hover demand.
      let l = 0,
        r = 1;
      for (let i = 0; i < 16; i++) {
        const x = 0.5 * (l + r);
        if (tune.motor(x) < throttle) l = x;
        else r = x;
      }
      throttle = 0.5 * (l + r);
    }
  }
  let allowed = 1;
  for (let i = 0; i < 4; i++) {
    mix[i] = (-zs[i] * cmd[0] + xs[i] * cmd[2]) * scale;
    if (ap) {
      const at = 0.5 + mix[i];
      allowed = Math.min(
        allowed,
        2 * Math.max(0, spin[i] * cmd[1] > 0 ? 1 - at : at),
      );
    }
  }
  if (ap) allowed = Math.max(allowed, alt.c.MOT_YAW_HEADROOM * 0.001);
  // Assisted thrust is a force request. Adding ±yaw in motor-speed
  // space increases mean squared speed by yaw², even before clipping.
  // Preserve that thrust budget and leave room for bank/pitch corrections.
  // Copter already mixes in thrust units and has its own yaw headroom.
  s.yawLimited = 0;
  if (!ap && s.autoThrust && cmd[1]) {
    const factor = alt ? 1 : span;
    const drive = idle + span * throttle;
    let floor = idle,
      ceiling = 1;
    for (let i = 0; i < 4; i++) {
      if (spin[i] * direction * cmd[1] < 0)
        floor = Math.max(floor, idle - mix[i] * factor);
      else ceiling = Math.min(ceiling, 1 - mix[i] * factor);
    }
    // Solve sqrt(drive² - y²) - y >= floor. Use a conservative
    // upper bound for the faster pair near full drive.
    const room = Math.max(
      0,
      Math.min(
        ceiling - drive,
        (Math.sqrt(Math.max(0, 2 * drive * drive - floor * floor)) - floor) / 2,
      ),
    );
    allowed = room / factor;
    const y = Math.min(room, Math.abs(cmd[1]) * factor);
    throttle = clamp(
      (Math.sqrt(Math.max(0, drive * drive - y * y)) - idle) / span,
    );
    if (Math.abs(cmd[1]) > allowed) s.yawLimited = Math.sign(cmd[1]);
  }
  const yaw = ap || s.yawLimited ? clamp(cmd[1], -allowed, allowed) : cmd[1];
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i < 4; i++) {
    mix[i] += spin[i] * direction * yaw * scale;
    if (alt && !ap) mix[i] /= span;
    low = Math.min(low, mix[i]);
    high = Math.max(high, mix[i]);
  }
  s.mixRange = high - low;
  if (c?.mixer_type === "LINEAR" || c?.mixer_type === "DYNAMIC") {
    const tilt = 1 - 2 * throttle;
    low = Infinity;
    high = -Infinity;
    for (let i = 0; i < 4; i++) {
      mix[i] +=
        tilt *
        (c.mixer_type === "LINEAR" ? 0.5 * s.mixRange : Math.abs(mix[i]));
      low = Math.min(low, mix[i]);
      high = Math.max(high, mix[i]);
    }
  }
  let gain = 1 / Math.max(1, s.mixRange);
  if (c?.mixer_type === "EZLANDING" && low < 0) {
    const bound = landing(
      c,
      throttle,
      deflection,
      s.hw?.p.gps.g ? s.v.length() : 0,
    );
    gain = Math.min(gain, bound / -low);
  }
  let common = clamp(throttle, -low * gain, 1 - high * gain);
  if (alt && !ap) {
    const floor = Math.min(s.mixRange * 0.5, 0.335);
    common = clamp(
      throttle,
      floor,
      Math.max(1 - s.mixRange * 0.5, floor + 0.665),
    );
  }
  if (ap && ex?.mixing) {
    const priority = s.autoThrust
      ? deflection > 0.1
        ? ex.c.ATC_THR_MIX_MAX
        : ex.c.ATC_THR_MIX_MIN
      : ex.c.ATC_THR_MIX_MAN;
    if (common > throttle) common = throttle + (common - throttle) * priority;
  } else if (ex?.airEnabled && !ex.airmode) common = throttle;
  s.clipped = gain < 1 || yaw !== cmd[1] || Math.abs(common - throttle) > 1e-6;
  for (let i = 0; i < 4; i++) {
    const raw = common + gain * mix[i],
      u = clamp(raw);
    if (Math.abs(raw - u) > 1e-6) s.clipped = true;
    outputs[i] = ap
      ? alt.slew(outputs[i], copterDrive(alt.c, u))
      : idle + span * (tune ? tune.motor(u) : u);
  }
}
