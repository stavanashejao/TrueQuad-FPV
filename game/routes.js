import { Vector3 } from "three";

// Launches face north, along the approach. Bounds are inside the openings,
// with clearance for the largest craft. Scoring requires both faces in order.
export const openings = [
  ["Summit underpass", "Mirror boathouse", "Pine trestle"],
  ["Sunset window", "Copper boathouse", "Slot crossing"],
  ["Rock Gate window", "Gull boathouse", "West pier"],
];

export function exploration(id, sites, river, start) {
  const main = sites[id === 2 ? 1 : 0].p;
  const north = id === 2 ? new Vector3(-280, 0, -435) : sites[3].p;
  const layout = [
    [
      main.x,
      id === 2 ? main.y - 3 : id === 1 ? 15 : 14,
      main.z,
      id === 0 ? 33 : 13,
      id === 2 ? 7 : 11,
      12,
    ],
    [north.x, 9, north.z, 13, 5.9, 17],
    [
      id === 2 ? -360 : river(530),
      id === 2 ? 5 : 12,
      id === 2 ? 452 : 530,
      id === 2 ? 8 : 13,
      id === 2 ? 3.6 : 9,
      7,
    ],
  ];
  const gaps = layout.map(([x, y, z, w, h, d], i) => ({
    name: openings[id][i],
    p: new Vector3(x, y, z),
    w,
    h,
    d,
  }));
  const launches = [
    { name: "Original start", p: start },
    ...gaps.map(({ p, name }, i) => ({
      name,
      p: p.clone().add(new Vector3(0, i === 0 ? 6 : 3, i === 0 ? 82 : 63)),
      aim: p,
    })),
  ];
  return { gaps, launches };
}

export function enterPass(gap, previous, current, state, radius=0) {
  // Clip the swept segment at both faces, then test both ends of the
  // interior segment. A path can cross the two planes in one step.
  const {p,d}=gap, w=gap.w-radius,h=gap.h-radius;
  const a=previous.z-p.z, b=current.z-p.z;
  const valid=(u)=> Math.abs(previous.x+(current.x-previous.x)*u-p.x)<=w &&
      Math.abs(previous.y+(current.y-previous.y)*u-p.y)<=h;
  if(!state){
    if(a>=d&&b<d)state=1;
    else if(a<=-d&&b>-d)state=-1;
    else return 0;
  }
  if(state*(b-a)>1e-8)return 0;
  const entry=state*a>d?(state*d-a)/(b-a):0;
  const leaving=state*b<=-d;
  if(!valid(entry)||!valid(leaving?(-state*d-a)/(b-a):1))return 0;
  return leaving?2:state;
}
