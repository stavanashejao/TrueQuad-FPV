// Run with a UIUC data directory populated by prop_fit.py.
import { readFileSync } from "node:fs";
import { curves, evaluate } from "../propellers.js";
for (const [index, file] of [
  [0, "mit_5x4_0365rd_5053"],
  [1, "mi_3.2x2.2_0542rd_16025"],
  [2, "magf_7x4_2914cm_6020"],
]) {
  const rows = readFileSync(process.argv[2] + "/" + file + ".txt", "utf8")
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim().split(/\s+/).map(Number))
    .filter(([j, t]) => j > 0.45 && t > 0);
  for (const [key, column] of [
    ["ct", 1],
    ["cp", 2],
  ]) {
    const error = (cap) =>
      Math.sqrt(
        rows.reduce(
          (sum, row) =>
            sum +
            (evaluate(curves[index][key], Math.min(cap, row[0])) -
              row[column]) **
              2,
          0,
        ) / rows.length,
      );
    console.log(
      file,
      key,
      rows.length,
      "RMSE",
      error(0.45).toFixed(6),
      "->",
      error(1).toFixed(6),
    );
    if (error(1) > error(0.45)) throw Error("Regression");
  }
}
