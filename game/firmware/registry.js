// Compact rows contain a game preset and either choices, length or numerical limits.
// These are keyed by the upstream identifier. Never apply arbitrary saved keys.
import registry from "./options.json" with { type: "json" };
import { navFields, navGroup } from "./nav-settings.js";
import bands from "./bands.json" with { type: "json" };
export { registry };
const on = [0, ["Off", "On"]];
export const gates = {
  bf: {
    overlay: on,
    video: on,
    strip: on,
    reversible: on,
    reverse: on,
    launch: on,
    meter: [0, ["ADC", "Virtual", "ESC"]],
    pit: on,
    prior: [0, 0, 100000],
  },
  inav: { overlay: on, video: on, reversible: on, motorStop: on, pit: on },
  ap: { overlay: on, video: on, pwm: [1500, 900, 2100], wind: on, spool: on },
};
const defaults = {};
for (const family in registry) {
  const def = (defaults[family] = {});
  for (const [k, [d]] of Object.entries({
    ...registry[family],
    ...navFields[family],
    ...gates[family],
  }))
    def[k] = d;
  if (family === "ap") {
    for (let j = 1; j <= 4; j++) {
      const prefix = "OSD" + j + "_";
      for (const [item, x, y] of [
        ["BAT_VOLT", 1, 1],
        ["FLTIME", 26, 1],
        ["RSSI", 48, 1],
        ["ALTITUDE", 1, 10],
        ["GSPEED", 48, 10],
        ["CRSSHAIR", 30, 11],
        ["MESSAGE", 19, 4],
      ]) {
        Object.assign(def, {
          [prefix + item + "_EN"]: 1,
          [prefix + item + "_X"]: x,
          [prefix + item + "_Y"]: y,
        });
      }
    }
  }
  if (family === "bf")
    for (const [k, x, y] of [
      ["vbat", 1, 1],
      ["tim_1", 28, 1],
      ["rssi", 50, 1],
      ["warnings", 20, 6],
      ["crosshairs", 32, 16],
      ["altitude", 1, 14],
      ["gps_speed", 51, 14],
    ]) {
      def["osd_" + k + "_pos"] = pack(x, y, 7);
    }
}
export function pack(x, y, profiles, variant = 0) {
  return (
    (x & 31) |
    ((x & 32) << 5) |
    ((y & 31) << 5) |
    ((profiles & 7) << 11) |
    ((variant & 3) << 14)
  );
}
export function unpack(n) {
  return [(n & 31) | ((n >> 5) & 32), (n >> 5) & 31, (n >> 11) & 7, n >> 14];
}
export function value(row, v) {
  const [d, l, h, step = 1] = row;
  if (typeof d === "string")
    return typeof v === "string" ? v.replace(/[^\w .+-]/g, "").slice(0, l) : d;
  if (!Number.isFinite(v)) return d;
  if (Array.isArray(l))
    return Number.isInteger(v) && l[v] !== undefined ? v : d;
  return Math.max(l, Math.min(h, +(Math.round(v / step) * step).toFixed(6)));
}
export function clean(raw) {
  const out = {};
  for (const f of Object.keys(registry)) {
    if (!raw?.[f]) continue;
    const dst = (out[f] = {});
    for (const [k, v] of Object.entries(raw[f])) {
      if (!Object.hasOwn(defaults[f], k) || k === "VTX_FREQ") continue;
      dst[k] = value(registry[f][k] ?? navFields[f][k] ?? gates[f][k], v);
    }
  }
  return out;
}
export const familyOf = (o) => (o.bf ? "bf" : o.altTune?.family);
export function resolve(f, raw = {}) {
  const c = { ...defaults[f], ...raw };
  if (f === "ap") c.VTX_FREQ = bands[c.VTX_BAND][c.VTX_CHANNEL];
  return c;
}
export function video(c, f, armed = true, first = false, failsafe = false) {
  if (!c?.video) return null;
  if (f === "ap")
    return {
      mhz: c.VTX_FREQ,
      mw: c.VTX_ENABLE ? Math.min(c.VTX_POWER, c.VTX_MAX_POWER) : 0,
    };
  const pit = c.pit,
    low =
      !armed && !failsafe &&
      (c.vtx_low_power_disarm === 1 || (first && c.vtx_low_power_disarm === 2));
  const ch = pit && c.vtx_pit_mode_chan ? c.vtx_pit_mode_chan : c.vtx_channel;
  let mhz = bands[c.vtx_band - 1]?.[ch - 1] || c.vtx_freq || 5800;
  if (c.vtx_frequency_group)
    mhz = c.vtx_frequency_group === 1 ? 2400 + 5 * (ch - 1) : bands[6][ch - 1];
  if (pit && c.vtx_pit_mode_freq) mhz = c.vtx_pit_mode_freq;
  return {
    mhz,
    mw: pit
      ? 1
      : Math.min(
          c.vtx_max_power_override || 10000,
          [0, 25, 100, 200, 400, 600, 800, 1000, 1600][low ? 1 : c.vtx_power],
        ),
  };
}
export { navFields };
export function group(k) {
  if (navFields.bf[k] || navFields.inav[k] || navFields.ap[k]) return navGroup(k);
  if (/^(SIM_GPS_|gps_)/.test(k)) return "GPS";
  if (/^OSD\d/.test(k)) return "Screen " + k[3];
  if (/^osd/i.test(k)) return "OSD";
  if (/^vtx/i.test(k)) return "Video";
  if (/^led/.test(k)) return "LED strip";
  if (/^(LOG|blackbox)/.test(k)) return "Logging";
  if (/^(SIM_WIND)/.test(k)) return "Wind";
  if (/^(FILT|INS_HNT|ATC_RAT|dynamic_gyro|smith|setpoint)/.test(k))
    return "Filters";
  if (/^(gyro|acc|ahrs|imu|INS_|SIM_(ACC|GYR|BARO|GPS))/.test(k))
    return "Sensors";
  if (
    /^(bat|vbat|ibat|esc|current|limit|report|BATT|SIM_BATT|MOT_BAT)/.test(k) &&
    !k.endsWith("_name")
  )
    return "Power";
  if (/^(stats|tz)|name$/.test(k)) return "Flight records";
  if (/^(rx|rssi|RCMAP|small_angle)/.test(k)) return "Receiver";
  return "Flight";
}
