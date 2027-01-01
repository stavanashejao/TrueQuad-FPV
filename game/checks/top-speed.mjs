// Peak static thrust and level top speed for the seven loaner frames.
// The quad is held at a fixed tilt for five seconds at full throttle. The top
// speed is the fastest tilt whose lift still carries the weight, in still air.
import { Quaternion, Euler, Vector3 } from "three";
import { Flight, factory, frames, dt, g } from "../physics.js";
import { restoreTune } from "../tuning/presets.js";
console.log("frame,mass_g,peak_thrust_gf_per_motor,level_top_speed_km_h,tilt_deg");
for (let frame = 0; frame < 7; frame++) {
  const options = {
    ...restoreTune({ ...factory(), frame }, "bf"),
    assist: false, aid: 0, windOn: false,
  };
  const quad = () =>
    new Flight(options, new Vector3(0, 300, 0), { speed: 0, alt: 0, az: 0 });
  let s = quad(), peak = 0;
  for (let t = 0; t < 0.8; t += dt) {
    s.step({ throttle: 1 });
    s.p.set(0, 300, 0); s.v.set(0, 0, 0); s.w.set(0, 0, 0); s.q.identity();
    peak = Math.max(peak, (s.thrust[0] / g) * 1000);
  }
  let best = 0, at = 0;
  for (let tilt = 40; tilt <= 88; tilt += 2) {
    s = quad();
    const q = new Quaternion().setFromEuler(new Euler((-tilt * Math.PI) / 180, 0, 0));
    s.v.set(0, 0, -25);
    let climb = 0;
    for (let t = 0; t < 5; t += dt) {
      s.q.copy(q); s.w.set(0, 0, 0); s.v.y = 0;
      s.step({ throttle: 1 });
      climb = s.v.y;
      s.p.set(0, 300, 0);
    }
    const speed = Math.hypot(s.v.x, s.v.z) * 3.6;
    if (climb >= 0 && speed > best) [best, at] = [speed, tilt];
  }
  console.log([frames[frame].name, (s.mass * 1000).toFixed(0), peak.toFixed(0), best.toFixed(1), at].join(","));
}
