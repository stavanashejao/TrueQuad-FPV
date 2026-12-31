// A two minute circular window at 120 Hz. Use only real draws from the
// running game. Pauses, screenshots and the ready screen are excluded.
export class FrameLog {
  constructor(cap = 14400) {
    this.cap = cap;
    this.frames = new Float32Array(cap);
    this.cost = new Float32Array(cap);
    this.input = new Float32Array(cap);
    this.gpu = new Float32Array(cap);
    this.scales = new Float32Array(cap);
    this.reset();
  }
  reset() {
    this.count = 0;
    this.last = null;
    this.worst = 0;
    this.stalls = 0;
    this.triangles = 0;
    this.calls = 0;
    this.textures = 0;
    this.geometries = 0;
    this.tiles = 0;
  }
  timed(index, ms) {
    if (index >= 0 && index < this.count && index >= this.count - this.cap)
      this.gpu[index % this.cap] = ms;
  }
  add(now, submit, poll, info, tiles, scale = 1) {
    if (this.last !== null && now > this.last) {
      const i = this.count++ % this.cap;
      const gap = (this.frames[i] = now - this.last);
      this.worst = Math.max(this.worst, gap);
      if (gap > 100) this.stalls++;
      this.cost[i] = submit;
      this.input[i] = poll;
      this.gpu[i] = 0;
      this.scales[i] = scale;
      this.calls = Math.max(this.calls, info?.render?.calls || 0);
      this.triangles = Math.max(this.triangles, info?.render?.triangles || 0);
      this.textures = Math.max(this.textures, info?.memory?.textures || 0);
      this.geometries = Math.max(
        this.geometries,
        info?.memory?.geometries || 0,
      );
      this.tiles = Math.max(this.tiles, tiles || 0);
    }
    this.last = now;
  }
  exportSample(details) {
    // Draw intervals, never callback count or a device presentation claim.
    const n = Math.min(this.count, this.cap);
    const start = (this.count - n) % this.cap;
    const read = (data) =>
      Array.from(
        { length: n },
        (_, j) => +data[(start + j) % this.cap].toFixed(3),
      );
    return {
      synthetic: true,
      format: "truequad-render-sample",
      version: 1,
      ...details,
      summary: this.report(),
      totalDrawIntervals: this.count,
      frameMs: read(this.frames),
      submitMs: read(this.cost),
      pollMs: read(this.input),
      gpuMs: read(this.gpu).map((t) => t || null),
      renderScale: read(this.scales),
    };
  }
  report() {
    const n = Math.min(this.count, this.cap);
    if (!n) return null;
    const times = this.frames.slice(0, n).sort();
    const gpuTimes = this.gpu
      .subarray(0, n)
      .filter((ms) => ms > 0)
      .sort();
    const scales = this.scales.slice(0, n).sort();
    const pct = (p, a = times) => +a[Math.ceil(p * n) - 1].toFixed(2);
    return {
      draws: n + 1,
      gpuSamples: gpuTimes.length,
      gpu95: gpuTimes.length
        ? +gpuTimes[Math.ceil(0.95 * gpuTimes.length) - 1].toFixed(2)
        : null,
      minScale: +scales[0].toFixed(2),
      maxScale: +scales[n - 1].toFixed(2),
      fps: +((1000 * n) / times.reduce((a, b) => a + b)).toFixed(2),
      p50: pct(0.5),
      p95: pct(0.95),
      p99: pct(0.99),
      peakMs: +this.worst.toFixed(2),
      stalls: this.stalls,
      low1: +(1000 / pct(0.99)).toFixed(2),
      submit95: pct(0.95, this.cost.slice(0, n).sort()),
      poll95: pct(0.95, this.input.slice(0, n).sort()),
      calls: this.calls,
      triangles: this.triangles,
      tiles: this.tiles,
      geometries: this.geometries,
      textures: this.textures,
      jsHeap: globalThis.performance?.memory?.usedJSHeapSize ?? null,
    };
  }
}

// Optional WebGL2 timer queries for the local performance meter. A result
// covers GPU work submitted between begin/end, excluding DOM compositing,
// the Android display queue and the time that the user waits for a new image.
export class GPUClock {
  constructor() {
    this.pending = [];
    this.pool = [];
    this.active = null;
    this.frame = 0;
  }
  begin(renderer, log) {
    if (this.frame++ % 8 || this.disabled) return;
    try {
      if (!this.ext) {
        const gl = renderer?.getContext?.();
        const ext = gl?.getExtension?.("EXT_disjoint_timer_query_webgl2");
        if (!ext || !gl.createQuery) {
          this.disabled = true;
          return;
        }
        this.gl = gl;
        this.ext = ext;
      }
      const { gl, ext, pending, pool } = this;
      if (gl.isContextLost()) return;
      if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        // A clock discontinuity invalidates every outstanding sample.
        while (pending.length) gl.deleteQuery(pending.pop().q);
        return;
      }
      if (
        pending.length &&
        gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE)
      ) {
        const item = pending.shift();
        const ns = gl.getQueryParameter(item.q, gl.QUERY_RESULT);
        if (Number.isFinite(ns) && ns > 0) log.timed(item.index, ns / 1e6);
        pool.push(item);
      }
      if (pending.length >= 3 || log.last === null) return;
      const item = pool.pop() ?? { q: gl.createQuery() };
      if (!item.q) return;
      item.index = log.count;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, item.q);
      this.active = item;
    } catch {
      this.disabled = true;
    }
  }
  end() {
    if (!this.active) return;
    try {
      this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
      this.pending.push(this.active);
    } catch {
      this.disabled = true;
    }
    this.active = null;
  }
  dispose() {
    this.end();
    if (this.gl && !this.gl.isContextLost()) {
      for (const batch of [this.pool, this.pending])
        for (const item of batch) this.gl.deleteQuery(item.q);
    }
    this.pending.length = this.pool.length = this.frame = 0;
    this.gl = this.ext = null;
    this.disabled = false;
  }
}
