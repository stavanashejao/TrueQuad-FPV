import { FrameForecast } from "./intelligence/models.js";
// Measured RAF cadence, independent of the 480 Hz simulation. Ask Android
// for a mode but never synthesize callbacks or count a skipped draw as FPS.
export function requestRate(mode) {
  globalThis.ApexDisplay?.prefer(mode === 1 || mode === 3 ? 60 : 120);
}
export function grade(mode) {
  return (
    [
      "",
      " saturate(1.32) contrast(1.075) brightness(1.045)",
      " saturate(1.54) contrast(1.12) brightness(1.05)",
    ][mode] || ""
  );
}
export class Pacer {
  constructor(mode = 0) {
    this.mode = mode;
    this.forecast = new FrameForecast();
    this.scale = 1;
    this.fps = 0;
    this.reset();
  }
  reset() {
    this.forecast.reset();
    this.last = this.start = this.next = this.mirror = -Infinity;
    this.frames = this.fast = this.mid = this.spare = 0;
    this.hz = 60;
    this.overload = this.cooldown = this.fps = 0;
  }
  due(now) {
    if (!Number.isFinite(this.start)) this.start = now;
    const gap = now - this.last;
    this.last = now;
    if (this.mode !== 1 && this.mode !== 3 && gap > 0) {
      if (gap < 9.7 && ++this.fast >= 6) this.hz = 120;
      else if (gap >= 9.7 && gap < 12.6 && ++this.mid >= 8 && this.fast < 6)
        this.hz = 90;
    }
    if (!this.mode && !this.cooldown)
      this.forecast.observe(gap, 1000 / this.hz);
    const period = 1000 / (this.mode === 3 ? 30 : this.mode === 1 || this.cooldown ? 60 : 120);
    // RAF timestamps drift slightly even on a locked panel. Don't skip a
    // real refresh for arriving 1 ms early, then draw twice in quick succession.
    // Keep the phase accumulator for panel rates higher than the chosen cap.
    if (now + Math.max(0.6, period * 0.18) < this.next) return false;
    // Preserve phase at fractional display periods. Skip missed slots.
    this.next = now - this.next > period ? now + period : this.next + period;
    this.frames++;
    const ms = now - this.start;
    if (ms >= 900) {
      this.fps = Math.round((1000 * (this.frames - 1)) / ms);
      const target = this.mode===3 ? 30 : this.cooldown ? 60 : this.hz;
      // Auto gives a struggling high-refresh GPU a longer frame budget
      // before re-probing. Explicit 120 keeps asking for every available draw.
      if (this.cooldown) {
        this.cooldown--;
        if (!this.cooldown) this.hz = 60;
      } else if (
        !this.mode &&
        this.scale <= 0.6 &&
        target > 60 &&
        this.fps < target * 0.8
      ) {
        if (++this.overload >= 3) {
          this.cooldown = 12;
          this.overload = 0;
          this.next = now + 1000 / 60;
        }
      } else this.overload = 0;
      const pressure = this.forecast.stressed();
      if (this.fps < target * 0.88 || (pressure && this.fps < target * 0.97)) {
        this.scale = Math.max(0.6, +(this.scale - 0.1).toFixed(2));
        this.spare = 0;
      } else if (this.fps > target * 0.97 && ++this.spare >= 5) {
        this.scale = Math.min(1, +(this.scale + 0.05).toFixed(2));
        this.spare = 0;
      }
      this.frames = 1;
      this.start = now;
      this.mid = this.fast = 0;
    }
    return true;
  }
  reflection(now, quality) {
    if (!quality || now < this.mirror) return false;
    this.mirror = now + 1000 / ((quality === 2 ? 30 : 20) * this.scale) - 0.6;
    return true;
  }
}
