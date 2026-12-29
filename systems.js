// Lumped electrical equivalent with polarization and first-order heat exchange.
// All R, heat capacities and losses here are synthetic comparison parameters.
const clip = (x, a, b) => Math.max(a, Math.min(b, x));
export class Power {
  constructor(s, ambient) {
    this.ambient = ambient;
    this.pack = ambient;
    this.temp = new Float64Array(4).fill(ambient);
    this.polar = 0;
    this.speeds = s.rps.slice();
    this.losses = new Float64Array(4);
    this.rotorPower = new Float64Array(4);
    this.torque = new Float64Array(4);
    this.friction = new Float64Array(4);
    this.limited = false;
  }
  motor(s, i, desired, max, h) {
    const o = s.o;
    const spread = [-1, 0.4, 1, -0.4][i] * o.motorSpread * 0.01;
    const wear = s.motorDamage[i];
    const bearing = (i === 0 ? o.bearing / 100 : 0) + wear;
    const hot = o.heatOn ? clip(1 - (this.temp[i] - 70) * 0.005, 0.55, 1) : 1;
    // Quasi-static shaft power ceiling for a per-channel ESC current budget.
    // Transient acceleration current is still reflected in pack sag.
    const maxPower = s.hw
      ? s.hw.p.esc.current *
        (1 - 0.85 * s.ledger.esc[0]) *
        s.volts *
        o.efficiency *
        0.01
      : Infinity;
    const powerCap = s.hw
      ? Math.cbrt(maxPower / (s.cp * s.rho * s.d ** 5))
      : Infinity;
    const limit =
      Math.min(max, powerCap) *
      (1 + spread) *
      hot *
      (1 - 0.06 * bearing) *
      (1 - wear);
    if ((wear > 0 || powerCap < max) && desired > limit) s.clipped = true;
    const command = clip(
      desired * (1 + spread) * (1 - wear),
      (s.tune?.idle ?? 0.045) * limit,
      limit,
    );
    this.speeds[i] +=
      (command - this.speeds[i]) *
      (o.esc ? 1 - Math.exp(-h / (o.esc * 0.001)) : 1);
    const tau =
      s.tau *
      (command < s.rps[i] ? o.brake / 100 : 1) *
      (1 + wear * 0.65) *
      (1 - 0.5 * s.damage[i]);
    const next =
      s.rps[i] +
      (Math.min(this.speeds[i], limit) - s.rps[i]) * (1 - Math.exp(-h / tau));
    this.friction[i] = bearing * 0.06;
    return s.powered ? next : 0;
  }
  load(s, i, torque, rotation, previous, h, moment = s.propInertia) {
    const w = rotation * Math.PI * 2,
      old = previous * Math.PI * 2;
    const shaft = torque * w;
    const kinetic = (0.5 * moment * (w * w - old * old)) / h;
    const friction = this.friction[i] * shaft;
    const useful = Math.max(0, shaft + kinetic);
    this.torque[i] =
      torque + (moment * (w - old)) / h + torque * this.friction[i];
    this.rotorPower[i] = (useful + friction) / (s.o.efficiency * 0.01);
    this.losses[i] = this.rotorPower[i] - useful;
  }
  update(s, h) {
    const { f, o } = s;
    const resistance = o.sagOn
      ? o.resistance * 0.001 * f.cells * (1 + (s.ledger?.pack[0] ?? 0))
      : 0;
    const demand = this.rotorPower.reduce((a, b) => a + b, s.hw?.watts ?? 0);
    const open = f.cells * (3.45 + 0.75 * s.energy) - this.polar;
    // Solve (Vopen - I R) (I - Ibase) = requested watts on the high-voltage branch.
    const available = open - 1.3 * resistance;
    const disc = available ** 2 - 4 * resistance * demand;
    this.limited = disc < 0;
    s.volts = (available + Math.sqrt(Math.max(0, disc))) / 2;
    s.amps =
      1.3 + (this.limited ? available / (2 * resistance) : demand / s.volts);
    this.polar +=
      (1 - Math.exp(-h / 0.85)) * (0.25 * resistance * s.amps - this.polar);
    s.energy = Math.max(
      0,
      s.energy - (s.amps * h) / (3.6 * f.capacity * o.capacity * 0.01),
    );
    if (o.heatOn) {
      const cooling = 0.55 + 0.03 * s.air.length();
      this.pack +=
        (h *
          (s.amps ** 2 * resistance - cooling * (this.pack - this.ambient))) /
        (f.capacity * 0.12);
      for (let i = 0; i < 4; i++)
        this.temp[i] +=
          (h * (this.losses[i] - cooling * (this.temp[i] - this.ambient))) /
          (f.mass * 0.024);
    }
  }
}
export class InputQueue {
  constructor() {
    this.samples = [];
    this.last = {};
    this.seed = 5301;
  }
  read(input, t, o) {
    if (!o.rcLag && !o.jitter) return input;
    this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
    const due = t + 0.001 * (o.rcLag + (o.jitter * this.seed) / 4294967296);
    this.samples.push({ due, input: { ...input } });
    while (this.samples[0]?.due <= t + 1e-9)
      this.last = this.samples.shift().input;
    return this.last;
  }
}
