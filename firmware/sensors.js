import { clamp } from "../tuning/profile.js";
const rad = Math.PI / 180,
  g = 9.80665;
const gyroAxis = ["Y", "Z", "X"],
  accAxis = ["Y", "Z", "X"],
  sign = [1, -1, -1];
// Keep this generator independent from the physics stream.
export function randomSource(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 2147483648 - 1;
  };
}
export function inertial(ex, s, v, acc = false) {
  const { f, c, noise } = ex;
  for (let i = 0; i < 3; i++) {
    const axis = (acc ? accAxis : gyroAxis)[i],
      a = axis.toLowerCase(),
      dir = sign[i];
    let x = v[i] * dir;
    if (f === "ap") {
      x = acc
        ? (x / (c["SIM_ACC1_SCAL_" + axis] || 1) +
            c["SIM_ACC1_BIAS_" + axis] +
            noise() * c.SIM_ACC1_RND) *
            c["INS_ACCSCAL_" + axis] -
          c["INS_ACCOFFS_" + axis]
        : x * (1 + 0.01 * c["SIM_GYR1_SCALE_" + axis]) +
          c["SIM_GYR1_BIAS_" + axis] +
          noise() * rad * s.throttle * c.SIM_GYR1_RND -
          c["INS_GYROFFS_" + axis];
    } else if (f === "inav") {
      if (acc) {
        x = ((x - (g * c["acczero_" + a]) / 4096) * c["accgain_" + a]) / 4096;
        if (ex.filters[i].acc) x = ex.filters[i].acc(x);
      } else
        x -= c.init_gyro_cal
          ? i === 2
            ? -s.o.bias * rad
            : 0
          : (c["gyro_zero_" + a] * rad) / 16.4;
    } else {
      const range = acc
        ? g * (c.acc_high_range ? 30 : 16)
        : rad * (c.gyro_high_range ? 4000 : 2000);
      if (!acc) {
        if (
          (c.gyro_overflow_detect === 2 ||
            (c.gyro_overflow_detect === 1 && i === 1)) &&
          Math.abs(x) > 0.975 * range
        )
          ex.overflow = s.t + 0.05;
        x -= ex.zero[i];
      }
      x = clamp(x, -range, range);
    }
    v[i] = x * dir;
  }
}
export function attitude(ex, s, e) {
  const { f, c, h } = ex;
  if (!ex.estimate) return e;
  const div = c.imu_process_denom || 1;
  if (s.tick % div && ex.valid) return ex.estimate;
  const step = div * h,
    rate = Math.hypot(...s.sensor) / rad,
    acc = Math.hypot(...s.acc) / g;
  const weight =
    f === "inav"
      ? clamp(
          0.5 +
            (c.ahrs_acc_ignore_rate - rate) /
              Math.max(0.001, 2 * c.ahrs_acc_ignore_slope),
        )
      : 1;
  const kp = (c.imu_dcm_kp ?? c.ahrs_dcm_kp) / 10000,
    ki = (c.imu_dcm_ki ?? c.ahrs_dcm_ki) / 10000;
  const a = ex.estimate;
  if (!ex.valid) {
    a.copy(e);
    ex.valid = true;
  }
  for (const i of [0, 2]) {
    const key = i ? "z" : "x";
    const tilt = i
      ? Math.atan2(s.acc[0], s.acc[1])
      : -Math.atan2(s.acc[2], Math.hypot(s.acc[0], s.acc[1]));
    const error =
      Math.sin(tilt - a[key]) * weight * (Math.abs(acc - 1) < 0.25 ? 1 : 0);
    ex.integral[i] = clamp(ex.integral[i] + ki * error * step, -0.2, 0.2);
    const pred = a[key] + step * (s.sensor[i] + kp * error + ex.integral[i]);
    // Bounded complementary estimate anchored to the virtual attitude.
    a[key] =
      e[key] +
      clamp(
        Math.atan2(Math.sin(pred - e[key]), Math.cos(pred - e[key])),
        -0.45,
        0.45,
      ) *
        Math.exp(-step * 2);
  }
  a.y = e.y;
  return a;
}
export function instruments(ex, s, dt) {
  const { c, f } = ex;
  if (f !== "ap") return;
  const { p, origin, t } = s;
  const alt = p.y - origin.y;
  const z = ex.nav;
  if (t >= z.nextBaro) {
    z.nextBaro = t + 0.02;
    z.history.push([
      t + c.SIM_BARO_DELAY * 0.001,
      alt +
        (s.powertrain.baroError??0) + t * c.SIM_BARO_DRIFT +
        c.SIM_BARO_GLITCH +
        ex.navNoise() * c.SIM_BARO_RND,
    ]);
    while (z.history.length && z.history[0][0] <= t) {
      const packet = z.history.shift();
      if (!c.SIM_BARO_FREEZE) z.alt = packet[1];
    }
  }
  gpsPacket(ex, s);
}
export function gpsPacket(ex, s) {
  const { c, nav: z } = ex;
  const { p, origin, v } = s,
    t = s.t + s.powertrain.idleTime,
    alt = p.y - origin.y;
  z.sats = s.ledger?.gps?.[0]>=1 || c.SIM_GPS_DISABLE || t < c.SIM_GPS_LOCKTIME ? 0 : c.SIM_GPS_NUMSATS;
  z.lock = z.sats >= 4;
  if (t >= z.next && z.lock) {
    z.next = t + 1 / c.SIM_GPS_HZ;
    const noise = () => ex.navNoise() * c.SIM_GPS_NOISE;
    z.gps.push({
      due: t + c.SIM_GPS_LAG_MS * 0.001,
      north: origin.z - p.z + noise() + c.SIM_GPS_GLITCH_X,
      east: p.x - origin.x + noise() + c.SIM_GPS_GLITCH_Y,
      height:
        alt +
        noise() -
        c.SIM_GPS_GLITCH_Z +
        c.SIM_GPS_DRIFTALT * Math.sin(0.2 * t),
      accuracy: c.SIM_GPS_ACC,
      ve: v.x + c.SIM_GPS_VERR_Y,
      vn: -v.z + c.SIM_GPS_VERR_X,
      up: v.y - c.SIM_GPS_VERR_Z,
    });
  }
  while (z.gps.length && z.gps[0].due <= t) z.fix = z.gps.shift();
  if (!z.lock) {z.fix = null; z.gps.length=0;z.next=t;}
}
export function current(ex, s, h) {
  const { c, f } = ex;
  let x = s.amps;
  if (f === "bf") {
    const u = s.tick ? Math.trunc(s.throttle * 1000) : 0;
    x =
      c.meter === 1
        ? (c.ibatv_offset +
            Math.trunc(
              ((u + Math.trunc((u * u) / 50)) * c.ibatv_scale) / 1000,
            )) *
          0.01
        : c.meter === 2
          ? x + c.esc_sensor_current_offset * 0.001
          : c.ibata_scale
            ? (x * 400) / c.ibata_scale + c.ibata_offset * 0.001
            : 0;
    ex.current +=
      ((x - ex.current) * h) / (h + c.ibat_lpf_period / (20 * Math.PI));
  } else if (f === "inav")
    ex.current = x = c.current_meter_scale
      ? (400 * x - c.current_meter_offset) / c.current_meter_scale
      : 0;
  else
    ex.current = x =
      (x / 20 - c.BATT_AMP_OFFSET) * c.BATT_AMP_PERVLT * c.BATT_CURR_MULT;
  return x;
}
export function voltage(ex, s) {
  const { c, f } = ex;
  return f === "ap"
    ? (s.volts / 10 - c.BATT_VLT_OFFSET) * c.BATT_VOLT_MULT
    : f === "inav"
      ? ((c.bat_voltage_src
          ? s.volts + s.amps * s.powertrain.resistance
          : s.volts) *
          c.vbat_scale) /
        1100
      : s.volts;
}
