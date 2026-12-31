import { Impacts, stems } from "./soundfield.js";
import {
  FlightVoices,
  cue,
  flightSound,
  gain,
  glide,
  noiseBuffer,
} from "./acoustics.js";
export const tracks = [
  { name: "Summit Light", file: "summit", genre: "Cinematic · 1:24" },
  { name: "Slipstream", file: "slipstream", genre: "Drum & bass · 1:28" },
  { name: "Tideline", file: "tideline", genre: "Coastal house · 1:30" },
  {
    name: "Thrust Vector",
    file: "vector",
    genre: "Cinematic electronic · 1:18",
  },
  { name: "Blue Hour", file: "bluehour", genre: "Liquid drum & bass · 1:08" },
];
export const mixDefaults = {
  master: 85,
  music: 62,
  motors: 80,
  air: 80,
  world: 75,
  effects: 80,
  track: 0,
};
export function mixSettings(raw = {}) {
  const m = { ...mixDefaults };
  for (const k in m) {
    const v = raw?.[k];
    if (
      Number.isInteger(v) &&
      v >= 0 &&
      v <= (k === "track" ? tracks.length : 100)
    )
      m[k] = v;
  }
  return m;
}
export function autoTrack(id, mode) {
  return id === 2 && mode === 0
    ? 4
    : mode === 1 || mode === 4
      ? 1
      : mode === 2
        ? 2
        : id;
}
export function ambience(id, venue) {
  return venue === 1
    ? []
    : venue === 2
      ? ["grove"]
      : [id === 1 ? "mesa" : "grove", id === 2 ? "breaker" : "lake"];
}
const gainAt = (n) => (n / 100) ** 1.55;
let engine,
  enabled = true,
  prefs = mixSettings(),
  place = 0,
  mode = 0,
  stage = "menu",
  venue = 0;
let hidden = false,
  failed = false;
function status(note) {
  const el = document.getElementById("playingNow");
  if (el) el.textContent = note;
}
export function playing() {
  if (!enabled || !prefs.master) return "Muted";
  if (failed) return "Audio unavailable on this device";
  if (!engine) return "Tap to enable audio";
  if (!prefs.music) return "Music off";
  if (engine.failed) return "Track unavailable";
  return (
    (engine.current && !engine.pending ? "Playing · " : "Loading · ") +
    tracks[engine.target].name
  );
}
function trackForScene() {
  return prefs.track
    ? prefs.track - 1
    : stage === "menu"
      ? 3
      : autoTrack(place, mode);
}
function report() {
  status(playing());
}
function fade(c, player, seconds = 0.36) {
  if (!player) return;
  const t = c.currentTime;
  const g = player.g.gain;
  g.cancelScheduledValues(t);
  g.setTargetAtTime(0, t, seconds / 5);
  player.s.stop(t + seconds);
}
class Mixer {
  constructor(ctx) {
    this.c = ctx;
    this.noise = noiseBuffer(ctx);
    this.decoder = new OfflineAudioContext(2, 1, 32000);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    this.output = limiter;
    limiter.connect(ctx.destination);
    this.main = gain(ctx, limiter);
    this.bus = {};
    for (const k of ["music", "motors", "world", "effects", "air"])
      this.bus[k] = gain(ctx, this.main);
    this.score = gain(ctx, this.bus.music, 0.81);
    this.layers = [];

    this.samples = {};
    this.impacts = new Impacts(ctx, this.bus.effects, this.samples);
    this.preload();
    this.target = autoTrack(place, mode);
    this.pending = null;
    this.current = null;
  }
  // A single queue per mixer. About 5 MiB decoded at 32 kHz. The procedural
  // voices remain playable immediately and survive a missing sample.
  async preload() {
    const signal = new AbortController().signal;
    for (const name of stems) {
      try {
        this.samples[name] = await this.load(name, signal);
        this.voices?.attach(this.samples);
      } catch {
        /* keep the synthesized layer */
      }
    }
  }
  async load(name, signal) {
    const r = await fetch("/audio/" + name + ".ogg", { signal });
    if (!r.ok) throw Error("Audio asset unavailable");
    const data = await r.arrayBuffer();
    if (signal.aborted) return;
    return this.decoder.decodeAudioData(data);
  }
  // Only the current score and the transition are decoded. Abort superseded
  // requests, and never attach audio that belongs to a previous menu or map.
  select(index, repeat = false) {
    const c = this.c;
    if (
      !repeat &&
      this.target === index &&
      !this.failed &&
      (this.pending || this.current)
    )
      return;
    this.pending?.abort();
    this.target = index;
    this.failed = false;
    const request = (this.pending = new AbortController());
    const play = async () => {
      try {
        const buffer = await this.load(tracks[index].file, request.signal);
        if (request.signal.aborted) return;
        const s = c.createBufferSource(),
          g = gain(c, this.score);
        s.buffer = buffer;
        s.connect(g);
        const now = c.currentTime,
          previous = this.current;
        const start = now + 0.01;
        this.current = { s, g, end: start + buffer.duration };
        s.onended = () => {
          s.disconnect();
          g.disconnect();
        };
        glide(g.gain, 1, start, previous ? 0.55 : 0.18);
        s.start(start);
        fade(c, previous, previous ? 2.1 : 0);
        this.timer();
      } catch {
        if (!request.signal.aborted) this.failed = true;
      } finally {
        if (request === this.pending) {
          this.pending = null;
          report();
        }
      }
    };
    clearTimeout(this.next);
    this.next = setTimeout(play, this.current ? 160 : 0);
    report();
  }
  timer() {
    clearTimeout(this.next);
    if (!this.current) return;
    const tick = () => {
      if (!this.current || this.pending) return;
      const remaining = this.current.end - this.c.currentTime;
      if (remaining > 3.6)
        this.next = setTimeout(tick, (remaining - 3.5) * 1000);
      else
        this.select(
          prefs.track ? prefs.track - 1 : (this.target + 1) % tracks.length,
          true,
        );
    };
    this.next = setTimeout(
      tick,
      Math.max(100, (this.current.end - this.c.currentTime - 3.5) * 1000),
    );
  }
  stopMusic() {
    clearTimeout(this.next);
    this.pending?.abort();
    this.pending = null;
    fade(this.c, this.current);
    this.current = null;
    this.failed = false;
  }
  set() {
    const t = this.c.currentTime;
    glide(
      this.main.gain,
      enabled && !hidden ? gainAt(prefs.master) : 0,
      t,
      0.016,
    );
    for (const k in this.bus)
      glide(this.bus[k].gain, gainAt(prefs[k]), t, 0.03);
    if (!enabled || !prefs.master || !prefs.music) this.stopMusic();
    else if (!this.current && !this.pending && !this.failed)
      this.select(trackForScene());
    if (!enabled || !prefs.master) this.clearWorld();
    report();
  }
  loadWorld() {
    const local = (this.bank = new AbortController());
    this.layers = ambience(place, venue).map((name) => {
      const layer = { g: gain(this.c, this.bus.world) };
      this.load(name, local.signal)
        .then((buffer) => {
          if (local.signal.aborted) return;
          const s = this.c.createBufferSource();
          s.buffer = buffer;
          s.loop = true;
          s.connect(layer.g);
          s.onended = () => {
            s.disconnect();
            layer.g.disconnect();
          };
          s.start(0, this.c.currentTime % buffer.duration);
          layer.s = s;
        })
        .catch(() => {
          if (!local.signal.aborted) status("Environment audio unavailable");
        });
      return layer;
    });
  }
  clearWorld() {
    this.bank?.abort();
    this.bank = null;
    for (const l of this.layers) if (l.s) fade(this.c, l, 0.15);
    this.layers = [];
    this.voices?.stop();
    this.voices = null;
    this.lastUpdate = -1;
  }
  scene() {
    const was = this.choice;
    this.choice = trackForScene();
    if (enabled && prefs.master && prefs.music && was !== this.choice)
      this.select(this.choice);
    glide(
      this.score.gain,
      stage === "flight" || stage === "film"
        ? 0.52
        : stage === "pause"
          ? 0.34
          : 0.88,
      this.c.currentTime,
      0.26,
    );
    if (stage !== "flight" && stage !== "film") this.clearWorld();
  }
  flight(sim, view) {
    const t = this.c.currentTime;
    if (this.lastUpdate != null && t - this.lastUpdate < 0.012) return;
    this.lastUpdate = t;
    if (!this.bank) this.loadWorld();
    const m = flightSound(sim, view);
    if (!this.voices) {
      this.voices = new FlightVoices(this.c, this.bus, this.noise, m);
      this.voices.attach(this.samples);
    }
    this.voices.set(m, t);
    if (this.layers[0]) glide(this.layers[0].g.gain, m.bed * 0.7, t, 0.34);
    if (this.layers[1])
      glide(
        this.layers[1].g.gain,
        m.water * (view.id === 2 ? 0.55 : 0.31),
        t,
        0.19,
      );
    glide(this.score.gain, view.active ? 0.52 - 0.26 * m.energy : 0.73, t, 0.3);
  }
}
export function configureAudio(on, settings) {
  enabled = on !== false;
  const before = prefs.track;
  prefs = mixSettings(settings);
  if (!engine) return;
  engine.set();
  if (before !== prefs.track) engine.scene();
}
export function startAudio() {
  if (!enabled || hidden) return;
  if (!window.AudioContext) {
    failed = true;
    report();
    return;
  }
  try {
    if (!engine) {
      engine = new Mixer(
        new window.AudioContext({ latencyHint: "interactive" }),
      );
      engine.set();
      engine.scene();
      document.addEventListener("visibilitychange", () =>
        focusSound(!document.hidden),
      );
      window.addEventListener("blur", () => focusSound(false));
      window.addEventListener("focus", () => focusSound(true));
      window.addEventListener("pagehide", () => focusSound(false));
      window.addEventListener("pageshow", () => focusSound(true));
    }
    if (engine.c.state !== "running") engine.c.resume().catch(() => {});
  } catch {
    failed = true;
    report();
  }
}
function focusSound(show) {
  hidden = !show || document.hidden;
  if (!engine) return;
  if (hidden) engine.c.suspend().catch(() => {});
  else if (enabled) startAudio();
}
export function audioScene(next, id = place, task = mode, room = 0) {
  stage = next;
  place = id;
  mode = task;
  venue = room;
  engine?.scene();
}
export function updateAudio(sim, view) {
  if (
    engine &&
    enabled &&
    prefs.master &&
    !hidden &&
    (stage === "flight" || stage === "film")
  )
    engine.flight(sim, view);
}
// One temporary tap on the post-compressor game mix. No microphone access.
export function captureMix(stream) {
  if (
    !enabled ||
    !engine ||
    !prefs.master ||
    !engine.c.createMediaStreamDestination
  )
    return;
  const tap = engine.c.createMediaStreamDestination();
  try {
    stream.addTrack(tap.stream.getAudioTracks()[0]);
    engine.output.connect(tap);
    return () => engine.output.disconnect(tap);
  } catch {
    for (const track of tap.stream.getTracks()) track.stop();
  }
}
export function effect(name, amount = 1) {
  if (!engine || !enabled || hidden || !prefs.effects || !prefs.master) return;
  const c = engine.c;
  if (!engine.impacts.trigger(name, amount)) return;
  cue(c, engine.bus.effects, engine.noise, name, amount);
}
