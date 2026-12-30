// A two minute circular window at 120 Hz. Use only real draws from the
// running game. Pauses, screenshots and the ready screen are excluded.
export class FrameLog {
  constructor(cap = 14400) {
    this.cap = cap;
    this.frames = new Float32Array(cap);
    this.cost = new Float32Array(cap);
    this.input = new Float32Array(cap);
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
  add(now, submit, poll, info, tiles) {
    if (this.last !== null && now > this.last) {
      const i = this.count++ % this.cap;
      const gap = (this.frames[i] = now - this.last);
      this.worst = Math.max(this.worst, gap);
      if (gap > 100) this.stalls++;
      this.cost[i] = submit;
      this.input[i] = poll;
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
    const n = Math.min(this.count,this.cap);
    const start=(this.count-n)%this.cap;
    const read=(data)=>Array.from({length:n},(_,j)=>+data[(start+j)%this.cap].toFixed(3));
    return {
      synthetic:true,format:"truequad-render-sample",version:1,
      ...details,
      summary:this.report(),totalDrawIntervals:this.count,
      frameMs:read(this.frames), submitMs:read(this.cost), pollMs:read(this.input)
    };
  }
  report() {
    const n = Math.min(this.count, this.cap);
    if (!n) return null;
    const times = this.frames.slice(0, n).sort();
    const pct = (p, a = times) => +a[Math.ceil(p * n) - 1].toFixed(2);
    return {
      draws: n + 1,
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
