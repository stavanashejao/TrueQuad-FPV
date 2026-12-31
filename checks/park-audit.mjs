import { spots } from "../parks/flow.js";
import { parkEvents } from "../parks/events.js";
// Content inventory and static sweeps. The gameplay tests in integration.js
// also check the real forest, original approaches and all launch positions.
import { Scene, Vector3 } from "three";
import { worlds, makeLand, course, tasks } from "../world.js";
import { collisionGrid, landmarks } from "../landmarks.js";
import { parks, inside } from "../parks/catalog.js";
import { activities } from "../parks/activities.js";
import { parkLife } from "../parks/life.js";
import { vehicles } from "../parks/traffic.js";
import { raceLine, gateNormal, crossed } from "../parks/race.js";
import { launchSite } from "../launch.js";
import { enterPass } from "../routes.js";
import { pathToFileURL } from "node:url";

export function survey(id, land = makeLand(id)) {
  const path = course(id, land.ground),
    park = parks[id],
    issues = [];
  const scene = new Scene(),
    { boxes } = landmarks(scene, id, land.ground, path);
  const detect = collisionGrid(
    boxes,
    { items: [], stones: [] },
    land,
    path.pad,
  );
  const seen = new Set();
  const claim = (key) => {
    if (!key || seen.has(key)) issues.push("Invalid or duplicate ID " + key);
    seen.add(key);
  };
  function inspect(p, key) {
    if (!inside(id, p.x, p.z, p.y) || !Number.isFinite(p.x + p.y + p.z))
      issues.push("Out of bounds " + key);
    const info = detect(p, 0.34);
    if (info.hit || info.floor > p.y - 0.34)
      issues.push("Obstructed " + key + " at " + p.toArray());
  }
  const record = (s) => ({ id: s.id, name: s.name, position: s.p.toArray() });
  const starts = path.launches.map((s) => {
    const p = launchSite(s.p, land.ground, detect, s.heading || 0);
    return { ...record(s), anchor: [p.x, p.y, p.z], heading: p.heading };
  });
  const landmarksList = [...path.sites, ...path.destinations].map(record);
  const gaps = path.gaps.map((g) => {
    for (const sign of [1, -1]) {
      let prev = g.p.clone(),
        state = 0;
      prev.z += sign * (g.d + 2);
      for (let d = g.d + 2; d >= -g.d - 2; d -= 0.2) {
        const pos = g.p.clone();
        pos.z += sign * d;
        inspect(pos, g.id);
        state = enterPass(g, prev, pos, state);
        if (state === 2) break;
        prev = pos;
      }
      if (state !== 2) issues.push("Cannot score " + g.id);
    }
    return { ...record(g), clearance: [2 * g.w, 2 * g.h, 2 * g.d] };
  });
  const secrets = path.secrets.map((s) => {
    inspect(s.p, s.id);
    return record(s);
  });
  const races = park.races.map((r) => {
    const d = r.place;
    const start = new Vector3(d.x, d.y, d.z + 58),
      gates = raceLine(r);
    const site = launchSite(start, land.ground, detect, 0);
    if (Math.hypot(site.x - start.x, site.z - start.z) > 1)
      issues.push("Moved start " + r.name);
    let last = start.clone();
    last.y += 0.45;
    let metres = 0;
    const line = gates.map((p, j) => {
      const normal = gateNormal(gates, j, start);
      const len = p.distanceTo(last),
        steps = Math.ceil(len / 0.2);
      metres += len;
      let a = last,
        hit = false;
      for (let k = 1; k <= steps; k++) {
        const b = last.clone().lerp(p, k / steps);
        inspect(b, r.name + " G" + (j + 1));
        hit ||= crossed(a, b, p, normal, r.radius - 0.74);
        a = b;
      }
      if (!hit) issues.push("Crossing missed " + r.name + " G" + (j + 1));
      last = p;
      return {
        position: p.toArray(),
        normal: normal.toArray(),
        radius: r.radius,
      };
    });
    return { id: r.id, name: r.name, metres, start: start.toArray(), line };
  });
  const actors = Object.values(
    parkLife(scene, id, { actors: vehicles(id, path) }, land.ground).subjects,
  ).map((a) => ({
    id: a.id,
    origin: [a.x, a.y, a.z],
    period: a.speed ? (Math.PI * 2) / a.speed : null,
  }));
  const inventory = {
    freestyle: spots[id].map(({ id, name, area, pair }) => ({
      id,
      name,
      area,
      pair,
    })),
    events: parkEvents(scene, id, land.ground).map((e) => ({
      id: e.key,
      name: e.name,
      site: e.site,
      period: e.period,
      anchor: e.anchor.toArray(),
    })),
    starts,
    activities: activities[id].map(({ id, name, area, group, limit }) => ({
      id,
      name,
      area,
      group,
      limit,
    })),
    landmarks: landmarksList,
    gaps,
    secrets,
    races,
    actors,
  };
  const counts = {};
  for (const [key, items] of Object.entries(inventory)) {
    counts[key] = items.length;
    items.forEach((s) => claim(s.id));
  }
  return {
    id: park.id,
    name: worlds[id].name,
    revision: park.revision,
    seed: park.seed,
    metres: park.half * 2,
    ceiling: park.ceiling,
    classicModes: tasks.map((t) => t[0]),
    counts,
    issues: [...new Set(issues)],
    ...inventory,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const results = parks.map((_, id) => survey(id));
  console.log(JSON.stringify(results, null, 2));
  if (results.some((x) => x.issues.length)) process.exitCode = 1;
  if(process.argv.includes("--compact"))await import("./compact-audit.mjs");
}
