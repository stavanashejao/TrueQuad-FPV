// Material families are illustrative. Crush lengths and wear thresholds
// are game estimates, not coupon properties or failure ratings.
const frameNames = [
  "Carbon laminate",
  "Light carbon",
  "Reinforced carbon",
  "Nylon",
];
const blades = ["Polycarbonate", "Glass-filled nylon", "Flexible nylon"];
const shells = {
  pp: { name: "Polypropylene", flex: 0.115, energy: 46, shield: 0.74 },
  nylon: { name: "PA12 nylon", flex: 0.085, energy: 54, shield: 0.79 },
  carbon: { name: "Carbon ring", flex: 0.04, energy: 68, shield: 0.84 },
  foam: { name: "Foam over PA12", flex: 0.15, energy: 66, shield: 0.88 },
};
export function materials(base, design = 0, cfg = {}) {
  const layup = cfg.layup ?? 0;
  const guard =
    base === 3
      ? shells.pp
      : base === 1
        ? [shells.nylon, shells.carbon, shells.foam][design]
        : base === 4 && cfg.rings
          ? cfg.rings === 1
            ? shells.nylon
            : shells.carbon
          : null;
  const molded = base === 3 && !layup;
  return {
    guard,
    frame: molded ? "Polypropylene" : frameNames[layup],
    armModel: molded ? 3 : layup,
    frameCapacity: molded ? 0.67 : layup === 3 ? 0.72 : 1,
    armFlex: molded ? 0.095 : [0.045, 0.06, 0.036, 0.085][layup],
    prop: blades[cfg.blade ?? 0],
    motor: "Aluminium bell · steel shaft",
    camera: "Glass · polymer housing",
    board: "FR-4 · copper",
  };
}

// crush: how far the surface gives, m. rebound and friction scale the build's
// bounce and grip. wear: how fast it chips a spinning blade, concrete = 1.
// Game estimates ordered by everyday experience, not material tests.
const surfaces = {
  soil: { crush: 0.018, rebound: 0.72, friction: 1, wear: 0.05, wetRebound: -0.32, wetFriction: 0.35 },
  dirt: { crush: 0.011, rebound: 0.7, friction: 0.95, wear: 0.12, wetRebound: -0.3, wetFriction: -0.2 },
  sand: { crush: 0.035, rebound: 0.35, friction: 1.1, wear: 0.15, wetRebound: 0.1, wetFriction: 0 },
  snow: { crush: 0.08, rebound: 0.25, friction: 0.45, wear: 0.02, wetRebound: 0, wetFriction: -0.1 },
  shore: { crush: 0.045, rebound: 0.3, friction: 0.9, wear: 0.06, wetRebound: 0, wetFriction: 0 },
  gravel: { crush: 0.008, rebound: 0.6, friction: 0.85, wear: 0.5, wetRebound: -0.05, wetFriction: -0.1 },
  wood: { crush: 0.005, rebound: 0.82, friction: 1, wear: 0.4 },
  floor: { crush: 0.003, rebound: 0.9, friction: 0.9, wear: 0.45 },
  asphalt: { crush: 0.0015, rebound: 0.97, friction: 1.05, wear: 0.8 },
  concrete: { crush: 0.001, rebound: 1, friction: 1, wear: 0.8 },
  rock: { crush: 0.001, rebound: 1, friction: 0.95, wear: 0.9 },
  metal: { crush: 0.001, rebound: 1, friction: 0.78, wear: 0.6, wetFriction: -0.38 },
  solid: { crush: 0.002, rebound: 1, friction: 1, wear: 0.7 },
};
export const surfaceNames = Object.keys(surfaces);
const face = { crush: 0, rebound: 1, friction: 1, wear: 1 };
export function surface(name, wet = 0) {
  const a = surfaces[name] ?? surfaces.solid;
  face.crush = a.crush;
  face.wear = a.wear;
  face.rebound = a.rebound + (a.wetRebound ?? 0) * wet;
  face.friction = a.friction + (a.wetFriction ?? -0.22) * wet;
  return face;
}
// Mean normal stopping acceleration at the point of first contact.
// Local closing speed includes angular velocity. The contact solver
// handles rebound separately, so this is not an additional impulse.
export function strikeProfile(s, n, material, speed, wear) {
  const m = s.materials;
  const side = Math.hypot(n.x, n.z);
  const guarded = m.guard && s.o.guardOn && wear < 1;
  const rim = guarded ? m.guard : null;
  const cushion = rim ? rim.flex * (1 - wear) * side : 0;
  const travel = s.d * (m.armFlex + cushion);
  const stop = travel + (surfaces[material] ?? surfaces.solid).crush;
  const meanG = speed ** 2 / (2 * stop * 9.80665);
  // Share of the work done on the craft. The rest dents the surface.
  const hard = Math.min(1, (travel + surfaces.solid.crush) / stop);
  // Specific incident energy, J/kg. A missing ring exposes the blade.
  const severity = 0.5 * speed ** 2 * hard;
  const capacity = rim ? rim.energy * (1 - wear) : 0;
  const penetration = capacity ? Math.max(0, 1 - capacity / severity) : 1;
  const shielding = rim ? rim.shield * (1 - wear) : 0;
  const first =
    n.y > 0.75 ? "Base" : n.y < -0.75 ? "Battery" : rim ? "Duct" : "Prop";
  return {
    meanG,
    hard,
    first,
    shielding,
    penetration,
    material:
      first === "Duct"
        ? rim.name
        : first === "Prop"
          ? m.prop
          : first === "Base"
            ? m.frame
            : (s.hw?.p.pack.chemistry ?? "LiPo"),
    guardLoss: rim
      ? Math.min(1, (severity / rim.energy) ** 1.35 * (0.12 + side * 0.34))
      : 0,
  };
}

// Relative mount exposure. Camera forward (-Z), VTX to the rear,
// battery on top, flight stack near the middle. One dose per impact.
export function equipmentShock(s, n, g, speed) {
  if (!s.ledger) return;
  if (speed <= 8) return;
  const cover = [1, 1, 0.72][s.hw.build.cfg.cover];
  // Require both a hard shock and sufficient incident energy. Tiny,
  // high-g jolts and compliant duct strikes need not harm every board.
  const dose = Math.max(0, (g - 790) / 2100);
  const nose = Math.max(0, n.z),
    tail = Math.max(0, -n.z);
  const top = Math.max(0, -n.y),
    base = Math.max(0, n.y);
  const shift = s.hw.build.shift / 32;
  const pack = s.hw.p.pack.chemistry === "Li-ion" ? 0.82 : 1;
  const exposure = {
    pack: pack * (0.44 + 0.56 * top + 0.15 * shift * n.z),
    camera: 0.42 + 0.64 * nose,
    fc: cover * 0.3,
    esc: cover * (0.38 + 0.22 * base),
    vtx: cover * (0.37 + 0.48 * tail),
    gps: 0.3 * (tail + top),
    rx: cover * 0.22,
    buzzer: 0.18 * tail,
    led: 0.2 * Math.abs(n.x),
  };
  for (const [key, scale] of Object.entries(exposure))
    if (dose * scale > 0.01 && s.hw.p[key].g)
      s.onLoss(key, 0, Math.min(1, dose * scale));
}
