# TrueQuad FPV | Gameplay and simulation checks

This report records an intermediate development pass included in TrueQuad FPV 1.14. See [release checks](TESTS.md) for the packaged version.

## Ultra rendering

The reflected camera selects its own tree instances. Independent depth passes retain offscreen shadow casters. Terrain strips reuse full-detail index buffers, rocks use conservative camera bounds, collapsed foliage skips vertex work, and the waterfall uses a single two-sided pass. Presets and the existing adaptive resolution policy remain in place. The receiver now changes its extra buffering gradually to avoid backward camera jumps. The timing test bounds playback speed through fades and recovery. Deliberate digital signal freezes can still occur.

| Park | Peak triangles before → after | FPS before → after | p95 interval, ms before → after |
|---|---:|---:|---:|
| Alpine Valley | 631,878 → 569,352 | 1.08 → 1.17 | 1,966.5 → 2,166.6 |
| Red Canyon | 190,168 → 175,192 | 1.76 → 1.78 | 1,549.9 → 1,416.6 |
| Pacific Coast | 293,654 → 263,664 | 1.58 → 1.53 | 1,483.2 → 1,299.9 |

These are short software-rendered diagnostics using Chromium SwiftShader at 736 × 390, Ultra in rain, 21–22 draws per park. The samples include startup, adaptive scaling and instrumentation overhead. The comparison covers the rendering and airflow pass before subsequent camera, crash, supply, resource cleanup and rock cache fixes. It cannot isolate individual changes or establish sustained speed. Alpine still had 19 stalls. Its median interval improved from 566.6 to 550 ms while p95 worsened. The after screenshot shows 60% render scale. There is no verified native-resolution or visual parity result.

Reproduce from the repository root with npm run build followed by CHROMIUM=/usr/bin/chromium SAMPLES=3 python3 checks/profile-parks.py captures 0:3 1:3 2:3. This builds web assets only. For Android acceptance capture device frame timelines, effective resolution, thermal state and GPU memory across repeated launches, forest flybys, fast turns and shore approaches. Check both 16.67 and 8.33 ms frame budgets, including p95, p99 and longest stall over sustained play. No Android GPU was available here.

## Physics and equipment

* The local potential-flow solver uses 15 × 15 × 15 cells spaced 1.5 m apart with 16 relaxation passes at up to 15 Hz. Solid boxes deflect horizontal wind uphill over roofs. Flow outside this small region and rotor wakes still rely on simplified models. Viscous separation, blade-scale turbulence and full transient CFD remain unresolved.
* Terminal impacts can remove a camera, battery, VTX, ESC, FC, arms and motors from the visible quad. The simulator records damage and animates individual ballistic proxies during a short chase view. Thresholds and proxy shapes are illustrative. There is no fracture mechanics solver, persistent debris world or continued flight with recalculated mass after separation.
* [DJI O4 specifications](https://www.dji.com/o4-air-unit/specs) give best-case Racing mode latencies of 19 and 15 ms with Goggles 3 for the base and Pro units. These serve as clean-link presets. Actual camera, goggles and mode combinations vary.
* The [HDZero Whoop Lite](https://docs.hd-zero.com/ru/whoop-lite) model uses a 200 mW cap and 2.8 V lower limit. Direct 1S supply, regulated larger packs and 380 ms restart hold are simulator assumptions. The analog power selection uses catalog steps. Electrical and video models remain approximations.
* The firmware checks cover 923 identifiers and selected upstream encoding, frequency, condition, current and filtering cases. Neither identifier matching nor output comparisons for those subsets establish complete firmware parity.

## Test evidence

Run npm run verify for unit, web and integration checks. The accompanying archive includes logs, screenshots, the firmware audit and incremental source changes. The 60-second synthetic gust test with 1,200 obstacle boxes checked finite state, orientation normalization and elapsed simulation time for each firmware family. For eight physics steps, p95 was 1.03 ms for Betaflight, 0.99 ms for INAV and 1.28 ms for ArduPilot. The longest batch reached 31.5 ms. These are Node CPU timings without rendering. Shared host load can change results.
