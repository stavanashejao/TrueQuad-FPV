export function explain(k) {
  const rules = [
    [
      /^align_board_/,
      "Rotate the virtual gyro and attitude reference. A wrong mounting angle mixes axes and can destabilize the quad.",
    ],
    [
      /^acc_lpf_hz$/,
      "Cutoff for the virtual accelerometer. Zero bypasses the filter. Compare the body-axis accelerometer trace in the Physics Lab.",
    ],
    [
      /^acc_trim/,
      "Shift the estimated level point for assisted flight. Watch for a bank or drift at centered sticks.",
    ],
    [
      /^mid_rc/,
      "Receiver pulse at neutral. An offset commands rotation even with centered sticks.",
    ],
    [
      /^min_check/,
      "Manual throttle starts above this pulse. An endpoint at or above 2000 leaves no usable range.",
    ],
    [/^max_check/, "High stick threshold for learning the RPM limiter scale."],
    [
      /^airmode_start/,
      "Latch the running dynamic idle ceiling after raising throttle past this point.",
    ],
    [
      /^dshot_bidir/,
      "Return virtual rotor speed to the RPM filters, limiter and dynamic idle.",
    ],
    [
      /^motor_poles/,
      "Convert electrical to mechanical speed. A wrong pole count also shifts the RPM notches.",
    ],
    [
      /^motor_kv/,
      "Estimate loaded maximum motor RPM for the limiter from the battery voltage.",
    ],
    [
      /^rpm_limit_value/,
      "Target average rotor speed. An unreachable target can prevent the limiter from engaging.",
    ],
    [
      /^rpm_limit_[pid]$/,
      "P reacts to excess speed, I accumulates it and D reacts to its change. Compare motor outputs during a throttle step.",
    ],
    [
      /^rpm_limit/,
      "Limit manual throttle using measured mean rotor RPM and available voltage.",
    ],
    [
      /^vbat_(scale|divider|multiplier)/,
      "Calibrate the virtual voltmeter. Compare the HUD with true battery voltage in the plot. Miscalibration can trigger early warnings.",
    ],
    [
      /^vbat_max_cell/,
      "Estimate cell count at power-up from pack voltage and this per-cell upper bound.",
    ],
    [
      /^vbat_.*lpf_period/,
      "A longer period smooths voltage changes and delays the displayed reading or sag response.",
    ],
    [
      /^vbat_.*cell_voltage/,
      "Per-cell threshold for a low or critical voltage reading. Compare the HUD against battery telemetry.",
    ],
    [
      /^vbat_hysteresis/,
      "Extra pack voltage drop required to enter a warning state. Reduces warning chatter.",
    ],
    [
      /^vbat_duration/,
      "Delay before the meter enters this state under sustained low voltage.",
    ],
    [
      /^use_vbat_alerts/,
      "Sound a warning through an equipped virtual buzzer. The visual indicator remains active.",
    ],
    [
      /^vbat_cutoff/,
      "Manual throttle remaining after a sustained critical reading. 100 disables the throttle reduction.",
    ],
    [
      /^level_race_mode$/,
      "Self-level roll while keeping pitch under direct rate control.",
    ],
    [
      /^crash_recovery$/,
      "Try to level after a detected crash. BEEP also sounds a warning. DISARM stops simulated propulsion.",
    ],
    [
      /^crash_dthreshold/,
      "Minimum measured rate change for crash detection. A lower threshold can react to vibration.",
    ],
    [
      /^crash_gthreshold/,
      "Minimum rate error for detection. Excessively high thresholds can miss an impact.",
    ],
    [
      /^crash_setpoint_threshold/,
      "Ignore rapid commanded turns above this rate.",
    ],
    [
      /^crash_delay/,
      "Wait before intervening. A disappearing error can cancel a pending recovery.",
    ],
    [
      /^crash_time/,
      "Once level, allow recovery to end after this time even if rates remain high.",
    ],
    [/^crash_recovery_angle/, "Maximum roll and pitch tilt to exit recovery."],
    [
      /^crash_recovery_rate/,
      "All axes must slow below this rate to exit early with mixer headroom.",
    ],
    [
      /^crash_limit_yaw/,
      "Clamp yaw error during leveling to conserve motor authority.",
    ],
    [
      /^mixer_type/,
      "Legacy shifts collective at the limits. Linear and Dynamic reshape motor corrections with throttle. EZLANDING reduces authority near idle. Compare motor traces.",
    ],
    [
      /^yaw_motors_reversed/,
      "Tells the mixer that the motors turn props out. It cannot turn a motor around. If Motor layout does not match, yaw feeds on itself and the quad spins out at takeoff.",
    ],
    [
      /^yaw_spin/,
      "Spin recovery prioritizes arresting a rapid yaw. AUTO derives a threshold from your yaw rate. ON uses the chosen threshold.",
    ],
    [
      /^gyro_offset_yaw/,
      "Adds a yaw measurement bias. The game uses an illustrative sensor scale. Watch for steady turning at center.",
    ],
    [
      /^fpv_mix/,
      "Rotates Acro roll and yaw commands by the chosen camera angle. Compare setpoints with a single stick movement.",
    ],
    [
      /deadband/,
      "Ignores small stick movements near center. More deadband can mask drift and fine control.",
    ],
    [
      /yaw_control_reversed/,
      "Reverses the yaw command before it reaches the controller.",
    ],
    [
      /^tpa_/,
      "TPA reduces D or PD as throttle passes a breakpoint. Too much can weaken damping. Compare D during a climb.",
    ],
    [
      /^mass|^span/,
      "Inertia grows with mass and the square of motor radius. Bigger frames can take longer to stop. Compare rise time and overshoot at fixed authority.",
    ],
    [
      /^lag|^delay/,
      "Motor lag spreads a command over time. Delay holds it back. Extra lag or delay can make P correct too late. Inspect crossings of the setpoint.",
    ],
    [
      /^noise|^res/,
      "Noise adds random and periodic sensor motion. Larger amplitudes increase D effort. Compare the raw spectrum and filtered gyro.",
    ],
    [
      /^charge|^sag|^power|^vbat/,
      "Less voltage or weaker props reduce available torque. Compare battery and rise time. Sag compensation partially counters the modeled voltage loss.",
    ],
    [
      /^bias/,
      "An off-center mass creates persistent torque. Compare I at neutral stick. Larger offsets can consume control authority.",
    ],
    [
      /^drag|^duct/,
      "Damping resists rotation. Ducts also change prop authority. Compare neutral recovery and tracking RMS before and after.",
    ],
    [
      /^acc_limit/,
      "Caps the change in commanded speed per second. Zero disables the cap. Low values spread steps over time and reduce feedforward peaks. Inspect setpoint.",
    ],
    [
      /^thrust_linear/,
      "Compensates for nonlinear thrust versus motor demand. An excessive correction can distort low throttle response.",
    ],
    [
      /^pid_process/,
      "Divides the sensor update frequency to set the control cadence. A larger divisor means longer between corrections.",
    ],
    [/^pid_at_min/, "Controls stabilization at minimum throttle."],
    [
      /^horizon|^angle_|^acro_trainer/,
      "Assisted modes use tilt or an angle boundary to modify rate commands. Stronger intervention may fight a stick input.",
    ],
    [
      /^ez_landing/,
      "Changes how the mixer manages authority during landing. Too much correction can cause a bounce.",
    ],
    [
      /^thr_|^throttle/,
      "Shapes or limits throttle demand. Stronger shaping can change how quickly voltage sags during a transition.",
    ],
    [
      /^dyn_idle|^motor_idle|^dshot_idle/,
      "A minimum output keeps virtual motors spinning. Too much reduces usable range. Compare the four motor traces near low throttle. Dynamic idle uses a simplified floor.",
    ],
    [
      /^simplified_pids_mode/,
      "RP recalculates roll and pitch. RPY includes yaw. OFF leaves the most recent gains in place for direct editing. Compare the direct values before and after.",
    ],
    [
      /^rates_type|_rc_rate|_srate|_expo|quickrates/,
      "The selected rate law maps stick travel into speed. High sensitivity can magnify small inputs. Compare the center slope and full-stick command on the rate curve.",
    ],
    [
      /^p_|pi_gain/,
      "P pushes against current error. Too little slows rise, too much can overshoot. Compare rate with setpoint and D.",
    ],
    [
      /^i_|i_gain|iterm/,
      "I accumulates error. A small limit can leave drift, a large one can prolong recovery. Watch I after a gust. Relax reduces accumulation during quick commands.",
    ],
    [
      /^f_|feedforward/,
      "Anticipates stick changes. Too little can feel late, too much can spike past the target. Compare FF with RC smoothing.",
    ],
    [
      /^d_|_d_gain|dmax/,
      "D brakes changes in measured rate. Low damping can cause bounce-back, high damping magnifies noise. Compare D RMS. Dynamic boost needs nonzero D, gain and a higher ceiling.",
    ],
    [
      /notch|rpm_filter/,
      "Rejects narrow vibration bands. A wide notch adds phase shift, a narrow one can miss noise. Compare gyro FFT.",
    ],
    [
      /lpf|filter|smoothing|lowpass/,
      "Low-pass filtering smooths fast changes. A lower cutoff trades noise for delay. Compare input and output. Dynamic minimum overrides LPF 1 static when enabled. A zero RC cutoff uses the automatic factor and a modeled 100 Hz input stream.",
    ],
    [
      /rate|expo/,
      "Shapes desired speed before PID. Compare setpoints for the same stick input. High commands can saturate motors, low rates can mimic weak tracking.",
    ],
    [
      /tpa/,
      "Reduces D or PD above the throttle breakpoint. Too much loses damping, too little can leave high effort. Compare D during a throttle transition.",
    ],
    [
      /gravity/,
      "Adds correction during throttle changes. Weak correction may allow drift, excessive correction may overshoot. Compare I during a throttle transition.",
    ],
    [
      /idle|limit/,
      "Constrains virtual motor authority. A low ceiling can clip response, a high idle changes low-throttle authority. Watch motor outputs and saturation.",
    ],
    [
      /simplified/,
      "Recalculates direct values from firmware defaults. Higher multipliers can raise effort and overshoot. Compare the direct gains and rate traces.",
    ],
  ];
  return (
    rules.find(([r]) => r.test(k))?.[1] ||
    "Compare the rate and effort traces under identical inputs. The frame and controller interact, so isolate one change at a time."
  );
}
export function metadata(k) {
  let unit = "CLI scale",
    depends = "Selected axis, unless scoped globally";
  for (let [re, u] of [
    [/(_hz|_cutoff|_cutoff_hz)$/, "Hz"],
    [/_ms$/, "ms"],
    [/^dyn_idle_min_rpm/, "100 RPM"],
    [/^motor_idle|^dshot_idle/, "0.01%"],
    [/^acc_limit/, "100 °/s²"],
    [/^(roll|pitch|yaw)_rate_limit$/, "°/s"],
    [/_breakpoint$/, "µs"],
    [
      /^(simplified_|motor_output_limit|tpa_rate|iterm_windup|vbat_sag|throttle_limit_percent)|_expo$/,
      "%",
    ],
    [/_q$/, "Q × 100"],
    [
      /(_type|_mode|_always|_rotation|_averaging|ignore_sticks)$|^quickrates|^rc_smoothing$|_filter$|^iterm_relax$|^pid_at_min/,
      "choice",
    ],
  ])
    if (re.test(k)) unit = u;
  if (k.includes("lpf1_static")) depends = "Dynamic minimum must be zero";
  if (k.includes("lpf1_dyn"))
    depends = "Positive dynamic minimum. Expo bends the throttle curve";
  if (k.includes("notch"))
    depends = k.startsWith("dyn")
      ? "Positive count and frame peak inside the search band"
      : "Positive cutoff below notch center";
  if (k.includes("rpm_filter"))
    depends = "Positive harmonic count. Uses a simulated motor tone";
  if (k.startsWith("simplified"))
    depends = k.includes("filter")
      ? "The corresponding simplified filter must be on"
      : "RP or RPY simplified mode recalculates direct gains";
  if (k.startsWith("anti_gravity")) depends = "Changing throttle";
  if (k.startsWith("tpa_"))
    depends = "Throttle region selected by breakpoint and attenuation mode";
  if (k.startsWith("d_m"))
    depends = "Positive base D, higher ceiling and nonzero boost gain";
  if (k.startsWith("rc_smoothing_")) depends = "RC smoothing enabled";
  if (k.startsWith("dyn_idle_")) depends = "Dynamic idle above zero";
  if (k.startsWith("quick")) depends = "Quick rates with expo";
  if (k.startsWith("iterm")) depends = "Nonzero I and sustained rate error";
  if (k.startsWith("feedforward"))
    depends = "Nonzero F and changing stick command";
  if (
    k.startsWith("horizon") ||
    k.startsWith("angle") ||
    k.startsWith("acro_trainer")
  )
    depends = k.startsWith("horizon")
      ? "Horizon in Acro"
      : k.startsWith("acro")
        ? "Acro Trainer"
        : "Level or Horizon";
  if (k.startsWith("ez_landing"))
    depends = "EZLANDING mixer. Speed requires a virtual GPS";
  if (k.startsWith("crash_")) {
    depends =
      k === "crash_recovery" ? "Virtual Betaflight" : "Enable crash recovery";
    unit =
      k === "crash_dthreshold"
        ? "1,000 °/s²"
        : k === "crash_recovery_angle"
          ? "°"
          : /time|delay/.test(k)
            ? "ms"
            : "°/s";
  }
  if (/^align_board/.test(k)) unit = "°";
  if (/^acc_trim/.test(k)) unit = "0.1°";
  if (/^(mid_rc|min_check|max_check)/.test(k)) unit = "µs";
  if (/^(rpm_limit|motor_kv|max_check)/.test(k))
    depends = "Bidirectional DShot and RPM limit enabled";
  if (k === "motor_kv") unit = "RPM/V";
  if (k === "rpm_limit_value") unit = "RPM";
  if (/^(vbat_.*cell_voltage|vbat_hysteresis)/.test(k)) unit = "0.01 V";
  if (/^vbat_.*(period|duration|critical|warning)/.test(k)) unit = "0.1 s";
  if (/percent$/.test(k)) unit = "%";
  if (k === "yaw_spin_threshold") {
    unit = "°/s";
    depends = "yaw_spin_recovery ON";
  }
  return {
    unit,
    depends,
    axis:
      ["roll", "pitch", "yaw"].find((a) => k.includes(a)) ||
      (/^(acc_limit|pidsum_limit)$/.test(k) ? "roll, pitch" : "shared"),
  };
}
