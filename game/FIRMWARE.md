# Virtual firmware settings

Open **Tune** on the menu or use the controller settings in Pause. Start a **Response test** to compare an identical stick pulse with the reference profile. The controller runs inside the simulator. There is no flight controller connection, command interpreter or flashable output.

The [coverage table](REALISM.md#controller-coverage) counts 1,301 editable entries across three versions, one derived readout and 4,815 reference entries. [Virtual systems](VIRTUAL-SYSTEMS.md) covers the additional 926 controls, dependencies and readout, including the synthetic log export.

The original 375 entries each have a positive [solver probe](docs/firmware-audit.csv). The [probe program](firmware-audit.js) compares two trajectories under identical input and uses additional preconditions for conditional features. Of these entries, 343 affected angular velocity and 32 changed an instrument or internal state without a measured change in rotation. Battery monitoring can change a warning without changing remaining physical energy. The consumption-warning checks below execute isolated upstream C routines. Full firmware execution traces remain outstanding.

## Betaflight 2026.12.2

- The virtual receiver maps normalized sticks to pulse widths. Midpoint, deadband, yaw reversal and minimum throttle change the input. Board rotation acts on the gyro and attitude estimate. Accelerometer trim affects leveling. Incorrect alignment can destabilize a simulated flight.
- Enable `dshot_bidir` to let RPM filtering, dynamic idle and the RPM limiter use virtual rotor telemetry. The default generic profile leaves it off. Pole count changes interpreted speed. `motor_kv` influences the limiter estimate while the fitted motor determines physical RPM. The drive and the speed estimator are separate.
- Calibration, divider ratio and smoothing affect the displayed voltage. Warning and critical thresholds use per-cell readings, hysteresis and timers. A fitted virtual buzzer can sound when alerts are active. The modeled cutoff latches after a critical reading and ramps down the manual throttle ceiling over ten seconds. Sag compensation uses a separately filtered voltage reading. The RPM limiter takes priority.
- Compare [settings and version tags](tuning/README.md), [voltage](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/sensors/voltage.c), [battery state](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/sensors/battery.c) and [mixer and RPM limiting](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/mixer.c).

- The flight modes are **Acro, Level, Horizon, Angle, Altitude hold** and **Position hold** for every family. See [how they differ](REAL-FLIGHT.md#firmware). Level is a game assist.

## INAV 9.0.1

- Center and end-stick response, virtual receiver smoothing, throttle midpoint, expo, idle, scaling, board alignment, Horizon behavior and direction affect the modeled control path. The auto cutoff assumes a steady 120 Hz receiver.
- Compare static, throttle-dependent and adaptive gyro filtering. The adaptive approximation uses measured motion and activity to move the cutoff inside its bounds. LULU suppresses brief extrema with a sample delay. Harmonic filters depend on interpreted rotor speeds. Inspect raw gyro and filtered response under the same disturbance.
- A configured battery capacity uses mAh or mWh. With zero capacity the model uses a per-cell voltage estimate. A capacity alarm has no effect without a configured capacity.
- See [settings](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml), [rate dynamics](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/rate_dynamics.c), [adaptive filter](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/adaptive_filter.c) and [RPM filtering](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/rpm_filter.c).

## ArduPilot Copter 4.6.3

- The simulator uses virtual RC1–4 channels for roll, pitch, throttle and yaw. Endpoints, trim where applicable, reversal and dead zones affect how much command reaches the controller.
- Acro holds the attitude the sticks asked for, using `ATC_ANG_*_P`. `ACRO_OPTIONS` can select the rate loop only. Compare Acro with Level using angle gain, target smoothing, rate and acceleration limits, yaw shaping and feedforward. Throttle midpoint, hover thrust, filtering, motor slew and yaw headroom can alter the response even with identical rate gains.
- Low and critical voltage timers and capacity thresholds feed the warning display. The monitor integrates current from the start of the virtual flight. A configured capacity that differs from the actual fitted pack can mislead the pilot. This is a simulated meter. The physical energy model still determines depletion.
- See [attitude control](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_AttitudeControl/AC_AttitudeControl.cpp), [motors](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Motors/AP_MotorsMulticopter.cpp), [battery monitor](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_BattMonitor/AP_BattMonitor_Backend.cpp) and the [parameter catalog](WORKSHOP.md#firmware-references-and-limits).

## Holds, failsafe and fences

- Radio loss runs the failsafe set in Virtual systems: drop, land or return home.
- Altitude hold, Position hold, distance and height fences, and return settings work in all three families. ArduPilot adds Loiter, Brake, Circle, Land and Flip.
- Position modes need GPS, or an optical flow sensor near the ground in daylight.
- After a Betaflight crash flip the motors stay off until you arm again, unless `crashflip_auto_rearm` is on.
- `test-modes*.js` checks that every one of these settings changes a flight.

## Remaining limits

All three families use the same 480 Hz physics model. Betaflight and INAV run their gyro filters and PID loops up to four times per physics step, about 1.9 kHz. `pid_process_denom` divides an 8 kHz clock and slows the Betaflight loop below that. Copter filters the gyro as fast and updates its rate loop once per step, close to its 400 Hz. Forces still change at 480 Hz, which limits high-frequency behavior. Motor telemetry, sampling clocks, voltage sensing, adaptive filters, controller safeguards, Level assistance and mode transitions are reduced models. Copter reference settings still produce unstable results on some virtual frames. See the [response study](RESPONSE.md) before comparing setups.

The indexed names include board-specific features, peripherals, navigation and other settings outside the manual recreational simulation. Read-only entries have no effect. No standalone firmware binaries run in this project. The UI, parameter coverage and real-time execution differ from the upstream applications. Do not transfer these settings to aircraft.

## Accelerometer and yaw-filter checks

The Physics Lab has a **Virtual accelerometer · body axes** trace. `acc_lpf_hz` (Betaflight and INAV) and `INS_ACCEL_FILTER` (Copter) change that trace without changing the applied forces. INAV's `acc_lpf_type` selects PT1 or biquad. Zero cutoff bypasses filtering. The accelerometer trace uses the simulator's reduced sensor path. Attitude estimation still uses the virtual attitude and gyro model. Copter's `ATC_RAT_YAW_FLTE` filters yaw-rate error before PID correction. A lower cutoff softens the response to a sudden error.

The per-setting CSV checks that edits reach a measurable simulation output. The directional regression tests separately check the new filtering behavior. Upstream configuration catalogs also include target-specific, peripheral and aircraft automation settings beyond the manual virtual flight model. Those remain available as reference entries.

## Betaflight version migration and added controls

Betaflight 2026.12.2 is the selectable Betaflight version. Existing 4.5.5 saves migrate compatible names through the new version’s validation. An existing 2026.12.2 profile bank takes precedence over a legacy bank.

- Betaflight `bat_capacity` changes the percentage reported by the meter. Zero uses the voltage estimate. `force_battery_cell_count` changes the meter’s cell count and per-cell warning calculations. The installed pack still determines physical voltage and energy. [Upstream battery code](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/sensors/battery.c)
- INAV’s dynamic notch enable, Q and minimum frequency affect the virtual gyro filter. The game uses modeled frame resonance as the tracked frequency. The 3D notch approximation adds an axis-specific notch using a simulated rotor speed and its own Q. It does not perform upstream spectral tracking. [INAV settings](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml)
- Copter’s roll, pitch and yaw `SMAX` settings reduce P and D gain when their combined output changes quickly. The game uses a reduced slew estimator with a 10% gain floor. Zero bypasses slew protection. [Upstream slew limiter](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/Filter/SlewLimiter.cpp)

## Betaflight consumption warnings

`use_cbat_alerts` enables capacity-based warnings when `bat_capacity` is positive. `cbat_alert_percent` sets the remaining-charge threshold. The game displays the more severe voltage or consumption state. Low-voltage throttle cutoff still depends on the voltage state.

Run `node checks/betaflight-consumption.mjs` with curl and a C compiler to compare the simulator against the tagged Betaflight C routines. The check compiles the upstream percentage and consumption-state functions with stubbed meter inputs and checks 336 combinations. This validates the consumption decision, including integer percentage thresholds. It does not execute the full firmware or validate current sensor calibration.
