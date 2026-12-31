import { catalog, compile } from "../expansion/plan.js";
import { construct } from "../expansion/scene.js";
import { collisionGrid } from "../landmarks.js";
import { parks } from "../parks/catalog.js";
import { customRace, template, checkLine } from "../parks/lines.js";
import fs from "node:fs";
import { Vector3 } from "three";
const search = process.argv.includes("--search");
let failures = 0;
for (const meta of catalog) {
  const id = meta.n + 2;
  const m = compile(
    meta,
    JSON.parse(fs.readFileSync("map-packs/" + meta.id + ".json")),
  );
  const { spec: s, ground: g, path } = m;
  const probe = collisionGrid(
    construct(m).boxes,
    { items: [], stones: [] },
    { ground: g },
    path.pad,
  );
  parks[id] = s;
  const params = [];
  for (const [i, race] of s.races.entries()) {
    const { x, y, z } = race.place,
      site = { x, y: y + 0.025, z: z + 58 };
    let issue;
    for (let j = 0; j < (search ? 320 : 1); j++) {
      const phase = j ? j * 2.399963 : 0,
        shift = j ? Math.floor(j / 24) * (s.small ? 0.5 : 6) : 0;
      if (j)
        race.gates = Array.from({ length: 10 }, (_, k) => {
          const a = (2 * Math.PI * k) / 10 + phase;
          const X =
            s.half * (0.57 * Math.cos(a) + 0.11 * Math.sin(3 * a + s.n));
          const Z =
            s.half * (i === 1 ? 0.56 * Math.sin(2 * a) : 0.61 * Math.sin(a)) +
            0.05 * s.half * Math.cos(s.n * a);
          return new Vector3(
            X,
            Math.max(g(X, Z), 1) +
              (s.small
                ? 18
                : s.room
                  ? 26
                  : s.n === 2 || s.n === 3
                    ? 170
                    : s.wide
                      ? 58
                      : 27) +
              shift +
              i * (s.small ? 2 : 6) * Math.cos(a * 3),
            Z,
          );
        });
      try {
        checkLine(customRace(id, template(id, i)), site, probe);
        params.push(j);
        issue = null;
        break;
      } catch (e) {
        issue = e.message;
      }
    }
    if (issue) {
      failures++;
      console.error(meta.id, i, issue);
    }
  }
  console.log(meta.n, JSON.stringify(params));
}
process.exitCode = failures ? 1 : 0;
