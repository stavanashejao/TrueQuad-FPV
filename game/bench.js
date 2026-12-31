import { Flight, factory, dt, rad } from "./physics.js";
import { Vector3 } from "three";

const rates = {
  duration: 0.4,
  read: (s) => -s.w.z / rad,
  unit: "°/s",
  metric: "Roll rate",
  motion: (t) => ({ roll: t < 0.16 ? 0.5 : 0 }),
  input: "Half roll stick for 160 ms, then release.",
  sample: 0.025,
};
export const cases = [
  {
    ...rates,
    title: "Motor lag",
    names: ["Standard", "60% more lag"],
    change: { lag: 160 },
    lesson:
      "Compare the first 25 ms with the peak. Slow motors can delay the initial response and keep producing torque after the controller starts braking.",
  },
  {
    ...rates,
    title: "Rotational inertia",
    names: ["Standard", "Mass 30% farther out"],
    change: { spread: 130 },
    lesson:
      "The same mass placed farther from the center needs more torque for the same angular acceleration. The controller still uses its original gains.",
  },
  {
    title: "Mass and lift",
    names: ["Standard", "20% heavier"],
    change: { weight: 120 },
    duration: 0.5,
    unit: "RPM",
    metric: "Mean rotor speed",
    read: (s) => 15 * s.rps.reduce((a, b) => a + b),
    motion: (t) => ({ lift: t < 0.23 ? 0.45 : 0 }),
    sample: 0.12,
    input: "Both start in hover and command a short climb in Level.",
    lesson:
      "A heavier frame already needs faster rotors to hover. Compare speed again under load when battery voltage sags.",
  },
  {
    title: "Wind drift",
    names: ["Still air", "5 m/s crosswind"],
    wind: 5,
    duration: 2,
    unit: "m",
    metric: "Downwind drift",
    read: (s) => s.p.x,
    motion: () => ({}),
    sample: 2,
    input: "Centered sticks in Acro, starting from rest.",
    lesson:
      "Wind creates relative airflow even at zero ground speed. Drag moves the quad downwind. Rate control alone does not hold position.",
  },
  {
    title: "Propwash",
    names: ["Vertical", "8 m/s sideways"],
    duration: 0.35,
    unit: "%",
    metric: "Wake envelope",
    read: (s) => 100 * s.fx.wash,
    motion: () => ({ lift: -0.5 }),
    sample: 0.025,
    start: (s, b) => s.v.set(b ? 8 : 0, -6, 0),
    input: "Start at 6 m/s descent in Acro. Only B has sideways speed.",
    lesson:
      "Horizontal airspeed carries the rotors away from the descending wake. This curve shows the model’s estimate of exposure, not a measured percentage of thrust loss.",
  },
  {
    title: "Frame vibration",
    names: ["No excitation", "High excitation"],
    change: { flex: 100 },
    duration: 0.12,
    unit: "°/s",
    metric: "Filtered roll sensor",
    read: (s) => -s.sensor[2] / rad,
    motion: () => ({}),
    sample: 0.05,
    input: "Acro hover with identical balance and no added sensor noise.",
    lesson:
      "The motor-driven frame mode contaminates the gyro. Even small false rates can reach the D term. Fine ripples may alias at the simulation sample rate.",
  },
  {
    ...rates,
    title: "Filtering",
    names: ["75 Hz", "20 Hz"],
    change: { filter: 20 },
    lesson:
      "A lower gyro cutoff smooths fast changes. It also delays feedback, which can change the peak and how quickly the quad stops.",
  },
  {
    ...rates,
    title: "Controller delay",
    names: ["1 ms", "8 ms"],
    change: { processing: 8 },
    lesson:
      "Extra processing time means the motor command is based on older motion. Compare the response after the stick returns to center.",
  },
  {
    ...rates,
    title: "Center of gravity",
    names: ["Centered", "5 mm to the right"],
    change: { cg: 5 },
    motion: () => ({}),
    duration: 1,
    sample: 0.05,
    input: "Equal rotor speeds and centered sticks in Acro.",
    lesson:
      "The offset gives thrust a lever arm around the center of mass. The rate controller learns a persistent correction through its I term.",
  },
  {
    title: "Battery sag",
    names: ["Hover", "Full climb"],
    duration: 0.65,
    unit: "V",
    metric: "Pack voltage",
    read: (s) => s.volts,
    motion: (t, b) => ({ lift: b && t < 0.35 ? 1 : 0 }),
    sample: 0.3,
    input: "B commands a 350 ms full climb in Level. Both start fully charged.",
    lesson:
      "Current rises with rotor speed. When demand falls, voltage recovers by more than the change in remaining charge would suggest.",
  },
  {
    title: "Falling and drag",
    names: ["Normal drag", "60% more area"],
    duration: 1.8,
    unit: "m/s",
    metric: "Downward speed",
    read: (s) => -s.v.y,
    motion: () => ({ throttle: 0 }),
    change: { area: 160 },
    sample: 1.5,
    input: "Cut throttle to idle from a level hover in Acro.",
    lesson:
      "Thrust decays over a few motor time constants. Gravity accelerates both quads equally. As speed increases, body drag grows with speed squared. The larger drag area limits the falling speed sooner.",
  },
  {
    title: "Lift in a bank",
    names: ["Upright", "60° bank"],
    duration: 0.7,
    unit: "m/s",
    metric: "Vertical speed",
    read: (s) => s.v.y,
    motion: () => ({}),
    sample: 0.25,
    start: (s, b) => {
      if (b) s.q.setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 3);
    },
    input:
      "Hold the same initial hover throttle with different bank angles in Acro.",
    lesson:
      "Only the upward component of thrust opposes gravity. At 60 degrees, half the original thrust acts vertically. A neutral rate stick does not restore the lost altitude.",
  },
  {
    ...rates,
    title: "Roll and pitch",
    names: ["Roll", "Pitch"],
    motion: (t, b) => (t < 0.16 ? (b ? { pitch: 0.5 } : { roll: 0.5 }) : {}),
    read: (s, b) => -(b ? s.w.x : s.w.z) / rad,
    metric: "Body rate",
    input: "One half-stick roll or pitch pulse, same rate curve.",
    lesson:
      "Different inertias and hub airflows affect the two rotations. This controller scales gains with the base inertia, so the two traces may nearly overlap.",
  },
  {
    ...rates,
    title: "Yaw and roll",
    names: ["Roll", "Yaw"],
    motion: (t, b) => (t < 0.16 ? (b ? { yaw: 0.5 } : { roll: 0.5 }) : {}),
    read: (s, b) => -(b ? s.w.y : s.w.z) / rad,
    metric: "Body rate",
    input: "Compare each axis at half stick for 160 ms.",
    lesson:
      "Roll uses unequal lift on the two sides. Yaw changes the balance of clockwise and counterclockwise torque. This model also requests a lower rate on yaw, so the difference includes controller choices.",
  },
  {
    ...rates,
    title: "My Hangar setup",
    names: ["Factory", "My setup"],
    custom: true,
    lesson:
      "Both runs use the same frame and stick pulse in calm Acro flight. B uses your aircraft, gyro, rate and PID changes. Change one slider at a time in the Hangar to isolate its effect.",
  },
];
export function compare(index, options) {
  const spec = cases[index];
  const traces = [false, true].map((b) => {
    const config = {
      ...factory(),
      frame: options.frame,
      flex: 0,
      noise: 0,
      ...(b ? (spec.custom ? options : spec.change) : {}),
      assist: [2, 9].includes(index),
      gust: 0,
    };
    const s = new Flight(config, new Vector3(0, 20, 0), {
      alt: 500,
      speed: b ? spec.wind || 0 : 0,
      az: 0,
    });
    spec.start?.(s, b);
    return Array.from({ length: Math.round(spec.duration / dt) }, (_, i) => {
      s.step(spec.motion(i * dt, b));
      return spec.read(s, b);
    });
  });
  return { spec, traces };
}
export function plot(index, options, frameName) {
  const { spec, traces } = compare(index, options);
  const low = Math.min(...traces.flat()),
    high = Math.max(...traces.flat()),
    span = Math.max(0.01, high - low);
  const N = traces[0].length;
  const X = (i) => 55 + (i * 411) / (N - 1);
  const Y = (x) => 20 + ((high - x) / span) * 140;
  const path = (arr) =>
    arr.map((x, i) => X(i).toFixed(2) + "," + Y(x).toFixed(2)).join(" ");
  const round = (x) => (Math.abs(x) >= 1000 ? x.toFixed(0) : x.toFixed(2));
  const ticks = [0, 0.5, 1]
    .map(
      (t) =>
        '<text x="49" y="' +
        (25 + t * 140) +
        '" text-anchor="end">' +
        round(high - span * t) +
        '</text><path d="M55 ' +
        (20 + t * 140) +
        'h411" stroke="#ffffff21"/>',
    )
    .join("");
  const head =
    '<select aria-label="Experiment" id="experiment">' +
    cases
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === index ? "selected" : "") +
          ">" +
          s.title +
          "</option>",
      )
      .join("") +
    "</select>";
  const graphic =
    '<svg class="graph" role="img" aria-label="Two simulated ' +
    spec.metric +
    ' traces plotted over time" viewBox="0 0 480 193">' +
    ticks +
    '<polyline points="' +
    path(traces[0]) +
    '" stroke="#72dcff"/><polyline points="' +
    path(traces[1]) +
    '" stroke="#ff893f" stroke-dasharray="5 3"/><path id="scanLine" stroke="white"/><text x="55" y="184">0 ms</text><text text-anchor="end" x="466" y="184">' +
    Math.round(N * dt * 1000) +
    " ms</text></svg>";
  const html =
    head +
    "<p>" +
    frameName +
    " · " +
    spec.input +
    "</p><h4>" +
    spec.metric +
    " · " +
    spec.unit +
    "</h4>" +
    graphic +
    '<label class="scrub"><input aria-label="Sample time" type="range" min="0" max="' +
    (N - 1) +
    '" value="' +
    (Math.round(spec.sample / dt) - 1) +
    '"/><output></output></label>' +
    '<div class="readouts">' +
    spec.names
      .map(
        (name, i) =>
          "<div><small>" +
          (i ? "B ┄" : "A ━") +
          " " +
          name +
          "</small><b></b></div>",
      )
      .join("") +
    "</div><p>" +
    spec.lesson +
    "</p><p>Virtual measurements. Presets isolate the selected effect with a fixed seed and weather. Choose My Hangar setup for your own comparison.</p>";
  return {
    html,
    bind: (root) => {
      const input = root.querySelector(".scrub input");
      input.oninput = () => {
        let i = +input.value;
        input.nextElementSibling.textContent =
          ((i + 1) * dt * 1000).toFixed(1) + " ms";
        root
          .querySelector("#scanLine")
          .setAttribute("d", "M" + X(i) + " 10v157");
        root
          .querySelectorAll(".readouts b")
          .forEach(
            (el, j) => (el.textContent = round(traces[j][i]) + " " + spec.unit),
          );
      };
      input.oninput();
    },
  };
}
