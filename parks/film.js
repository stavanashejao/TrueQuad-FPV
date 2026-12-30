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
    let n = Math.max(
      0,
      this.total - slots,
      Math.min(end, Math.floor((t - (this.offset || 0)) * 30)),
    );
    while (n > Math.max(0, this.total - slots) && b[(n % slots) * stride] > t)
      n--;
    while (n < end && b[((n + 1) % slots) * stride] <= t) n++;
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
// Import pose data only. No imported input reaches the flight, score or garage.
export function restoreFilm(data, meta) {
  const rows = data?.frames,
    keys = data?.camera ?? [];
  if (
    data?.synthetic !== true ||
    data.format !== "truequad-flight-film" ||
    data.version !== 1 ||
    JSON.stringify(data.weatherKeys) !== JSON.stringify(weatherKeys) ||
    !data.meta ||
    ["park", "revision", "seed", "venue"].some(
      (k) => data.meta[k] !== meta[k],
    ) ||
    !Array.isArray(rows) ||
    rows.length < 2 ||
    rows.length > slots ||
    !Array.isArray(keys) ||
    keys.length > 32
  )
    throw Error("Open a flight film from this park and revision.");
  const tape = new Take();
  const numbers = (row, n) =>
    Array.isArray(row) &&
    row.length === n &&
    row.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6);
  for (const row of rows) {
    if (
      !numbers(row, stride) ||
      row[0] < 0 ||
      row[0] > 86400 ||
      row[1] < 0 ||
      !Number.isInteger(row[2]) ||
      row[2] < 0 ||
      (row[20] &&
        (row[21] < 0 ||
          row[21] > 24 ||
          Math.abs(row[22]) > 1 ||
          row[23] < 0 ||
          row[23] > 1 ||
          row[24] < 0 ||
          row[24] > 1)) ||
      (tape.total && Math.abs(row[0] - tape.last - 1 / 30) > 0.009) ||
      Math.abs(Math.hypot(...row.slice(7, 11)) - 1) > 0.02 ||
      row.slice(4, 7).some((x) => Math.abs(x) > 3500) ||
      ![0, 1].includes(row[20]) ||
      row.slice(21, 33).some((x) => Math.abs(x) > 1000)
    )
      throw Error("Invalid flight pose.");
    tape.buffer.set(row, stride * tape.total++);
  }
  tape.offset = tape.first;
  const camera = keys.map((row, i) => {
    if (
      !numbers(row, 4) ||
      row[0] < tape.first - 0.001 ||
      row[0] > tape.last + 0.001 ||
      (i && keys[i - 1][0] >= row[0]) ||
      row.slice(1).some((x) => Math.abs(x) > 3600)
    )
      throw Error("Invalid camera key.");
    return { t: row[0], eye: new Vector3().fromArray(row, 1) };
  });
  return { tape, camera };
}
export function cameraAt(keys, t) {
  const i = keys.findIndex((k) => k.t >= t);
  if (i < 0) return keys.at(-1)?.eye;
  if (!i) return keys[0].eye;
  const a = keys[i - 1],
    b = keys[i],
    u = (t - a.t) / (b.t - a.t);
  return new Vector3().lerpVectors(a.eye, b.eye, u * u * (3 - 2 * u));
}
function download(url, name) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  if (url.startsWith("blob:"))
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function watch(panel, dialog, game, back) {
  let tape = game.info().take,
    keys = [],
    eye,
    recorder,
    deadline;
  let { first, last } = tape;
  let t = first,
    playing = false,
    request,
    prev,
    mode = "Chase",
    fixed;
  const stage = document.getElementById("play");
  panel(
    "Flight film",
    '<div class="scrub"><button aria-label="Play film" type="button">▶</button><input type="range" step=".001" aria-label="Film time"><output></output><select aria-label="Playback rate"><option value=".25">¼×</option><option value=".5">½×</option><option selected value="1">1×</option><option value="2">2×</option></select><select aria-label="Shot type"><option>Chase</option><option>Orbit</option><option>FPV</option><option>Tripod</option><option>Keyframes</option></select></div><details class="filmOptions"><summary>Director tools</summary><p>Scrub to a moment, choose a view and add a key. Select Keyframes to glide between positions while following your quad.</p><button>Add key</button><button>Clear keys</button><button>Open film</button><button>Save still</button><button>Record WebM</button><input hidden type="file" accept=".json,application/json"><output aria-live="polite"></output></details>',
    () => {
      stopVideo();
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
    const json = JSON.stringify({
      ...tape.toJSON(game.info().filmMeta),
      camera: keys.map((k) => [k.t, ...k.eye.toArray()]),
    });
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
  const ui = dialog.querySelector(".filmOptions");
  const [add, clear, open, still, video] = ui.querySelectorAll("button"),
    file = ui.querySelector("input"),
    msg = ui.querySelector("output");
  const canvas = document.querySelector("#viewport");
  const count = () => {
    angle.lastElementChild.disabled = !keys.length;
    msg.textContent = keys.length + " / 32 camera keys";
  };
  count();
  add.onclick = () => {
    if (playing) toggle();
    const list = keys.filter((k) => Math.abs(k.t - t) > 0.01);
    if (list.length >= 32) {
      msg.textContent = "Clear keys to add more.";
      return;
    }
    keys = [...list, { t, eye: eye.clone() }].sort((a, b) => a.t - b.t);
    count();
  };
  clear.onclick = () => {
    keys = [];
    count();
    if (mode === "Keyframes") {
      angle.value = "Chase";
      angle.onchange();
    }
  };
  open.onclick = () => file.click();
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    if (playing) toggle();
    try {
      if (f.size > 2000000) throw Error("File exceeds 2 MB.");
      const next = restoreFilm(
        JSON.parse(await f.text()),
        game.info().filmMeta,
      );
      if (!ui.isConnected) return;
      tape = next.tape;
      keys = next.camera;
      bar.min = first = t = tape.first;
      bar.max = last = tape.last;
      count();
      angle.value = keys.length ? "Keyframes" : "Chase";
      angle.onchange();
      msg.textContent = "Imported · " + msg.textContent;
    } catch (e) {
      msg.textContent = e instanceof SyntaxError ? "Invalid JSON" : e.message;
    }
  };
  still.onclick = () => {
    paint();
    const url = canvas.toDataURL("image/jpeg", 0.93);
    if (globalThis.ApexPhotos?.save) ApexPhotos.save(url);
    else download(url, "truequad-film.jpg");
  };
  const mime =
    globalThis.MediaRecorder &&
    ["video/webm;codecs=vp8", "video/webm"].find((m) =>
      MediaRecorder.isTypeSupported(m),
    );
  video.hidden = !!globalThis.ApexPhotos || !mime || !canvas.captureStream;
  function stopVideo() {
    if (recorder?.state === "recording") recorder.stop();
    clearTimeout(deadline);
  }
  video.onclick = () => {
    if (recorder) {
      stopVideo();
      return;
    }
    let stream;
    try {
      stream = canvas.captureStream(30);
      const r = (recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 3000000,
      }));
      const parts = [];
      let bytes = 0;
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
        if ((bytes += e.data.size) > 20000000) stopVideo();
      };
      r.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recorder = null;
        video.textContent = "Record WebM";
        if (parts.length)
          download(
            URL.createObjectURL(new Blob(parts, { type: "video/webm" })),
            "truequad-flight.webm",
          );
      };
      r.start(500);
      video.textContent = "Stop recording";
      deadline = setTimeout(stopVideo, 45000);
      if (!playing) toggle();
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      recorder = null;
      msg.textContent = "Recording unavailable. Save poses instead.";
    }
  };
  function paint() {
    const frame = game.showFilm(
      t,
      mode,
      mode === "Keyframes" ? cameraAt(keys, t) : fixed,
      tape,
    );
    eye = frame.eye;
    if (mode === "Tripod" && !fixed) fixed = frame.eye;
    bar.value = t;
    label.textContent = t.toFixed(1) + " s · " + frame.volts.toFixed(1) + " V";
  }
  function toggle() {
    playing = !playing;
    if (!playing) stopVideo();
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
