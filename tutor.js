export const lessons = [
  [
    "Momentum",
    "Falling and drag",
    3,
    "area",
    160,
    "speed",
    "Before running, predict which quad falls faster. Then compare both speeds late in the drop.",
    "When does the higher drag area matter most?",
    ["At rest", "As airspeed rises"],
    1,
    "Drag grows with the square of relative speed. Gravity acts throughout the drop.",
  ],
  [
    "Motor lag",
    "Response lag",
    0,
    "lag",
    160,
    "tracking",
    "Compare the first 25 ms of the roll with the first peak.",
    "Could a slower motor still produce a larger peak?",
    ["Yes", "No"],
    0,
    "A late change in motor torque can slow the initial turn and delay braking.",
  ],
  [
    "Propwash",
    "Wake encounter",
    5,
    "wakeOn",
    false,
    "wake",
    "Inspect wake exposure during a vertical descent. Repeat with Moving descent.",
    "What can move the rotor away from its old wake?",
    ["A different camera angle", "Lateral motion through air"],
    1,
    "The wake is carried by air. Sideways travel can reduce exposure. The proxy cannot identify a vortex ring conclusively.",
  ],
  [
    "Gyro",
    "Sensor contamination",
    0,
    "imbalance",
    85,
    "spectrum",
    "Check the spectrum, then change the mount transmission alone.",
    "Does a smooth filtered gyro prove a healthy frame?",
    ["No", "Yes"],
    0,
    "Mounts and filters can hide a structural vibration while the source persists.",
  ],
  [
    "Voltage",
    "Voltage recovery",
    4,
    "resistance",
    16,
    "volts",
    "Follow the voltage as the climb command ends. Compare the current trace.",
    "Why might voltage rise while charge continues to fall?",
    ["The pack charged itself", "The current and voltage drop decreased"],
    1,
    "The ohmic drop responds immediately. The polarization term relaxes over a longer interval.",
  ],
  [
    "Control",
    "Following the command",
    1,
    "feed",
    45,
    "pid",
    "Watch feedforward at the start and end of the pitch pulse. Switch to tracking.",
    "Which term responds directly to a change of command?",
    ["Feedforward", "Integral"],
    0,
    "Feedforward follows setpoint changes. Integral accumulates error. Saturation can limit both.",
  ],
  [
    "Air",
    "Warm air",
    4,
    "temp",
    24,
    "force",
    "Compare available thrust and height after the same climb input.",
    "At fixed pressure and RPM, warmer air usually produces…",
    ["More lift", "Less lift"],
    1,
    "Higher temperature lowers density at fixed pressure. The same speed and coefficient then produce less thrust.",
  ],
  [
    "Balance",
    "Center of gravity",
    0,
    "cg",
    5,
    "pid",
    "Inspect the integral term before and after the roll pulse.",
    "What can cause a persistent roll torque?",
    ["A shifted mass", "A wider camera view"],
    0,
    "An offset between gravity and rotor thrust gives the thrust a moment arm.",
  ],
];
export function explain(m) {
  const points = [];
  if (m.clip > 1)
    points.push(
      "Output limits were reached for " +
        m.clip.toFixed(1) +
        "% of this run. Compare motor commands and pack voltage. Large inputs and a weak pack can both limit correction.",
    );
  if (m.wake > 20)
    points.push(
      "Wake exposure peaked at " +
        m.wake.toFixed(0) +
        "%. Compare lateral descent with the same gains, then disable wake effects alone. Wobble that remains may involve feedback delay or vibration.",
    );
  if (m.vibration > 0.05)
    points.push(
      "Frame vibration measured " +
        m.vibration.toFixed(2) +
        " °/s RMS. Compare the spectrum with excitation removed. A filtered signal can still hide a mechanical disturbance.",
    );
  if (m.overshoot > 5)
    points.push(
      "The gyro exceeded the step by " +
        m.overshoot.toFixed(1) +
        "%. Check the motor lag and gyro delay separately. Damping and rate limits can also change this peak.",
    );
  if (m.rms > 20)
    points.push(
      "RMS tracking error was " +
        m.rms.toFixed(1) +
        " °/s. Inspect the first response and the release. A large command, slow motors and filtering can each contribute.",
    );
  return (
    points.slice(0, 3).join(" ") ||
    "Tracking error measured " +
      m.rms.toFixed(2) +
      " °/s RMS. Try one change at a time. Compare true rotation with sensed rate before attributing a difference to the controller."
  );
}
