// Chart suggestions for every adjustable input. View settings go through the
// live FPV camera. They must never modify the measured trajectory.
export function recommended(k) {
  const groups = {
    wind: [
      "wind heading gust squall shear eddy draft thermal windOn shelterOn",
      "Try Wind corridor or Open field. Indoor gym suppresses the wind field.",
    ],
    density: [
      "temp humidity pressure elevation",
      "Compare air density, then examine RPM at the same thrust.",
    ],
    force: [
      "pitch profile blades diameter elastic area guardOn translationOn groundOn wallOn ceilingOn bodyOn rotorOn airframeOn",
      "Try a climb or the matching near-surface scenario. A guard requires a guarded frame.",
    ],
    wake: [
      "wakeOn crossOn",
      "Compare both descent scenarios. Cross-rotor inflow also has a signed trace.",
    ],
    spectrum: [
      "flex stiffness imbalance vibrationOn loose mount",
      "Use at least half a second of vibration data.",
    ],
    cg: [
      "cg cameraShift batteryShift",
      "Check the balancing moment and the I term.",
    ],
    volts: [
      "resistance charge capacity efficiency sagOn",
      "Try Climb and settle. Look for the voltage recovery after release.",
    ],
    thermal: [
      "heatOn",
      "Compare heating during the climb. Short runs show only the start of the temperature response.",
    ],
    torque: [
      "propMass bearing kv",
      "Compare the torque demand as RPM changes.",
    ],
    rpm: [
      "lag motorSpread esc brake",
      "Compare the rise and fall of individual motor speeds.",
    ],
    pid: [
      "P I D feed antiWindup",
      "Use a step scenario and compare the requested torque contributions.",
    ],
    error: [
      "noise bias drift electrical jitter rcLag latency processing filter",
      "Compare measured rotation with the requested step.",
    ],
    speed: ["bounce friction", "Try Hard landing."],
    damage: [
      "fault damageOn",
      "Inspect impact damage or set an initial blade fault.",
    ],
    height: ["weight", "Try Banked hover or Climb and settle."],
  };
  if (["cameraVib", "blur", "tilt", "video", "fov"].includes(k))
    return [
      null,
      "Use B in Hangar and fly in Acro FPV to see this camera-only change.",
    ];
  for (const [key, [names, help]] of Object.entries(groups))
    if (names.split(" ").includes(k)) return [key, help];
  return [
    "tracking",
    "Use the matching rate step. A centered stick gives no command to track.",
  ];
}
