// Diagonal mass covariance in the principal frame, in m². The inertia triangle
// inequalities follow from nonnegative second moments along all three axes.
export function principalInertia(mass, radius, scale = 1) {
  const v = (radius * scale) ** 2;
  const xx = 0.68 * v,
    yy = 0.04 * v,
    zz = 0.82 * v;
  return [mass * (yy + zz), mass * (zz + xx), mass * (xx + yy)];
}

// Implicit midpoint for Euler's equations with a signed body-Y rotor momentum.
// The corresponding Cayley rotation gives the same discrete angular increment.
// In torque-free motion the map preserves rotational kinetic energy and spatial
// angular momentum to the accuracy of the fixed point solve.
export function integrateAttitude(
  w,
  q,
  increment,
  J,
  mx,
  my,
  mz,
  rotorL,
  h,
  damping = null,
) {
  const [a, b, c] = J,
    x = w.x,
    y = w.y,
    z = w.z;
  let u = x,
    v = y,
    r = z;
  const dx = damping?.[0] || 0,
    dy = damping?.[1] || 0,
    dz = damping?.[2] || 0;
  for (let iteration = 0; iteration < 18; iteration++) {
    const i = x + h * 0.5 * ((mx - (c - b) * v * r + r * rotorL) / a - dx * u);
    const j = y + h * 0.5 * ((my - (a - c) * r * u) / b - dy * v);
    const k = z + h * 0.5 * ((mz - (b - a) * u * v - u * rotorL) / c - dz * r);
    const error = Math.max(Math.abs(i - u), Math.abs(j - v), Math.abs(k - r));
    u = i;
    v = j;
    r = k;
    if (error < 1e-12) break;
    if (iteration === 17) throw new RangeError("Angular step did not converge");
  }
  w.set(2 * u - x, 2 * v - y, 2 * r - z);
  q.multiply(
    increment.set(0.5 * h * u, 0.5 * h * v, 0.5 * h * r, 1).normalize(),
  ).normalize();
}

// Subcycle frame motion above the highest modeled shaft harmonic. Box integration
// and the analogue single pole precede the slower sampled gyro. Still reduced order.
export function frameResponse(s, h, mean) {
  const natural =
    2 *
    Math.PI *
    s.f.res *
    Math.sqrt((s.o.stiffness / 100) * (1 - 0.46 * s.frameDamage) * (s.flexFactor ?? 1));
  const substeps = 12,
    sub = h / substeps;
  const dr = 2 * Math.PI * mean * sub,
    k = natural ** 2;
  const driveScale =
    (mean / s.maxSpin) ** 2 *
    (s.o.flex * (s.hw?.build.flex ?? 1) + 45*(s.powertrain?.ice ?? 0) + s.o.imbalance + s.o.bearing * 0.35 + s.frameDamage * 76) *
    0.001;
  // Excite the frame at each affected shaft frequency. A missing
  // propeller loses its aerodynamic forcing as well as its lift.
  const faults = s.faultHarmonics ??= new Float64Array(12);
  let count=0;
  for (let i = 0; i < 4; i++) {
    const loss = s.damage[i],
      wear = s.motorDamage[i]+.65*(s.armDamage?.[i]??0)+(s.practice?.shaft[i]??0)*.65;
    if (!loss && !wear) continue;
    const speed = s.rps[i];
    // Imbalance grows with every missing blade piece. Only a bare hub, with
    // nothing left to throw, runs smoothly again.
    const bare = Math.min(1, Math.max(0, (1 - loss) / 0.04));
    const amp =
      ((0.27 * loss * (1 - 0.35 * loss)) * bare + 0.044 * wear) * (speed / s.maxSpin) ** 2;
    if (amp){
      faults[count++]=amp;
      faults[count++]=s.rotorPhase[i];
      faults[count++]=speed*sub*2*Math.PI*(i%2?1:-1);
    }
  }
  // Every motor also shakes the gyro directly at its own speed. About 6 deg/s
  // at full power on a clean build, after the sensor's 258 Hz analogue filter.
  const tones = s.motorTones ??= new Float64Array(12);
  const spinning = s.powered && mean > 1;
  const scale = (s.hw?.build.flex ?? 1) * (1 + 0.04 * s.o.imbalance + 0.02 * s.o.bearing);
  for (let i = 0; i < 4 && spinning; i++) {
    const hz = s.rps[i], wear = s.damage[i] * 6 + s.motorDamage[i] * 5;
    tones[3 * i] = 0.1 * scale * (1 + wear) * Math.pow(Math.max(0, hz / s.maxSpin), 1.5) /
      Math.sqrt(1 + (hz / 258) ** 2);
    tones[3 * i + 1] = s.rotorPhase[i] * (i % 2 ? 1 : -1) + i * 1.9;
    tones[3 * i + 2] = hz * sub * 2 * Math.PI;
  }
  const bins = s.gyroNoise ??= new Float64Array(4);
  const width = substeps / bins.length, mount = s.o.mount * 0.01;
  bins.fill(0);
  let sum = 0;
  const attenuation=1-Math.exp(-2*Math.PI*155*sub);
  for (let j = 0; j < substeps; j++) {
    const phi = s.phase + dr * (j + 0.5);
    let drive = driveScale * (Math.sin(phi) + 0.3 * Math.cos(2 * phi));
    for(let i=0;i<count;i+=3)drive+=faults[i]*Math.sin(faults[i+1]+(j+.5)*faults[i+2]);
    const midRate =
      (s.flexRate + sub * 0.5 * k * (drive - s.vib)) /
      (1 + sub * 0.15 * natural + k * (sub * 0.5) ** 2);
    s.vib += sub * midRate;
    s.flexRate = 2 * midRate - s.flexRate;
    s.analog += attenuation * (s.vib - s.analog);
    let tone = 0;
    if (spinning) for (let i = 0; i < 12; i += 3) {
      const a = tones[i + 1] + (j + 0.5) * tones[i + 2];
      tone += tones[i] * (Math.sin(a) + 0.35 * Math.sin(2 * a));
    }
    // Healthy motor tones are for the gyro. Pilots feel and see the frame mode.
    sum += s.analog;
    bins[(j / width) | 0] += s.analog + tone;
  }
  s.phase = (s.phase + dr * substeps) % (2 * Math.PI);
  const loose = (s.o.loose+80*(s.practice?.loose??0)) * 0.0006 *
    Math.sin(s.t * 2 * Math.PI * 18);
  for (let i = 0; i < bins.length; i++) bins[i] = (bins[i] / width + loose) * mount;
  return (sum / substeps + loose) * mount;
}
