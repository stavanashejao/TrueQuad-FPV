import modern from "./2026.12.2.json" with { type: "json" };
export const versions = { "2026.12.2": modern },
  axes = ["roll", "pitch", "yaw"];
export function update(c, k, v) {
  let n = { ...c, [k]: v },
    defaults = versions[c.v];
  if (/^simplified_(gyro|dterm)/.test(k)) {
    let id = k.split("_")[1],
      s = "simplified_" + id + "_filter";
    if (n[s] === "ON")
      for (let key of Object.keys(defaults))
        if (
          key.startsWith(id + "_lpf") &&
          key.endsWith("_hz") &&
          (key.includes("dyn_max") ? c[id + "_lpf1_dyn_min_hz"] : c[key])
        )
          n[key] = Math.min(
            1000,
            Math.floor((defaults[key][0] * n[s + "_multiplier"]) / 100),
          );
  } else if (k.startsWith("simplified_") && n.simplified_pids_mode !== "OFF") {
    const g = (id) => n["simplified_" + id] / 100;
    for (let x of axes.slice(0, n.simplified_pids_mode.length)) {
      let m = g("master_multiplier"),
        p = m * (x === "pitch" ? g("pitch_pi_gain") : 1),
        d = m * g("d_gain") * (x === "pitch" ? g("pitch_d_gain") : 1),
        pi = p * g("pi_gain");
      const set = (id, y) => {
          let key = id + "_" + x;
          n[key] = Math.min(defaults[key][2], Math.floor(y + 1e-7));
        },
        base = (id) => defaults[id + "_" + x][0];
      set("p", base("p") * pi);
      set("i", base("i") * pi * g("i_gain"));
      set("f", base("f") * p * g("feedforward_gain"));
      let legacy = "d_min_roll" in n,
        low = legacy ? "d_min" : "d",
        high = legacy ? "d" : "d_max";
      set(low, base(low) * d);
      set(
        high,
        d *
          (base(low) +
            (base(high) - base(low)) * g(legacy ? "dmax_gain" : "d_max_gain")),
      );
    }
  } else if (/^(?:[pidf]|d_m(?:in|ax))_(roll|pitch|yaw)$/.test(k)) {
    if (!k.endsWith("_yaw") || c.simplified_pids_mode === "RPY")
      n.simplified_pids_mode = "OFF";
  } else if (/^(gyro|dterm)_lpf/.test(k))
    n["simplified_" + k.split("_")[0] + "_filter"] = "OFF";
  if (k === "rates_type")
    for (let x of axes) {
      n[x + "_rc_rate"] = v === "ACTUAL" ? 7 : v === "RACEFLIGHT" ? 37 : 100;
      n[x + "_srate"] =
        v === "ACTUAL" || v === "QUICK" ? 67 : v === "RACEFLIGHT" ? 80 : 70;
      n[x + "_expo"] = v === "RACEFLIGHT" ? 50 : 0;
    }
  return n;
}
export const clamp = (x, l = 0, h = 1) => Math.max(l, Math.min(h, x));
export function rate(c, x, u) {
  let a = Math.abs(u),
    r = c[x + "_rc_rate"],
    s = c[x + "_srate"],
    e = c[x + "_expo"] / 100,
    limit = c[x + "_rate_limit"];
  if (c.rates_type === "ACTUAL") {
    const y = 10 * u * (r + Math.max(0, s - r) * a * (1 - e + e * a ** 4));
    return clamp(y, -limit, limit);
  }
  const v = u * (1 - e + e * a * a);
  const superGain = 1 / Math.max(0.01, 1 - (a * s) / 100);
  let y;
  switch (c.rates_type) {
    case "BETAFLIGHT":
      y = 2 * (r + 14.54 * Math.max(0, r - 200)) * u * (1 - e + e * a ** 3) * superGain;
      break;
    case "KISS":
      y = 2 * r * v * superGain;
      break;
    case "RACEFLIGHT":
      y = 10 * r * v * (1 + (a * s) / 100);
      break;
    case "QUICK": {
      const expo = c.quickrates_rc_expo === "ON";
      const gain = 1 - (2 * r) / Math.max(1, 2 * r, 10 * s);
      y = (2 * r * (expo ? v : u)) / Math.max(0.01, 1 - (expo ? a : Math.abs(v)) * gain);
      break;
    }
  }
  return clamp(y, -limit, limit);
}
// Scope is defined by the tagged firmware, slots are local game saves.
export const current = "2026.12.2";
export const reference = (k) =>
  k !== "v" &&
  !Object.values(versions).some((fields) => Object.hasOwn(fields, k));
export const basicKeys = [
  "P",
  "I",
  "D",
  "feed",
  "rate",
  "expo",
  "filter",
  "deadband",
];
export function limits(c, k) {
  const [d, min, max] = versions[c.v][k];
  const caps = {
    BETAFLIGHT: [255, 100],
    RACEFLIGHT: [200, 255],
    KISS: [255, 99],
    ACTUAL: [200, 200],
    QUICK: [255, 200],
  };
  return [
    d,
    min,
    /_rc_rate$/.test(k)
      ? caps[c.rates_type][0]
      : /_srate$/.test(k)
        ? caps[c.rates_type][1]
        : max,
  ];
}
export function profile(raw) {
  const v = raw?.v === "4.5.5" ? current : raw?.v;
  if (typeof v !== "string" || !Object.hasOwn(versions, v)) return null;
  const c = {
    v,
    rates_type: versions[v].rates_type[1].includes(raw.rates_type)
      ? raw.rates_type
      : "ACTUAL",
  };
  for (const k of Object.keys(versions[v])) {
    if (reference(k)) continue;
    const [d, lo, hi] = limits(c, k),
      x = raw[k];
    if (Array.isArray(d)) {
      c[k] = d.map((def, i) =>
        Number.isFinite(x?.[i]) ? clamp(Math.round(x[i]), lo, hi) : def,
      );
      continue;
    }
    c[k] = Array.isArray(lo)
      ? lo.includes(x)
        ? x
        : d
      : Number.isFinite(x)
        ? clamp(Math.round(x), lo, hi)
        : d;
  }
  return c;
}
export function slots(raw, v) {
  const a = raw?.[v] ?? (v === current ? raw?.["4.5.5"] : null) ?? {};
  const slot = (x) => ([0, 1, 2, 3].includes(x) ? x : 0);
  const s = {
    PID: slot(a.PID),
    cellProfiles: Array.from({ length: 4 }, (_, i) => {
      const x = a.cellProfiles?.[i];
      return Number.isInteger(x) && x >= -1 && x <= 8 ? x : 0;
    }),
    Rates: slot(a.Rates),
    Global: 0,
    data: {},
    names: {},
  };
  for (const scope of ["PID", "Rates", "Global"]) {
    s.names[scope] = Array.from({ length: 4 }, (_, i) =>
      String(a.names?.[scope]?.[i] ?? "").slice(0, 8),
    );
    s.data[scope] = Array.from(
      { length: scope === "Global" ? 1 : 4 },
      (_, i) => {
        const c = profile({ ...a.data?.[scope]?.[i], v });
        return Object.fromEntries(
          Object.keys(c)
            .filter((k) => versions[v][k]?.[4] === scope)
            .map((k) => [k, c[k]]),
        );
      },
    );
  }
  return s;
}
export function selected(banks, v) {
  const b = banks[v];
  return profile({
    v,
    ...b.data.Global[0],
    ...b.data.PID[b.PID],
    ...b.data.Rates[b.Rates],
  });
}
export function writeBank(banks, c) {
  const b = banks[c.v];
  for (const [k, value] of Object.entries(c)) {
    const scope = versions[c.v][k]?.[4];
    if (scope) b.data[scope][b[scope]][k] = value;
  }
}
// Betaflight 2026.12.2 fc/rc.c. Both quadratic segments have linear x.
// Sample the ordinates once, including degenerate endpoints at mid=0/100.
export function throttleTable(c) {
  const m = c.thr_mid / 100, h = c.thr_hover / 100, e = c.thr_expo / 100;
  return Float64Array.from({length:12}, (_,i) => {
    const x=i/11;
    if(x<=m){
      const t=m ? x/m : 0;
      return h*t*(1+e*(1-t));
    }
    const t=(x-m)/(1-m);
    return h+(1-h)*t*(1-e*(1-t));
  });
}
export function throttleCurve(c,x,table=throttleTable(c)){
  const t=clamp(x)*11, i=Math.min(10,Math.floor(t));
  return table[i]+(t-i)*(table[i+1]-table[i]);
}
