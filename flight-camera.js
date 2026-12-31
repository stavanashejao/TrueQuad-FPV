import { Quaternion, Vector3 } from "three";
import { fields } from "./settings.js";

export const lensFields = fields.filter(([key]) =>
  ["tilt", "fov", "video", "cameraVib", "blur"].includes(key),
);
export function videoDelay(vtx,goggles=0) {
  if(goggles===1 && vtx?.n3Delay)return vtx.n3Delay;
  return vtx?.delay ?? 3; // Analog loaner, milliseconds.
}
export function cameraSettings(raw, fallback) {
  const result = {
    view: raw.view === 0 || raw.view === 1 ? raw.view : fallback.view,
  };
  for (const [key, , , def, min, max] of lensFields) {
    const value = Number.isFinite(raw[key]) ? raw[key] : (fallback[key] ?? def);
    result[key] = Math.min(max, Math.max(min, value));
  }
  return result;
}

// Preserve yaw when pitching through vertical. Integrate the world-up
// component of each short rotation and reconcile with the horizontal nose
// only when upright. A pure flip or roll never turns the chase camera around.
export class PoseBuffer {
  constructor(s, dt) {
    this.dt = dt;
    this.n = Math.ceil(0.15 / dt) + 3;
    this.frames = Array.from({ length: this.n }, () => ({
      p: new Vector3(),
      q: new Quaternion(),
      vibration: 0,
      heading: 0,
    }));
    this.index = 0;
    this.delta = new Quaternion();
    this.last = new Quaternion();
    this.heading = 0;
    this.vibration = 0;
    const { x, y, z, w } = s.q;
    const initial = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
    for (const pose of this.frames) {
      pose.p.copy(s.p);
      pose.q.copy(s.q);
      pose.vibration = s.vibration || 0;
      pose.heading = initial;
    }
  }
  push(s) {
    const old = this.frames[this.index];
    this.index = (this.index + 1) % this.n;
    const pose = this.frames[this.index];
    pose.p.copy(s.p);
    pose.q.copy(s.q);
    pose.vibration = s.vibration;
    const d = this.delta.copy(s.q).multiply(this.last.copy(old.q).invert());
    // Log of the shortest quaternion increment projected onto world Y.
    const length = Math.sqrt(d.x * d.x + d.y * d.y + d.z * d.z);
    const scale =
      length > 1e-9 ? (2 * Math.atan2(length, Math.abs(d.w))) / length : 2;
    const predicted = old.heading + scale * (d.w < 0 ? -d.y : d.y);
    const { x, y, z, w } = s.q;
    const up = 1 - 2 * (x * x + z * z);
    const heading = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
    const err = heading - predicted;
    const weight = Math.max(0, (up - 0.35) / 0.65);
    pose.heading =
      predicted +
      Math.atan2(Math.sin(err), Math.cos(err)) *
        (1 - Math.exp(-this.dt * 10 * weight));
  }
  sample(p, q, fraction, delayMs = 0) {
    // One integration step of interpolation latency, plus exact video delay.
    const offset =
      1 -
      Math.min(1, Math.max(0, fraction)) +
      (Math.min(150, Math.max(0, delayMs)) * 0.001) / this.dt;
    const ticks = Math.floor(offset);
    const i = (this.index + this.n - ticks) % this.n;
    const b = this.frames[i],
      a = this.frames[(i + this.n - 1) % this.n],
      mix = offset - ticks;
    p.lerpVectors(b.p, a.p, mix);
    q.slerpQuaternions(b.q, a.q, mix);
    this.vibration = b.vibration + mix * (a.vibration - b.vibration);
    this.heading = b.heading + mix * (a.heading - b.heading);
  }
}

// Limit the change in receiver buffering to a fraction of elapsed flight
// time. A sudden quality change must never play the pose history backwards.
export function bufferDelay(previous, target, seconds) {
  const elapsed = Math.max(0, seconds);
  return previous + Math.max(-200 * elapsed, Math.min(300 * elapsed, target - previous));
}
