# TrueQuad FPV · realism audit

**New in 1.19** · [Closer to real flight](REAL-FLIGHT.md) lists the changes to power, air, crashes, firmware and the camera, with sources.

**The strongest agreement is with basic mechanics. The largest measured discrepancy here is rotor speed.** Use the simulator for comparing virtual builds, practicing stick movements and learning cause and effect. The available data cannot support a percentage score for overall realism or predictions for a particular aircraft.

## Motor response against flight logs

I drove the simulator's [motor and ESC model](systems.js) with logged voltage and motor commands from four public Betaflight 4.5.2 Blackbox recordings. All identify the craft as VX3.5. The comparison uses the stock Halo 3.5″ loaner. Similar propeller diameter alone does not establish a match in motor, battery, prop, ducts or ESC configuration.

The table shows the point 19 physics ticks (39.58 ms) after initializing each motor to its observed speed. Each row pools four motors over the indicated non-overlapping windows. RMSE is the root mean square prediction error. The hold baseline simply predicts that each rotor stays at its starting speed.

| Log in [fixture order](RESPONSE.md) | Windows | Observed mean RPM | Halo mean RPM | Mean shortfall | Hold RMSE (RPM) | Halo RMSE (RPM) | Halo at 120% virtual KV RMSE (RPM) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2,655 | 14,794 | 11,113 | 24.9% | 1,483 | 3,752 | 2,118 |
| 2 | 1,728 | 14,395 | 10,767 | 25.2% | 1,839 | 3,712 | 2,115 |
| 3 | 3,757 | 15,538 | 11,750 | 24.4% | 1,332 | 3,840 | 2,123 |
| 4 | 2,698 | 14,304 | 10,722 | 25.0% | 1,625 | 3,696 | 2,094 |

In all four logs, holding the initial speed beat both simulated configurations at both measured times. Raising only the simulated KV by 20% narrowed the mean shortfall to 13.3–14.3% at 39.58 ms. This indicates sensitivity to the drive scale. KV, command mapping, motor loading and transient response remain confounded. **The experiment leaves the game defaults unchanged.** A better benchmark would pair synchronized command, voltage, RPM and thrust measurements with the exact hardware and a separate validation flight.

[Raw results at 20.83 and 39.58 ms](docs/reality-check.csv) · [Comparison script](reality-check.js) · [Original recordings and decoder instructions](RESPONSE.md)

- Use the four decoded CSVs in the same order as the table in RESPONSE.md. Run `node reality-check.js first.csv second.csv third.csv fourth.csv > docs/reality-check.csv`.
- Convert logged eRPM in hundreds to shaft RPM with seven pole pairs. Scale DShot commands over 48–2047, including the idle offset. Skip missing or nonpositive RPM, voltages outside 10–18 V, idle or clipped outputs, and break windows at sample gaps outside 0.9–1.1 ms. The last log uses 48 for idle, the others 158. This selection excludes several hard cases including motor stops.
- Initialize the ESC lag state and shaft speed from the first observation. Sample-and-hold commands and voltage at 480 Hz for each 40 ms window. Compare against the nearest logged timestamps. This isolates the drive response from closed-loop pilot, tune, heat and battery behavior. The prior local regression in RESPONSE.md fits a different model at 1 ms. It cannot validate the game's motor predictor.

### Optional calibrated drive

See the [learned lag comparison](AI.md#learned-lag-experiment) for a further optional change to the time constant.

In **Physics Lab**, select the Halo 3.5″, reset Motor lag to 100% for both runs, enable **VX3.5 motor response** on B and compare RPM traces. The new option is restricted to the loaner Halo. Workshop builds retain their own specifications.

| Log | Use | Stock RMSE at 39.58 ms, RPM | VX3.5 RMSE at 39.58 ms, RPM |
| --- | --- | ---: | ---: |
| 1 | Fit | 3,752 | 503 |
| 2 | Held out | 3,712 | 542 |
| 3 | Held out | 3,840 | 481 |
| 4 | Held out | 3,696 | 510 |

Run `python3 fit-drive.py first.csv` with NumPy and SciPy. The script uses only the first recording, minimizing squared errors at 10 and 19 simulation ticks across 2,655 windows. The empirical steady speed in RPM is `2598.61 × V × u × (1 + b) / (1 + b × u)`, with measured volts V, normalized drive u and fitted b = 0.42233. A first-order response has a fitted 38.04 ms time constant. The loaded speed scale is an empirical coefficient. It does not measure unloaded motor KV. The inverse curve preserves initial hover trim. The comparison uses the actual simulation motor function and default virtual controls.

Three other logs from the same named craft beat the hold baseline at both horizons with this option. Similar hardware, shared recording conditions and excluded idle and clipping intervals limit generalization. This only tests short-horizon speed prediction. Thrust, battery drain, crashes, controller equivalence and pilot feel require separate measurements.

## Controller coverage

| Virtual profile | Indexed names | Editable approximations | Derived | Reference only |
| --- | ---: | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 937 | 361 | 0 | 576 |
| INAV 9.0.1 | 663 | 222 | 0 | 441 |
| ArduPilot Copter 4.6.3 | 4,517 | 718 | 1 | 3,798 |
| **Total** | **6,117** | **1,301** | **1** | **4,815** |

See [Virtual systems](VIRTUAL-SYSTEMS.md) for dependencies, examples and the [927 additional results](docs/virtual-systems-audit.csv). Copter derives `VTX_FREQ` from band and channel.

[Betaflight definitions and sources](tuning/README.md) · [INAV and Copter sources](WORKSHOP.md) · [Core controller results](docs/firmware-audit.csv) · [Probe code](firmware-audit.js)

These counts cover deduplicated identifiers across the pinned source tables or parameter documentation. Actual availability depends on build options, board and vehicle. Betaflight CLI commands and App search labels are counted separately. The INAV index includes four names beginning with `3d_`. Rows from different versions can describe the same feature. **Whole-profile firmware equivalence remains unverified.** Read-only entries provide lookup only.

For the original 375 settings, 178 Betaflight, 82 INAV and 83 Copter controls changed rotation in the core audit. The additional audit uses a different test for a change. It compares output samples directly, including instrument and display changes. Its rotation counts are reported separately.

Run `node firmware-audit.js > docs/firmware-audit.csv` for the core audit. Each pair uses 180 fixed ticks of identical input, extended to 720 ticks for battery and adaptive filter trials. Change one setting through the simulator's profile logic, including dependent recalculations, and record the peak motor command and angular velocity differences. A change above 0.0000001 rad/s on any axis counts for rotation. The other 32 entries affect simulated instruments or a filter state. Instrument and filter differences use the maximum absolute change among displayed volts, remaining fraction, warning flags, cutoff fraction adaptive cutoff in Hz and filtered accelerometer readings. The mixed-unit column is only an activity check. See [model dependencies](FIRMWARE.md). Standard probes include relevant preconditions such as enabling recovery before testing its thresholds. Conditional probes enable additional dependencies. The impact case injects an angular disturbance. Each setting needs only one positive case. These checks establish activity in the solver. They cannot establish accurate magnitude, direction, behavior across all modes, UI parity or matching flight firmware.

## What a pilot can expect

| Scenario | Evidence and limits |
| --- | --- |
| Gravity and mass | With motors stopped and air resistance disabled, all seven frames fall 4.903325 m from rest in one second. The [flight study](VALIDATION.md) compares drag, extra mass, throttle and banked flight. The assisted hover starts at a calculated equilibrium. |
| Wind, propwash and damage | Wind affects air-relative velocity. Wake history, guard protection, contact impulses and damaged prop response are reduced models. The [coverage matrix](COVERAGE.md) describes the approximations. Published [propeller sweeps](FLIGHT-STUDY.md) constrain isolated axial behavior. No measured ducted-wake or branch-strike validation is available. |
| Tree contact | A tapered solid trunk uses rigid contact. A porous crown slows the quad. The first qualifying brush wears one spinning prop on the contact side. At 5 m/s, half crown density and half maximum rotor speed, a fresh exposed prop loses 1.4% of remaining effectiveness, or 0.28% behind an intact enabled guard. A pass is capped at 4% before guard protection. Overlapping crowns count as one pass until 0.12 s clear. Impact damage can be disabled. A direct, fast trunk hit can still break parts. The percentages are game choices. |
| Battery, heat and video | Energy use, sag, idle heating and cooling respond to load and airflow. Above 68°C the synthetic VTX progressively limits output, down to a 42% scale. Distance, terrain obstruction and wear also affect the FPV signal. Analog interference and digital blocks illustrate degradation. No measured vendor-specific thermal limits, codec, multipath or RF testing. |
| Frame pacing and input | Physics runs at 480 Hz. Tests compare identical ticks under different render schedules. Lower resolution and turning off reflections reduce GPU work. Blur is a screen-space filter driven by angular velocity and speed near terrain. Desktop Chromium and simulated gamepad checks leave Android frame times, Bluetooth delay and physical vibration strength unverified. |

Use `npm run verify` for unit, web build and integration checks. The tests include actual generated Alpine Valley foliage, thermal signal loss and cooling, wear persistence and shop repair. For a manual check, fly slowly along the edge of a pine crown, inspect the prop wear message, then open repairs after flight. Repeat with a guarded build at the same speed. A solid trunk impact is a different experiment.

## In-game realism checks

In the Physics Lab, select the Halo 3.5″ loaner and choose **Try VX3.5 log-fit motor response**. Use **Climb and settle** and the rotor-speed graph to compare the fit with your baseline. The existing fit covers motor response only. Matched recordings of thrust, yaw stops and descent recovery are still needed to validate those behaviors.

Enable the frame counter and move a controller stick. **Poll to render** reports elapsed time from input polling through Three.js render submission for the most recent rendered frame. To measure total latency on Android, film the stick and screen together at a known high frame rate. Repeat at both refresh-rate settings and count frames from visible stick motion to the first visible screen response. Record the phone, controller and WebView version with the results.

Digital link recovery and blackout thresholds are illustrative. The Physics Lab offers deterministic leaf brush, dense branch brush and gravel landing comparisons. Gravel varies surface friction. The branch exercise uses the existing canopy contact model.
