# Virtual systems in TrueQuad FPV

Open **Tune → Virtual systems** after equipping a quad, or open its tuning editor in Pause. Select a group, change a value and save. The changes stay on this device. Simulator switches enable the virtual equipment and situations that some settings need. Switches are excluded from the firmware counts. The game has no aircraft connection, physical motor test, real firmware installation or tune export.

## What changed

| Virtual controller | Core edits | Additional edits | Derived readouts | Total editable | Reference only |
| --- | ---: | ---: | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 194 | 167 | 0 | 361 | 576 |
| INAV 9.0.1 | 91 | 131 | 0 | 222 | 441 |
| ArduPilot Copter 4.6.3 | 90 | 628 | 1 | 718 | 3,798 |
| **Total** | **375** | **926** | **1** | **1,301** | **4,815** |

The index has 6,117 names across the three pinned catalogs. It spans conditional builds, boards and vehicle features. A single aircraft will expose a different subset. The 927 additional entries include four new Betaflight receiver and display settings. The Copter manual marks [VTX_FREQ](https://ardupilot.org/copter/docs/parameters-Copter-stable-V4.6.3.html#vtx-freq-video-transmitter-frequency) read-only. Editing band or channel updates the readout. The reference index includes features outside manual recreational flight and features that still lack models.

See the [development evidence](EVIDENCE.md) for the new GPS fields, corrected input curves and comparison limits. The published Android 1.14 package predates these changes.

## Try these experiments

- In **Betaflight → GPS**, change `gps_update_rate_hz` from 10 to 1 and compare a climb with `gps_use_3d_speed` on and off. A fitted virtual receiver limits the effective rate to 5 or 10 Hz. In **OSD**, place **GPS satellites · firmware** and enable `osd_gps_sats_show_pdop` to inspect the effect of satellite geometry. A larger PDOP indicates worse geometry. It has no units.

- **Betaflight** — Turn on **Show firmware OSD**. In **OSD**, move the voltage field using X and Y and enable the visibility bit for the selected profile. Switch profiles to see it appear or disappear. Use the **Current source** switch to compare ADC, virtual and ESC readings. Meter calibration can change reported consumption while the simulated battery supplies the same energy.
- **INAV** — In Acro, compare the filtered gyro and tracking response with the Smith predictor enabled and bypassed. Keep the same input, motor model and sensor latency. A smoother gyro may come with extra delay. Set a continuous current limit before exploring burst time and recovery. A short run below the limit may show no difference.
- **Copter** — Enable **Show firmware OSD**, enable a screen and set its selector within the screen's channel range. Each screen has independent instrument switches and positions. A GPS glitch changes reported position. Inspect the replay to check whether true motion changed. To try a target or error notch, enable a filter slot and select its number with the corresponding NTF or NEF setting.
- **Video and lights** — Enable **Use virtual VTX table** to model video power draw, heat and reception. Pit mode and low-power idle are conditional. Betaflight's LED controls require lights on the virtual build and **Use firmware LED effects**. Switch between race, beacon and the game's cycling status pattern.
- **Logging** — Open **Pause → More → Live physics → Virtual instruments & logs** to view statistics and export local synthetic JSON. Select the corresponding log channels and sample rate before flying. The separate replay recorder remains available if a logging mode suppresses the instrument log.

## Model boundaries

| Area | How to interpret the result |
| --- | --- |
| Flight and receiver | Reversible thrust uses a signed force and simplified ESC endpoints in manual throttle. Motor reversal has no separate zero-crossing dynamics. Reverse wake transport is omitted. Launch, tilt checks, low-throttle behavior, hover learning, current limiting and attitude assistance use reduced game models. Invalid receiver pulses hold the last accepted input. |
| Sensors and filters | Sensor bias, drift, glitches, sample delays and rotor speed affect virtual measurements. The attitude model has a bounded correction relative to simulated truth. The filter base rate is 480 Hz. Nyquist is 240 Hz or lower with loop division. Frame resonance and rotor speed stand in for spectral tracking. The game implements a subset of upstream flags and filter modes. |
| Overlays | Coordinates, profile visibility, screen thresholds and warnings drive a mobile text overlay. Copter uses a 60 by 22 grid. The lower selector limit is inclusive and the upper limit exclusive. The last matching screen wins. Use non-overlapping ranges. No screen history, real GPS, hardware fonts or display protocol is emulated. Coordinates are local to the virtual start and gate splits are simulated. Some mask bits, formatting variants and warnings have no equivalent in the game. |
| Power and video | Meter readings and physical pack energy are separate. A meter can influence a configured limiter. The video channel table and electrical model represent a virtual link. Actual VTX tables, RF behavior, sensor calibration and thermal thresholds vary by device. |
| Logs and reports | The log stores the latest 4,096 samples. Recent flights share a session budget of 16,384 samples. Ready and INAV's optional post-flight interval sample at most 20 times per second. The post-flight trace uses a stationary copy of the power model with stopped rotors, so it cannot modify replay, wear or time in flight. It omits post-impact motion. The browser downloads JSON. On Android 1.5 with Pack 1 use **View synthetic JSON → Copy JSON**. The native file picker needs a newer APK. No firmware log format or onboard filesystem is reproduced. |

The [registry](firmware/options.json) uses game presets and bounds. A row specifies a preset and choices, a text length, or numeric limits with an optional increment. [Registry logic](firmware/registry.js) supplies layout defaults, separate simulator switches and input validation. These are educational models. Upstream defaults, ranges, dependencies, all possible settings combinations and the complete configurator interfaces have not been validated. Never transfer the results to a real quad.

## What the tests establish

1. [Core audit](docs/firmware-audit.csv) covers the original 375 settings. [Its method](REALISM.md#controller-coverage) includes a numerical threshold for rotation.
2. [Additional audit](docs/virtual-systems-audit.csv) records a pair of accepted values and which outputs changed for each edit. [The tests](checks/extension-audit.mjs) create the needed conditions, such as a visible screen, enabled filter or high-load interval. They compare sampled outputs, policy decisions, log selections, alarm states and other results. The derived frequency has a known input and expected output. Exact sample comparison found a rotation difference for 23 Betaflight, 39 INAV and 98 Copter edits. This includes small differences with no perceptible effect. The other edits affect outputs such as displayed information, sensor readings, start checks or logging. The two audits use different criteria for a change.
3. [Editor and regression tests](test-virtual-systems.js) exercise the 926 inputs in a simulated DOM and check draft serialization. They also check overlay isolation from motion, alignment, profile selection, battery separation, bounded logs and export. Integration tests save representative edits through the three editors. They use a renderer spy.
4. [Upstream checks](checks/virtual-systems-reference.mjs) verify all 927 names against the pinned references. They compile isolated upstream code with synthetic inputs and stubs. These checks cover all 65,536 Betaflight position words, 603 armed virtual-current samples, 88 Copter channel frequencies, 392 individual screen conditions and 1,024 INAV Smith and Kalman sample pairs. The maximum absolute INAV output difference was under 0.0008 in the test's numerical units at a 2 ms test interval. These results cannot establish closed-loop firmware equivalence, real flight accuracy or identical behavior on a phone.

From the repository root with dependencies installed, run the following commands. The last one requires network access, curl and a C compiler. Gameplay does not require those tools.

```sh
npm run verify
node firmware-audit.js > /tmp/apex-core.csv
diff docs/firmware-audit.csv /tmp/apex-core.csv
node checks/extension-audit.mjs --write
node checks/virtual-systems-reference.mjs
```

## Sources and credits

- Betaflight contributors — [settings](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/cli/settings.c), [position encoding](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/osd/osd.h), [current sensing](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/sensors/current.c), [profile selection](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/config/config.c) and [lighting](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/io/ledstrip.c).
- INAV contributors — [settings](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml), [power limits](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/power_limits.c), [Kalman filter](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/kalman.c) and [Smith predictor](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/smith_predictor.c). The JavaScript filter adaptations use the upstream GPL v3 or later terms. The predictor credits EmuFlight.
- ArduPilot contributors — [Copter parameters](https://ardupilot.org/copter/docs/parameters-Copter-stable-V4.6.3.html), [screen selection](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_OSD/AP_OSD.cpp) and [video channel table](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_VideoTX/AP_VideoTX.cpp). The table is adapted in [bands.json](firmware/bands.json). See the [distribution credits](public/THIRD-PARTY.txt).
