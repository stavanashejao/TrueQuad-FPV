# TrueQuad FPV | Simulation update and evidence

This report records an intermediate development pass included in TrueQuad FPV 1.14. See [release checks](TESTS.md) for the packaged version.

## What to try

* Open Hangar → Battery bench with a custom build. Compare storage and full charge, then inspect the cells under load in Pause → More → Live physics. Throughput follows the pack ID across saved sessions. The bench compresses time. Voltage imbalance, internal resistance growth, cold capacity, swelling indication and LiPo aging remain illustrative. The model does not identify two physically different packs of the same catalog ID.
* In Free Flight use Pause → Quad & air → Damage & repairs. Try a bent shaft, trapped grass, loose controller, missed controller updates, stick drift or a brief ESC desynchronization. Repeat with the fault removed. Injected wear alone should not compound into saved mechanical damage. A real in-game impact during the exercise can still cost parts. Persistent chips, bearing wear, heat and moisture now interact. Contact response varies with surface and wetness. Fault sound and vibration respond to rotation.
* Compare a sheltered pass near a moving vehicle with still air. Local flow updates at 30 Hz and feeds the fixed 480 Hz simulation. The park model adds a decaying vehicle wake, moving gusts, wall acceleration and a coastal breeze approximation. Blade flexibility under crossflow and unequal loading from frame damage modify forces. Existing wake, rotor interaction and surface models are still reduced approximations.
* Compare pressure altitude with simulated height in fast flight. Temperature biases inertial readings, current affects heading and nearby surfaces can perturb GPS. These disturbances alter estimates independently of the true pose.
* Open Video & radio. Compare control reception with video under interference. Antenna orientation, diversity, radio packet timing, telemetry margin, video power reduction and automatic latency are modeled separately. See RF-MODEL.md for assumed ranges. Compare analog ghosting with digital frame holds and local breakup. Camera effects include exposure response, low-light noise, moisture, damage and a vibration distortion in the higher quality post-process. A mismatched camera displays NO SIGNAL. Chase view bypasses the simulated camera.
* Frame pacing now responds earlier to sustained slow frames. The frame vibration loop reuses harmonic storage. Lens effects use a reduced-rate overlay. Automatic resolution changes can reduce sharpness under load.

## Measurements

### Propellers

[UIUC Propeller Database](https://m-selig.ae.illinois.edu/props/propDB.html). Above advance ratio J = 0.45 the old fit stopped changing. The extension fits a second quadratic constrained to meet the first at that boundary. It stops at the last positive-thrust training point. The joining value is continuous, the derivative need not be. Only positive thrust points above the join from separate RPM runs are compared. Errors are dimensionless root mean square errors.

| Prop | Points | Thrust coefficient before → after | Power coefficient before → after |
|---|---:|---:|---:|
| MIT 5×4 | 6 | .054959 → .003232 | .024556 → .002309 |
| MI 3.2×2.2 | 4 | .011719 → .010118 | .002465 → .002465 |
| MagF 7×4 | 5 | .020154 → .003867 | .008794 → .001361 |

The small prop power candidate increased error to .003295 and was discarded. This comparison influenced model selection. A fresh dataset is needed for an independent assessment. These are isolated rotors, with no evidence here for arbitrary prop shapes, windmilling, installed ducts or turbulent descents.

Run `python3 prop_fit.py /path/to/data` with NumPy, then `node checks/advance.mjs /path/to/data`.

### Capacity

[NASA Li-ion aging dataset](https://data.nasa.gov/dataset/li-ion-battery-aging-datasets) and [B0005 file mirror](https://raw.githubusercontent.com/natskiu/Nasa-Battery/563f8eecffb04a94b0c84e29f0159983c482d129/Data/B0005.mat). Run `python3 checks/aging.py B0005.mat` with NumPy and SciPy. The script checks the file hash and exercises the JavaScript retention function. A straight line through zero loss fitted on the first 80 discharges gives a fractional loss of 0.001709 per equivalent 2 Ah cycle. On the following 88 discharges RMS error fell from 20.85 percentage points for a synthetic comparison curve to 6.86. At 131.43 equivalent cycles measured retention was 71.38% versus 77.54% predicted. The game caps loss at 30%. One laboratory cell cannot validate other chemistries, discharge rates or temperature histories.

### Flight logs

See RESPONSE.md for [four public historical Betaflight logs](https://github.com/eddycek/fpvpidlab/tree/76354a022b331a9b466727f9a67ba369a12067ac/test-fixtures/bbl) and decoding instructions. Run `python3 blackbox_check.py` and `node reality-check.js` each followed by the four decoded CSV paths. The logs contain 591,432 rows with 10,838 accepted motor windows. On recordings 2–4 at 39.6 ms the generic model underpredicted RPM by roughly a quarter. RMS errors were 3,696–3,840 RPM for the generic model, 1,332–1,839 for holding initial RPM, 481–542 for the existing matched VX profile and 388–394 for its optional learned response. The first recording was used for training. This does not establish transfer to another quad. These 4.5.2 logs cannot establish current Betaflight, INAV or ArduPilot equivalence.

## Regression and performance

The evidence bundle contains web verification, 413 flight, 378 thermal, 56 tuning and 252 response cases. The 375 firmware and 923 extension probes check whether outputs change. Correct real firmware semantics need independent reference traces. Synthetic sweeps and graphics samples were collected during development before the final practice-wear safeguard. Use verify.log for the final regression suite.

Run `node checks/flight-performance.mjs` for eight physics ticks with logging and feedback calculations. See physics-performance.log for percentiles in milliseconds. This excludes graphics, physical input latency and radio. Frame budgets are 16.67 ms at 60 Hz and 8.33 ms at 120 Hz.

| Chromium software rendering, 736×390 | FPS before → after | p95 frame time in ms before → after |
|---|---:|---:|
| Alpine Valley Ultra | 0.50 → 1.03 | 5883 → 2350 |
| Red Canyon Medium | 2.67 → 2.90 | 817 → 833 |
| Pacific Coast High | 1.94 → 1.90 | 1000 → 1217 |

These short 23–25 draw samples show serious stalls. They include startup and varying host load. They cannot isolate causation or predict Android GPU speed. Pacific Coast regressed in this sample. Reproduce with `CHROMIUM=/usr/bin/chromium SAMPLES=5 python3 checks/graphics-run.py /tmp/views 0:3 1:1 2:2` after web verification. Long sustained device tests at both refresh rates, heat soak, memory pressure, gamepad and haptic measurements remain open.

## Evidence boundaries

Mechanism references include [PX4 pressure errors](https://docs.px4.io/main/en/advanced_config/static_pressure_buildup), [thermal calibration](https://docs.px4.io/v1.16/en/advanced_config/sensor_thermal_calibration), [ArduPilot compass interference](https://ardupilot.org/copter/docs/common-compass-setup-advanced.html), [Basler shutter timing](https://docs.baslerweb.com/electronic-shutter-types), [NOAA sea breeze](https://marine.weather.gov/glossary.php?word=Sea+breeze) and [ExpressLRS dynamic power](https://www.expresslrs.org/software/dynamic-transmit-power/). They motivate mechanisms. Game coefficients for those effects have no matched measurement campaign.

Still approximate or unverified are directional drag, terminal speed, angular damping, energy loss, induced flow, downwash, upwash, wake transport and recirculation, tip vortices, vortex ring state, translational lift, ground, wall and ceiling forces, frame and rotor interference, overlap, flapping, flexibility, asymmetric loading, ducts and guards. High-fidelity wake measurements, structural failure and separated parts, motor magnetic and thermal characterization, actual radio packet captures, codec behavior, local weather measurements, synchronized camera and sensor logs and pilot trials remain outstanding. No virtual result should guide a physical aircraft configuration.
