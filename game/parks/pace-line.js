import * as T from "three";

// Personal best at 10 Hz up to five minutes. Positions in centimetres,
// quaternions in signed ten-thousandths. No live aircraft state is shared.
export function traceKey(race) {
  return "apex.trace." + race.id;
}
export class PaceLine {
  constructor(scene, race, route, site, options) {
    this.record = [];
    this.next = 0;
    this.splits = [];
    this.visible = options.ghost !== false;
    this.signature = JSON.stringify(race.definition || [race.id, 2]);
    let stored;
    try {
      stored = JSON.parse(localStorage.getItem(traceKey(race)));
    } catch {}
    if (
      stored?.signature === this.signature &&
      Array.isArray(stored.splits) &&
      Number.isFinite(stored.time) &&
      Array.isArray(stored.data) &&
      stored.data.length <= 21000 &&
      stored.data.length % 7 === 0 &&
      stored.data.every(Number.isFinite)
    )
      this.best = stored;
    this.q = new T.Quaternion();
    const make = (color) => {
      const shape = new T.Group();
      const mat = new T.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const body = new T.Mesh(new T.BoxGeometry(0.27, 0.13, 0.56), mat);
      shape.add(body);
      for (let i = 0; i < 4; i++) {
        const disc = new T.Mesh(
          new T.CylinderGeometry(0.17, 0.17, 0.045, 10),
          mat,
        );
        disc.position.set(i & 1 ? 0.3 : -0.3, 0, i & 2 ? 0.3 : -0.3);
        shape.add(disc);
      }
      scene.add(shape);
      shape.visible = false;
      return shape;
    };
    if (this.visible && this.best) this.shadow = make(0x36f4de);
    const pace = Number(options.companion);
    if ([1, 2, 3].includes(pace)) {
      this.speed = [0, 7, 14, 23][pace];
      this.guide = make(0xffba32);
      this.spline = new T.CatmullRomCurve3([
        new T.Vector3(site.x, site.y + 0.5, site.z),
        ...route,
      ]);
      this.length = this.spline.getLength();
      this.aim = new T.Vector3();
    }
  }
  sample(s) {
    if (s.t + 1e-7 < this.next || this.record.length >= 21000) return;
    this.next += 0.1;
    const { x, y, z } = s.p,
      q = s.q;
    this.record.push(
      Math.round(x * 100),
      Math.round(y * 100),
      Math.round(z * 100),
      Math.round(q.x * 10000),
      Math.round(q.y * 10000),
      Math.round(q.z * 10000),
      Math.round(q.w * 10000),
    );
  }
  split(t) {
    const best = this.best?.splits?.[this.splits.length];
    this.splits.push(t);
    return Number.isFinite(best)
      ? " · " + (t >= best ? "+" : "") + (t - best).toFixed(2) + " s"
      : "";
  }
  draw(t, hide = false) {
    const ghost = this.shadow;
    if (ghost) {
      const u = t * 10,
        n = Math.floor(u) * 7,
        d = this.best.data;
      ghost.visible = !hide && t > 0.15 && n + 13 < d.length;
      if (ghost.visible) {
        for (let j = 0; j < 3; j++)
          ghost.position.setComponent(
            j,
            (d[n + j] + (d[n + 7 + j] - d[n + j]) * (u % 1)) * 0.01,
          );
        ghost.quaternion
          .fromArray(d, n + 3)
          .normalize()
          .slerp(this.q.fromArray(d, n + 10).normalize(), u % 1);
      }
    }
    if (this.guide) {
      const u = (t * this.speed + 2) / this.length;
      this.guide.visible = !hide && u < 1;
      if (u < 1) {
        this.spline.getPointAt(u, this.guide.position);
        this.spline.getPointAt(Math.min(1, u + 0.002), this.aim);
        this.guide.lookAt(this.aim);
      }
    }
  }
  save(race, time) {
    if (time > 300 || this.best?.time <= time) return;
    try {
      localStorage.setItem(
        traceKey(race),
        JSON.stringify({
          signature: this.signature,
          time,
          splits: this.splits,
          data: this.record,
        }),
      );
    } catch {}
  }
}
