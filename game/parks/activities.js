import {spots,flowStages,Motion} from "./flow.js";
// All dimensions are in metres, speeds in m/s, time in simulation seconds.
// Geometry references are names, never indexes in a player's save.
import { Vector3, Quaternion, Euler } from "three";
import { parks } from "./catalog.js";
import { swell } from "./traffic.js";
import { enterPass } from "../routes.js";

const courses = [
  [
    [
      "Mountain Surfing",
      "Eagle Ridge",
      "Racing",
      "Follow the ridge south at 2–16 m above terrain. Keep moving. Practice widens the band.",
      180,
    ],
    [
      "Train Chase",
      "Summit Bridge",
      "Cinematography",
      "Frame the train, dive below the viaduct and pick up the train again.",
      150,
    ],
    [
      "Waterfall Dive",
      "Cascade Falls",
      "Adventure",
      "Climb above the lip, descend beside the spray and recover through the arch.",
      130,
    ],
    [
      "MTB Chase",
      "Switchback Bowl",
      "Cinematography",
      "Follow the rider through the turns. Keep the bike centred and leave space.",
      150,
    ],
    [
      "Cable Car Challenge",
      "Gondola Base",
      "Racing",
      "Pass under the moving cabin, clear the narrow return slot and cross the high cable line.",
      145,
    ],
    [
      "Dam Dive",
      "Granite Dam",
      "Adventure",
      "Enter from above the wall. Drop on the south side and exit north through the spillway.",
      135,
    ],
    [
      "Alpine Rescue",
      "Lakeside Camp",
      "Adventure",
      "Look for amber trail signs, then the orange tent. Frame the hiker for one second and tap the shutter.",
      180,
    ],
    [
      "Long Range Expedition",
      "Eagle Ridge",
      "Simulation",
      "Visit Glacier Crown and fly back manually with 15% left. Practice visits the closer observatory.",
      420,
    ],
    [
      "Forest Slalom",
      "Pine Maze",
      "Racing",
      "Weave through the trunks and both gaps. Practice follows the wider line.",
      150,
    ],
    [
      "Mountain Cinematography",
      "Summit Bridge",
      "Cinematography",
      "Take one continuous flight. Frame the bridge, falls, village and lake in order.",
      660,
    ],
  ],
  [
    [
      "Rally Chase",
      "Dust Bowl Circuit",
      "Cinematography",
      "Hold the rally car in shot, shortcut through the arch and reacquire the car.",
      170,
    ],
    [
      "Canyon Run",
      "Ribbon Narrows",
      "Racing",
      "Keep at least 4 m/s past the low shelves and offset openings. Use the wider practice line to learn.",
      120,
    ],
    [
      "Bando Freestyle",
      "Concrete Skeleton",
      "Freestyle",
      "Dive the open shaft, leave through the first floor, then link a roll and flip outside. Use Acro.",
      180,
    ],
    [
      "Freight Train Chase",
      "Freight Junction",
      "Cinematography",
      "Frame the engine, then the rear wagon. Climb for a top-down reveal of the rail deck.",
      200,
    ],
    [
      "Death Dive",
      "Devil's Chute",
      "Freestyle",
      "Enter the chimney, dive straight down and pull out through the slot. Practice starts with a lower entry.",
      145,
    ],
    [
      "Mine Exploration",
      "Dustwell Mine",
      "Exploration",
      "Find three amber lamps along the rails. Escape through the north opening.",
      150,
    ],
    [
      "Motocross Filming",
      "Coyote Jump Park",
      "Cinematography",
      "Frame the rider on approach, during a jump and after touchdown. Wait for the next lap if needed.",
      165,
    ],
    [
      "Gap Master",
      "Horseshoe Rim",
      "Racing",
      "Clear the wide arch, return through the offset window and fly the narrow gap at Split Needle.",
      225,
    ],
    [
      "Industrial Racing",
      "Kiln Works",
      "Racing",
      "Pass the factory entrance, take the shaft or outside line, then clear the service opening.",
      130,
    ],
    [
      "Desert Endurance",
      "Dry Lake",
      "Simulation",
      "Fly the triangle on a single charge. Land back at the launch mat with at least 10% left.",
      420,
    ],
  ],
  [
    [
      "Wave Surfing",
      "Surf Point",
      "Racing",
      "Skim 0.6–5 m above the moving swell. Follow the crest across the bay for 90 m.",
      180,
    ],
    [
      "Speedboat Chase",
      "Sea Organ Caves",
      "Cinematography",
      "Find the speedboat south of the caves. Track it through a turn without clipping the wake.",
      200,
    ],
    [
      "Ship Landing",
      "Pelican Platform",
      "Simulation",
      "Fly south, match the ferry velocity, set down on H and hold level for 1.5 seconds.",
      240,
    ],
    [
      "Coastal Highway Chase",
      "Ocean Drive",
      "Cinematography",
      "Follow the roadster, reveal the flyover and reacquire the car through the underpass.",
      165,
    ],
    [
      "Shipyard Freestyle",
      "Shipwright Yard",
      "Freestyle",
      "Circle the crane, dive to the access lane, fly the gap and finish with a roll. Use Acro.",
      190,
    ],
    [
      "Lighthouse Dive",
      "Lantern Island",
      "Freestyle",
      "Circle the lantern while descending, then recover over the sea south of the island.",
      175,
    ],
    [
      "Sea Cave Exploration",
      "Sea Organ Caves",
      "Exploration",
      "Skim the inlet, thread the sea arch, climb beneath the skylight and find the far exit.",
      125,
    ],
    [
      "Surfer Cinematography",
      "Surf Point",
      "Cinematography",
      "Keep the surfer in shot on entry, across a crest and through the kick-out.",
      195,
    ],
    [
      "Bridge Freestyle",
      "Pacific Span",
      "Freestyle",
      "Fly under the bridge, loop over the span, dive beside a pylon and thread the return gap. Use Acro.",
      165,
    ],
    [
      "Offshore Expedition",
      "Lantern Island",
      "Adventure",
      "Inspect both platform lights at Pelican Platform. Return manually with 15% remaining.",
      340,
    ],
  ],
];
export const activities = courses.map((rows, k) =>
  rows.map(([name, area, group, brief, limit], i) => ({
    id: "ARP"[k] + String(i + 1).padStart(2, "0"),
    park: k,
    name,
    area,
    group,
    brief,
    limit,
    place: parks[k].districts.find((d) => d.name === area),
  })),
);

export const allFlights=activities.map((a,id)=>a.concat(spots[id]));
const V = (...a) => new Vector3(...a);
const tau = 2 * Math.PI;
const clamp = (v, l, h) => Math.max(l, Math.min(h, v));
export function departure(task, path) {
  const d = task.place;
  if (!d) return path.launches[1];
  const south = ["A01", "P01", "P02", "P03", "P08"].includes(task.id);
  return {
    p: V(d.x, d.y, d.z + (task.id === "A01" ? -58 : 58)),
    heading: south ? Math.PI : 0,
  };
}
// Positions relative to a surveyed district. The same actor schedule drives
// rendering, framing tests and the moving cue, including after pause.
export function steps(task, path, ground, origin, practice = false) {
  if(task.stages)return task.stages;
  if(task.pair)return flowStages(task,path);
  const d = task.place || path.sites[0].p,
    k = task.park;
  const local = (x, y, z) => V(d.x + x, d.y + y, d.z + z);
  const site = (name) => parks[k].districts.find((b) => b.name === name);
  const reach = (label, p, r = 6, extra = {}) => ({ label, p, r, ...extra });
  const via = (label, x, y, z, r, opt) => reach(label, local(x, y, z), r, opt);
  const gap = (small = false, place = d) => {
    const g = path.gaps.find(
      (g) => g.id === place.id + (small ? "-slot" : "-main"),
    );
    return { label: small ? "Clear slot" : "Clear arch", gap: g, p: g.p };
  };
  const frame = (label, actor, seconds = 2, options = {}) => ({
    label,
    frame: true,
    actor,
    seconds,
    p: local(0, 0, 0),
    ...options,
  });
  const view = (label, p) => frame(label, null, 1.2, { p, far: 125 });
  const visit = (name, h = 36) => {
    const v = site(name);
    return reach(name, V(v.x, v.y + h, v.z + 30), 23);
  };
  const back = (reserve, land = false) =>
    reach(land ? "Land at home" : "Return to mat", origin, land ? 3 : 14, {
      reserve: practice ? 0 : reserve,
      land,
    });
  const trick = (name, axis, x, y, z) => via(name, x, y, z, 24, { axis });
  const track = (who, time = 2, options) =>
    frame("Track " + who, who, time, options);
  const orbit = (height, fall = 0) =>
    via("Orbit", 30.5, height, -1.5, 28, { orbit: true, fall });
  const drop = (x, y, z) => via("Dive", x, y, z, 5, { down: 2 });
  const exit = (x, y, z) => via("Level exit", x, y, z, 6, { level: true });
  switch (task.id) {
    case "A01":
      return [-40, 0, 46, 90, 114, 139, 166, 196, 226, 256].map((z, i) => {
        const x = d.x + (practice ? -49 : 9 + 16 * Math.sin(i * 0.64)),
          w = d.z + z;
        return reach("Ride ridge", V(x, Math.max(0, ground(x, w)) + 9, w), 24, {
          surf: true,
        });
      });
    case "A02":
      return [
        track("train"),
        { label: "Underpass", gap: path.gaps[0], p: path.gaps[0].p },
        track("train", 2.5),
      ];
    case "A03":
      return [
        via("Crest", 27, 76, -15, 11),
        drop(27, 30, -14),
        via("Pull out", 6, 8, -10),
        gap(),
        exit(0, 7, 27),
      ];
    case "A04":
      return [
        track("bike", 2),
        track("bike", 2, { phase: 1 }),
        track("bike", 2, { phase: 2 }),
      ];
    case "A05":
      return [gap(), gap(true), via("Above cable", 8, 24, 1, 7)];
    case "A06":
      return [
        via("Wall lip", 22, 43, 8, 11),
        drop(20, 18, 8),
        via("Spillway", 2, 6, 11),
        gap(),
        exit(0, 6, -26),
      ];
    case "A07":
      return [
        via("Trail sign", -10, 3, 34, 7),
        via("Find tent", -49, 4, 24, 10),
        frame("Photo • hiker", "hiker", 1, { photo: true, far: 48 }),
      ];
    case "A08":
      return [
        visit(practice ? "Summit Observatory" : "Glacier Crown"),
        back(0.15),
      ];
    case "A09":
      return [
        via("Left pine", -10, 6, 40),
        via("Right pine", 7, 4, 20),
        gap(),
        via("Over log", -5, 6, -26),
        via("Turn", -16, 3, -13),
        gap(!practice),
      ];
    case "A10":
      return [
        view("Bridge", path.sites[0].p),
        view("Falls", V(157, 122, 1379)),
        view("Village", V(-1560, 230, -620)),
        view("Lake", path.sites[3].p),
      ];
    case "R01":
      return [track("rally"), gap(), track("rally", 2.5)];
    case "R02":
      return [
        [-7, 6, 33],
        [practice ? 0 : 6, 4, 17],
        [0, 5, 0],
        [-6, 7, -12],
        [2, 5, -28],
        [6, 11, -49],
      ].map(([x, y, z]) => via("Narrows", x, y, z, 4, { speed: 4 }));
    case "R03":
      return [
        via("Shaft", 35, 32, -1, 5),
        drop(35, 10, -1),
        via("Floor exit", 35, 4, 25),
        trick("Roll", 2, 35, 16, 43),
        trick("Flip", 0, 10, 18, 49),
        exit(0, 8, 30),
      ];
    case "R04":
      return [
        track("train", 1.5, { offset: 13 }),
        track("train", 1.5, { offset: -13 }),
        track("train", 1, { above: 14, far: 68 }),
      ];
    case "R05":
      return [
        via("Chimney", -16, practice ? 22 : 46, -18, 5),
        drop(-16, 9, -18),
        gap(true),
        exit(-16, 6, 28),
      ];
    case "R06":
      return [
        via("Lamp 1", 4, 4, 21, 4),
        gap(),
        via("Lamp 2", -5, 4, -9, 4),
        via("Lamp 3", -12, 4, -24, 4),
        via("Daylight", -8, 7, -42),
      ];
    case "R07":
      return [0, 1, 2].map((phase) =>
        track("moto", phase === 1 ? 0.32 : 0.55, { phase }),
      );
    case "R08":
      return [gap(), gap(true), gap(true, site("Split Needle"))];
    case "R09":
      return [
        gap(),
        via("Yard", 30, 8, -33),
        practice
          ? via("Bypass", 56, 7, 0)
          : via("Shaft", 35, 11, -1, 4, { alternate: local(56, 7, 0) }),
        via("Apron", 23, 6, 30),
        gap(true),
      ];
    case "R10":
      return [visit("Green Spring"), visit("Fuel Stop"), back(0.1, true)];
    case "P01":
      return [
        via("Crest start", 0, -4, 207, 19),
        via("Follow swell", 0, 0, 210, 90, { wave: true }),
      ];
    case "P02":
      return [track("speedboat", 3), track("speedboat", 3, { turn: true })];
    case "P03":
      return [{ label: "Hold on H", deck: true, actor: "ferry", p: V() }];
    case "P04":
      return [
        track("roadster"),
        via("Reveal", 0, 23, 10, 10),
        gap(),
        track("roadster", 2),
      ];
    case "P05":
      return [
        orbit(34),
        drop(10, 14, 16),
        gap(),
        trick("Roll", 2, 0, 16, -39),
        exit(0, 6, -58),
      ];
    case "P06":
      return [orbit(56, 18), via("Sea exit", 0, -5, 160, 14, { level: true })];
    case "P07":
      return [
        via("Inlet", 0, -1, 23, 4),
        gap(),
        via("Skylight", -5, 5, -10, 4),
        via("Grotto", -3, 0, -23, 4),
        via("Ocean", 0, 1, -69, 7),
      ];
    case "P08":
      return [0, 1, 2].map((phase) => track("surfer", 0.8, { phase }));
    case "P09":
      return [
        gap(),
        trick("Power loop", 0, 0, 16, 0),
        via("Pylon", 24, 15, 12),
        drop(23, 5, 11),
        gap(true),
      ];
    case "P10":
      return [
        view("Amber light", V(1690.5, 55, 2037)),
        view("West arm", V(1635, 58, 2029)),
        back(0.15),
      ];
  }
}

// Compact simulation state, independent of presentation cadence. Film checks
// use the virtual FPV sensor before video transport, never the chase camera.
const direction = V(),
  sight = V(),
  attitude = new Quaternion(),
  euler = new Euler(0, 0, 0, "YXZ"),
  probe = V();
const cross = (a, b, p, r) => {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z;
  const f = clamp(
    ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) /
      (x * x + y * y + z * z || 1),
    0,
    1,
  );
  return (
    (a.x + x * f - p.x) ** 2 +
      (a.y + y * f - p.y) ** 2 +
      (a.z + z * f - p.z) ** 2 <=
    r * r
  );
};
export class Attempt {
  constructor(task, path, ground, start, practice = false) {
    this.task = task;
    this.motion=task.pair?new Motion():null;
    this.practice = practice;
    this.ground = ground;
    this.stages = steps(task, path, ground, start, practice);
    this.limit = task.limit * (practice ? 2 : 1);
    this.index = 0;
    this.splits = [];
    this.points = 0;
    this.penalty = 0;
    this.nextSample = 0;
    this.lastSample = 0;
    this.reset();
  }
  reset() {
    this.motion?.clear();
    this.hold = 0;
    this.lost = 0;
    this.turn = 0;
    this.angle = null;
    this.high = -Infinity;
    this.pass = 0;
    this.launchSeen = false;
    this.framed = false;
    this.spun = this.runLength = 0;
  }
  get current() {
    return this.stages[this.index];
  }
  get label() {
    const s = this.current;
    if (!s) return "Complete";
    const extra = s.trick!==undefined ? " · "+(this.motion.hint||"Acro") : s.frame
      ? " " +
        (s.photo && this.hold >= s.seconds
          ? "• Shutter"
          : this.hold.toFixed(1) + "s")
      : s.orbit
        ? " " + Math.round((Math.abs(this.turn) * 360) / tau) + "°"
        : s.wave
          ? " " + Math.floor(this.hold) + "m"
          : s.deck || s.hover
            ? " " + this.hold.toFixed(1) + "s"
            : s.land
              ? " " + Math.round(s.reserve * 100) + "% min"
              : "";
    return this.index + 1 + "/" + this.stages.length + " · " + s.label + extra;
  }
  updateTarget(actors) {
    const s = this.current;
    if (!s?.actor) return;
    const a = actors[s.actor];
    if (!a) throw new Error("Missing park actor " + s.actor);
    s.p.copy(s.deck ? a.pad : a.position);
    if (!s.deck) s.p.y += a.height ?? 1.1;
    if (s.offset) s.p.x += s.offset;
    if(s.both){
      this.other ??= V();
      this.other.copy(actors.tail.position);
      this.other.y+=actors.tail.height;
    }
    this.phase = a.phaseIndex;
    this.spin = a.spin;
  }
  advance(t) {
    this.splits.push(t);
    this.index++;
    this.points += 100;
    this.nextSample = 0;
    this.lastSample = t;
    this.reset();
    if (!this.current) this.won = true;
  }
  frame(sim, detect) {
    const s=this.current;
    if(!this.visible(s,sim,detect))return false;
    if(!s.both)return true;
    const error=this.framingError;
    if(!this.visible(s,sim,detect,this.other))return false;
    this.framingError=Math.max(error,this.framingError);
    return true;
  }
  visible(s,sim,detect,target=s.p){
    const p = sim.p;
    const dist = sight.subVectors(target, p).length();
    if (
      dist < 4 ||
      dist > (s.far ?? 65) * (this.practice ? 1.4 : 1) ||
      (s.above && p.y - s.p.y < s.above)
    )
      return false;
    sight.normalize();
    attitude.copy(sim.q);
    const steady = sim.o.assist && sim.o.steady === 1;
    if (steady) {
      euler.setFromQuaternion(attitude, "YXZ");
      euler.x = euler.x * 0.42 - 0.09;
      euler.z *= 0.56;
      attitude.setFromEuler(euler);
    }
    const tilt = ((sim.o.tilt - (steady ? 12 : 0)) * Math.PI) / 180;
    direction.set(0, Math.sin(tilt), -Math.cos(tilt)).applyQuaternion(attitude);
    const angle =
      ((this.practice ? 0.42 : 0.28) *
        clamp(sim.o.fov || 77, 35, 110) *
        Math.PI) /
      180;
    const alignment=direction.dot(sight);
    if (alignment < Math.cos(angle)) return false;
    this.framingError=(1-alignment)/(1-Math.cos(angle));
    if (detect)
      for (let m = 1; m < dist - 1; m += Math.max(0.55, dist / 80)) {
        probe.copy(p).addScaledVector(sight, m);
        const c = detect(probe, 0.05);
        if (c.hit || c.floor > probe.y || c.density > 0.85) return false;
      }
    return true;
  }
  shutter(sim, detect) {
    if (
      !this.current?.photo ||
      this.hold < this.current.seconds ||
      !this.frame(sim, detect)
    )
      return false;
    this.advance(sim.t);
    return true;
  }
  interrupt() {
    this.reset();
    if (!this.practice) this.failure = "Assisted flight · Retry manually";
  }
  tick(sim, from, dt, deck, detect, acro) {
    const s = this.current;
    if (!s || this.failure) return;
    const { p, v, w, t } = sim;
    if (t > this.limit) {
      this.failure = "Time expired";
      return;
    }
    if (from.distanceToSquared(p) > 4) {
      this.failure = "Position discontinuity";
      return;
    }
    if(!this.practice&&this.task.maxAgl&&p.y-this.ground(p.x,p.z)>this.task.maxAgl){
      this.failure="Above the eaves";
      return;
    }
    if (s.reserve && sim.energy < s.reserve) {
      this.failure = "Reserve depleted";
      return;
    }
    const margin = this.practice ? 1.45 : 1;
    let ok = false;
    if (s.gap) {
      this.pass = enterPass(s.gap, from, p, this.pass,(sim.arm||0)*1.58);
      ok = this.pass === 2;
      if(s.exit&&ok&&sim.up.y<.72){this.pass=0;ok=false}
    } else if(s.trick!==undefined){
      ok=this.motion.tick(s,from,sim,dt,acro,this.practice);
      if(ok && this.index===2 && t-this.splits[1]<=12)this.points+=60;
    } else if (s.hover) {
      const stable = p.distanceToSquared(s.p) <= (s.r * margin) ** 2 &&
        v.lengthSq() <= (0.65 * margin) ** 2 && sim.up.y >= 0.94;
      this.hold = stable ? this.hold + dt : 0;
      ok = this.hold >= s.seconds;
    } else if (s.deck) {
      this.hold = deck;
      ok = deck >= 1.5;
    } else if (s.frame) {
      if (t < this.nextSample) return;
      this.nextSample = t + 0.049;
      const elapsed = Math.min(0.055, t - this.lastSample);
      this.lastSample = t;
      const jumpClock=t%7;
      const seen = this.frame(sim, detect);
      if(s.jump){
        if(!seen){this.hold=0;this.launchSeen=false}
        if(seen && jumpClock>6.75)this.launchSeen=true;
        if(jumpClock>2.2&&jumpClock<6.75){this.hold=0;this.launchSeen=false}
        if(!this.launchSeen)return;
      }
      this.framed = seen;
      if (seen) {
        this.lost = 0;
        if (
          (s.phase === undefined || s.phase === this.phase) &&
          (!s.turn || (v.length() > 2 && Math.abs(this.spin) > 0.11))
        ) {
          this.hold += elapsed;
          this.penalty += (Math.min(2, w.length())*3+this.framingError*8)*elapsed;
        }
      } else if ((this.lost += elapsed) > (this.practice ? 1 : 0.4)) {
        this.hold = 0;
      }
      ok = !s.photo && this.hold >= s.seconds;
    } else if (s.axis !== undefined) {
      if (!acro || p.distanceToSquared(s.p) > (s.r * margin) ** 2) {
        this.spun = 0;
        return;
      }
      const rate = s.axis === 2 ? w.z : w.x;
      if (Math.abs(rate) < 0.6) this.spun = 0;
      this.spun += rate * dt;
      ok = Math.abs(this.spun) >= tau - 0.15;
    } else if (s.orbit) {
      const x = p.x - s.p.x,
        z = p.z - s.p.z,
        r = Math.hypot(x, z);
      if (r < 14 || r > 45 * margin || Math.abs(p.y - s.p.y) > 30 * margin) {
        this.reset();
        return;
      }
      const angle = Math.atan2(z, x);
      if (this.angle !== null)
        this.turn += Math.atan2(
          Math.sin(angle - this.angle),
          Math.cos(angle - this.angle),
        );
      this.angle = angle;
      this.high = Math.max(this.high, p.y);
      ok = Math.abs(this.turn) > tau - 0.19 && this.high - p.y >= s.fall;
    } else if (s.wave) {
      const h = p.y - (sim.water?.height(p.x,p.z,t+(sim.trafficClock??0)) ?? swell(p.x,p.z,t));
      if (
        h >= 0.6 &&
        h < 5 * margin &&
        this.ground(p.x, p.z) < 0 &&
        Math.abs(p.z - s.p.z) < 70 * margin &&
        Math.abs(v.x) > 2
      ) {
        this.runLength += p.x - from.x;
        this.hold = Math.abs(this.runLength);
        this.penalty += Math.min(2, w.length()) * dt;
      } else if (!this.practice) {
        this.hold = Math.max(0, this.hold - 8 * dt);
        this.runLength = Math.sign(this.runLength) * this.hold;
      }
      ok = this.hold >= 90;
    } else {
      ok =
        cross(from, p, s.p, s.r * margin) ||
        (s.alternate && cross(from, p, s.alternate, s.r * margin));
      if (s.surf) {
        const height = p.y - this.ground(p.x, p.z);
        const good = height > 2 / margin && height < 16 * margin && v.z > 2;
        if (!good && this.index) this.penalty += dt * 3;
        this.penalty += w.length() * dt;
        ok &&= good;
      }
      if (s.down) ok &&= v.y < -s.down / margin;
      if (s.level) ok &&= sim.up.y > 0.72 && Math.abs(v.y) < 5;
      if (s.speed) ok &&= v.length() >= s.speed / margin;
      if (s.land) ok = false;
    }
    if (ok) this.advance(t);
  }
  land(sim) {
    const s = this.current;
    if (
      !s?.land ||
      this.failure ||
      sim.t > this.limit ||
      sim.energy < s.reserve ||
      sim.p.distanceTo(s.p) > s.r ||
      sim.up.y < 0.88 ||
      sim.v.length() > 2.5
    )
      return false;
    this.advance(sim.t);
    return true;
  }
  result(sim, travel) {
    return {
      id: this.task.id,
      practice: this.practice,
      stages: this.stages.length,
      index: this.index,
      splits: [...this.splits],
      rating: Math.max(
        0,
        Math.round(this.points - Math.min(this.points * 0.75, this.penalty)),
      ),
      efficiency: travel / Math.max(0.01, sim.o.charge - 100 * sim.energy),
    };
  }
}
