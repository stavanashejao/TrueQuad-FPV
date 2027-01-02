// ArduCopter FLIP mode: 400 °/s with a burst of throttle up to 45°, less
// throttle on the way round, then back to level. Gives up after 2.5 seconds.
const turn = 400 * Math.PI / 180;
export function startFlip(sim, input = {}) {
  if (sim.flip || !sim.armed || sim.landed || sim.turtle) return "Lift off before a flip";
  if (sim.up.y < 0.7) return "Level out before a flip";
  const sideways = Math.abs(input.roll || 0) >= Math.abs(input.pitch || 0);
  const push = sideways ? input.roll : input.pitch;
  sim.flip = {
    axis: sideways ? 2 : 0, sign: push < 0 ? 1 : -1,
    since: sim.t, stage: 0, turned: 0, power: sim.trim,
    rates: [0, 0, 0],
  };
  return null;
}
export function flyFlip(sim, step, h) {
  const q = sim.flip, o = sim.o;
  if (!q) return step(null);
  const body = q.axis === 2 ? sim.w.z : sim.w.x;
  q.turned += body * q.sign * h;
  if (q.stage === 0 && q.turned > Math.PI / 4) q.stage = 1;
  if (q.stage === 1 && q.turned > 1.5 * Math.PI) q.stage = 2;
  if (sim.t - q.since > 2.5 || (q.stage === 2 && sim.up.y > 0.985 && sim.w.length() < 1.5)) {
    sim.flip = null;
    sim.hold.reset();
    return step(null);
  }
  const { assist, aid, hold } = o;
  Object.assign(o, q.stage < 2 ? { assist: false, aid: 0, hold: 0 } : { assist: true, aid: 0, hold: 2 });
  q.rates.fill(0);
  if (q.stage < 2) q.rates[q.axis] = q.sign * turn;
  else q.rates = null;
  try {
    step({ roll: 0, pitch: 0, yaw: 0, lift: 0,
      throttle: q.stage === 0 ? Math.min(1, q.power + 0.2) : Math.max(0, q.power - 0.24) });
  } finally {
    Object.assign(o, { assist, aid, hold });
    if (q.stage === 2) q.rates = [0, 0, 0];
  }
}
