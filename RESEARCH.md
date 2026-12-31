# TrueQuad FPV | Flight physics and validation

**Development source after b6a834a · Educational simulator · No aircraft connection**

Open **Physics Lab → Rotor studies** for a moving-blade experiment and a motor stand. Pick **Downwash pass · B only** to compare the same virtual quad with and without a second aircraft's wake. For a controlled comparison, choose practice models and use **Restore A** to match the two builds before running the pass. Stock versus workshop mode deliberately subjects both builds to the same conditions.

The current development snapshot passed 434 automated tests with zero skips. The web integration ran Alpine Valley, Red Canyon and Pacific Coast, all six modes, Physics Lab, damage, thermal effects, controls and haptics with simulated input and a rendering spy. The separate local update tests passed. No Android package, OTA or public release was made.

## What the seven requests still require

| Requested result | Evidence in this version | What remains open |
| --- | --- | --- |
| Full blade-resolved CFD | One moving rotor on a 3D grid in the lab. Direction and divergence checks on three grids. | Real blade sections, converged resolution of surface layers, blade loads, turbulence and interaction between all four rotors. |
| Complete fracture | Three damage zones per arm, progressive stiffness loss and energy-limited separation of assemblies. | Measured materials, ply failure, delamination, arbitrary crack paths, chassis recoil and coupled destruction. |
| Exact manufacturer electrical behavior | Documented video power anchors and a separate brushed-motor measurement table. | Per-model transient voltage, current, torque, heat, cooling and protection data across the catalog. |
| Fully measured propwash | A recorded two-vehicle crossing fit improved four held-out traces. The flight model now averages wake exposure over each receiving disc. | An aircraft flying into its own wake, including descent, wind, ground effects and recovery, needs its own measurements. |
| Exact radio and GPS | Two-ridge diffraction, rate-specific receiver sensitivities, and a shared position solver tested against 240 stationary fixes. | Moving receivers, site-specific propagation, antenna patterns, interference, device firmware and truth-referenced tracks. |
| Complete firmware equivalence | Selected input functions checked against compiled sources in 482,184 cases. | 4,815 indexed names remain reference-only. Full closed-loop scheduling, hardware services and peripheral behavior remain outside these checks. |
| Comprehensive flight validation | Eight flight traces, four historical Blackbox recordings, two GPS stations and 189 synthetic preset trials. | Independent stick-to-trajectory comparisons on matched models, hardware and environments across the fleet. |

Each result below has a specific scope. Passing a regression threshold only establishes that the tested property held for those inputs. See [the preceding study](EVIDENCE.md) for earlier battery, wake, energy and rendering evidence.

## 1. Moving blades

[The solver](rotor-flow.js) advances a dimensionless incompressible viscous flow in a closed box 3.2 rotor radii wide. Experiment B supplies blade count and pitch divided by diameter. The taper, thickness and hub are synthetic. Radius and blade tip speed set the units. The Reynolds number is fixed at 160. This is a low-speed numerical experiment.

The staggered grid uses first-order upwind advection, central diffusion, a moving solid mask, a normal-velocity penalty and a pressure projection. It allows tangential slip at the blades. A stability check rejects excessive transport per time step. The algorithm uses six times the grid width in steps per revolution. An [impeller study using volume penalization](https://doi.org/10.1088/1367-2630/16/10/103001) provides background on moving solids. TrueQuad uses a simplified treatment.

**Test.** Start in still air with three blades. Sample through a disc 0.2 radii below the rotor. Average the second half of one revolution. Positive values point down. [Nine runs](docs/rotor-grid.csv) reproduced on a second execution.

| Grid | Pitch ratio +0.8 | Flat | Pitch ratio −0.8 |
| --- | ---: | ---: | ---: |
| 24³ | 10.15% of tip speed | 0 | −10.11% |
| 36³ | 9.64% | 0 | −9.16% |
| 48³ | 9.39% | 0 | −8.80% |

For the pitched runs, pressure projection left less than 1% of the final step's initial RMS divergence. The positive result changed by about 2.6% between the last two grids. Reversed pitch shows additional asymmetry because the measurement plane stays below the rotor. One startup turn cannot establish steady state or grid convergence. The worker emits 36 snapshots and terminates on completion, cancellation or closing the dialog. It never runs in the flight loop. The [packaged worker test](checks/study-worker.mjs) checks its offline entry and transferred arrays on the host.

## 2. Damage and separation

Each [arm](fracture.js) stores root, span and motor mount condition. For an end-loaded uniform cantilever the squared bending moment is proportional to squared distance from the tip. Integrating along equal thirds gives fractions 19/27, 7/27 and 1/27. Axial work uses equal shares. The four material presets use different synthetic capacities and weakening curves. Residual compliance changes the simulated resonance. Prior saves retain their arm damage. Repairs clear the associated sections. Inspect **Worst wear · root / span / mount** in telemetry.

[Released assemblies](fragments.js) inherit translation and rotation at their mounting positions. Radial separation about their mass centroid spends up to 3% of the energy dissipated by [contact](contact.js). This percentage is a game assumption. The added velocities have zero net linear and angular impulse for the group. Tests cover all seven frames, isolated hits, repeated wear, save and reload, and repair. The remaining chassis retains an approximate inertia, and small blade particles have a separate model. These checks do not establish conservation for an arbitrary full-body fracture. [NASA progressive damage research](https://ntrs.nasa.gov/citations/19950003828) gives context for the material data a more complete model needs.

## 3. Electrical loads

The battery solver, thermal and workshop calculations use [the video input model](video-supply.js). The [TBS UNIFY PRO32 HV manual](https://www.team-blacksheep.com/media/files/tbs-unify-pro32-manual.pdf) gives 130 and 450 mA at 14.8 V and 90 and 300 mA at 22 V for its 25 mW and high-power settings. TrueQuad converts these to DC watts, interpolates between the power and voltage anchors and clamps outside that range. At 9 V this gives an estimate based on the nearest voltage anchor. The [HDZero Whoop Lite specification](https://www.hd-zero.com/fpv-hd-video-tranceiver) supplies a nominal 5 W load. Startup, low-power, thermal and out-of-range behavior use simplified assumptions. See also the [HDZero manual](https://docs.hd-zero.com/whoop-lite).

The separate motor stand displays 16 published [Bitcraze Crazyflie 2.x measurements](https://www.bitcraze.io/documentation/repository/crazyflie-firmware/master/functional-areas/pwm-to-thrust/) including the original 43.25% entry. It labels interpolation and rejects extrapolation. Leaving each interior point out individually gave [mean absolute interpolation errors](docs/motor-stand.csv) of 0.00244 N, 0.00438 V, 0.0166 A, 0.0537 W and 167 RPM. The table covers four brushed motors on one bench. Workshop brushless motors retain their own separate model.

## 4. Airflow and downwash

**During flight**, [the wake calculation](wake.js) averages each Gaussian exposure over a receiving rotor's circular area. The lookup uses normalized separation and radius squared. A direct area integral with 12,800 points per case agreed to within 0.00075 absolute at 75 test locations. The signed ring induction still uses hub sampling. Circulation, core growth, recirculation and decay retain modeled coefficients.

**During the lab pass**, a downward force at the center of gravity acts before sensor sampling and motion integration. It peaks at 1.25 s for a prescribed crossing at 0.4 m/s. The force divided by weight is 0.25175062 × exp(−(r / 0.08343707 m)²), with horizontal separation r. This empirical curve describes an overhead aircraft in a restricted dataset. It is never added to ordinary self-wake.

The [eight public Neural-Swarm recordings](https://github.com/aerorobotics/neural-swarm/tree/48b185118edde247f46ab76ee821ec23fc1b98ed/data/training/datacollection19_12_11_2019) cover four paired flights with 32 g and 67 g vehicles. Following the authors' [preprocessing and force model](https://github.com/aerorobotics/neural-swarm/tree/48b185118edde247f46ab76ee821ec23fc1b98ed/learning), the analysis uses microseconds despite the file header, aligns each trace to its start, resamples at 100 Hz and estimates thrust from duty and voltage with a discrete lag coefficient of 0.16. It removes gaps over 30 ms and the first 400 ms after a gap or startup. Only vertical separations between 0.2 and 0.7 m enter the comparison.

The downward load estimate uses projected delayed thrust minus recorded vertical specific force, normalized by weight. The fit uses 4,361 samples from small-pair random walk 04, with separate offsets for each vehicle. For comparison both observation and prediction subtract their own mean beyond 0.30 m per receiver. This measures a disturbance relative to distant flight. It depends on the authors' thrust model and sensor data.

| Held-out flight | Receiver | Samples | RMS without crossing load | RMS with crossing load |
| --- | ---: | ---: | ---: | ---: |
| Small pair swap 02 | 50 | 4,316 | 0.0562 g | 0.0372 g |
| Small pair random walk 05 | 50 | 2,770 | 0.0983 g | 0.0372 g |
| Small pair random walk 05 | 51 | 1,056 | 0.1148 g | 0.0527 g |
| Large pair swap 02 | 101 | 5,893 | 0.0793 g | 0.0471 g |

Across 14,035 held-out samples, RMS error fell from 0.08071 g to 0.04286 g, a **46.9% reduction**. The [per-trace data](docs/downwash.csv) also show a limitation. For receiver 51 on random walk 05 the near-pass contrast was 0.156 g and the model gave 0.210 g. The evaluation recordings were inspected during development. Samples are correlated and the runs share equipment. This evidence cannot establish a fleet-wide improvement of 46.9%.

## 5. Radio and satellite positioning

In **Video & radio**, change the virtual RC packet rate. The [ExpressLRS sensitivity table](https://www.expresslrs.org/info/signal-health/) supplies relative changes for selected standard LoRa modes. The simulated 2.4 GHz receiver has 50, 150 and 250 Hz options at −115, −112 and −108 dBm. The 900 MHz model has 50, 100 and 250 Hz at −120, −117 and −111 dBm. Auto uses 250 and 100 Hz respectively. A different control packet rate changes the receiver margin and cadence independently of video. The [reference distances](RF-MODEL.md) remain hypothetical.

The [terrain sampler](rf.js) now distinguishes two isolated obstructions separated by a clear valley. For two partial losses above 15 dB it applies the two-edge correction in [ITU-R P.526-15, section 4.3](https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.526-15-201910-S!!PDF-E.pdf) once per band. More complex profiles fall back to a dominant edge. Tests check reciprocity, separation and frequency dependence. Foliage, buildings, receiver fades, antenna orientation and the material constants remain approximations.

In flight, the [GPS model](navigation.js) retains satellite identity through masking and uses a position plus receiver-clock solution with synthetic range errors. Individual rays contribute different residuals according to elevation and nearby obstruction. A lost fix clears the previous solution. **Only the offline test** uses recorded satellite orbits, clocks and code measurements.

The [replay](checks/range-replay.mjs) uses two stationary GSI station files from [RTKLIB's RINEX fixtures](https://github.com/tomojitakasu/RTKLIB/tree/71db0ffa0d9735697c6adfd06fdf766d0e5ce807/test/data/rinex). Each of 120 epochs per station starts from an offset seed. Four iterations of the shared solver estimate position using GPS C1 observations. The atmospheric comparison uses the broadcast Klobuchar model and a fixed 2.4 m zenith delay with an elevation factor. The headers give **approximate station coordinates**. They are a reference with their own error.

| Station | RMS distance without atmospheric model | RMS distance with model | RMS scatter about corrected mean |
| --- | ---: | ---: | ---: |
| 0759 | 21.27 m | 2.21 m | 0.94 m |
| 3040 | 22.39 m | 2.60 m | 0.99 m |

[Position results](docs/range-replay.csv) · ESA [broadcast coordinates](https://gssc.esa.int/navipedia/index.php/GPS_and_Galileo_Satellite_Coordinates_Computation), [clocks](https://gssc.esa.int/navipedia/index.php/Clock_Modelling), [Klobuchar](https://gssc.esa.int/navipedia/index.php/Klobuchar_Ionospheric_Model) and [GNSS fundamentals](https://gssc.esa.int/navipedia/GNSS_Book/ESA_GNSS-Book_TM-23_Vol_I.pdf). The stationary results provide no accuracy guarantee for a simulated M8 or M10 moving under trees.

## 6. Firmware calculations

[Reference harnesses](checks/controls-reference.mjs) verify source digests, extract selected scalar functions and compile them with a limited test environment. They never communicate with a board. The new throttle and angular shaping comparisons add 299,001 cases to the 183,183 [stick comparisons](checks/stick-reference.mjs). All 482,184 cases fell within their respective tolerances.

| Source and change in the game | New cases | Maximum absolute error |
| --- | ---: | ---: |
| [Betaflight 2026.12.2](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c) · interpolate between 12 throttle table entries | 84,084 | 0.000000706 normalized |
| [INAV 9.0.1](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/rc_curves.c) · preserve integer lookup, minimum input and idle mapping | 189,189 | 0 PWM units |
| [Copter 4.6.3](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_AttitudeControl/AC_AttitudeControl.cpp) · limit angular input acceleration and apply the controller time step | 25,728 | 0.00000267 rad/s |

For example, at 50% input, a 50% midpoint, 35% hover and zero expo, the Betaflight lookup gives about 36.36%. The midpoint lies between knots. The INAV comparison uses a conventional 1,000–2,000 output with selected idle and minimum input settings. The Copter test isolates the angular velocity shaper. See the [summary of function errors](docs/controls-reference.csv) and [pinned files](checks/pinned.mjs).

| Firmware family | Editable | Derived | Reference only |
| --- | ---: | ---: | ---: |
| Betaflight | 361 | 0 | 576 |
| INAV | 222 | 0 | 441 |
| ArduPilot Copter | 718 | 1 | 3,798 |
| **Total** | **1,301** | **1** | **4,815** |

The [375 core](docs/firmware-audit.csv) and [927 additional](docs/virtual-systems-audit.csv) probes found an effect for every editable control and the derived readout. Some affect instruments, lights or logs. The number of scalar input cases is independent of the number of editable settings. Some indexed names represent physical peripherals, board services and other vehicles. TrueQuad remains simulation-only.

## 7. What the flight data establish

The [rotation replay](checks/flight-increments.mjs) uses recorded motion from both aircraft in all four Neural-Swarm flights. It supplies measured body rates averaged over successive timestamps to the game's quaternion integrator, with equal inertias and zero torque to isolate rotation. For longer windows it accumulates those increments without resetting to the measured attitude until the end of each window. Each horizon uses disjoint intervals in that trace. It excludes 28 gaps longer than 30 ms. The angular metric is the shortest rotation between predicted and recorded orientation.

| Interval | Comparisons | Pooled angular RMS error |
| --- | ---: | ---: |
| One sample, approximately 10 ms | 49,538 | 0.101° |
| At least 100 ms | 4,486 | 0.156° |
| At least 1 s | 476 | 0.439° |
| At least 5 s | 85 | 1.030° |

The one-step method beats a constant-orientation baseline on each [recording](docs/flight-increments.csv). Sources of disagreement include sampling, state-estimator corrections and measurement error. These results condition on the observed rates. Predicting rates from stick inputs remains a separate problem.

The [four historical Blackbox logs](RESPONSE.md) come from the same named VX3.5 craft running Betaflight 4.5.2. They supply comparison data only. Replaying the [motor study](docs/reality-check.csv) reproduced a 24.4–25.2% mean RPM shortfall at 39.58 ms for the generic Halo 3.5″. The existing optional VX3.5 fit gives 481–542 RPM RMS error on the three logs excluded from fitting, compared with 3,696–3,840 RPM for the generic setup. The [P-term replays](docs/blackbox-axes.csv) use the logged errors. Neither result validates a different build.

**Preset exceptions.** In [189 synthetic trials](docs/physics-presets.csv) across seven classes, three firmware families, three axes and three input sizes, 54 runs missed the settling criterion. This included 5 of 63 Betaflight, 24 of 63 INAV and 25 of 63 Copter trials. The test requires the measured rate to remain within 5% of the target plateau for over 50 ms by the end of a 600 ms pulse. A blank settling entry reports a miss. The older snapshot used different code. A short-window miss can mean delay, a steady tracking offset or oscillation. No correction has been imposed on the presets to hide these outcomes.

**Host timing.** For eight 480 Hz physics ticks with telemetry, logs and haptic sampling, the 95th percentile took 2.22 ms in hover, 3.25 ms in gusts and 4.20 ms in descent. Respective 99th percentiles were 6.87, 8.49 and 11.59 ms. These figures exclude rendering and radio work. The web build also warns about a 1.66 MB minified main chunk. Android hardware, sustained frame rate, memory pressure, thermal throttling and physical vibration remain untested.

## Repeat the checks

Use Node 24, npm, Python 3 with NumPy and SciPy, curl and g++. The optional offline research scripts download hash-pinned data and sources. Run them from the project directory in Bash. The app does not fetch this research material.

```bash
npm ci
npm run verify
node checks/study-worker.mjs
node checks/rotor-grid.mjs
node checks/motor-stand.mjs
node checks/controls-reference.mjs
node checks/stick-reference.mjs
node firmware-audit.js
node checks/extension-audit.mjs
node checks/stock-frames.mjs
node checks/flight-performance.mjs
samples="$(mktemp -d)"
python3 checks/downwash.py "$samples"
node checks/flight-increments.mjs "$samples"/{random_walk,swap}*csv
node checks/range-replay.mjs "$samples"
```

See [the test prerequisites](CONTRIBUTING.md) for the separate local OTA suite and [the historic replay instructions](REALISM.md) for externally decoded Blackbox files. The downloadable source contains derived results and scripts. The external research recordings remain with their publishers.
