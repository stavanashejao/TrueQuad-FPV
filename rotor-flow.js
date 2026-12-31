// Dimensionless unsteady incompressible flow in a closed box. Length R,
// speed |Omega|R, time 1/|Omega|. Each positive MAC face is stored with
// its negative-side cell. One ghost cell on each side, fixed normal flux.
// Synthetic tapered helical plates. Runs only on explicit lab request.
const tau = 2 * Math.PI;
const clip = (v) => Math.max(0, Math.min(1, v));
export class RotorFlow {
  constructor({ size = 24, blades = 3, pitchRatio = 0.8, speed = 1 } = {}) {
    if (
      ![24, 36, 48].includes(size) ||
      ![2, 3, 4].includes(blades) ||
      !Number.isFinite(pitchRatio) ||
      Math.abs(pitchRatio) > 2 ||
      !Number.isFinite(speed) ||
      Math.abs(speed) > 1
    )
      throw new RangeError("Invalid rotor study");
    this.n = size;
    this.pitch = pitchRatio / Math.PI;
    this.blades = blades;
    this.speed = speed;
    this.dx = 3.2 / size;
    this.steps = 6 * size;
    this.dt = tau / this.steps;
    this.tick = 0;
    this.re = 160;
    const m = size + 2,
      length = m ** 3;
    this.strides = [1, m, m * m];
    const field = () => new Float64Array(length);
    this.velocity = [field(), field(), field()];
    this.next = [field(), field(), field()];
    this.p = field();
    this.rhs = field();
    this.mask = field();
    this.normal = [field(), field(), field()];
    this.before = this.after = 0;
  }
  // Smooth signed-distance indicator for the hub and each blade.
  // At positive pitch the leading edge (+tangent) sits above the disc.
  rasterize(theta) {
    const { n, dx, pitch, blades, mask } = this,
      c = (n + 1) / 2,
      m = n + 2;
    mask.fill(0);
    for (let b = 0; b < blades; b++) {
      const angle = theta + (tau * b) / blades;
      const cos = Math.cos(angle),
        sin = Math.sin(angle);
      for (let k = 1; k <= n; k++)
        for (let i = 1; i <= n; i++) {
          const x = (i - c) * dx,
            z = (k - c) * dx;
          const r = x * cos + z * sin,
            u = z * cos - x * sin;
          if (r < -0.26 || r > 1 + dx || Math.abs(u) > 0.22 + dx) continue;
          const radius = Math.max(0.16, r);
          const length = Math.hypot(radius, pitch);
          const chord = 0.18 - 0.06 * radius;
          const hub = Math.hypot(x, z) - 0.16;
          for (let j = Math.ceil(c - 0.4 / dx); j <= c + 0.4 / dx; j++) {
            const y = (j - c) * dx,
              idx = i + m * (j + m * k);
            const across = (u * radius + y * pitch) / length;
            const normal = (y * radius - u * pitch) / length;
            const dist = Math.max(
              0.1 - r,
              r - 1,
              Math.abs(across) - chord,
              Math.abs(normal) - 0.047,
            );
            const cylinder = Math.max(hub, Math.abs(y) - 0.095);
            const d = Math.min(dist, cylinder);
            const weight = clip(0.5 - d / dx);
            if (weight <= mask[idx]) continue;
            mask[idx] = weight;
            if (cylinder < dist) {
              const side = hub > Math.abs(y) - 0.095;
              this.normal[0][idx] = side ? x / (hub + 0.16) : 0;
              this.normal[1][idx] = side ? 0 : Math.sign(y);
              this.normal[2][idx] = side ? z / (hub + 0.16) : 0;
              continue;
            }
            this.normal[0][idx] = (pitch * sin) / length;
            this.normal[1][idx] = radius / length;
            this.normal[2][idx] = (-pitch * cos) / length;
          }
        }
    }
  }
  predict() {
    const { n, dx, dt, velocity: vel, strides, next, mask, speed } = this;
    const m = n + 2,
      mm = m * m,
      c = (n + 1) * 0.5,
      adv = dt / dx,
      diff = adv / (this.re * dx);
    for (let a = 0; a < 3; a++) {
      const f = vel[a],
        out = next[a],
        h = strides[a];
      const nx = n - (a === 0),
        ny = n - (a === 1),
        nz = n - (a === 2);
      for (let k = 1; k <= nz; k++)
        for (let j = 1; j <= ny; j++)
          for (let i = 1; i <= nx; i++) {
            const l = i + m * j + mm * k;
            const t = f[l];
            // Interpolate cross-components to the face. First order upwind
            // convection, centered viscous term, implicit Brinkman penalty.
            const x =
              a === 0
                ? t
                : 0.25 *
                  (vel[0][l] +
                    vel[0][l - 1] +
                    vel[0][l + h] +
                    vel[0][l + h - 1]);
            const y =
              a === 1
                ? t
                : 0.25 *
                  (vel[1][l] +
                    vel[1][l - m] +
                    vel[1][l + h] +
                    vel[1][l + h - m]);
            const z =
              a === 2
                ? t
                : 0.25 *
                  (vel[2][l] +
                    vel[2][l - mm] +
                    vel[2][l + h] +
                    vel[2][l + h - mm]);
            const courant =
              adv * (Math.abs(x) + Math.abs(y) + Math.abs(z)) + 6 * diff;
            if (!(courant <= 1))
              throw Error("Flow step exceeded the stability limit");
            const flux =
              Math.abs(x) * (f[l + (x < 0 ? 1 : -1)] - t) +
              Math.abs(y) * (f[l + (y < 0 ? m : -m)] - t) +
              Math.abs(z) * (f[l + (z < 0 ? mm : -mm)] - t);
            const lap =
              f[l + 1] +
              f[l - 1] +
              f[l + m] +
              f[l - m] +
              f[l + mm] +
              f[l - mm] -
              6 * t;
            const u = t + adv * flux + diff * lap;
            out[l] = u;
          }
    }
    // Volume penalty on the normal slip at each cell. Spread corrections
    // to both incident faces, adjoint to the face averaging operator.
    // Tangential slip is permitted on the model plates.
    // Freeze the predicted velocities so cell ordering cannot bias
    // opposite sides of a blade. Reuse the old velocity buffers here.
    for (let i = 0; i < 3; i++) vel[i].set(next[i]);
    const [nx, ny, nz] = this.normal;
    const [u, v, w] = vel;
    for (let k = 1; k <= n; k++)
      for (let j = 1; j <= n; j++)
        for (let i = 1; i <= n; i++) {
          const l = i + m * j + mm * k;
          if (!mask[l]) continue;
          const a = nx[l],
            b = ny[l],
            d = nz[l];
          const du = speed * dx * (c - k) - 0.5 * (u[l] + u[l - 1]);
          const dv = -0.5 * (v[l] + v[l - m]);
          const dw = speed * dx * (i - c) - 0.5 * (w[l] + w[l - mm]);
          const weight = (dt / 0.005) * mask[l];
          const slip =
            ((0.5 * weight) / (1 + weight)) * (a * du + b * dv + d * dw);
          next[0][l] += slip * a;
          next[0][l - 1] += slip * a;
          next[1][l] += slip * b;
          next[1][l - m] += slip * b;
          next[2][l] += slip * d;
          next[2][l - mm] += slip * d;
        }
  }
  divergence(field, save) {
    const { n, rhs } = this,
      m = n + 2,
      mm = m * m;
    const [u, v, w] = field;
    let total = 0;
    for (let k = 1; k <= n; k++)
      for (let j = 1; j <= n; j++)
        for (let i = 1; i <= n; i++) {
          const l = i + m * j + mm * k;
          const div = u[l] - u[l - 1] + (v[l] - v[l - m]) + (w[l] - w[l - mm]);
          total += div * div;
          if (save) rhs[l] = div;
        }
    return Math.sqrt(total / n ** 3) / this.dx;
  }
  project() {
    const { n, p, rhs, next, velocity } = this,
      m = n + 2,
      mm = m * m;
    this.before = this.divergence(next, true);
    // Scaled pressure increment (dt/dx)*p. Neumann box, constant null
    // space drops out of the gradient. Reuse the last pressure estimate.
    const omega = 2 / (1 + Math.sin((2 * Math.PI) / n));
    for (let it = 0; it < n; it++)
      for (let color = 0; color < 2; color++)
        for (let k = 1; k <= n; k++)
          for (let j = 1; j <= n; j++) {
            const degree = 6 - (k === 1 || k === n) - (j === 1 || j === n);
            for (let i = 1 + ((j + k + color) & 1); i <= n; i += 2) {
              const l = i + m * j + mm * k;
              const sum =
                p[l - 1] +
                p[l + 1] +
                p[l - m] +
                p[l + m] +
                p[l - mm] +
                p[l + mm];
              p[l] +=
                omega *
                ((sum - rhs[l]) / (degree - (i === 1 || i === n)) - p[l]);
            }
          }
    for (let k = 1; k <= n; k++)
      for (let j = 1; j <= n; j++)
        for (let i = 1; i <= n; i++) {
          const l = i + m * j + mm * k;
          if (i < n) velocity[0][l] = next[0][l] + p[l] - p[l + 1];
          if (j < n) velocity[1][l] = next[1][l] + p[l] - p[l + m];
          if (k < n) velocity[2][l] = next[2][l] + p[l] - p[l + mm];
        }
    this.after = this.divergence(velocity, false);
  }
  step() {
    this.rasterize(++this.tick * this.dt * this.speed);
    this.predict();
    this.project();
  }
  result() {
    const { n, velocity, mask, dx } = this,
      m = n + 2,
      c = (n + 1) / 2;
    const plane = new Float32Array(n * n),
      top = new Float32Array(n * n);
    let sum = 0,
      area = 0;
    const y = n / 2 - 0.2 / dx,
      j = Math.floor(y),
      fraction = y - j;
    for (let k = 1; k <= n; k++)
      for (let i = 1; i <= n; i++) {
        const l = i + m * (j + m * k);
        const v =
          velocity[1][l] * (1 - fraction) + velocity[1][l + m] * fraction;
        if (((k - c) ** 2 + (i - c) ** 2) * dx * dx <= 1) {
          sum += v;
          area++;
        }
        const a = i - 1 + (k - 1) * n;
        const cross = i + m * (k + m * (n / 2));
        plane[a] =
          0.25 *
          (velocity[1][cross] +
            velocity[1][cross - m] +
            velocity[1][cross + m * m] +
            velocity[1][cross + m * m - m]);
        for (let b = 1; b <= n; b++)
          top[a] = Math.max(top[a], mask[i + m * (b + m * k)]);
      }
    return {
      n,
      top,
      plane,
      mean: -sum / area,
      before: this.before,
      after: this.after,
      tick: this.tick,
      steps: this.steps,
    };
  }
}
