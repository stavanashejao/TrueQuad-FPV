// Local 3D incompressible projection on staggered faces. Pressure is stored
// as a velocity correction potential (dt * pressure / (rho * dx)). The
// outer layer is open, solid faces have zero normal velocity. Array order
// x, z, y. Air velocity is in m/s. The returned perturbation is normalized
// by the current mean wind for the gust model in air.js.
const n = 15,
  c = 7,
  dx = 1.5,
  N = n * n,
  total = N * n;
const strides = [1, N, n];
const faces = () => strides.map(() => new Float32Array(total));
const origin = (v) => Math.round(v / dx);
function edge(offset, half, sign) {
  return Math.max(
    1,
    Math.min(n - 2, c + sign * Math.floor((sign * offset + half) / dx)),
  );
}
// Trilinear interpolation of a face component, or uniform external air
// when the backtrace leaves the previous local window.
function sample(a, x, y, z, exterior) {
  if (x < 0 || y < 0 || z < 0 || x >= n - 1 || y >= n - 1 || z >= n - 1)
    return exterior;
  const i = x | 0,
    j = y | 0,
    k = z | 0,
    at = i + j * N + k * n;
  x -= i;
  y -= j;
  z -= k;
  const low =
    ((1 - x) * a[at] + x * a[at + 1]) * (1 - z) +
    ((1 - x) * a[at + n] + x * a[at + n + 1]) * z;
  const hi = at + N;
  return (
    low * (1 - y) +
    y *
      (((1 - x) * a[hi] + x * a[hi + 1]) * (1 - z) +
        ((1 - x) * a[hi + n] + x * a[hi + n + 1]) * z)
  );
}
export class ParkFlow {
  constructor(boxes) {
    this.boxes = boxes;
    this.phi = new Float32Array(total);
    this.solid = new Uint8Array(total);
    this.x = this.y = this.z = 0;
    this.last = -Infinity;
    this.u = faces();
    this.next = faces();
    this.rhs = new Float32Array(total);
    this.fluid = new Int32Array(total);
    this.omega = new Float32Array(total);
    this.inlet = new Float64Array(3);
    this.previous = new Float64Array(3);
    this.delta = new Int32Array(3);
    this.correction = { x: 0, y: 0, z: 0 };
    this.active = false;
    this.hash = new Map();
    // Spatial shortlist of the static structures for each 32 m cell.
    for (const r of boxes) {
      for (
        let x = Math.floor((r[0] - r[3] - 11) / 32);
        x <= Math.floor((r[0] + r[3] + 11) / 32);
        x++
      )
        for (
          let z = Math.floor((r[2] - r[5] - 11) / 32);
          z <= Math.floor((r[2] + r[5] + 11) / 32);
          z++
        ) {
          const id = x * 65536 + z;
          if (!this.hash.has(id)) this.hash.set(id, []);
          this.hash.get(id).push(r);
        }
    }
  }
  solve(p, t, ux, uz, speed = 1) {
    if (t >= this.last && t - this.last < 1 / 15 - 1e-9) return;
    const elapsed = t - this.last;
    this.last = t;
    const x0 = origin(p.x),
      y0 = origin(p.y),
      z0 = origin(p.z);
    const shift = this.delta;
    shift[0] = x0 - this.cx;
    shift[1] = y0 - this.cy;
    shift[2] = z0 - this.cz;
    this.cx = x0;
    this.cy = y0;
    this.cz = z0;
    this.speed = speed;
    this.previous.set(this.inlet);
    this.inlet[0] = ux * speed;
    this.inlet[2] = uz * speed;
    const b = this.solid;
    const near = this.hash.get(
      Math.floor(p.x / 32) * 65536 + Math.floor(p.z / 32),
    );
    let any = false;
    if (near)
      for (const r of near) {
        const x = r[0] - this.cx * dx,
          y = r[1] - this.cy * dx,
          z = r[2] - this.cz * dx;
        if (
          Math.abs(x) > 9 + r[3] ||
          Math.abs(y) > 9 + r[4] ||
          Math.abs(z) > 9 + r[5]
        )
          continue;
        const x0 = edge(x, r[3], -1),
          x1 = edge(x, r[3], 1),
          z0 = edge(z, r[5], -1),
          z1 = edge(z, r[5], 1),
          y0 = edge(y, r[4], -1),
          y1 = edge(y, r[4], 1);
        if (x1 < x0 || z1 < z0 || y1 < y0) continue;
        if (!any) b.fill(0);
        any = true;
        for (let j = y0; j <= y1; j++)
          for (let k = z0; k <= z1; k++) {
            const h = j * N + k * n;
            b.fill(1, h + x0, h + x1 + 1);
          }
      }
    const reset =
      !this.active ||
      elapsed <= 0 ||
      elapsed > 0.2 ||
      Math.max(Math.abs(shift[0]), Math.abs(shift[1]), Math.abs(shift[2])) >= c;
    this.active = any && speed > 0.01;
    if (!this.active) {
      this.x = this.y = this.z = 0;
      this.before = this.after = 0;
      return;
    }
    this.advance(reset ? 0 : elapsed);
    this.at(p, this);
  }

  advance(h) {
    // Semi-Lagrangian advection with first-order backtracing at each face.
    // A discrete Laplacian applies kinematic viscosity near room temperature.
    const a = this.phi,
      b = this.solid,
      u = this.u,
      v = this.next;
    const shift = this.delta,
      dt = h / dx,
      diffusion = (1.5e-5 * h) / (dx * dx);
    for (let k = 0; k < 3; k++) {
      const d = strides[k],
        src = u[k],
        out = v[k],
        inflow = this.inlet[k];
      out.fill(inflow);
      const change = inflow - this.previous[k];
      for (let y = 1; y < n - 1; y++)
        for (let z = 1; z < n - 1; z++)
          for (let x = 1; x < n - 1; x++) {
            const i = x + y * N + z * n;
            if (b[i]) {
              out[i] = out[i - d] = 0;
              continue;
            }
            if (b[i + d]) {
              out[i] = 0;
              continue;
            }
            // Both exterior faces start at the same prescribed wind. Projection
            // is allowed to adjust the outflow on either side of the window.
            if (!h || (k === 0 ? x : k === 1 ? y : z) === n - 2) continue;
            const X = x + shift[0],
              Y = y + shift[1],
              Z = z + shift[2];
            if (
              X < 1 ||
              Y < 1 ||
              Z < 1 ||
              X >= n - 1 ||
              Y >= n - 1 ||
              Z >= n - 1
            )
              continue;
            const j = X + Y * N + Z * n,
              r = j + d;
            const U = u[0],
              V = u[1],
              W = u[2];
            const vx =
              k === 0 ? U[j] : 0.25 * (U[j] + U[j - 1] + U[r] + U[r - 1]);
            const vy =
              k === 1 ? V[j] : 0.25 * (V[j] + V[j - N] + V[r] + V[r - N]);
            const vz =
              k === 2 ? W[j] : 0.25 * (W[j] + W[j - n] + W[r] + W[r - n]);
            const lap =
              src[j - 1] +
              src[j + 1] +
              src[j - n] +
              src[j + n] +
              src[j - N] +
              src[j + N] -
              6 * src[j];
            out[i] =
              sample(
                src,
                X - vx * dt,
                Y - vy * dt,
                Z - vz * dt,
                this.previous[k],
              ) +
              change +
              diffusion * lap;
          }
    }
    this.u = v;
    this.next = u;
    const [U, V, W] = v,
      rhs = this.rhs,
      fluid = this.fluid;
    let count = 0,
      odd = total,
      before = 0;
    const omega = this.omega;
    a.fill(0);
    for (let y = 1; y < n - 1; y++)
      for (let z = 1; z < n - 1; z++)
        for (let x = 1; x < n - 1; x++) {
          const i = x + y * N + z * n;
          if (b[i]) continue;
          // Store both parity groups contiguously for red-black SOR.
          // All 3 strides are odd so adjacent cells always differ in parity.
          if (i & 1) fluid[--odd] = i;
          else fluid[count++] = i;
          const degree =
            6 - b[i - 1] - b[i + 1] - b[i - n] - b[i + n] - b[i - N] - b[i + N];
          omega[i] = degree ? 1.5 / degree : 0;
          const div = U[i] - U[i - 1] + V[i] - V[i - N] + W[i] - W[i - n];
          rhs[i] = div;
          before += div * div;
        }
    fluid.copyWithin(count, odd);
    count += total - odd;
    // SOR solves div(grad(phi)) = div(v). Replacing a solid neighbour
    // by the centre enforces the homogeneous Neumann pressure condition.
    for (let pass = 0; pass < 16; pass++)
      for (let j = 0; j < count; j++) {
        const i = fluid[j];

        const sum =
          a[i - 1] + a[i + 1] + a[i - n] + a[i + n] + a[i - N] + a[i + N];
        a[i] = omega[i] * (sum - rhs[i]) - 0.5 * a[i];
      }
    for (let k = 0; k < 3; k++) {
      const d = strides[k],
        out = v[k];
      for (let j = 0; j < count; j++) {
        const i = fluid[j];
        if (!b[i + d]) out[i] -= a[i + d] - a[i];
        // Low boundary faces belong to out-of-domain cells.
        if (k === 0 ? i % n === 1 : k === 1 ? i < 2 * N : i % N < 2 * n)
          out[i - d] -= a[i];
      }
    }
    let after = 0;
    for (let j = 0; j < count; j++) {
      const i = fluid[j],
        div = U[i] - U[i - 1] + V[i] - V[i - N] + W[i] - W[i - n];
      after += div * div;
    }
    this.before = Math.sqrt(before / Math.max(1, count)) / dx;
    this.after = Math.sqrt(after / Math.max(1, count)) / dx;
  }
  // Separate samples at the centre and each moving rotor. No additional
  // solver iterations, memory allocation or state advance on a hub read.
  at(p, out = this.correction) {
    if (!this.active) {
      out.x = out.y = out.z = 0;
      return out;
    }
    const x = p.x / dx - this.cx + c,
      y = p.y / dx - this.cy + c,
      z = p.z / dx - this.cz + c;
    const u = this.u,
      wind = this.inlet;
    const vx = sample(u[0], x - 0.5, y, z, wind[0]) - wind[0];
    const vy = sample(u[1], x, y - 0.5, z, 0);
    const vz = sample(u[2], x, y, z - 0.5, wind[2]) - wind[2];
    // Limit unresolved sub-grid jets in the game coupling only.
    const gain =
      0.65 / Math.max(this.speed, Math.sqrt(vx * vx + vy * vy + vz * vz));
    out.x = gain * vx;
    out.y = gain * vy;
    out.z = gain * vz;
    return out;
  }
}
