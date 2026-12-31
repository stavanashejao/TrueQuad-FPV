// Numerical invariants, not measured frame coefficients. World +Y points up.
import { Flight, factory, frames, dt, g } from "../physics.js";
import { Vector3, Quaternion } from "three";
import { integrateAttitude } from "../dynamics.js";
import assert from "node:assert/strict";
const V = Vector3;
console.log(
  "frame,drag_samples,worst_drag_power_W,max_rotational_energy_error_J,fall_m_s,local_terminal_m_s,relative_error",
);
for (let i = 0; i < frames.length; i++) {
  const s = new Flight(
    {
      ...factory(),
      frame: i,
      assist: false,
      windOn: false,
      wakeOn: false,
      rotorOn: false,
    },
    new V(0, 500, 0),
  );
  s.powered = false;
  s.rps.fill(0);
  let peak = -Infinity,
    err = 0;
  for (let j = 0; j < 256; j++) {
    const v = new V(Math.sin(0.51 * j), Math.cos(0.9 * j), Math.sin(1.5 * j))
      .normalize()
      .multiplyScalar(1 + (j % 50));
    s.v.copy(v);
    s.q.setFromAxisAngle(new V(1, 2, -1).normalize(), j * 0.17);
    s.step({ throttle: 0 });
    peak = Math.max(peak, v.dot(s.dragForce));
    const rate = new V(
      Math.sin(0.87 * j),
      Math.cos(0.43 * j),
      Math.sin(0.22 * j),
    ).multiplyScalar(30);
    const next = rate.clone(),
      damping = s.angularDrag;
    integrateAttitude(
      next,
      new Quaternion(),
      new Quaternion(),
      s.J,
      0,
      0,
      0,
      0,
      dt,
      damping,
    );
    let difference = 0;
    for (let k = 0; k < 3; k++) {
      const a = rate.getComponent(k),
        b = next.getComponent(k);
      difference +=
        s.J[k] *
        (0.5 * (b * b - a * a) + dt * damping[k] * ((b + a) * 0.5) ** 2);
    }
    err = Math.max(err, Math.abs(difference));
  }
  assert(peak < 0 && err < 1e-9);
  const d = new Flight(
    { ...factory(), frame: i, assist: false, windOn: false, wakeOn: false },
    new V(0, 500, 0),
  );
  d.powered = false;
  d.rps.fill(0);
  for (let j = 0; j < 480 * 11; j++) d.step({ throttle: 0 });
  const speed = -d.v.y,
    limit = Math.sqrt((2 * d.mass * g) / (d.rho * 1.65 * d.dragArea));
  const rel = Math.abs(speed / limit - 1);
  assert(rel < 0.025);
  console.log([frames[i].name, 256, peak, err, speed, limit, rel].join(","));
}
