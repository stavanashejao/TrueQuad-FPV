import fs from "node:fs";
import { catalog, compile, profile } from "../expansion/plan.js";
import { construct } from "../expansion/scene.js";
import { collisionGrid } from "../landmarks.js";
import { enterPass } from "../routes.js";
import { Vector3 as V } from "three";
import { checkLine, customRace, template } from "../parks/lines.js";
import { parks } from "../parks/catalog.js";
import { crossed, gateNormal } from "../parks/race.js";
import { createHash } from "node:crypto";
let failures = 0;
for (const meta of catalog) {
  const raw = fs.readFileSync("map-packs/" + meta.id + ".json");
  const m = compile(meta, JSON.parse(raw)),
    { path, spec: s, ground } = m;
  parks[s.n + 2] = s;
  const { boxes } = construct(m),
    probe = collisionGrid(
      boxes,
      { items: [], stones: [] },
      { ground },
      path.pad,
    );
  const faults = [];
  const check = (v, k) => {
    if (!v) faults.push(k);
  };
  check(
    raw.length === meta.bytes &&
      createHash("sha256").update(raw).digest("hex") === meta.hash,
    "digest",
  );
  const counts = [
    s.starts.length,
    s.districts.length,
    path.gaps.length,
    path.secrets.length,
    s.races.length,
    m.tricks.length,
    m.tasks.length,
  ];
  check(
    counts.every((v, i) => v >= profile[s.profile][i]),
    "counts",
  );
  for (const l of path.launches) {
    const p = l.p.clone();
    for (let i = 0.4; i < 2.5; i += 0.2) {
      p.y = l.p.y + i;
      const q = probe(p, 0.29);
      if (q.hit || q.floor > p.y) {
        check(false, l.id);
        break;
      }
    }
  }
  for (const gap of path.gaps) {
    for (const sign of [-1, 1]) {
      const start = gap.p.clone(),
        end = start.clone();
      start.z -= sign * (gap.d + 1);
      end.z += sign * (gap.d + 1);
      check(enterPass(gap, start, end, 0, 0.29) === 2, gap.id + " sweep");
      for (let j = 0; j <= 32; j++) {
        const p = new V().lerpVectors(start, end, j / 32),
          r = probe(p, 0.29);
        if (r.hit || r.floor > p.y - 0.29) {
          check(false, gap.id);
          break;
        }
      }
    }
  }
  for (const sec of path.secrets)
    check(
      !probe(sec.p, 0.15).hit &&
        path.launches.every((l) => l.p.distanceTo(sec.p) > 1),
      sec.id,
    );
  for (const [i, r] of s.races.entries()) {
    const start = new V(r.place.x, r.place.y, r.place.z + 58);
    for (const [k, p] of r.gates.entries()) {
      const axis = gateNormal(r.gates, k, start),
        a = p.clone().addScaledVector(axis, -0.5),
        b = p.clone().addScaledVector(axis, 0.5);
      check(
        !probe(p, 0.35).hit &&
          crossed(a, b, p, axis, r.radius) &&
          !crossed(b, a, p, axis, r.radius),
        r.id + "g" + k,
      );
    }
    try {
      checkLine(
        customRace(s.n + 2, template(s.n + 2, i)),
        { x: start.x, y: start.y + 0.025, z: start.z },
        probe,
      );
    } catch (e) {
      check(false, r.id + " " + e.message);
    }
  }
  failures += faults.length;
  console.log(
    JSON.stringify({
      n: s.n,
      id: s.id,
      side: s.side,
      seed: s.seed,
      counts,
      boxes: boxes.length,
      bytes: meta.bytes,
      signature: s.challenge,
      faults: [...new Set(faults)],
    }),
  );
}
process.exitCode = failures ? 1 : 0;
