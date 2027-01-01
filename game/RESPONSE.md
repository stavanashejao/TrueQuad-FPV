# Flight response experiments

Open **Pause → More → Response test** or **Hangar → Practice & tests → Response test** with a workshop controller. Choose roll, pitch or yaw and a stick pulse. A uses the reference defaults for the selected firmware. B uses your saved tune. Watch the paired replay, then compare setpoint, gyro, control terms and motor clipping at the same time. The game runs a separate experiment and leaves the paused flight in place. An identical A and B is a useful control.

The comparison uses the same parts, wear, simulation options and input sequence in still air. It starts each virtual quad in Acro at 120 m above the floor. It does not replay the local weather, velocity or exact crash trajectory of the current flight. For an environmental comparison use the Physics Lab with the TrueQuad teaching controller.

## From stick input to rotation

The physics integrator runs at 480 Hz. Forces are in newtons, distances in meters, inertia in kg m², time in seconds and internal angular rates in rad/s. Controller models have their own input curves and units. The mixer computes a bounded command for each motor. The motor, prop, battery and rigid body determine the resulting motion. A clipped command can affect integration on the next control update. No display frame supplies a gain or a torque.

| Virtual controller | How the signal changes | Upstream references |
| --- | --- | --- |
| Betaflight 2026.12.2 | Rate error in °/s, scaled P and I, measurement derivative, D Max, throttle-dependent gains, I-term relaxation, setpoint feedforward, gyro and D filters. Convert the sum to a fraction of the motor command range. Quad X mixing adjusts collective and limits span before idle and thrust shaping. | [Current PID](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/pid.c), [initialization](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/pid_init.c), [RC](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c), [mixer](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/mixer.c), [legacy flight code](https://github.com/betaflight/betaflight/tree/4.5.5/src/main/flight) |
| INAV 9.0.1 | Input acceleration limits, throttle attenuation, P/31, I/4, D/1905 and control derivative/7270 in the degree-rate loop. CD follows target change. D boost and integrator constraints respond to motion and output limits. The sum is divided by 1,000 for mixing. | [PID](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/pid.c), [constants](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/pid.h), [mixer](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/mixer.c) |
| ArduPilot Copter 4.6.3 | Targets in rad/s, separate target, error and derivative filters, P+D limit, feedforward and integrator cap. Quad X factors act in normalized thrust with yaw headroom. An inverse quadratic maps thrust to drive between spin endpoints. | [Rate controller](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_PID/AC_PID.cpp), [matrix](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Motors/AP_MotorsMatrix.cpp), [thrust curve](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Motors/AP_Motors_Thrust_Linearization.cpp) |

See [controller](tuning/controller.js), [alternative controllers](garage/firmware.js), [mixing](tuning/mixer.js), [physics](physics.js) and [aerodynamics](FLIGHT-STUDY.md). Control terms in firmware replays use percent of normalized axis command before motor allocation. Motor percentages are separate. The TrueQuad teaching loop is independent.

The virtual implementation reduces the filter bank, receiver timing, dynamic noise tracking, I-term protection, saturation logic, attitude and altitude assistance. The 240 Hz physics Nyquist limit falls further with PID decimation. Do not use this model to predict high-frequency stability, actual electrical loading or the behavior of any specific real build. It does not run a firmware binary.

## Assisted turns

In Level and Horizon, Soft and Balanced ease fast yaw requests toward 150°/s and 220°/s respectively. The lower half of each range stays linear after the stick curve. Direct and Acro keep the full requested yaw rate. The virtual Betaflight angle assist projects heading changes onto the body axes using the current bank and pitch.

In Level, the Betaflight and INAV mixers reserve room for pitch and roll and compensate for the additional mean squared drive from opposing motor changes. This approximates steady thrust. Propeller inertia, battery sag and unequal loading can still change altitude. When enabled, anti-windup prevents the controller from accumulating more yaw error in the limited direction.

Run `node --test test-yaw.js` for attitude, mixer and flight checks. In the Balanced Level turn test the simulated Halo 3.5″ reached 34° peak tilt in either direction, down from 114° with the previous controls. This comparison uses a full yaw command for two seconds, starting half a second into a forward pitch input. These are game assists and simulator measurements.

## Repeatable step study

Run `node response-study.js > response.csv` after installing the project dependencies. [Recorded CSV](docs/response-study.csv) includes 252 simulations of 2.5 s each across seven fresh starter kits, four controller configurations, three axes and 15%, 48% and 75% stick. The command runs from 0.2 to 0.8 s. Stick percentage is held equal across profiles. Centered throttle uses the [receiver input for hover](FLIGHT-LOADING.md#releasing-the-throttle). Each rate curve can produce a different target.

[Telemetry](telemetry.js) measures 10–90% rise, peak gyro overshoot above the mean target over the final 50 ms of the pulse and settling within ±5% of that target for the remainder of the pulse with over 50 ms left. Settling starts at the first target sample above 1%. Blank cells mean the criterion was not met in the window. RMS tracking error and the fraction of clipped samples cover the entire trial. Residual is RMS true angular rate in the last 400 ms.

### Halo 3.5″ at 48% roll

| Virtual profile | Target °/s | Rise ms | Overshoot | Settling ms | RMS error °/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 171.84 | 18.75 | 22.50% | 114.58 | 18.06 |
| INAV | 44.00 | 18.75 | 58.26% | 172.92 | 6.20 |
| Copter reference | 132.43 | 85.42 | 16.13% |  | 13.16 |
| Copter game preset | 130.79 | 70.83 | 23.76% | 375.00 | 15.13 |

Copter targets include the attitude correction of its Acro mode. In this trial only the game preset settles during the pulse, with a faster rise and more overshoot. New Copter setups use simulated roll and pitch P of 0.055 and D of 0.0008 because the reference gains produced large oscillations on compact game frames. The reference defaults and saved profiles remain available. These are test inputs for the game only.

| Profile | No settling result out of 63 | Largest residual °/s |
| --- | ---: | ---: |
| Betaflight 2026.12.2 | 0 | 0.66 |
| INAV | 22 | 46.45 |
| Copter reference | 47 | 146.53 |
| Copter game preset | 18 | 50.70 |

The largest INAV and Copter game residuals come from the TrueQuad 5″, whose stronger motors need the fitted preset.

Some cases have little residual after release but miss the tight settling criterion during the pulse. The Quill 3″ with Copter reference gains still rotates at 88.73°/s RMS at the end of the 15% roll trial. That instability is a concern even at low input. All 252 comparisons maintain ground clearance. Separate [impact and tuning experiments](VALIDATION.md) test contact damage and the effect of changing individual settings. Treat these as limitations of this plant, sample rate and controller combination. The data cannot establish what a real aircraft would do.

### Profiles installed by Restore tune

The [additional 189 trials](docs/restored-frames.csv) use the per-build settings returned by `restoreTune` for each stock frame. Run `node checks/stock-frames.mjs` to repeat them. At 15% roll the Quill receives the same stick command with all three Copter profiles. The generic reference, generic starter and per-frame preset have residuals of 88.73, 0.12 and 0.25°/s respectively. The generic starter settles in 275 ms, the per-frame preset in 364.58 ms, and the generic reference misses the settling criterion. Different metrics can favor different profiles.

## Independent log checks

Four public Betaflight 4.5.2 [test fixtures](https://github.com/eddycek/fpvpidlab/tree/76354a022b331a9b466727f9a67ba369a12067ac/test-fixtures/bbl) provide a limited check of the roll P calculation, motor split and response timescale. Only aggregates are included here. To reproduce, decode the following files in order with [blackbox_decode](https://github.com/betaflight/blackbox-tools/tree/113c9c91af89ee801345af5a2828280b81bd123d) and run `python3 blackbox_check.py first.csv second.csv third.csv fourth.csv` with NumPy installed, substituting the four decoded CSV filenames.

| Fixture on 2026-03-29 | Samples | Mean absolute P error in logged units | Mean absolute motor split error in percentage points | Fitted time constant ms | Hold / first fit RMSE in rpm |
| --- | ---: | ---: | ---: | ---: | ---: |
| 11-09-44-682Z | 158,200 | 0.9854 | 0.0422 | 26.80 | 260.3 / 252.4 |
| 16-17-37-126Z | 109,814 | 1.0706 | 0.0427 | 27.87 | 261.0 / 251.5 |
| 18-00-16-246Z | 195,144 | 0.9306 | 0.0431 | 27.84 | 273.4 / 265.7 |
| 18-23-46-100Z | 128,274 | 1.2470 | 0.0425 | 30.62 | 264.2 / 263.3 |

[Analysis script](blackbox_check.py) restricts normalized motors to 1–99% and P to absolute tracking error of at least 5°/s. It uses roll P gains 45, 45, 45 and 59, accounts for the idle range and inverts the logged thrust shaping before comparing roll splits. It omits dynamic P modifiers and logging quantization. A local linear regression predicts next rotor speed from speed and voltage times command for consecutive 1 ms samples, assuming seven pole pairs. Each fitted pole gives a descriptive time constant. The first log's coefficients only slightly improve one-step prediction over holding speed on subsequent logs. This is a consistency check of selected equations using logged inputs. It does not validate the entire simulation, identify the airframes or establish equivalence with any firmware version.
