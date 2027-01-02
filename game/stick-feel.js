// Between two display frames the flight model runs about eight steps. Spread
// each thumb movement over them, so the aircraft sees a moving stick and not a
// staircase. The last step of a frame always reaches the newest position.
const keys = ["roll", "pitch", "yaw", "lift", "throttle"];
// No gimbal or thumb crosses half its travel faster than about 35 ms. This also
// gives a released stick the short snap back of a real spring.
export const fastest = 28;
export class StickMotion {
  constructor(h = 1 / 480) {
    this.limit = fastest * h;
    this.now = { roll: 0, pitch: 0, yaw: 0, lift: 0, throttle: undefined };
    this.reset();
  }
  reset() {
    this.goal = null;
    this.steps = 0;
  }
  aim(input, steps) {
    if (!this.goal) Object.assign(this.now, input);
    this.goal = input;
    this.steps = steps;
  }
  next() {
    const part = this.steps > 1 ? 1 / this.steps : 1;
    if (this.steps > 1) this.steps--;
    for (const k of keys) {
      const to = this.goal[k], from = this.now[k];
      this.now[k] = to === undefined || from === undefined ? to
        : from + Math.max(-this.limit, Math.min(this.limit, (to - from) * part));
    }
    return this.now;
  }
}
