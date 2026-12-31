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
    this.slowRun = 0;
    this.frames = this.spare = 0;
    this.spanStart = -Infinity;
    this.samples = 0;
    this.panel = 0;
    this.hz = 60;
    this.overload = this.cooldown = this.fps = 0;
  }
  due(now) {
    if (!Number.isFinite(this.start)) this.start = now;
    const gap = now - this.last;
    this.last = now;
    // Long stalls can make the one-second window wait several seconds for
    // four resize events. Require sustained pressure and ignore a lone hitch.
    const budget = this.mode === 3 ? 1000 / 30 : 1000 / 60;
    this.slowRun =
      Number.isFinite(gap) && gap > budget * 1.8 ? this.slowRun + 1 : 0;
    if (this.slowRun === 6 && this.scale > 0.7) {
      this.scale = 0.7;
      this.spare = 0;
    }
    // A short interval following a late callback is not evidence of a
    // faster panel. Measure elapsed time over a complete sample window.
    if (!Number.isFinite(this.spanStart)) this.spanStart = now;
    else if (++this.samples === 16) {
      this.panel = 16000 / Math.max(1, now - this.spanStart);
      this.spanStart = now;
      this.samples = 0;
      if (this.mode !== 1 && this.mode !== 3 && !this.cooldown)
        this.hz =
          this.panel > 104
            ? 120
            : this.panel > 77
              ? 90
              : this.panel >= 56 && this.panel <= 64
                ? 60
                : this.hz;
    }
    if (!this.mode && !this.cooldown)
      this.forecast.observe(gap, 1000 / this.hz);
    const period =
      1000 /
      (this.mode === 3 ? 30 : this.mode === 1 || this.cooldown ? 60 : 120);
    // RAF timestamps drift slightly even on a locked panel. Don't skip a
    // real refresh for arriving 1 ms early, then draw twice in quick succession.
    // Keep the phase accumulator for panel rates higher than the chosen cap.
    // At or below the cap, accept every callback, including fractional
    // refresh rates such as 119.88 Hz. Keep phase when downsampling.
    const native = this.panel > 0 && this.panel <= 1040 / period;
    if (!native && now + Math.max(0.6, period * 0.18) < this.next) return false;
    this.next =
      native || now - this.next > period * 2
        ? now + period
        : this.next + period;
    this.frames++;
    const ms = now - this.start;
    if (ms >= 900) {
      this.fps = Math.round((1000 * (this.frames - 1)) / ms);
      const target = this.mode === 3 ? 30 : this.cooldown ? 60 : this.hz;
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
    }
    return true;
  }
  reflection(now, quality) {
    if (!quality || now < this.mirror) return false;
    this.mirror = now + 1000 / ((quality === 2 ? 30 : 20) * this.scale) - 0.6;
    return true;
  }
}
