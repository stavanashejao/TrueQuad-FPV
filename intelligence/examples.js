import fs from "node:fs";
const cases = fs
  .readFileSync("docs/tune-trials.csv", "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => {
    const [frame, change, , rise, overshoot, settling, rms, residual, clip] =
      line.trim().split(",");
    return {
      frame,
      change,
      rise: +rise,
      overshoot: +overshoot,
      settling: settling ? +settling : null,
      rms: +rms,
      residual: +residual,
      clip: +clip,
    };
  });
fs.writeFileSync("intelligence/examples.json", JSON.stringify(cases) + "\n");
