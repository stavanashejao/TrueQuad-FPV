import { lateral, passBy, rotorLayer } from "./soundfield.js";
// Hz, seconds, metres and m/s. Rotor fundamentals come from the solver.
// Harmonic balance, camera placement, reflections and levels are sound design.
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const pi = Math.PI;
export function flightSound(s, view) {
  const {
    active,
    chase,
    floor,
    id,
    venue,
    distance = 0,
    occluded = false,
    right,
  } = view;
  const wave = s.water?.active && floor < 0 ? s.water.local : null;
  const height = Math.max(0, s.p.y - (wave?.height ?? Math.max(0, floor)));
  const speed = active ? s.air.length() : s.wind.length();
  const air = clamp(speed / 32);
  const wash = clamp(s.fx?.wash || 0);
  const duct = !!(s.f.duct && s.o.guardOn);
  const motor = active ? clamp(s.motor) : 0;
  const low = Math.exp(-height / 4);
  const tip = clamp((pi * s.d * s.maxSpin * motor) / 160);
  const damage = Math.max(...s.damage);
  const water = venue
    ? 0
    : Math.exp(-height / (id === 2 ? 48 : 17)) *
      (wave ? clamp(.38 + .46 * Math.min(1,s.water.hs*5) + .14*Math.abs(wave.speed) + .35*wave.breaker)
        : floor < 0 ? 1 : Math.exp(-floor / 5) * 0.55);
  // Early echoes: the sound goes to the wall, roof or ground and back.
  const wallGap = s.wallGap ?? Infinity, roofGap = s.roofGap ?? Infinity;
  const near = Math.exp(-wallGap / 7), under = Math.exp(-roofGap / 11);
  const bounce = (gap) => clamp((2 * Math.min(gap, 40) + 0.4) / 343, 0.004, 0.24);
  // Close to a hard surface the direct and reflected tones overlap a few
  // milliseconds apart. That gives the hollow sweep heard on a low pass.
  const hover = clamp(1 - height / 2.2);
  const leaves = venue ? 0 : clamp(s.leavesNear?.(s.p) ?? 0);
  return {
    echo: [
      bounce(Math.min(wallGap, 24)),
      bounce(Math.min(roofGap, Math.max(height, 0.5), 30)),
    ],
    hollow: { level: 0.55 * hover * motor, delay: clamp((2 * height + 0.05) / 343, 0.0006, 0.014) },
    rustle: leaves * (0.75 * motor * motor + 0.16 * clamp(s.wind.length() / 9)),
    rain: venue === 1 ? 0 : (s.director?.rain ?? 0),
    blades: Math.round(s.o.blades),
    duct,
    motor,
    wash,
    rotors: Array.from(s.rps, (v, i) => {
      const rps = clamp(v, 0, 2000);
      return {
        shaft: rps,
        blade: rps * Math.round(s.o.blades),
        load: active
          ? clamp(
              (rps / s.maxSpin) * 0.7 +
                0.3 * Math.sqrt(Math.max(0, s.thrust[i]) / (s.mass * 9.80665)),
            )
          : 0,
        intact: 1 - s.damage[i],
        fault:
          (s.damage[i] === 1 ? 0 : s.damage[i]) +
          0.45 * s.motorDamage[i] + .3*(s.practice?.shaft[i]??0)+.25*(s.practice?.debris[i]??0) +
          (s.powertrain?.desync?.[i]>0?.65:0) +
          .08*s.motorDamage[i]*Math.sin((s.rotorPhase?.[i]??0)*3) +
          (i === 0 ? s.o.bearing * 0.003 : 0),
      };
    }),
    pass: occluded
      ? 850
      : (chase ? 3000 : 4150) + 2400 * tip - 650 * Number(duct),
    tone:
      (chase ? 0.74 / (1 + distance / 5) : 1) *
      (occluded ? 0.42 : 1) *
      (1 + 0.16 * low),
    turbulence: motor * (0.055 + tip * 0.16 + wash * 0.25 + damage * 0.21),
    ground: low * motor,
    traffic: passBy(s, view),
    pan: clamp(
      // s.air is body-relative. The view and velocity are in world axes.
      (active && !right
        ? s.air.x
        : (active ? lateral(s.v, right) : 0) - lateral(s.wind, right)) / 21,
      -0.7,
      0.7,
    ),
    wind: (chase ? 0.74 : 1) * (0.28 * air + 0.27 * air * air),
    rushHz: 310 + 1760 * air,
    space:
      s.covered ? .3 + .34 * under : venue === 1
        ? 0.65
        : 0.045 + 0.19 * low + (id === 1 ? 0.13 : 0) + 0.2 * (s.fx?.wall || 0) + 0.24 * near,
    bed:
      venue === 1
        ? 0
        : (0.19 + 0.41 * Math.exp(-height / 76)) *
          (1 - 0.65 * water) *
          (0.68 + 0.32 * clamp(s.wind.length() / 4)),
    water,
    energy: clamp(0.46 * air + 0.64 * motor + 0.42 * wash),
  };
}
export function gain(ctx, dest, value = 0) {
  const node = ctx.createGain();
  node.gain.value = value;
  node.connect(dest);
  return node;
}
export function glide(param, value, t, time = 0.03) {
  if (Number.isFinite(value)) param.setTargetAtTime(value, t, time);
}
function filter(c, dest, type, hz, q = 0.65) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  f.connect(dest);
  return f;
}
function pan(c, dest, x) {
  const node = c.createStereoPanner();
  node.pan.value = x;
  node.connect(dest);
  return node;
}
export function noiseBuffer(ctx) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const v = noise.getChannelData(0);
  let seed = 0x83f5742;
  for (let i = 0; i < v.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    v[i] = seed / 2147483648 - 1;
  }
  return noise;
}
function loop(c, buffer, dest, offset) {
  const src = c.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.connect(dest);
  src.start(0, offset);
  return src;
}
function spectrum(c, weights, phase) {
  const re = new Float32Array(weights.length),
    im = new Float32Array(weights.length);
  for (let j = 1; j < weights.length; j++) {
    re[j] = weights[j] * Math.sin(phase * j);
    im[j] = weights[j] * Math.cos(phase * j);
  }
  return c.createPeriodicWave(re, im, { disableNormalization: true });
}
// A pair of early reflections followed by a filtered, decaying return.
function room(c, dest) {
  const send = c.createGain(),
    taps = [];
  send.gain.value = 0;
  for (const [time, x] of [
    [0.037, -0.56],
    [0.061, 0.56],
  ]) {
    const delay = c.createDelay(0.25);
    delay.delayTime.value = time;
    const damp = filter(c, pan(c, dest, x), "lowpass", 2550);
    taps.push(delay);
    send.connect(delay).connect(damp);
    damp.connect(gain(c, delay, 0.27));
  }
  return { send, taps };
}
export class FlightVoices {
  constructor(c, bus, noise, model) {
    this.c = c;
    this.stoppable = [];
    this.dry = gain(c, bus.motors);
    this.space = room(c, this.dry);
    this.tone = filter(c, this.dry, "lowpass", 3400);
    this.tone.connect(this.space.send);
    this.ground = c.createDelay(0.03);
    this.ground.delayTime.value = 0.008;
    this.hollow = gain(c, this.dry);
    this.tone.connect(this.ground).connect(this.hollow);
    this.world = gain(c, bus.world, 1);
    this.rain = gain(c, this.world);
    this.leaves = gain(c, this.world);
    this.traffic = gain(c, this.world);
    this.passPan = pan(c, this.traffic, 0);
    this.hum = c.createOscillator();
    this.hum.setPeriodicWave(
      spectrum(c, [0, 0.64, 0.42, 0.14, 0.31, 0.06, 0.12, 0.09], 0.65),
    );
    this.hum.connect(this.passPan);
    this.hum.start();
    this.stoppable.push(this.hum);
    this.wake = filter(c, this.passPan, "bandpass", 530, 0.61);
    this.stoppable.push(loop(c, noise, this.wake, 1.7));
    this.wind = gain(c, bus.air);
    this.pan = pan(c, this.wind, 0);
    this.rush = filter(c, this.pan, "lowpass", 650);
    this.body = gain(c, this.tone);
    this.buffet = filter(c, this.body, "bandpass", 880, 0.85);
    this.rough = gain(c, this.tone);
    this.stoppable.push(
      loop(c, noise, filter(c, this.rain, "highpass", 1750), 0.62),
      loop(c, noise, filter(c, this.leaves, "bandpass", 3900, 0.55), 2.05),
      loop(c, noise, this.rush, 1.1),
      loop(c, noise, this.buffet, 0.15),
      loop(c, noise, filter(c, this.rough, "lowpass", 225), 2.2),
    );
    const flutter = c.createOscillator(),
      mod = gain(c, this.body.gain);
    this.flutter = flutter;
    this.mod = mod;
    flutter.frequency.value = 29;
    flutter.connect(mod);
    flutter.start();
    this.stoppable.push(flutter);
    this.motors = model.rotors.map((rotor, i) => {
      const stereo = pan(c, this.tone, [-0.47, 0.47, 0.39, -0.39][i]);
      const partial = (frequency, weights, phase) => {
        const src = c.createOscillator(),
          amp = gain(c, stereo);
        src.frequency.value = frequency;
        src.setPeriodicWave(spectrum(c, weights, phase));
        src.connect(amp);
        src.start();
        this.stoppable.push(src);
        return { src, amp };
      };
      const phase = [0, 1.37, 3.88, 1.84][i];
      return {
        stereo,
        shaft: partial(
          rotor.shaft,
          [0, 0.93, 0.22, 0.15, 0.06, 0.02, 0.015, 0.05],
          phase,
        ),
        blade: partial(
          rotor.blade,
          model.duct
            ? [0, 0.72, 0.36, 0.23, 0.07, 0.045, 0.02]
            : [0, 0.87, 0.24, 0.12, 0.058, 0.04, 0.02],
          phase * 0.87,
        ),
      };
    });
  }
  attach(bank) {
    const c = this.c;
    const voice = (buffer, dest, offset) => {
      const amp = gain(c, dest);
      const src = loop(c, buffer, amp, offset);
      this.stoppable.push(src);
      return { amp, src };
    };
    if (!this.slip && bank.slip) this.slip = voice(bank.slip, this.pan, 0);
    if (!this.sampled && bank.rotor) {
      this.motors.forEach((channel, i) => {
        channel.texture = voice(bank.rotor, channel.stereo, i * 1.193);
        channel.last = 0;
      });
      this.sampled = true;
    }
  }
  set(m, t = this.c.currentTime) {
    const a = m.traffic;
    glide(this.traffic.gain, a?.level * 0.21 || 0, t, 0.09);
    if (a) {
      glide(this.passPan.pan, a.pan, t, 0.042);
      glide(this.hum.frequency, a.hz, t, 0.045);
      glide(this.wake.frequency, 4.5 * a.hz, t, 0.09);
    }
    if (this.slip) {
      glide(this.slip.src.playbackRate, 0.66 + m.wind * 1.55, t, 0.1);
      glide(this.slip.amp.gain, 0.53 + 0.54 * m.wash, t, 0.12);
    }
    glide(this.dry.gain, m.tone, t, 0.058);
    glide(this.tone.frequency, m.pass, t);
    glide(this.space.send.gain, m.space, t, 0.09);
    glide(this.buffet.frequency, 400 + m.motor * 1500 + (m.duct ? 470 : 0), t);
    glide(this.body.gain, m.turbulence, t);
    glide(this.rough.gain, m.ground * 0.2 + m.wash * m.motor * 0.72, t);
    glide(this.flutter.frequency, 14 + 38 * m.motor, t, 0.05);
    glide(this.mod.gain, m.turbulence * (0.09 + 0.61 * m.wash), t);
    // A moving echo shifts pitch a little, as it does in life. Keep it slow.
    m.echo?.forEach((d, i) => glide(this.space.taps[i].delayTime, d, t, 0.22));
    glide(this.ground.delayTime, m.hollow?.delay, t, 0.07);
    glide(this.hollow.gain, m.hollow?.level, t, 0.06);
    // Leaves hiss in uneven bursts, never as steady noise.
    glide(this.leaves.gain, (m.rustle ?? 0) * 0.11 * (0.7 + 0.3 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1)), t, 0.05);
    glide(this.rain.gain, m.rain * 0.083, t, 0.1);
    glide(this.wind.gain, m.wind, t, 0.068);
    glide(this.pan.pan, m.pan, t, 0.095);
    glide(this.rush.frequency, m.rushHz, t);
    this.motors.forEach((channel, i) => {
      const { shaft, blade, texture } = channel,
        p = m.rotors[i];
      if (texture) {
        const bed = rotorLayer(p, m);
        const surge = Math.max(0, p.load - channel.last);
        channel.last = p.load;
        glide(texture.src.playbackRate, bed.rate, t, 0.021);
        glide(texture.amp.gain, bed.gain * (1 + 0.6 * surge), t, 0.025);
      }
      glide(shaft.src.frequency, p.shaft, t, 0.012);
      glide(blade.src.frequency, p.blade, t, 0.012);
      glide(shaft.amp.gain, (0.039 + 0.045 * p.fault) * p.load, t, 0.018);
      glide(
        blade.amp.gain,
        (m.duct ? 0.049 : 0.034) * p.load * p.intact,
        t,
        0.017,
      );
      glide(shaft.src.detune, p.fault * 12 * Math.sin(170 * t + i), t, 0.006);
    });
  }
  stop() {
    const t = this.c.currentTime;
    glide(this.dry.gain, 0, t, 0.014);
    glide(this.world.gain, 0, t, 0.014);
    glide(this.wind.gain, 0, t, 0.014);
    for (const src of this.stoppable) src.stop(t + 0.1);
    // Break the reflection feedback paths once the tail is inaudible.
    this.stoppable[0].onended = () => {
      this.dry.disconnect();
      this.world.disconnect();
      this.wind.disconnect();
      this.tone.disconnect();
      for (const delay of this.space.taps) delay.disconnect();
      this.ground.disconnect();
    };
  }
}

// Short transients run on the audio clock. Their amplitudes pass through
// the same mute switch, mixer and compressor as the flight sound.
export function cue(c, bus, noise, name, amount = 1, when = c.currentTime) {
  const strength = clamp(amount);
  function strike(f, end, amp, duration, offset = 0, band = 0, x = 0) {
    const start = when + offset;
    const env = gain(c, pan(c, bus, x));
    const src = band ? c.createBufferSource() : c.createOscillator();
    const pitch = band ? filter(c, env, "bandpass", f, band) : src;
    if (band) src.buffer = noise;
    src.connect(band ? pitch : env);
    pitch.frequency.setValueAtTime(f, start);
    pitch.frequency.exponentialRampToValueAtTime(end, start + duration);
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(
      amp,
      start + Math.min(0.007, duration * 0.1),
    );
    env.gain.exponentialRampToValueAtTime(0.00001, start + duration);
    src.start(start);
    src.stop(start + duration + 0.005);
    src.onended = () => env.disconnect();
  }
  const bell = (notes, amp = 0.1, interval = 0.082) =>
    notes.forEach((f, i) => {
      strike(f, f, amp, 0.44 + i * 0.1, i * interval, 0, (i - 1) * 0.13);
      strike(f * 2.005, f * 2, amp * 0.24, 0.18, i * interval);
    });
  switch (name) {
    case "ui":
      strike(1040, 710, 0.038, 0.055);
      strike(3600, 1950, 0.036, 0.032, 0, 1.2);
      break;
    case "camera":
      strike(360, 870, 0.065, 0.1);
      strike(1890, 2500, 0.1, 0.08, 0, 1);
      break;
    case "shutter":
      for (const off of [0, 0.073]) {
        strike(3300, 860, 0.29, 0.097, off, 0.75);
        strike(440, 136, 0.12, 0.085, off);
      }
      break;
    case "socket":
      strike(730, 290, 0.08, 0.051);
      strike(2120, 620, 0.15, 0.082, 0.044, 1.3);
      break;
    case "repair":
      for (const off of [0, 0.043, 0.084])
        strike(3100, 730, 0.15, 0.061, off, 1.06);
      bell([740, 1109], 0.055);
      break;
    case "power":
      strike(4500, 360, 0.19, 0.105, 0, 0.82);
      bell([370, 554, 740], 0.06, 0.057);
      break;
    case "fuse":
      strike(121, 41, 0.24, 0.16);
      for (let i = 0; i < 11; i++)
        strike(
          6500 - 120 * i,
          680 + 110 * i,
          0.22 / (1 + 0.16 * i),
          0.06 + i * 0.013,
          0.012 * i * i,
          0.77,
          0.3 * Math.sin(i * 2),
        );
      strike(3100, 460, 0.23, 1.85, 0.055, 0.66);
      break;
    case "brush":
      for (const off of [0, 0.036, 0.087])
        strike(
          4400,
          760,
          0.058 + 0.22 * strength,
          0.15,
          off,
          1,
          off * 7 - 0.32,
        );
      break;
    case "branch":
      strike(380, 107, 0.15 + 0.21 * strength, 0.18);
      strike(2460, 442, 0.2 + 0.24 * strength, 0.21, 0.022, 1);
      break;
    case "gravel":
      strike(225, 51, 0.063 + 0.3 * strength, 0.22);
      strike(1660, 321, 0.095 + 0.23 * strength, 0.41, 0.03, 0.86);
      break;
    case "metal":
      strike(1186, 1171, 0.104 * strength, 0.63, 0.012);
      strike(1737, 1691, 0.093 * strength, 0.42, 0.026);
    // fall through to the main impact
    case "impact":
      strike(155 + 82 * strength, 46, 0.084 + 0.38 * strength, 0.27);
      strike(
        2550,
        245,
        0.11 + 0.59 * strength,
        0.14 + 0.21 * strength,
        0,
        0.63,
      );
      strike(580, 142, 0.07 * strength, 0.19, 0.044);
      strike(4260, 580, 0.21 * strength, 0.24, 0.063, 1.3, 0.3);
      break;
    case "splash":
      strike(880, 113, 0.63, 0.88, 0, 0.82, -0.31);
      strike(3700, 460, 0.35, 1.4, 0.068, 0.46, 0.35);
      for (let i = 0; i < 7; i++)
        strike(
          270 + 310 * Math.sin(i) ** 2,
          820 + i * 150,
          0.062,
          0.14,
          0.05 * i + 0.07,
        );
      break;
    case "gate":
      strike(440, 1740, 0.2, 0.19, 0, 0.92, -0.35);
      bell([587, 880], 0.105, 0.05);
      break;
    case "gap":
      strike(1160, 285, 0.4, 0.42, 0, 0.65, 0.35);
      bell([440, 659, 988]);
      break;
    case "land":
      strike(172, 61, 0.12, 0.24);
      strike(1260, 360, 0.18, 0.16, 0.02, 0.94);
      break;
    case "win":
      bell([293.66, 440, 587.33, 740, 880], 0.135, 0.104);
      break;
    case "reward":
      bell([587.33, 740, 880], 0.082);
      break;
    case "warning":
      bell([392, 293.66], 0.075, 0.13);
      break;
    case "start":
      strike(168, 340, 0.083, 0.29);
      strike(295, 2050, 0.1, 0.52, 0, 1);
      break;
    case "pin":
      bell([660, 880], 0.067);
      break;
  }
}
