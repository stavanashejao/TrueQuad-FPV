import { corners } from "./damage.js";

// Use the physics clock so pause, slow motion and display refresh cannot
// consume the return window while the pilot has no control.
export class BoundaryReturn {
  deadline = null;
  update(inside, time) {
    if (inside) this.deadline = null;
    else this.deadline ??= time + 20;
    return this.deadline !== null && time >= this.deadline - 1e-8;
  }
  hint(p, half, ceiling, time) {
    const x = Math.abs(p.x) > half ? (p.x > 0 ? "west" : "east") : "";
    const z = Math.abs(p.z) > half ? (p.z > 0 ? "north" : "south") : "";
    const direction = p.y > ceiling ? "Descend" : "Turn " + z + x;
    return (
      "Return to map · " +
      Math.max(1, Math.ceil(this.deadline - time - 1e-8)) +
      " s · " +
      direction
    );
  }
}

// A prop with a tenth of its blades left makes no useful lift.
const dead = { propWear: 0.9, motorDamage: 0.97, armDamage: 1 };
// Only evaluate on impact. A practice cutout, throttle chop, inverted quad
// or momentary brownout alone is not evidence of permanent crash damage.
export function impactFailure(s) {
  if (!s.o.damageOn) return "";
  for (const [field, label] of [
    ["armDamage", "arm broke"],
    ["motorDamage", "motor failed"],
    ["propWear", "prop broke"],
  ]) {
    const i = s[field].findIndex((x) => x >= dead[field]);
    if (i !== -1) return corners[i] + " " + label;
  }
  for (const id of ["pack", "fc", "esc", "rx"]) {
    if (s.ledger?.[id]?.[0] >= 1)
      return (id === "pack" ? "Battery" : id.toUpperCase()) + " destroyed";
  }
  if (s.detached) return "Components detached on impact";
  if (s.frameDamage >= 1) return "Frame destroyed";
  // Optimistic upper bound from the open-circuit voltage, intact blade
  // fraction and maximum speed of each worn motor. Ignore sag and tilt.
  let available = 0;
  for (let i = 0; i < 4; i++)
    available += (1 - s.propWear[i]) * (1 - s.motorDamage[i]) ** 2;
  const full = (s.maxSpin * s.powertrain.open) / (4.2 * s.f.cells);
  const ratio = (available / 4) * (full / s.hoverSpin) ** 2;
  if (available < 4 && ratio < 1)
    return "Remaining lift ≈ " + Math.floor(100 * ratio) + "% of weight";
  return "";
}
