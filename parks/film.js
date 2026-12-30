// Flight poses, not rendered images. 30 Hz for 45 s at < 300 KiB per flight.
// All clocks are simulation seconds, including the actor phase at takeoff.
import { Vector3, Quaternion } from "three";
const weatherKeys = [
  "hour",
  "sun",
  "rain",
  "mist",
  "windX",
  "windZ",
  "gust",
  "temp",
  "speed",
  "turn",
  "eddy",
  "draft",
];
const slots = 1351,
  stride = 52;
export class Take {
  constructor() {
    this.buffer = new Float32Array(stride * slots);
    this.total = 0;
    this.next = 0;
    this.q = new Quaternion();
  }
  record(s, phase, step, blade) {
    if (s.t + 1e-8 < this.next) return;
    this.next += 1 / 30;
    const b = this.buffer,
      i = (this.total++ % slots) * stride;
    b[i] = s.t;
    b[i + 1] = phase;
    b[i + 2] = step;
    b[i + 3] = blade;
    s.p.toArray(b, i + 4);
    s.q.toArray(b, i + 7);
    s.v.toArray(b, i + 11);
    s.wind.toArray(b, i + 14);
    b[i + 17] = s.motor;
    b[i + 18] = s.throttle;
    b[i + 19] = s.frameDamage || 0;
    b[i + 20] = s.director ? 1 : 0;
    for (let k = 0; k < weatherKeys.length; k++)
      b[i + 21 + k] = s.director?.[weatherKeys[k]] ?? 0;
    for (let k = 0; k < 4; k++) {
      b[i + 33 + k] = s.rps[k];
      b[i + 37 + k] = s.rotorPhase[k];
      b[i + 41 + k] = s.damage[k];
      b[i + 45 + k] = s.motorDamage?.[k] || 0;
    }
    b[i + 49] = s.incidents.length;
    b[i + 50] = s.volts;
    b[i + 51] = s.o.tilt;
  }
  get first() {
    return this.buffer[(Math.max(0, this.total - slots) % slots) * stride];
  }
  get last() {
    return this.buffer[(Math.max(0, this.total - 1) % slots) * stride];
  }
  toJSON(meta = {}) {
    const frames = [];
    for (let i = Math.max(0, this.total - slots); i < this.total; i++) {
      const k = (i % slots) * stride;
      frames.push(
        Array.from(
          this.buffer.subarray(k, k + stride),
          (x) => Math.round(1e5 * x) / 1e5,
        ),
      );
    }
    return {
      synthetic: true,
      format: "truequad-flight-film",
      version: 1,
      meta,
      weatherKeys,
      frames,
    };
  }
  at(t, source) {
    if (!this.total || !Number.isFinite(t)) throw Error("Missing flight pose");
    const b = this.buffer,
      end = this.total - 1;
    t = Math.min(this.last, Math.max(this.first, t));
    let n = Math.max(0, this.total - slots, Math.min(end, Math.floor(t * 30)));
    if (n > Math.max(0, this.total - slots) && b[(n % slots) * stride] > t) n--;
    if (n < end && b[((n + 1) % slots) * stride] <= t) n++;
    const i = (n % slots) * stride,
      j = (Math.min(n + 1, end) % slots) * stride;
    const u =
      i === j ? 0 : Math.max(0, Math.min(1, (t - b[i]) / (b[j] - b[i])));
    const f = (k) => b[i + k] + u * (b[j + k] - b[i + k]),
      v = (k) => new Vector3(f(k), f(k + 1), f(k + 2));
    const four = (k) => [f(k), f(k + 1), f(k + 2), f(k + 3)];
    const q = new Quaternion()
      .fromArray(b, i + 7)
      .normalize()
      .slerp(this.q.fromArray(b, j + 7).normalize(), u);
    const s = Object.create(source);
    Object.assign(s, {
      t,
      phase: f(1),
      step: b[i + 2],
      blade: f(3),
      p: v(4),
      q,
      v: v(11),
      wind: v(14),
      up: new Vector3(0, 1, 0).applyQuaternion(q),
      motor: f(17),
      throttle: f(18),
      frameDamage: f(19),
      director: b[i + 20] ? { now: t } : null,
      rps: four(33),
      rotorPhase: four(37),
      damage: four(41),
      motorDamage: four(45),
      eventCount: b[i + 49],
      volts: f(50),
      tilt: f(51),
    });
    if (s.director)
      weatherKeys.forEach((key, k) => (s.director[key] = f(21 + k)));
    return s;
  }
}
export function watch(panel, dialog, game, back) {
  let { first, last } = game.info().take;
  let t = first,
    playing = false,
    request,
    prev,
    mode = "Chase",
    fixed;
  const stage = document.getElementById("play");
  panel(
    "Flight film",
    '<div class="scrub"><button aria-label="Play film" type="button">▶</button><input type="range" step=".001" aria-label="Film time"><output></output><select aria-label="Playback rate"><option value=".25">¼×</option><option value=".5">½×</option><option selected value="1">1×</option><option value="2">2×</option></select><select aria-label="Shot type"><option>Chase</option><option>Orbit</option><option>FPV</option><option>Tripod</option></select></div>',
    () => {
      cancelAnimationFrame(request);
      stage.classList.remove("inFilm");
      game.endFilm();
      back();
    },
  );
  dialog.classList.add("filmBar");
  stage.classList.add("inFilm");
  const head = dialog.querySelector(".panelHead h2");
  const save = document.createElement("button");
  save.textContent = "Save poses";
  save.onclick = () => {
    const film = game.info().take;
    const json = JSON.stringify(film.toJSON(game.info().filmMeta));
    if (globalThis.ApexPhotos?.saveTelemetry)
      globalThis.ApexPhotos.saveTelemetry(json);
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([json], { type: "application/json" }),
      );
      a.download = "truequad-flight-film.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    }
  };
  head.after(save);
  const controls = dialog.querySelector(".scrub"),
    [play, bar, label, rate, angle] = controls.children;
  bar.min = first;
  bar.max = last;
  function paint() {
    const frame = game.showFilm(t, mode, fixed);
    if (mode === "Tripod" && !fixed) fixed = frame.eye;
    bar.value = t;
    label.textContent = t.toFixed(1) + " s · " + frame.volts.toFixed(1) + " V";
  }
  function toggle() {
    playing = !playing;
    prev = null;
    play.textContent = playing ? "Ⅱ" : "▶";
    play.setAttribute("aria-label", playing ? "Pause film" : "Play film");
    cancelAnimationFrame(request);
    if (playing) {
      if (t >= last) t = first;
      request = requestAnimationFrame(tick);
    }
  }
  function tick(now) {
    if (!dialog.open || document.hidden || !controls.isConnected) {
      toggle();
      return;
    }
    if (prev !== null)
      t = Math.min(last, t + (now - prev) * 0.001 * Number(rate.value));
    prev = now;
    paint();
    if (t >= last) toggle();
    else request = requestAnimationFrame(tick);
  }
  play.onclick = toggle;
  bar.oninput = () => {
    if (playing) toggle();
    t = Number(bar.value);
    paint();
  };
  angle.onchange = () => {
    mode = angle.value;
    fixed = null;
    paint();
  };
  paint();
}
