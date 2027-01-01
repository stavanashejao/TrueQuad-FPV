// Outdoor gameplay envelopes. These anchors are explicit game design
// choices, separate from physical thrust limits and real aircraft ratings.
// Rated frame class (inches), vertical POV (degrees), climb from pad (m).
const classes = [
  [1.2, 111, 40],
  [1.6, 108, 60],
  [2, 105, 80],
  [2.5, 102, 110],
  [3, 99, 150],
  [3.5, 95, 200],
  [4, 91, 260],
  [5, 85, 360],
  [6, 81, 460],
  [7, 77, 560],
  [8, 73, 660],
  [9, 70, 760],
  [10, 67, 850],
  [12, 62, 980],
];
function interpolate(d, index) {
  const inches = Math.min(12, Math.max(1.2, d));
  let i = 1;
  while (i < classes.length - 1 && inches > classes[i][0]) i++;
  const a = classes[i - 1],
    b = classes[i];
  return a[index] + ((b[index] - a[index]) * (inches - a[0])) / (b[0] - a[0]);
}
export function envelope(frame, hw) {
  // A prop swap affects the rotor model, never the frame rating.
  const size = hw?.p.frame.diam ?? frame.diam;
  const lens = hw?.p.camera.fov ?? 96;
  return {
    size,
    fov: Math.round(interpolate(size, 1) + (lens - 96) * 0.25),
    climb: Math.round(interpolate(size, 2)),
  };
}
export function selectLens(o, frame, hw) {
  const preset = envelope(frame, hw).fov;
  // Older profiles only saved the resulting lens. Keep hand-set angles.
  if (typeof o.autoFov !== "boolean")
    o.autoFov = o.fov === (hw?.p.camera.fov ?? 71) || o.fov === preset;
  if (o.autoFov) o.fov = preset;
  return preset;
}
export function mountOffset(out, q, span) {
  // Local +Y above the centre plate, -Z towards the nose. Metres.
  return out.set(0, 0.064 * span, -0.19 * span).applyQuaternion(q);
}

export function setParkLimit(s, boundary) {
  // A real quad has no fixed ceiling. The class limit is a beginner option.
  // Without it only the edge of the park remains, with its return countdown.
  const { climb } = envelope(s.f, s.hw);
  const limited = s.o.climbLimit === 1;
  s.climbLimit = limited
    ? Math.max(0, Math.min(climb, boundary - s.origin.y - 2)) : null;
  s.heightLimit = limited ? s.origin.y + s.climbLimit : null;
  s.braking = false;
}

// Limit only the upward collective. v²/(2a) supplies the stopping
// distance with room for rotor lag. The final few metres use a softer
// position/velocity target. Roll, pitch and yaw stay on the active mixer.
export function limitClimb(s, requested, vertical) {
  s.braking = false;
  if (s.heightLimit == null || vertical <= 0 || requested <= 0)
    return requested;
  const remaining = Math.max(0, s.heightLimit - s.p.y);
  const up = Math.max(0, s.v.y);
  const room = remaining - up * (0.1 + 2 * s.tau);
  const start = 16 + (up * up) / 6;
  if (room >= start) return requested;
  const speed = Math.min(Math.sqrt(6 * Math.max(0, room)), 0.95 * remaining);
  const acc = Math.max(0, 9.80665 + 5 * (speed - s.v.y));
  const limit = (s.mass * acc) / vertical;
  s.braking = requested > limit;
  const blend = Math.min(1, (start - room) / 8);
  return (
    requested - Math.max(0, requested - limit) * blend * blend * (3 - 2 * blend)
  );
}
export function stopAtBoundary(s) {
  // A one-sided game boundary handles residual momentum, mixer saturation
  // or updrafts. It cannot add lift, arrest a fall or freeze lateral motion.
  if (s.heightLimit != null && s.p.y >= s.heightLimit) {
    s.p.y = s.heightLimit;
    if (s.v.y > 0) s.v.y = 0;
  }
}
