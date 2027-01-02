// Limits and source links are documented in VALIDATION.md. The two analog
// class presets have representative input ranges. Auto rail choice and
// restart behaviour are game assumptions, never physical setup advice.
export const supplyLimits = {
  "vtx-0": { min: 6, max: 36, rail: 9 },
  "vtx-1": { min: 7, max: 36, rail: 9 },
  "vtx-2": { min: 3.7, max: 13.2, rail: 5 },
  "vtx-3": { min: 7.4, max: 26.4, rail: 9 },
  "vtx-4": { min: 6, max: 25.2, rail: 9 },
  "vtx-5": { min: 7, max: 25, rail: 9, cap: 200 },
  "vtx-6": { min: 2.8, max: 13, rail: 5, cap: 200 },
  "vtx-7": { min: 3.1, max: 13, rail: 5, cap: 500 },
  "vtx-8": { min: 7.4, max: 26.4, rail: 9 },
};
const factoryHD = [25, 200];
export function outputMW(parts, tx) {
  const requested = tx?.mw ?? parts?.power?.mw ?? 100;
  if (requested <= 1 || !parts) return requested;
  const limits = supplyLimits[parts.vtx.id];
  // The 100 mW digital Auto value is a virtual reference for the link
  // budget. Only explicit firmware requests map to discrete HDZero steps.
  const steps =
    parts.vtx.powers ?? (tx && limits?.cap === 200 ? factoryHD : null);
  if (!steps?.length) return Math.min(requested, limits?.cap ?? Infinity);
  let choice = steps[0];
  for (const value of steps) if (value <= requested) choice = value;
  return choice;
}
export function packPoweredVideo(cfg, cells) {
  const choice = cfg?.videoRail ?? 0;
  return choice === 1 || (choice === 0 && cells === 1);
}
export function videoSupply(s, d, h) {
  const limits = supplyLimits[s.hw?.p?.vtx?.id];
  if (!limits) {
    d.videoHold = 0;
    return;
  }
  const choice = s.hw.build?.cfg?.videoRail ?? 0;
  d.directVideo = packPoweredVideo(s.hw.build?.cfg, s.f?.cells);
  // Ideal step-down rail. The selected rail cannot exceed the loaded pack.
  const rail = d.directVideo
    ? s.volts
    : Math.min(choice === 2 ? 5 : choice === 3 ? 9 : limits.rail, s.volts);
  d.videoVolts = rail;
  if (rail < limits.min || rail > limits.max) {
    d.videoState = rail < limits.min ? "undervoltage" : "overvoltage";
    d.videoHold = 0.38;
  } else {
    d.videoHold = Math.max(0, (d.videoHold ?? 0) - h);
    d.videoState = d.videoHold ? "restarting" : "online";
  }
  if (d.videoHold) d.rf = 0;
}

// DC input W, RF output W. Two UNIFY PRO32 HV operating points at
// each input voltage. Interpolation between these points is synthetic.
// Do not extrapolate regulator efficiency beyond the published anchors.
export function videoInput(parts, rf, volts=14.8) {
  if(!parts) return 2.2+3*rf;
  if(parts.vtx.id==="vtx-0" && rf>=0.025){
    const v=Math.max(0,Math.min(1,(volts-14.8)/7.2));
    const t=Math.min(1,(rf-.025)/.975);
    const low=14.8*(.13+.32*t);
    const high=22*(.09+.21*t);
    return low+v*(high-low);
  }
  if(parts.vtx.id==="vtx-6" && rf>=.025) return 5;
  return parts.vtx.watts+3*rf;
}
