# TrueQuad FPV • Development validation after 1.14

See the [next development study](RESEARCH.md) for newer results on rotor flow, collisions, electrical loads, radio, GPS, firmware and recorded flights. The results below describe the earlier snapshot.

Based on source revision `12db3e7`. This development snapshot changes the simulator only. The Android 1.14 download and public OTA have not changed.

**423 automated tests passed with zero skips.** The production web build and integration passed, including all three parks, six flight modes, thermal interference, branch contact, haptic sequence, controls, replay, quizzes and saved settings. The separate local OTA suite passed reconstruction, compatibility, integrity, resume and rollback checks. It used temporary test data. These results concern the game. They cannot establish real flight safety.

## What the colors mean

Green applies to a named, reproducible check. Yellow describes a working model with a known approximation or a gap in measurements. Red means a requested capability or acceptance test remains unmet. A model can pass an equation test and still lack field validation.

| System | Green evidence | Remaining scope |
| --- | --- | --- |
| Gravity, momentum, drag, damping, terminal speed | Energy checks on seven frame classes, 1,792 velocity and attitude samples, seven vertical drops | **Yellow**. Directional areas, drag coefficients and angular damping need measured data for each build. |
| Rotor forces | Per-hub transient inflow, flux balance and 37,088 vortex component comparisons | **Yellow**. Empirical lift relief, airframe blockage, blade loading, stall, flexibility, overlap and duct losses. **Red** for full blade-resolved 3D CFD. |
| Wake, downwash and surface proximity | Signed induction, wake history, oblique wind, vertical descent, wall and surface regression tests | **Yellow**. Upwash, recirculation, ground and ceiling effects, vortex ring state, turbulent mixing and tip vortices use finite histories or proxies. |
| Environment and water | 35 class/height scenarios, 4,524 inventory checks, 462 wind rows and fixed-view comparisons | **Yellow**. Local flow, shear, weather, spray, wave breaking, shallow water and reflection models need field comparisons. |
| Collisions, components and repairs | Directional arm loading, cumulative failure below the main crash threshold, swept debris, momentum and energy checks | **Yellow**. Contact radii and failure thresholds are synthetic. **Red** for arbitrary crack propagation, material delamination and fully independent destruction. |
| Cells, motors, ESC and VTX | Reference-load voltage errors improved for four Li-ion cells, RC heat balance, overload, thermal and sag tests | **Yellow**. FPV burst currents, chemistry, cooling and efficiency require instrumented hardware tests. Exact manufacturer behavior remains unverified. |
| Radio, video and GNSS | Knife-edge diffraction, separate wavelengths, geometry dilution, receiver cadence and loss of fix | **Yellow**. Simulated link margins, vegetation, multipath, receiver errors, packet and codec behavior need site and device measurements. |
| Firmware | 1,301 editable controls with a measured effect, one derived display and selected compiled reference comparisons | **Red** for complete equivalence. 4,815 names remain reference-only. Some require specific peripherals, unrelated vehicles or physical firmware services. |
| Flight records and coaching | Three-axis P-term comparisons, four old flight records and repeatable synthetic coaching tests | **Yellow**. Limited historical data, no comprehensive modern validation. Diagnostics remain advisory. |
| Haptics and audio | Short gust, rotor vibration, wash, crash precedence, input and audio regression tests | **Yellow**. Physical output strength, sound and latency depend on the controller, phone, speakers and runtime. |
| Rendering and frame pacing | Seven unchanged Ultra images, fewer draws and triangles, deterministic simulation on multiple draw schedules | **Red** for sustained Android 60/120 FPS. The software renderer stalled. No Android GPU, physical display or paired controller was available. |

## What changed in flight

### Air and rotor response

Each hub now computes an edgewise inflow ratio using its own thrust proxy and crossflow. With hover induced speed vₕ, horizontal speed V and r = vᵢ/vₕ, the steady solution satisfies r²(r² + (V/vₕ)²) = 1. The solver uses a numerically stable form of [Zeng, Xu and Zhang, equation 65](https://arxiv.org/pdf/1804.02238). A first-order relaxation represents convection across the rotor radius. The existing UIUC axial curves still supply baseline thrust. The 4% transverse correction limit and transient time scale are modeling choices. They have no claim to measured accuracy for a particular propeller. Open **Physics Lab → Induced speed / hover** to inspect the four ratios. The ratio returns to one when translation is disabled.

The regularized circular wake integral uses 12 Gauss–Legendre nodes on the half-circle. Symmetry removes repeated cosine evaluations. Against 2,048 full-circle midpoint samples per point, maximum absolute error dropped from **0.0610033 to 0.00008128 m/s** over 37,088 axial and radial comparisons at unit diameter and circulation. This tests the integration of a model ring. Its prescribed circulation, spreading and lifetime still need experimental validation. See the [kernel](wake.js) and [independent quadrature check](checks/wake-reference.mjs).

In [energy trials](docs/energy-balance.csv), body drag always removed energy in still air. The isolated damping step matched discrete rotational energy loss within 4.7 × 10⁻¹⁴ J. After 11 seconds of unpowered descent, speed differed by at most 0.111% from local quadratic-drag terminal speed computed with the same coefficients. The model predicts 9.70 m/s for the Midge and 22.53 m/s for the Atlas in that experiment. Actual falling speeds are unknown. This test isolates a level vehicle with stopped motors.

### Battery and heat

The [NASA Li-ion aging data](https://data.nasa.gov/dataset/li-ion-battery-aging-datasets) supply the reference-load fit. The first 20 B0005 discharge records determine interior voltage knots. Records 21–80 determine the resistance drift slope. The remaining 88 B0005 records and all records for three other cells were excluded from fitting. The comparison cells informed model review during development, so this is not a blind evaluation.

| Cell | Comparison discharges | Old RMSE, mV | New RMSE, mV |
| --- | ---: | ---: | ---: |
| B0005 | 88 | 135.885 | 57.182 |
| B0006 | 168 | 127.123 | 113.687 |
| B0007 | 168 | 178.773 | 68.443 |
| B0018 | 132 | 159.372 | 57.496 |

The [556 discharge comparisons](docs/li-ion-errors.csv) include 148,365 loaded samples. The analysis normalizes elapsed time using the observed discharge endpoint and assumes a 100 mΩ reference load resistance per cell. It measures curve agreement near 2 A. It does not predict endurance or validate high-current packs. The game uses pack-specific resistance. LiPo has a separate voltage curve. The thermal solver now integrates polarization resistance heating, including heat released during recovery. Inspect **Pack heat · series / polarization** in the lab.

### Crashes, signals and haptics

Axial and transverse arm loads now have different effects. A failed corner can shed its arm and motor during repeated impacts below the general breakup threshold. The single-impact model still uses effective mass, lever and restitution. Detached assemblies can strike one another between physics ticks, wake resting parts and lose kinetic energy. The central impulse uses synthetic masses, sphere proxies and 0.24 restitution. Blade particles are cosmetic. Release impulses do not enforce conservation over the entire fractured airframe. No structural safety limits follow from this model.

The radio sampler finds the strongest normalized terrain obstruction, including a near miss below the line of sight. The two links apply their own wavelength using [ITU-R P.526-15, equations 26 and 31](https://www.itu.int/dms_pubrec/itu-r/rec/p/R-REC-P.526-15-201910-S!!PDF-E.pdf). One dominant knife edge cannot reproduce multiple ridges, wide obstacles or all reflected paths. Crown, wall and receiver losses remain game estimates.

A short gust that starts and ends inside a 50 ms haptic window now contributes its peak change. Calm wind, disabled wind and power loss have regression checks. Physical vibration is unmeasured.

### GPS and the firmware screens

In **Tune → GPS**, set `gps_update_rate_hz` (1–20, default 10) or `gps_use_3d_speed` (default off). The synthetic M8/M10 profiles cap effective updates at 5 or 10 Hz. In **Tune → OSD**, `osd_gps_sats_pos` controls placement and `osd_gps_sats_show_pdop` adds position dilution. VDOP and PDOP are also available as independent indicators. A poor geometric arrangement increases uncertainty. Singular geometry cannot supply a fix. When the live simulated receiver loses lock, logs now show missing coordinates and speed.

The calculation uses the inverse normal matrix for equal pseudorange error, following [ESA Navipedia](https://gssc.esa.int/navipedia/index.php/Positioning_Error). Satellite directions, acquisition, obstruction and correlated height errors are synthetic. Compare the tagged Betaflight [defaults](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/pg/gps.c), [receiver](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/io/gps.c) and [display](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/osd/osd_elements.c). In a check with 5 m/s horizontal and 12 m/s vertical speed, the OSD changed from 18 to 47 km/h. The separate ground-speed indicator remains horizontal.

## Firmware and log evidence

| Profile | Editable | Derived | Reference only | Compiled stick cases |
| --- | ---: | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 361 | 0 | 576 | 168,168 |
| INAV 9.0.1 | 222 | 0 | 441 | 7,007 |
| ArduPilot Copter 4.6.3 | 718 | 1 | 3,798 | 8,008 |

The [stick harness](checks/stick-reference.mjs) extracts pure functions from pinned [Betaflight](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c), [INAV](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/rc_curves.c) and [Copter](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_Math/control.cpp) source. Copter now uses its rational expo function and INAV its integer command quantization. Maximum differences were 0.001716°/s or less across five Betaflight curves and below 0.000001 normalized input on INAV and Copter. The comparisons isolate stick mapping. They do not run the complete controllers.

The [375 core probes](docs/firmware-audit.csv) and [927 additional rows](docs/virtual-systems-audit.csv) found an output for each editable control and one derived frequency. Some change only a readout, filter, light or log. Three Copter expo probes use sustained partial input to avoid masking the curve behind an acceleration limit. Tagged checks also covered 65,536 OSD words, 88 frequencies, 392 screen conditions, 603 current readings, 1,024 INAV filter pairs, 48 low-power decisions and 336 Betaflight consumption cases.

The [252 generic trials](docs/response-study.csv) and [189 restored-profile trials](docs/restored-frames.csv) cover seven frames, three axes and three deflections. In the restored profiles, 5 of 63 Betaflight trials, 23 of 63 INAV trials and 25 of 63 Copter trials missed the settling criterion during the pulse. See [response metrics and failure examples](RESPONSE.md). Reporting every preset as stable would hide these cases.

The [three-axis comparison](docs/blackbox-axes.csv) uses [four public Betaflight 4.5.2 records](https://github.com/eddycek/fpvpidlab/tree/76354a022b331a9b466727f9a67ba369a12067ac/test-fixtures/bbl) with 591,432 rows. This exercise checks the simulated proportional response at the recorded error, with a 100 Hz PT1 on yaw. It excludes near-limit motors and errors below 5°/s. Mean absolute errors in logged P units were 1.026 roll, 1.480 pitch and 0.463 yaw. Leaving yaw unfiltered gave 1.801. The generic motor model still underpredicts mean RPM by roughly 24–25% at 39.58 ms on these logs. See [motor model comparison](REALISM.md). The optional fitted lag result cannot be generalized to every build. A modern, independently recorded fleet covering all three firmwares is still needed.

## Rendering and mobile performance

The reflected terrain uses one batched index list per mirror view and reuses the upload when visibility is unchanged. Water skips conservative 8 × 8 blocks outside the camera frustum, with bounds covering the maximum shader displacement. Each visible vertex retains its original position and winding. The sun pass still includes offscreen casters.

At seven fixed Ultra views the original and updated RGB images were byte-identical. Draw calls summed over those views fell from 1,612 to 1,456 (9.7%). Triangles fell from 3,222,410 to 3,055,370 (5.2%). There is no general image-quality guarantee outside those views. A separate production shader check compared 1,152 water heights per map against the CPU water field. Maximum discrepancy was 0.1164 mm across 3,456 points, including readback quantization. That establishes internal consistency only.

| Ultra rain stress sample | Draws | Draws/s | p95 interval | Intervals above 100 ms | Reported JS heap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Alpine Valley | 20 | 0.20 | 13,582.8 ms | 18 | 66.4 MB |
| Red Canyon | 21 | 0.22 | 10,566.2 ms | 19 | 65.8 MB |
| Pacific Coast | 20 | 0.21 | 25,265.6 ms | 19 | 71.0 MB |

**This stress test failed the smoothness target.** Chromium used CPU-based SwiftShader at 736 × 390 with adaptive scaling from 0.60 to 0.90 and concurrent test load. The runs include startup and use short samples. The baseline used 18 extra animation frames and the development test used three. The timings cannot establish a speedup. These stress captures used the patched renderer before the final wake quadrature, haptic and telemetry revisions. The final web integration exercised the current source. JS heap excludes native and graphics allocations. The hardware acceptance test requires Android presentation timing, sustained heat and memory traces at 60 and 120 Hz, including fast low approaches and shoreline turns. Frame budgets are 16.67 and 8.33 ms respectively.

In a separate CPU run without WebGL, p95 for eight 480 Hz simulation steps plus recording, logging and haptic sampling was 3.31 ms at hover, 3.60 ms in gusts and 4.12 ms in descent. The p99 values reached 15.94, 14.18 and 12.09 ms. These host results are not phone FPS. **Pause → Graphics & FPS → Save frame timings** exports intervals for `node checks/read-frames.mjs 60 sample.json`. Real display presentation still needs a device trace.

## Repeat the checks

Install the development dependencies in [CONTRIBUTING.md](CONTRIBUTING.md). Run from the source root with Node 24. A C/C++ compiler, Python, NumPy, SciPy, Playwright, Chromium, curl and Java are needed for the extended checks. The reference harnesses download named public files only when explicitly run. They are separate from gameplay.

```sh
npm run verify
npm run test:ota
node checks/wake-reference.mjs
node checks/energy-balance.mjs
node checks/stick-reference.mjs
node checks/betaflight-consumption.mjs
node checks/virtual-systems-reference.mjs
node firmware-audit.js > core.csv
node checks/extension-audit.mjs
node response-study.js > general.csv
node checks/stock-frames.mjs > restored.csv
node checks/altitude-study.mjs air-results
node checks/flight-performance.mjs
CHROMIUM=/usr/bin/chromium python3 checks/fixed-ultra.py new-views
CHROMIUM=/usr/bin/chromium CAPTURE_ENTRY=checks/water-views.js python3 checks/fixed-ultra.py water-views
CHROMIUM=/usr/bin/chromium SAMPLES=3 python3 checks/graphics-run.py stress 0:3 1:3 2:3
```

Use a separate checkout of 12db3e7 for the old captures, then run `python3 checks/compare-ultra.py old-views new-views`. Run the OTA test after the web build finishes. Its temporary files need a stable dist directory.

For the battery study, place B0005.mat, B0006.mat, B0007.mat and B0018.mat from the [pinned NASA data mirror](https://github.com/natskiu/Nasa-Battery/tree/563f8eecffb04a94b0c84e29f0159983c482d129/Data) in one directory. Run `python3 checks/cell-study.py DIRECTORY`. The script verifies file hashes. For historical flight logs follow [the fixture instructions](RESPONSE.md#independent-log-checks) and pass 611.01.csv through 614.01.csv in numerical order to `node checks/blackbox-axes.mjs`, `python3 blackbox_check.py` and `node reality-check.js`. The external recordings and manufacturers' source files are not included in the download.
