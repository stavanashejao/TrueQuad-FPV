// Replay non-overlapping Blackbox recordings for each craft label.
// Source files are selected by blob prefix and one-based Blackbox session.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { observations, compareTwin } from "../twin.js";
import { fitDrive } from "../personal-drive.js";
import { airframe, frames } from "../airframe.js";
import { factory } from "../physics.js";
const dir = process.argv[2],
  files = readdirSync(dir);
const get = (key) => {
  const [prefix, n = "1"] = key.split(".");
  const paths = files.filter(
    (x) => x.startsWith(prefix) && x.endsWith("." + n + ".clean"),
  );
  if (paths.length !== 1) throw Error("Missing or ambiguous log " + key);
  const id = paths[0].split(".")[0];
  const meta = JSON.parse(readFileSync(join(dir, id + ".meta")))[+n - 1];
  return { csv: readFileSync(join(dir, paths[0]), "utf8"), meta };
};
const cases = [
  [
    "1bab2.1",
    ["1bab2.2", "1bab2.3", "1bab2.4", "1bab2.5", "1bab2.6", "1bab2.8"],
    3,
  ],
  ["0c0a4.1", ["0c0a4.2", "0c0a4.4", "0c0a4.5", "0c0a4.6", "0c0a4.8"], 1],
  ["1a9a7", ["2e123"], 1],
  ["821e9", ["87619"], 1],
  ["68e25", ["4eea1"], 5],
  ["bb35a.2", ["bb35a.3", "bb35a.4", "bb35a.7", "bb35a.8"], 1],
  ["9f776", ["68a9c", "a7c99", "6420b"], 1],
  ["d9a0c", ["0dd2a", "78e96", "48371", "e02bb", "582d3"], 5],
];
for (const [key, list, frame] of cases) {
  const { csv, meta } = get(key);
  const f = frames[frame];
  const config = {
    stock: f,
    frame,
    voltage: 3.7,
    cells: f.cells,
    poles: +meta.poles,
    oneG: +meta.g,
    high: meta.high === "1",
    mass: f.mass,
    diameter: f.diam,
    density: 1.225,
    ct: airframe({ ...factory(), frame }).ct,
  };
  const a = observations(csv, config);
  for (const other of list) {
    const b = get(other);
    if (
      b.meta.craft !== meta.craft ||
      b.meta.poles !== meta.poles ||
      b.meta.fingerprint === meta.fingerprint
    )
      throw Error(other);
    const m = compareTwin(
      a,
      observations(b.csv, {
        ...config,
        oneG: +b.meta.g,
        high: b.meta.high === "1",
      }),
      config,
    );
    const row = { craft: meta.craft, train: key, check: other, frame, ...m };
    try {
      const { drive: d, reference } = fitDrive(csv, config, b.csv);
      row.drive = d;
      row.reference = reference;
      const ratio = (d.rpmPerVolt * 4.2 * f.cells) / f.rpm;
      row.accepted =
        d.error < Math.min(reference, d.hold) && ratio >= 0.45 && ratio <= 1.7;
    } catch (e) {
      row.reason = e.message;
    }
    console.log(JSON.stringify(row));
  }
}
