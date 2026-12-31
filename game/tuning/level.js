// Reduced order teaching models for pid.c and mixer.c. The command frame
// follows TrueQuad (X pitch, Y yaw, Z bank). Goals and rates are in radians.
const rad = Math.PI / 180,
  clip = (x) => Math.max(0, Math.min(1, x));
export class AttitudeAid {
  constructor() {
    this.last = [0, 0, 0];
    this.slope = [0, 0, 0];
    this.blend = 0;
  }
  resetBlend() {
    this.blend = 0;
    this.slope.fill(0);
    // Seed the angle derivative from the first sample in the new mode.
    this.last.fill(null);
  }
  shape(s, target, pitch, roll, e, dt) {
    const c = s.o.bf,
      level = s.o.assist;
    if (!level && s.o.aid === 2) {
      for (const i of [0, 2]) {
        const angle = i === 0 ? e.x : e.z;
        const predicted =
          angle + (s.sensor[i] * c.acro_trainer_lookahead_ms) / 1000;
        const excess = Math.abs(predicted) - c.acro_trainer_angle_limit * rad;
        if (excess > 0 && predicted * target[i] >= 0)
          target[i] =
            -Math.sign(predicted) *
            Math.min(5, (excess * c.acro_trainer_gain) / 10);
      }
      return;
    }
    if (!level && s.o.aid !== 1) return;
    if (!level) {
      const tilt = Math.max(Math.abs(e.x), Math.abs(e.z)) / rad;
      const sticks = Math.max(Math.abs(pitch), Math.abs(roll));
      const fall =
        c.horizon_ignore_sticks === "ON"
          ? 1
          : clip(1 - (sticks * 100) / c.horizon_limit_sticks);
      const mix =
        (clip(1 - tilt / c.horizon_limit_degrees) *
          fall *
          c.horizon_level_strength) /
        100;
      this.blend = Math.min(
        mix,
        this.blend +
          (mix - this.blend) *
            (1 - Math.exp((-1000 * dt) / c.horizon_delay_ms)),
      );
    }
    // In YXZ order, world up in the body frame is Rz(-bank) Rx(-pitch) Y.
    // Use the actual attitude during a turn, including stick release.
    const yaw = target[1],
      cosPitch = Math.cos(e.x),
      ref = c.angle_earth_ref / 100,
      limit = c.angle_limit * rad;
    for (const i of [0, 2]) {
      if (i === 0 && c.level_race_mode === "ON") continue;
      const goal = -limit * (i === 0 ? pitch : roll);
      this.slope[i] +=
        (1 - Math.exp((-1000 * dt) / c.angle_feedforward_smoothing_ms)) *
        ((goal - (this.last[i] ?? goal)) / dt - this.slope[i]);
      this.last[i] = goal;
      const angle = i === 0 ? e.x : e.z;
      const cross = i === 0 ? cosPitch * Math.sin(e.z) : -Math.sin(e.x);
      const correction =
        (this.slope[i] * c.angle_feedforward) / 100 + yaw * cross * ref;
      const rate =
        (level ? target[i] : ((goal - angle) * c.angle_p_gain) / 10) +
        correction;
      target[i] +=
        (level ? 1 : this.blend) *
        (Math.max(-8, Math.min(8, rate)) - target[i]);
    }
    target[1] *=
      1 -
      (level ? 1 : this.blend) *
        ref *
        (1 - cosPitch * Math.cos(e.z));
  }
}
export function landing(c, throttle, sticks, speed) {
  return Math.max(
    c.ez_landing_limit / 100,
    throttle,
    c.ez_landing_threshold ? clip((sticks * 50) / c.ez_landing_threshold) : 0,
    c.ez_landing_speed ? clip((speed * 5) / c.ez_landing_speed) : 0,
  );
}
