# TrueQuad FPV | What changed and what passed

This report records an intermediate development pass included in TrueQuad FPV 1.14. See [release checks](TESTS.md) for the packaged version.

Green means that a named, reproducible check passed within the scope shown. Yellow marks a model that still needs evidence or has incomplete coverage. Red marks a performance target that remains unmet in the available environment.

| Area | Green in this revision | Remaining gap |
| --- | --- | --- |
| Local air | A time-dependent 3D grid carries wind past nearby structures. Four rotor positions sample the field. | Yellow for full-scale CFD and measured flight accuracy. |
| Impacts | Fitted parts separate and move independently. Repairs persist by inventory ID. | Yellow for material fracture, component-to-component collision and continued flight after a structural failure. |
| Video | All eight supply profiles pass upper and lower boundary checks. Actual simulated output feeds the power display. | Yellow for measured voltage transients, proprietary video processing and RF performance. |
| Firmware | Selected tagged calculations match. The extended settings audit found 923 observable responses. | Yellow for exhaustive firmware equivalence. |
| Graphics | All seven fixed views kept identical RGB values and used fewer draw calls and triangles. | Red for verified, sustained 60 or 120 FPS. The software renderer stalled in every park. No Android phone was available. |

## Rendering and responsiveness

The scheduler estimates refresh over 16 intervals. A late callback followed by a short interval previously caused false high-refresh detection and unnecessary adaptive reductions. Synthetic tests ran for 60 seconds at 59.94, 60, 90, 119.88, 120 and 144 Hz with zero, 1.2 and 2.8 ms of timestamp jitter. After the first second there were zero skipped callbacks up to 120 Hz and exactly 24 deliberate skips per second at 144 Hz. In the 119.88 Hz case with 1.2 ms jitter the previous scheduler skipped 2,487 callbacks after warm-up. These tests measure scheduling logic only.

The renderer culls terrain in 12 by 12 cell blocks and tests individual cliff instances against each camera. Distant terrain shares one index buffer and reuses the exact source triangles, with separate passes for shadows and reflections. The pool never grows during repeated turns once its capacity is reached. No preset thresholds or texture resolutions were reduced in this pass.

| Ultra reference at 640 × 360 | Draw calls before → after | Triangles before → after | Changed RGB pixels |
| --- | --- | --- | --- |
| Alpine waterfall | 236 → 199 | 518,212 → 489,402 | 0 |
| Alpine train | 295 → 274 | 765,684 → 734,770 | 0 |
| Alpine glacier | 125 → 122 | 239,052 → 234,824 | 0 |
| Canyon industrial | 292 → 245 | 537,812 → 528,186 | 0 |
| Canyon rally | 240 → 229 | 383,608 → 370,464 | 0 |
| Coast ferry | 341 → 261 | 342,012 → 338,184 | 0 |
| Coast cave | 311 → 282 | 421,490 → 401,150 | 0 |

The totals across these seven independent views fell by 12.4% in draw calls and 3.46% in triangles. The comparison uses fixed weather, pose and time, full preset scale and no HUD. It covers the exact captures in base and final. It makes no promise of identical pixels at every pose.

### Real gameplay stress sample

Chromium SwiftShader, 736 × 390 mobile viewport, Ultra in rain, 21–25 draws, including startup and instrumentation. These short runs retained existing adaptive resolution. The previous sample is in prior.log and the new rendering pass in ultra.log. The optional GPU meter was added afterward and exercised separately in field-tools.log. These are draw intervals on a CPU renderer. They cannot predict phone performance or isolate an individual optimization.

| Park | Previous → new FPS | New median / P95 ms | Intervals over 100 ms | Peak calls before → after |
| --- | --- | --- | --- | --- |
| Alpine Valley | 1.17 → 0.91 | 566.6 / 2,516.6 | 19 | 232 → 188 |
| Red Canyon | 1.78 → 1.74 | 400.0 / 1,799.9 | 19 | 138 → 73 |
| Pacific Coast | 1.53 → 1.35 | 566.7 / 2,383.2 | 21 | 205 → 164 |

The measured average rate was lower on all three runs. There is no demonstrated speedup in this environment. Hardware verification needs sustained frame presentation data for both 16.67 and 8.33 ms budgets, including fast turns near vegetation, rain, thermal load and the actual render scale.

With the frame counter enabled, **Pause → Graphics → Frame report → Save frame timings** exports per-draw scale and optional GPU milliseconds. On supported WebGL2 contexts the meter samples once per eight draws using [disjoint timer queries](https://developer.mozilla.org/en-US/docs/Web/API/EXT_disjoint_timer_query). There are at most three pending queries. The game skips unavailable samples, drops invalid ones and records missing values as null. Results exclude Android composition, display queue time and touch latency. The automated export check collected one timer result in 18 intervals, enough to verify the path only. The test also exercised WebGL context loss and recovery.

## Airflow and impacts

The moving 15 × 15 × 15 staggered grid has 1.5 m spacing and advances at up to 15 Hz. It transports face velocities, adds an explicit viscous term and solves the pressure correction with 16 red-black relaxation passes. The projection enforces zero normal velocity on represented solid faces. In the symmetric wall test the RMS divergence after projection was below 10% of its input for each of 40 updates. The test also checks crosswind symmetry, upward deflection, differing rotor samples, time reversal and zero wind. The method follows the principles in [Bridson and Müller-Fischer, Fluid Simulation for Computer Graphics](https://www.cs.ubc.ca/~rbridson/fluidsimulation/fluids_notes.pdf).

Only nearby static obstacle boxes enter this field. Wind shear, thermal motion, trees, vehicle wakes, rotor-induced flow and gusts are separate approximations. The coarse local grid, numerical diffusion and bounded coupling limit accuracy. There is no blade-resolved solution, wind tunnel validation or certification for aircraft design.

The 60-second simulated gust trial used 1,200 obstacle boxes per family. Fixed physics clocks, finite state, normalized attitudes and fault checks passed. For eight steps at 480 Hz the Node CPU times at P95 were 1.88 ms for Betaflight, 1.72 ms for INAV and 1.12 ms for Copter. The slowest batch reached 97.64 ms. See flow.log for memory samples and flight.log for separate flight scenarios.

Severe impacts move the original fitted mesh vertices around independent pivots. Camera, battery, motors, arms, canopy, guards, boards, receiver, GPS and buzzer have individual trajectories when fitted and released. Prop fragments retain their simplified geometry. The short cutaway applies gravity, mass-dependent drag, ground contact and the local side-impact plane. Directional release thresholds, launch velocities and material properties are synthetic. There is no continuous fracture solver, debris-to-debris contact or persistent debris world. Tests cover the seven main frame classes, missing accessories, independent repair, one-time ejection, mesh transforms, visual smoke tests and disabled damage. The crash directory contains the WebGL views.

## Video and reference checks

The garage offers a virtual VTX supply selector. The game tracks the loaded pack and an idealized regulated supply. Outside the modeled interval the picture drops and the warning identifies the supply state. Control reception remains independent. A 380 ms restart hold, ideal regulators, a common digital Auto reference, thermal response and breakup patterns are simulation assumptions. Published limits constrain the game model. They do not specify exact shutdown, recovery or failure behavior.

| Model | Input interval used | Basis |
| --- | --- | --- |
| TBS Unify class | 6–36 V | [Representative PRO32 HV manual](https://www.team-blacksheep.com/media/files/tbs-unify-pro32-manual.pdf) |
| Rush Tank class | 7–36 V | [Representative Tank Solo distributor listing](https://openelab.io/a/s/products/rush-tank-solo) |
| DJI O4 | 3.7–13.2 V | [DJI specifications](https://www.dji.com/o4-air-unit/specs) |
| DJI O4 Pro | 7.4–26.4 V | [DJI specifications](https://www.dji.com/o4-air-unit/specs) |
| Avatar HD V2 | 6–25.2 V | [Caddx](https://www.caddxfpv.com/products/walksnail-avatar-hd-kit-v2-32g) |
| Freestyle V2 | 7–25 V | [HDZero](https://docs.hd-zero.com/freestyle-v2) |
| Whoop Lite | 2.8–13 V | [HDZero](https://docs.hd-zero.com/ru/whoop-lite) |
| Avatar Mini V3 | 3.1–13 V | [Caddx](https://www.caddxfpv.com/products/walksnail-avatar-hd-mini-vtx-v3) |

The reference check extracts the low-power decision from [Betaflight 2026.12.2](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/io/vtx.c) and [INAV 9.0.1](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/io/vtx.c). All 48 combinations of mode, armed state, history and failsafe flags agreed under the test table. Actual flight currently exposes ready and armed states. Some combinations are isolated function tests only. The table maps power choices to synthetic transmitter steps. [Copter 4.6.3](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AP_VideoTX/AP_VideoTX.cpp) contributed 88 channel frequencies.

The 923 extension rows comprise 163 Betaflight, 131 INAV and 629 Copter identifiers, including display coordinates and switches. The response audit demonstrates a changed simulation output under selected inputs. The separate firmware.csv contains 375 tuning trials. Do not sum these counts to claim unique firmware coverage. The independent source checks cover selected OSD encodings, meter readings, filter pairs, screen conditions and video decisions. No physical transmitter, flight controller, or live aircraft was used.

## Reproduce

Run the following from the source directory with the project dependencies, Chromium, Playwright, Pillow and NumPy installed. The reference test also needs a C compiler and network access to the pinned upstream sources. The web verification command creates local web assets only.

```sh
npm run verify
node checks/cadence.mjs
node --expose-gc checks/flow-stability.mjs
node checks/flight-performance.mjs
node checks/virtual-systems-reference.mjs
node checks/extension-audit.mjs
node firmware-audit.js
export CHROMIUM=/usr/bin/chromium
python3 checks/fixed-ultra.py final
python3 checks/compare-ultra.py base final
python3 checks/fixed-ultra.py crash crash
SAMPLES=3 python3 checks/profile-parks.py ultra 0:3 1:3 2:3
python3 checks/field-tools.py field
node checks/read-frames.mjs 60 field/sample.json
```

Use the base directory in the checks archive for the image comparison. Exact pixel matching depends on the browser, renderer and driver. The evidence archive contains the logs, measurements, original and final screenshots and the incremental patch. The software test log includes a web bundle size warning. Use these settings only inside the simulator.
