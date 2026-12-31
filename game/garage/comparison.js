import { initial } from "../settings.js";
import { cleanBuild } from "./construction.js";
import { hardware, fit } from "./parts.js";
import { controller, restoreTune } from "../tuning/presets.js";

// Isolated snapshots. No checkout, storage, wear settlement or tune writes.
// Keep A and B on the same front for a parts comparison. In weather mode
// the pair uses identical parts and only B gets the selected disturbance.
export function workshopPair(o, mode) {
  const b = structuredClone(o);
  b.parts = fit(b.parts);
  b.construction = cleanBuild(b.construction);
  const a = structuredClone(b);
  if (mode === "weather") return [a, b];
  if (mode !== "stock") throw new Error("Choose a comparison");
  a.parts = fit({ frame: b.parts.frame });
  a.construction = cleanBuild();
  a.wear = null;
  a.navigation = {};
  a.extensions = {};
  a.banks = undefined;
  const hw = hardware(a.parts, a.construction);
  // Keep environment, seed, and player input the same in A and B.
  for (const k of ["weight","span","diameter","propMass","kv","capacity",
    "area","profile","guardOn","spread","cg","cameraShift","batteryShift"])
    a[k] = initial[k];
  Object.assign(a, hw.settings);
  const family = controller(b);
  a.bf = a.altTune = null;
  return [restoreTune(a, family), b];
}
