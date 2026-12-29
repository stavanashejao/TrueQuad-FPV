// Reduced digital filters. INAV Kalman and predictor recurrences adapted from
// iNavFlight/inav 9.0.1 flight/{kalman,smith_predictor}.c (GPL-3.0-or-later).
import { low, section } from "../tuning/controller.js";
import { clamp } from "../tuning/profile.js";
const rad = Math.PI / 180;
export function predictor(h, ms, gain, hz) {
  const ring = new Float64Array(1 + Math.floor((ms * 0.001) / h)),
    smooth = low(h, hz);
  let cursor = 0;
  return (x) => {
    if (ms <= 0.1) return x;
    ring[cursor] = x;
    cursor = (cursor + 1) % ring.length;
    return x + gain * (x - smooth(ring[cursor]));
  };
}
export function kalman(q) {
  let p = 30,
    x = 0,
    last = 0,
    e = 1,
    sum = 0,
    variance = 0,
    i = 0;
  const samples = new Float64Array(65),
    squares = samples.slice();
  return (input, target) => {
    const y = input / rad;
    sum += samples[i] = y;
    variance += squares[i] = (y - (sum - y) / 64) ** 2;
    i = (i + 1) % 65;
    sum -= samples[i];
    variance -= squares[i];
    last = x += x - last;
    if (Math.abs(last) > 1e-8) e = Math.abs(1 - target / rad / last);
    p += q * 0.03 * e;
    const r = 0.67 * Math.sqrt(Math.max(0, variance / 64)),
      k = p / (p + r || 1);
    x += k * (y - x);
    p *= 1 - k;
    return x * rad;
  };
}
function notch(h, hz, q, att) {
  const filter = section(h, hz, q),
    wet = 1 - 10 ** (-att / 20);
  return (x, f) => x + wet * (filter(x, f) - x);
}
function slot(c, h, n) {
  const key = "FILT" + n + "_";
  if (!c[key + "TYPE"]) return null;
  return notch(
    h,
    c[key + "NOTCH_FREQ"],
    c[key + "NOTCH_Q"],
    c[key + "NOTCH_ATT"],
  );
}
function harmonics(c, h, id) {
  const get = (k) => c[id + k];
  if (!get("ENABLE")) return null;
  const ref = get("REF"),
    base = get("FREQ"),
    mode = get("MODE"),
    options = get("OPTS"),
    bank = [];
  const spread = get("BW") / (32 * base);
  for (let i = 0; i < 16; i++) {
    if (!(get("HMNCS") & (1 << i))) continue;
    const factors =
      options & 16
        ? [1 - spread, 1, 1 + spread]
        : options & 1
          ? [1 - spread, 1 + spread]
          : [1];
    for (const a of factors)
      bank.push({
        multiple: (i + 1) * a,
        filters: Array.from({ length: options & 2 && mode === 3 ? 4 : 1 }, () =>
          notch(h, 0, Math.max(0.5, base / get("BW")), get("ATT")),
        ),
      });
  }
  const floor = get("FM_RAT") * base;
  const rates = new Float64Array(4);
  return (s, x) => {
    if (options & 4 || !(s.tick % 5) || !rates[0]) {
      const mean = s.rps.reduce((a, b) => a + b, 0) / 4;
      for (let j = 0; j < 4; j++) {
        let f =
          mode === 0 || !ref
            ? base
            : mode === 1
              ? base * Math.sqrt(s.throttle / ref)
              : mode === 4
                ? s.f.res * Math.sqrt(s.o.stiffness / 100)
                : ref *
                  (mode === 2
                    ? s.rps[0]
                    : mode === 5
                      ? s.rps[1]
                      : options & 2
                        ? s.rps[j]
                        : mean);
        rates[j] = f > 0 || options & 32 ? Math.max(floor, f) : base;
      }
    }
    for (const z of bank)
      for (let i = 0; i < z.filters.length; i++)
        x = z.filters[i](x, rates[i] * z.multiple);
    return x;
  };
}
export function filters(f, c, h) {
  return ["PIT", "YAW", "RLL"].map((axis) => {
    if (f === "ap") {
      const banks = ["INS_HNTCH_", "INS_HNTC2_"]
        .map((id) => harmonics(c, h, id))
        .filter(Boolean);
      return {
        target: slot(c, h, c["ATC_RAT_" + axis + "_NTF"]),
        error: slot(c, h, c["ATC_RAT_" + axis + "_NEF"]),
        gyro(s, x) {
          for (const b of banks) x = b(s, x);
          return x;
        },
      };
    }
    if (f === "inav") {
      const k = c.setpoint_kalman_enabled ? kalman(c.setpoint_kalman_q) : null;
      const predict = predictor(
        h,
        c.smith_predictor_delay,
        c.smith_predictor_strength,
        c.smith_predictor_lpf_hz,
      );
      const hz = c.acc_notch_hz,
        cut = c.acc_notch_cutoff;
      const acc =
        hz > cut ? section(h, hz, (hz * cut) / (hz * hz - cut * cut)) : null;
      const peak = c.dynamic_gyro_notch_mode
        ? section(h, 0, c.dynamic_gyro_notch_3d_q / 100)
        : null;
      return {
        acc,
        gyro(s, x, i) {
          if (peak && s.alt.c.dynamic_gyro_notch_enabled) {
            const center = s.rps[i];
            x = peak(
              x,
              center >= s.alt.c.dynamic_gyro_notch_min_hz ? center : 0,
            );
          }
          return predict(k ? k(x, s.setpoint[i]) : x);
        },
      };
    }
    return {};
  });
}
