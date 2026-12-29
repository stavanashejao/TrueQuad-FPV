# Virtual controller coverage

The in-game editor follows the English Betaflight App 2026.12.2 naming and grouping where matches exist. Select the desired firmware profile in **Controller**, then use **PID Tuning** or **Receiver**. The older profile uses the same editor shell with its own field set, ranges and defaults. **Search settings** also works when Apex is active.

## What the counts mean

| Firmware tag | Indexed setting identifiers | Editable approximations | Reference only | Verified firmware-equivalent | Additional command names |
| --- | ---: | ---: | ---: | ---: | ---: |
| [2026.12.2](https://github.com/betaflight/betaflight/releases/tag/2026.12.2) | 937 | 190 | 747 | 0 | 65 |
| [4.5.5](https://github.com/betaflight/betaflight/releases/tag/4.5.5) | 683 | 190 | 493 | 0 | 56 |

These are unique names extracted from the tagged firmware's CLI value table, across conditional builds. A particular board exposes only a subset. Command descriptions are searchable text. The game has no command interpreter, hardware transport or firmware export.

An independent index contains 240 search rows from the [2026.12.2 App](https://github.com/betaflight/betaflight-app/releases/tag/2026.12.2), including tab settings, Options and a Blackbox viewer entry. Rows can refer to multiple fields or repeat a label in different contexts. Runtime-generated controls, board-specific screens and localization variants are outside that count. Use **Show → Editable** to find interactive firmware fields. App rows are for label lookup.

Level Race Mode leaves pitch under manual rate control during assisted leveling. Crash recovery checks the previous gyro and mixer sample for saturation, acceleration, a large rate error and a small commanded rate. Recovery can cancel during the delay, level the quad, limit yaw, beep or stop virtual motor power. The game uses its own attitude estimate and a 480 Hz base clock. Read the [audit](../REALISM.md) for test coverage and limitations.

## Try an experiment

1. Choose Acro. Save a PID profile and use **Copy profile** to make a second one.
2. Select the second profile and reduce **Tracking** slightly. Observe the P and I columns in **Basic/Acro**. For individual gain entry, switch slider mode to **OFF**. Changes to simplified sliders recalculate the affected axes using the profile defaults.
3. Fly the same small roll input on each setup. Open **Plot**, then pause and inspect the replay. Compare the initial tracking error and any motion after releasing the stick. A slower motor or extra filter delay can also change the result. Hand-flown runs include pilot variation.
4. For repeated identical stick inputs use **Pause → Response test** with a firmware profile. For paired disturbance sequences use **Physics Lab** with the Apex model. Its controls and paired experiments are separate from the versioned editor.

## Model boundaries

| Area | Implementation | Limits |
| --- | --- | --- |
| Profiles | Four PID slots and four rate slots per tag, independent selections and shared global fields per tag | Local game saves. Switching controller models preserves the stored slots. |
| Stick response | Actual, Betaflight, Raceflight, KISS and Quick rates, expo, axis limits and throttle curves | The game samples normalized inputs and uses a simulated receiver. Level adds assistance and changes the command mapping. |
| Rate control | P, I, D and feedforward, simplified multipliers, per-axis limits, dynamic damping and throttle-dependent terms | Normalized axis commands feed the [virtual Quad X mixer](../RESPONSE.md). Saturation and timing are simplified. The physical-units display is an explanatory reference. |
| Filtering | Gyro and D low-passes, static notches, moving filters, RPM harmonics and RC smoothing | Physics runs at 480 Hz. The virtual PID sample rate is 480 Hz divided by `pid_process_denom`. Its Nyquist limit is half that rate. Out-of-band notches are bypassed, biquad low-passes are capped at 45% of the sample rate and moving filters retain their input and output history when coefficients change. The dynamic search uses synthetic vibration sources. |
| Attitude and recovery | Angle feedforward, earth reference, Horizon blending, Acro Trainer, yaw spin detection and suppression | These interventions require the corresponding mode or threshold. They use simulated rates and orientation. |
| Motor response | Idle floor, output bounds, mixer variants, EZ Landing, prop direction and voltage-dependent powertrain | Simplified ESC and shaft dynamics. Virtual bidirectional DShot enables RPM filtering, dynamic idle and the RPM limiter. No hardware protocol runs. |
| Other screens | English setting names, CLI identifiers, source locations and compile guards where available | Read-only information. There is no device setup, live Blackbox reader or physical motor test. |

Filters, low-throttle behavior and related fields depend on the current mode, cutoff, signal and enabled features. An editable setting can have no effect in a particular trial. Finite-output and regression tests do not establish that every effect matches firmware. The editor adapts the layout for touch and the pause menu. It is neither a pixel-identical copy nor a replacement for the official App.

## Data sources and regeneration

The release-specific JSON files are checked in. Gameplay needs no access to GitHub. The optional extraction scripts require separate upstream source trees.

- [2026.12.2 firmware value table](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/cli/settings.c) and [4.5.5 value table](https://github.com/betaflight/betaflight/blob/4.5.5/src/main/cli/settings.c)
- [Rate laws](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c), [simplified tuning](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/config/simplified_tuning.c), [PID](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/pid.c) and [mixer](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/mixer.c)
- [PID Tuning tab](https://github.com/betaflight/betaflight-app/blob/2026.12.2/src/components/tabs/PidTuningTab.vue), [English strings](https://github.com/betaflight/betaflight-app/blob/2026.12.2/locales/en/messages.json) and [App search plugin](https://github.com/betaflight/betaflight-app/blob/2026.12.2/scripts/vite-plugin-settings-search.mjs)

Place the corresponding firmware sources in `2026.12.2/src/main` and `4.5.5/src/main` under one parent directory. The tagged App checkout needs its Vue SFC compiler and Vite dependencies. From the Apex FPV repository root run the following, replacing the two example paths.

```sh
(cd tuning && python3 registry.py /path/to/firmware-parent)
node tuning/app-index.mjs /path/to/betaflight-app
node --test test-tuning.js
```

The short JSON files each hold 190 curated entries with a default, minimum or enum choices, maximum, source line and scope. The generator includes explicit mappings for tables, macros and array defaults. Review these mappings against the upstream tag when updating. The larger catalog stores identifier, group, raw bounds or lookup, scope, source line and condition. The search index uses the App's static extraction plugin with English labels and stripped display markup.

`profile.js` handles validation, rates, slider conversions and local storage structure. `controller.js` runs inside the physics tick. `editor.js`, `fields.js` and `help.js` present the values and dependencies. `level.js` handles the attitude aids and the low-throttle envelope. The original Apex control model remains available. See [workshop coverage](../WORKSHOP.md) for the separate INAV and Copter profiles. See the [test report](../TESTS.md) and [license notices](../public/THIRD-PARTY.txt).
