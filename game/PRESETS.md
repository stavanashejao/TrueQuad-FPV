# TrueQuad 1.9 flight experiments

Start on the mat in Alpine Valley. Fly a wide figure eight, change just the battery and fly it again. Watch how the quad accelerates, drifts and stops. The workshop, the pilot camera and the flight model share the selected parts.

## What follows a build

- The first workshop checkout opens virtual setup. Repairing even a flight controller keeps its configuration. A different controller can recall its own saved tuning or start from a fitted preset for the currently selected family. Choose another simulator in **Tune**.
- A **Quad preset** adapts to configuration changes. A saved **Custom tune** stays under pilot control. **Reset tune** restores the active tuning and rate choices for the fitted quad. Save the draft to keep it. Other Betaflight profile banks, the OSD and pilot preferences are separate.
- The shop lists 195 choices including off states and finishes. Compare a frame at fit-to-view and at shared scale. Camera, battery and accessory placement contribute to the illustrative mass distribution. Prop inertia, loaded motor response, aerodynamic drag, controller timing and electrical demand affect the flight. Li-ion and LiPo profiles use different masses, capacity, resistance and voltage curves. Paint and the hue of a given LED kit are cosmetic.
- The local coach watches custom flights for repeated wobble, overshoot after commands and wash during descent. The prompt suggests a direction to try and another possible cause. Detection uses telemetry rules, with a separate model check for a controlled response test. It cannot write a tune.
- In **Tune → OSD**, enable an instrument and drag its label or edit X and Y. Apply and save the tune. The simulator combines supported controller elements with 64 shared readouts when equipped. Some depend on a receiver, magnetometer or another virtual sensor. The firmware views have different grids and round to valid cells. See [virtual systems](VIRTUAL-SYSTEMS.md) for coverage.

![Dragging the compass tape in a Betaflight layout](docs/views/drag-osd.png)

## Measured in the simulator

Run `node checks/preset-study.mjs` and `node checks/class-study.mjs` with Node 24. The [paired response data](docs/preset-study.csv) cover 588 matched pairs, or 1,176 runs. Each compares the previous starter and fitted schedule for the same target. Seven frame families, seven builds, three axes and four educational controller models are represented. Five builds use 48% stick, two stress cases use 72%. The same trials informed development, so this measures regression behavior, with no claim of independent physical validation.

| Model | Mean peak overshoot at 48% stick, previous → fitted | At 72% stick |
| --- | --- | --- |
| Betaflight | 20.05% → 6.10% | 17.27% → 8.66% |
| INAV | 39.72% → 5.46% | 54.64% → 6.94% |
| Copter | 17.59% → 7.54% | 10.64% → 3.88% |
| TrueQuad | 23.28% → 16.90% | 19.85% → 12.24% |

Copter overshoots more than before because its Acro mode now also catches up the angle, as the real firmware does.

In the [class trials](docs/class-study.csv) the Betaflight 3-inch toothpick and 10-inch cruiser drifted about 1.66 m and 1.21 m respectively in the first second of a 6 m/s crosswind. Coasting from 12 m/s, they retained 7.18 and 8.44 m/s. Different geometry, inertia, lag and area-to-mass ratios produce the difference. The values describe synthetic builds. Averages can conceal individual regressions, saturation and slow settling. Never transfer these gains to an aircraft.

## Sky, fix and home

Select an M8 or M10 in **Shop → Control → GPS**. The two older installed GPS slots migrate to M10 without and with compass respectively. **Tune → GPS** allows immediate launch by default to preserve existing play. A pilot can require a fix on a GPS-equipped quad. The indoor gym has no fix. Open sky helps. An excessive minimum can block takeoff. Change the gate from Pause if necessary. **Compass tape** requires a compass-equipped part. Ground track is derived from motion and has no stationary heading.

- The [NEO-M8 data sheet](https://content.u-blox.com/sites/default/files/NEO-M8_DataSheet_%28UBX-13003366%29.pdf) lists 26 s cold start for M8N/Q GPS + GLONASS. The [MAX-M10S data sheet](https://content.u-blox.com/sites/default/files/MAX-M10S_DataSheet_UBX-20035208.pdf) lists 23 s with GPS + Galileo + GLONASS. Both list 1 s hot. These are particular test configurations. Antenna, signal, sky and stored orbit data matter. M10 is not universally quicker.
- Four times per simulated second the game checks deterministic sky directions against terrain, solid colliders and canopy, then solves horizontal dilution from visible geometry and a clock term. Partial obstruction slows acquisition and degrades precision. A covered receiver can lose lock and reacquire on exit. A recent fix permits a simulated hot start for 60 seconds. GPS sampling rates of 5 and 10 Hz, the 16 and 24 candidate rays, drift and tree attenuation are design assumptions. See [GPS accuracy](https://www.gps.gov/gps-accuracy). No live constellations, measured RF, multipath tracing or Android location are involved.
- [Betaflight 2026.12.2](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/core.c#L487) applies rescue arming restrictions conditionally. The simulator uses the rescue minimum of 8 by default, configurable from 5 to 50, and an explicit launch policy. It does not reproduce every rescue exception. [INAV 9.0.1](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml#L1773) has a 5–10 minimum with default 6 and [navigation arming safety](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml#L2574). The simulator simplifies the bypass. [Copter 4.6.3](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/ArduCopter/Parameters.cpp#L167) uses GPS_HDOP_GOOD in hundredths. The separate satellite minimum in this editor is a simulator control. Real checks depend on flight mode and other features.
- The launch search samples dry, low-slope spots with clearance for the mat and pilot near each original start. Home refers to the mat. Return uses the shared virtual Level controller and drops out on loss of fix. It cannot avoid obstacles.

## Pilot and scenery

The original low-poly pilot has gear variants inspired by [DJI Goggles 3](https://www.dji.com/goggles-3/specs), [HDZero](https://www.hd-zero.com/), [Walksnail Goggles X](https://wiki.caddxfpv.com/en/Avatar-HD-Series/Receiver-Unit/Goggles-X), [Fat Shark](https://www.fatshark.com/product-page/hdo2) and the [Pocket](https://radiomasterrc.com/products/pocket-radio-controller-m2), [Boxer](https://radiomasterrc.com/products/boxer-radio-controller-m2) and [TX16S](https://radiomasterrc.com/products/tx16s-hall-radio-controller) radio shapes. These are stylized silhouettes.

Future parks should follow the current art direction with saturated, distinct palettes, readable routes, atmospheric depth and clear launching areas. The earlier aerial survey textures carried baked sunlight, shadow and seasonal tones. Their large contribution to the ground color muted the result under the same display settings. The parks use authored surface colors and lighting. Archived imagery and test fixtures remain outside the game package for reproducibility.
