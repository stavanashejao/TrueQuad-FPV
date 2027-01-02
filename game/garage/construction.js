import {videoInput, packPoweredVideo} from "../video-supply.js";
// Synthetic construction choices. Kept separately from inventory IDs so a
// saved receipt or repair always points to the actual parts in use.
export const construction = {
  layup: ["Frame", "Stock", "Light layup", "Reinforced", "Polymer"],
  rings: ["Toothpick guards", "Open", "PA12 ducts", "Carbon rings"],
  blade: ["Prop material", "Polycarbonate", "Glass nylon", "Flexible nylon"],
  battery: ["Pack position", "Centred", "Forward", "Rearward"],
  lead: ["Power harness", "Stock", "Light", "Heavy", "Worn"],
  cover: ["Electronics", "Open", "Coated", "Shell"],
  mount: ["Hub fit", "Fit adapter", "Direct only"],
  routing: ["Serial ports", "Auto", "GPS + RX shared", "GPS disconnected"],
  antenna: ["Video antenna", "Clear", "Shadowed", "Bent"],
  videoRail: ["VTX supply", "Auto", "Pack", "5 V regulator", "9 V regulator"],
};
export function cleanBuild(raw) {
  return Object.fromEntries(Object.entries(construction).map(([k, [, ...list]]) =>
    [k, Number.isInteger(raw?.[k]) && list[raw[k]] ? raw[k] : 0]));
}
const hub = d => d <= 2 ? 0 : d <= 4 ? 1 : d <= 8 ? 2 : 3;
export function buildSpec(p, raw) {
  const cfg = cleanBuild(raw);
  const {layup, blade, lead, cover, routing, antenna} = cfg;
  const rings = p.frame.base === 4 ? cfg.rings : 0;
  const size = Math.min(1, p.frame.span / 222);
  const mount = [30,20,30,25.5,20,30,30][p.frame.base];
  const adapter = +(p.fc.mount !== mount) + +(p.esc.mount !== mount);
  const mismatch = hub(p.prop.diam) !== hub(p.motor.diam);
  const bladeMass = [1,1.11,1.035][blade];
  const videoOK = p.vtx.type === p.camera.type &&
    (p.vtx.type !== "DJI" || +p.vtx.id.at(-1)+1 === +p.camera.id.at(-1)) &&
    (p.vtx.powers ? p.vtx.powers.includes(p.power.mw) : p.power.auto);
  const shared = routing === 1 && !!p.gps.g;
  const supplies = [p.fc,p.esc];
  const over = supplies.find(x=>p.pack.cells > x.maxCells);
  const under = supplies.find(x=>p.pack.cells < x.minCells);
  const accessories = p.led.watts +
    p.gps.watts + p.buzzer.watts + (p.action.watts ?? 0) + (p.flow.watts ?? 0) + .12*p.camera.g + .08*p.rx.g;
  const regulator = accessories + (packPoweredVideo(cfg, p.pack.cells) ? 0 : videoInput(p,p.power.mw*.001));
  const rail = 4.3 + .68*p.fc.g;
  const extra = [0, 8, 6][rings] * (p.frame.diam / 3) ** 2 + p.frame.g * [0,-.16,.21,.08][layup] + p.prop.g*(bladeMass-1) +
    size * ([0,-1.5,4,0][lead]+[0,2,11][cover]+1.2*adapter+
      (mismatch && !cfg.mount ? 2 : 0));
  const shield = p.guard.effect ?? {};
  return {
    cfg, extra, bladeMass, mismatch, adapter, over: over?.k, under: under?.k,
    unseated: !!(mismatch && cfg.mount), shared, accessories, regulator, rail,
    gpsOff: routing === 2 || shared, videoOK, controlOK: p.rx.link === p.radio.link && !shared,
    signal: videoOK ? [1,.68,.34][antenna] : 0,
    stiffness: [1,.84,1.18,.69][layup], drag: [1,.985,1.028,1.045][layup] * [1,1.32,1.16][rings] * (shield.drag ?? 1),
    impact: [1,1.24,.8,1.1][layup] * (shield.impact ?? 1), wear:[1,.88,.76][blade] * (shield.wear ?? 1),
    flex:[1,.75,1.32][blade], efficiency:[1,.995,.986][blade],
    shift: [0,32,-32][cfg.battery]*size,
    seriesR:[0,.004,.001,.018][lead], leadLimit:[Infinity,18,135,9][lead],
    packLimit:p.pack.capacity*.001*(p.pack.chemistry === "Li-ion" ? 12 : 55),
    ingress:[1,.5,.12][cover], cooling:[1,.985,.9][cover],
  };
}
export function hubClearance(a){
  const [fl,fr,rr,rl]=a.armX;
  return Math.min(fl+fr,rl+rr,Math.hypot(fl-rl,2*a.armZ),
    Math.hypot(fr-rr,2*a.armZ),Math.hypot(fl+rr,2*a.armZ),
    Math.hypot(fr+rl,2*a.armZ))-a.d;
}
export function interference(a, hw) {
  // Check every hub pair. Swept frames offset front and rear laterally.
  const gap=hubClearance(a);
  return gap <= 0 ? "Overlapping propellers" :
    a.f.duct && a.d > hw.p.frame.diam*.0254+.001 ? "Prop hits duct" :
    hw.build.unseated ? "Hub does not fit" : "";
}
