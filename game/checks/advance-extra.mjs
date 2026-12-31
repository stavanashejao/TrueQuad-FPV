// Independent sweeps, kept out of prop_fit.py and the selection checks.
import { readFileSync } from "node:fs";
import { curves, evaluate } from "../propellers.js";
for (const name of [
  "mit_5x4_0363rd_3032",
  "mit_5x4_0364rd_4053",
  "mi_3.2x2.2_0540rd_8027",
  "mi_3.2x2.2_0541rd_12028",
  "mi_3.2x2.2_0543rd_16016",
]) {
  const rows = readFileSync(process.argv[2] + "/" + name + ".txt", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim().split(/\s+/).map(Number))
    .filter(([j, t]) => j > 0.45 && t > 0);
  if (!rows.length) {
    console.log(name, "no positive high-advance rows");
    continue;
  }
  for (const [k, i] of [
    ["ct", 1],
    ["cp", 2],
  ]) {
    const a = curves[name.startsWith("mit") ? 0 : 1][k];
    const rmse = (cap) =>
      Math.sqrt(
        rows.reduce(
          (sum, r) => sum + (evaluate(a, Math.min(cap, r[0])) - r[i]) ** 2,
          0,
        ) / rows.length,
      );
    console.log(
      name,
      k,
      rows.length,
      rmse(0.45).toFixed(6),
      rmse(Infinity).toFixed(6),
    );
  }
}
