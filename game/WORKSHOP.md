# TrueQuad workshop and flight models

This guide describes the current source. Android 1.3 predates these changes. Everything runs locally. The shop uses fictional credits. It cannot place orders, configure transmitters or communicate with flight controllers.

## First flight

1. Pick **Halo 3.5″** for a ducted cinewhoop. Tap a frame to fit a starter kit. Open **Powertrain** to compare motor KV, blades and packs. The model, ruler and mass update with the selection. Drag the model to rotate, pinch or scroll to zoom and tap **Inspect** to fill the screen. Use the default shop view to compare sizes. Without WebGL 2 the shop falls back to a schematic.
2. Pick a controller and ESC under **Stack**, or fit a matched pair at once. Switching the frame may replace several incompatible parts. Under **Video** choose a video link, then check camera and power. Under **Control** choose the receiver, radio style, optional GPS and buzzer. Pick LEDs and a finish under **Airframe**. After selecting lights, choose Static, Flash, Sequence or Rainbow. The setting follows the equipped build.
3. **Review build → Buy & equip** saves the parts. At the first checkout pick a family, tap **Flash virtually**, choose Level or Acro, then tap **Equip & finish**.
4. **Tune** opens the active editor. Switch firmware families here. A new controller gets its own preset for the current family. A previously used controller recalls its saved settings. Choose **Reset tune** and save to restore the fitted preset. See [configuration behavior and experiments](PRESETS.md).
5. After an impact, tap **Damaged** next to the quad name. Tap a worn part in Repairs to repair it immediately. Virtual setup stays complete even after a controller repair.

Returning 1.2 players retain their launch setup. Open **Shop** to start building. To try another frame temporarily, choose a free Hangar loaner. The shop retains the most recent parts list per frame and your purchased inventory. Choose **Return to my quad & tune** in Hangar to restore your parked build, damage and controller settings. The current graphics and sound preferences carry over.

## What's modeled

The 195 entries include off states, finish colors, bundled sets of four rotors and sizes specific to each platform. Stacks are shortcuts for buying a pair. The catalog is curated. It does not cover every product or replicate any vendor's specifications or interoperability. Simulated frame, power and video matching rules are only for this game.

| Category | Changes in the simulator |
| --- | --- |
| Seven frame families and four geometries | Mass, span, duct behavior, thrust lever arms, pitch and roll inertia, yaw allocation, shape in the 3D model. Ducts use the symmetric layout. Width and sweep are bounded geometry variations. |
| FC, ESC and stacks | Processing latency, sensor noise, ESC response, per-channel steady shaft power ceiling and ESC heat limiting. Electrical spikes during acceleration can exceed the nominal power limit. |
| Motor sets | KV, mass, motor lag and rotational response. The simulated RPM estimate uses the same loaded-speed factor as the stock model. No measured motor maps. |
| Prop sets | Diameter tied to frame, pitch, mass, two to four blades, torque and thrust coefficients, spin inertia, mesh and sound. Shared educational coefficient curves. |
| Batteries | LiPo and Li-ion choices change mass, capacity, resistance, voltage curve and available power. Cell count follows class. Each flight starts at the selected charge. |
| Video and cameras | Family-specific delay, field of view, mass and auxiliary draw. Analog power varies the virtual attenuation and energy budget. Idle heat can reduce simulated video power. See the [thermal bench](VALIDATION.md). Automatic digital links use a synthetic 100 mW baseline inside the 4.8 W load. Explicit firmware power overrides still apply, including off. Digital breakup uses a threshold. No codec, band regulation or actual RF emission model. |
| Receiver and radio | Link compatibility, simulated input delay and three visual transmitter styles. Gamepad mapping and physical Bluetooth pairing are independent. |
| GPS, buzzer, LED and paint | GPS adds home direction, horizontal distance, Return to Home, optional ground speed, and virtual speed for EZ Landing. Buzzers add warning cues. Accessories contribute mass and power draw. LED and paint colors change the workshop, menu model and chase view. Paint is cosmetic. |

Development credits are unlimited for new and returning players. The shop shows illustrative prices and repair quotes. Purchases and rewards leave the stored wallet untouched. XP and damage still accumulate. The development flag lives in `garage/store.js`.

Crash damage is stored locally per prop and motor position plus frame and duct wear. A replacement costs a fraction of the set price based on mean rotor loss or peak structural loss, rounded up. Hard impacts can also increase battery resistance and gyro noise, reduce ESC power, amplify FPV camera vibration and degrade video signal. The shared impact threshold and component sensitivities are synthetic. Quotes for individual components depend on wear. The menu uses stored wear to show broken or stopped rotors, missing guard sections and other illustrative damage. Individual fractures are visual approximations. Accessories, cosmetic damage, internal shorts and detailed fracture modes are outside this model. A practice fault never enters the shop ledger. A temporary in-flight repair does not clear collision wear from inventory. Force-closing the app can lose an uncommitted session.

## Add-ons and the catalog

- New sections: protection (bumpers, skids, prop guards, canopy), capacitor, video antenna, goggles, action camera, and optical flow or lidar. Each one changes weight, drag, balance, crash damage, gyro noise, video range or the available flight modes. `test-extras.js` checks this.
- LiHV packs charge to 4.35 V per cell. 4S motors and packs go together on a 5-inch frame.
- Cards show the main numbers as bars, compared with the parts that fit. Sort by weight, strength or price, or show only what fits.
- The review step compares thrust to weight, hover time and wind push with your current build. These are estimates from the bench model.
- If fitted parts do not belong together, the review step asks you to check their specifications before you confirm. You can still continue.

## Controller and performance

- Pair a gamepad with Android, then use **Settings → Controls → Gamepad**. Center, sweep and map it. The transmitter shows normalized inputs after calibration, assignment, inversion and deadband. Switch lights track buttons 0 through 7. Neutral gating protects the first flight input.
- Enable **Gamepad gimbals** to see two positions during flight. The cyan ring follows the accepted pad sample. The amber dot shows the stick command after keyboard, touch and hold logic, before receiver delay, rates and PID. Select **Spring** for absolute spring-return stick behavior. A held axis can keep moving the quad after the physical stick centers.
- **Auto** follows available callbacks up to 120 draws per second. If the device repeatedly misses its high-refresh budget at minimum resolution, Auto targets 60 for about eleven seconds before retrying. **60 Hz** limits draw requests and asks Android for a mode up to 60 Hz. **120 Hz** asks for the highest supported refresh up to 120 Hz. Android and WebView decide which callbacks are available. The counter shows submitted frames and a linear resolution scale relative to the selected quality. It cannot measure display scanout.
- Physics runs in fixed 1/480 s steps. Excessive stalls beyond 75 ms are capped for stability. Live telemetry and video delay buffers sample this state. FPV interpolates position and orientation between the two samples surrounding the delayed display time, adding one 2.08 ms integration interval. Chase uses the latest interpolated position and follows yaw continuously through flips. Level mode stabilizes the view around its 12° reference mount. Acro applies the full selected tilt. Draw cadence never defines a control gain. Balanced and High refresh the planar reflection up to 20 or 30 times per second at full scale, with a sky fallback beyond the cached view. Eco skips that pass. The resolution governor backs off under load and recovers gradually. Strong sustained GPU load can still cause low FPS.
- Color grades range from Natural to Vivid to Punch. Outdoor shaders handle selective vibrance, slope-dependent lighting, wet highlights, backlit leaves and water. Menu and practice views use display filters. Changes to the picture do not change flight forces.

## Firmware references and limits

| Virtual profile | Indexed names | Editable approximations | Derived | Reference only |
| --- | ---: | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 937 | 361 | 0 | 576 |
| INAV 9.0.1 | 663 | 222 | 0 | 441 |
| ArduPilot Copter 4.6.3 | 4,517 | 718 | 1 | 3,798 |
| **Total** | **6,117** | **1,301** | **1** | **4,815** |

See [Virtual systems](VIRTUAL-SYSTEMS.md) for dependencies, examples and the [927 additional results](docs/virtual-systems-audit.csv). Copter derives `VTX_FREQ` from band and channel.

See the [per-setting audit](REALISM.md) for the measured effects and test conditions. No controller has been validated as firmware-equivalent. Names are deduplicated across compile options and parameter groups, including identifiers unavailable on some vehicles. Read-only results do not affect the quad. UI layouts adapt familiar groupings to a touchscreen. The panels differ from the official applications in layout and coverage. The virtual controllers use separate rate loops and normalized motor mixing with shared rotor and airframe physics. See [response study and references](RESPONSE.md) for the Copter game preset, equations and stability limits. Flight assistance, synthetic latency and controller limits are game-specific. Navigation, hardware setup, missions, calibration of real sensors, motor tests, real firmware flashing and device protocols are excluded.

- [Betaflight coverage and generation](tuning/README.md). Betaflight tag-specific fields include assisted modes and mixer behavior. The generic yaw sensor assumes 16.4 counts per degree per second. Flight uses a reduced-order feedforward filter, angle intervention and a Quad X motor-command mixer. Simulated yaw spin recovery holds a zero yaw command and prioritizes yaw torque. PID decimation holds the last command between updates. The 480 Hz base makes it unsuitable for reproducing high-frequency firmware behavior.
- [INAV 9.0.1 settings](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml), [multicopter control](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/pid.c) and [configurator](https://github.com/iNavFlight/inav-configurator/blob/9.0.1/tabs/pid_tuning.html). CD responds to setpoint change. Rate inputs use units of 10 degrees per second. Level limits use tenths of a degree.
- [Copter 4.6.3 parameter reference](https://ardupilot.org/copter/docs/parameters-Copter-stable-V4.6.3.html), [multicopter rate defaults](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_AttitudeControl/AC_AttitudeControl_Multi.h) and [Mission Planner tuning](https://ardupilot.org/planner/docs/mission-planner-configuration-and-tuning.html). The model uses filtered rate targets, D on filtered error change, feedforward from desired rate and per-axis integrator caps. Game presets, precision and selectable ranges can differ from an individual vehicle.
- To regenerate the INAV and Copter identifier lists, download the linked settings YAML and Copter reference HTML and run `python3 garage/registry.py settings.yaml copter.html`. Only identifiers are retained. Active control metadata lives in `garage/firmware.js` and `firmware/options.json`.

## 3D size reference

Frame sizes are nominal prop diameters. The wheelbase is the diagonal distance between opposite motor hubs. The shop projects these lengths in the same units with an orthographic camera. Its default shorter screen dimension shows 710 mm. **Inspect** and manual zoom change magnification. Use the ruler for scale. Oblique angles foreshorten projected distances.

| Virtual model | Prop diameter | Hub diagonal |
| --- | ---: | ---: |
| Midge | 1.6″ | 75 mm |
| Quill | 3″ | 135 mm |
| Halo | 3.5″ | 155 mm |
| TrueQuad | 5″ | 210 mm |
| Vortex | 5″ | 222 mm |
| Kestrel | 7″ | 315 mm |
| Atlas | 10″ | 418 mm |

Class references include the [Air75](https://betafpv.com/products/air75-brushless-whoop-quadcopter), [Twig](https://oscarliang.com/eachine-twig-micro-quad/), [CineLog35 V2](https://geprc.com/product/geprc-cinelog35-v2-hd-o3-fpv-drone/), [Source One](https://www.team-blacksheep.com/product/tbs-source-one-v6-5inch), [PodRacer](https://www.team-blacksheep.com/products/prod%3Asource_podracer5) and [Helion 10](https://shop.iflight.com/long-range-quads-cat325/Helion-10-O4-6S-HD-Pro2325). The Atlas takes its hub diagonal from the Helion class. Its inertia, 40 ms motor lag, propeller coefficients and other game parameters are synthetic. Battery cases, wiring, lights and hardware are illustrative meshes.

## Product references

These examples informed the product categories. All credits, mass estimates, fit rules, efficiency, delay, power budgets, radio effects and appearance are fictional. Brand names identify the referenced classes. The project has no commercial affiliation or endorsement.

- Airframes, powerplants and batteries draw on [Air65](https://betafpv.com/products/air65-brushless-whoop-quadcopter), [CineLog35 V2](https://geprc.com/product/geprc-cinelog35-v2-hd-o3-fpv-drone/), [Nazgul Evoque F5](https://shop.iflight.com/Nazgul-Evoque-F5-V3-RTF-N3-Pro2592), [Chimera7 Pro](https://shop.iflight.com/product-cat123/Chimera7-Pro-V2-6S-Pro1947), [Gemfan 5144](https://www.gemfanhobby.com/5144-flash-pc-3-blade.html) and [LAVA cells](https://betafpv.com/collections/globo_basis_collection/products/lava-1s-300mah-75c-battery-5pcs).
- Board and stack examples include [SpeedyBee F405 V4](https://www.speedybee.com/speedybee-f405-v4-bls-55a-30x30-fc-esc-stack/) and [Flywoo GOKU F722](https://flywoo.net/products/goku-f722-mini-v2-45a-32bit-20x20-stack).
- Video references include [DJI O4](https://www.dji.com/o4-air-unit/specs), [HDZero Freestyle V2](https://docs.hd-zero.com/freestyle-v2), [Walksnail Avatar](https://www.caddxfpv.com/products/walksnail-avatar-hd-kit-v2-dual-antenna), [TBS Unify](https://www.team-blacksheep.com/media/files/tbs-unify-pro32-manual.pdf), [Rush Tank](https://rushfpv.net/en-ca/products/tank-solo-vtx) and [RunCam Phoenix 2](https://runcam.com/products/runcam-phoenix-2).
- Controls and accessories draw on RadioMaster [Pocket](https://radiomasterrc.com/products/pocket-radio-controller-m2), [Boxer](https://radiomasterrc.com/products/boxer-radio-controller-m2), [TX16S](https://radiomasterrc.com/products/tx16s-hall-radio-controller) and [RP1](https://radiomasterrc.com/collections/rp-series-receivers/products/rp1-expresslrs-2-4ghz-nano-receiver), [Flywoo GM10](https://flywoo.net/products/goku-gm10-nano-v3-gps), [VIFLY Finder](https://viflydrone.com/products/vifly-finder-v2-fpv-racing-drone-buzzer) and [NightFire LED strips](https://betafpv.com/collections/accessories/products/nightfire-rgb-led-strip).


## Returning to the launch point

Choose an M8 (5 Hz) or M10 (10 Hz) under **Shop → Control → GPS**. Both have variants with and without compass. See [sky visibility, arming rules and firmware differences](PRESETS.md). GPS is unavailable in the gym. A fix meeting the selected thresholds is required to start or continue Return to Home. No phone location is involved.

After starting flight, press **G**, **D-pad up**, **RTH**, or use Pause. The shared game assist temporarily supplies Level commands through the selected simulated controller. It does not overwrite the tune. Home is the launch mat. The quad climbs, travels back and descends toward launch height. Watch for obstacles, especially above the launch site. Terrain sampling covers only the direct path. The model has no avoidance for branches, buildings or overhangs. Strong winds, damage and unstable tuning can defeat it. Move a stick past 12% or toggle the assist to resume pilot control. On a loss of fix the game drops the assist and returns control to you.
