// The numbers that matter for each kind of part, for the bars on the cards.
import { videoModels } from "../rf.js";
const grams = ["Weight", (x) => x.g, (v) => +v.toFixed(1) + " g"];
const table = {
  frame: [["Prop size", (x) => x.diam, (v) => v + "″"], ["Wheelbase", (x) => x.span, (v) => v + " mm"], grams],
  motor: [["KV", (x) => x.kv, (v) => String(v)], ["Torque", (x) => x.statorWidth ** 2 * x.statorHeight / 1000, (v) => v.toFixed(1)], grams],
  prop: [["Pitch", (x) => x.nominalPitch * x.pitch / 100, (v) => v.toFixed(1) + "″"], ["Blades", (x) => x.blades, (v) => String(v)], grams],
  pack: [["Capacity", (x) => x.capacity, (v) => v + " mAh"],
    ["Full burst", (x) => x.capacity * 0.001 * (x.chemistry === "Li-ion" ? 12 : 55), (v) => Math.round(v) + " A"], grams],
  fc: [["Loop delay", (x) => x.processing, (v) => +v.toFixed(2) + " ms"], ["Gyro noise", (x) => x.noise, (v) => String(v)], grams],
  esc: [["Current", (x) => x.current, (v) => v + " A"], ["Response", (x) => x.esc, (v) => +v.toFixed(1) + " ms"], grams],
  vtx: [["Delay", (x) => x.delay, (v) => v + " ms"], ["Open range", (x) => videoModels[x.id]?.[0] ?? 0, (v) => v / 1000 + " km"], grams],
  camera: [["View", (x) => x.fov, (v) => v + "°"], grams],
  rx: [["Delay", (x) => x.delay, (v) => v + " ms"], grams],
  radio: [["Delay", (x) => x.delay, (v) => v + " ms"]],
  gps: [["Updates", (x) => x.hz ?? 0, (v) => v + " Hz"], grams],
  guard: [["Softer hits", (x) => (1 - (x.effect?.impact ?? 1)) * 100, (v) => Math.round(v) + " %"],
    ["Extra drag", (x) => ((x.effect?.drag ?? 1) - 1) * 100, (v) => Math.round(v) + " %"], grams],
  cap: [["Less noise", (x) => (1 - (x.calm ?? 1)) * 100, (v) => Math.round(v) + " %"], grams],
  antenna: [["Gain", (x) => x.gain + 4, (v) => (v - 4 > 0 ? "+" : "") + +(v - 4).toFixed(1) + " dB"],
    ["Blind spot", (x) => x.hollow, (v) => Math.round(v * 100) + " %"], grams],
  ground: [["Gain ahead", (x) => x.rx + (x.beam || 0) + 4, (v) => (v - 4 > 0 ? "+" : "") + (v - 4) + " dB"],
    ["Screen delay", (x) => x.lag, (v) => "+" + v + " ms"]],
  action: [["Wind area", (x) => (x.cda ?? 0) * 1e4, (v) => Math.round(v) + " cm²"], grams],
  flow: [["Range", (x) => x.range ?? 0, (v) => v + " m"], grams],
};
export function facts(x, list) {
  return (table[x.k] ?? (x.g ? [grams] : [])).map(([name, read, show]) => {
    const value = read(x), top = Math.max(...list.map(read), 1e-9);
    return [name, show(value), Math.max(0.03, Math.min(1, value / top))];
  });
}
// Ways to put the cards in order.
export const orders = {
  fit: ["Best fit first"],
  light: ["Lightest", (a, b) => a.g - b.g],
  heavy: ["Heaviest", (a, b) => b.g - a.g],
  strong: ["Strongest", null],
  cheap: ["Lowest price", (a, b) => a.price - b.price],
};
export function arrange(list, order, k) {
  const main = { motor: 1, pack: 0, esc: 0, vtx: 1, prop: 0, antenna: 0, ground: 0, flow: 0, cap: 0, guard: 0, gps: 0, camera: 0, frame: 0 }[k];
  const by = order === "strong" ? main == null ? null : (a, b) => table[k][main][1](b) - table[k][main][1](a) : orders[order]?.[1];
  return by ? [...list].sort(by) : list;
}
