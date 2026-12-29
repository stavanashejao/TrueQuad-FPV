# Apex workshop and flight models

These features are in the development source after Android 1.2. Everything runs locally. The shop uses fictional credits. It cannot place orders, configure transmitters or communicate with flight controllers.

## First flight

1. Pick **Halo 3.5″** for a ducted cinewhoop. Tap a frame to fit a starter kit. Open **Powertrain** to compare motor KV, blades and packs. The schematic and mass display update with each selection.
2. Pick a controller and ESC under **Stack**, or fit a matched pair at once. Switching the frame may replace several incompatible parts. Under **Video** choose a video link, then check camera and power. Under **Control** choose the receiver, radio style, optional GPS and buzzer. Pick LEDs and a finish under **Airframe**.
3. Review the parts and credit total. Choose a simulated firmware and tap **Flash virtually**. Pick Level or Acro, review or change the starting gains, then buy and equip. Only that last action debits credits. Flashing sets a software model in the game save. There is no device operation, firmware download or export.
4. Choose a map and start a flight. Pause to change the controller, hardware experiment variables or active tune. For example, try a different roll P value and compare tracking under the same stick input. The Physics Lab's repeatable paired exercises use the separate Apex teaching controller.
5. After an impact open **Parts & repairs** from results, or **End flight & shop** from pause. Queue replacements for damaged parts. **Buy & repair** keeps the active tune. If you change the build, review the parts and equip again. Damage may warrant comparing other parts too. A changed frame, video delay or motor response can alter how you perceive the tune.

Returning 1.2 players retain their launch setup. Open **Shop** to start building. To try another frame temporarily, choose a free Hangar loaner. The shop retains one assembled parts list and your purchased inventory. Choose **Return to my quad & tune** in Hangar to restore your parked build, damage and controller settings. The current graphics and sound preferences carry over.

## What's modeled

The 169 entries include off states, finish colors, bundled sets of four rotors and sizes specific to each platform. Stacks are shortcuts for buying a pair. The catalog is curated. It does not cover every product or replicate any vendor's specifications or interoperability. Simulated frame, power and video matching rules are only for this game.

| Category | Changes in the simulator |
| --- | --- |
| Six frame families and four geometries | Mass, span, duct behavior, thrust lever arms, pitch and roll inertia, yaw allocation, shape in the 3D model. Ducts use the symmetric layout. Width and sweep are bounded geometry variations. |
| FC, ESC and stacks | Processing latency, sensor noise, ESC response, per-channel steady shaft power ceiling. Electrical spikes during acceleration can exceed the nominal power limit. |
| Motor sets | KV, mass, motor lag and rotational response. The simulated RPM estimate uses the same loaded-speed factor as the stock model. No measured motor maps. |
| Prop sets | Diameter tied to frame, pitch, mass, two to four blades, torque and thrust coefficients, spin inertia, mesh and sound. Shared educational coefficient curves. |
| Batteries | Cell count tied to class, capacity, mass, nominal per-cell resistance and discharge under load. Each new flight starts at the selected charge. |
| Video and cameras | Family-specific delay, field of view, mass and auxiliary draw. Analog power varies the virtual attenuation and energy budget. Digital breakup uses a threshold. No codec, band regulation or actual RF emission model. |
| Receiver and radio | Link compatibility, simulated input delay and three visual transmitter styles. Gamepad mapping and physical Bluetooth pairing are independent. |
| GPS, buzzer, LED and paint | GPS adds launch distance and optional ground speed, and supplies virtual speed for EZ Landing. Buzzers add warning cues. Accessories contribute mass and power draw. LED and paint colors change the schematic, menu model and chase view. Paint is cosmetic. |

The 1,800 starting credits cover any starter kit. You earn the integer part of 1.5 credits per active second plus 0.4 per point, capped at 1,500 per session. This includes loaner flights. The simulation commits the session on completion, restart or exit. Merely pausing does not pay out. Crash damage is stored locally per prop and motor position plus frame and duct wear. A replacement costs a fraction of the set price based on mean rotor loss or peak structural loss, rounded up. Hard impacts can also increase battery resistance and gyro noise, reduce ESC power, amplify FPV camera vibration and degrade video signal. The shared impact threshold and component sensitivities are synthetic. Single components are charged in proportion to their wear. Accessories, cosmetic damage, internal shorts and detailed fracture modes are outside this model. A practice fault never enters the shop ledger. A temporary in-flight repair does not clear collision wear from inventory. Force-closing the app can lose an uncommitted session.

## Controller and performance

- Pair a gamepad with Android, then use **Settings → Controller**. Center, sweep and map it. The transmitter shows normalized inputs after calibration, assignment, inversion and deadband. Switch lights track buttons 0 through 7. Neutral gating protects the first flight input.
- Enable **Gamepad gimbals** to see two positions during flight. The cyan ring follows the accepted pad sample. The amber dot shows the stick command after keyboard, touch and hold logic, before receiver delay, rates and PID. Select **Spring** for absolute spring-return stick behavior. A held axis can keep moving the quad after the physical stick centers.
- **Auto** follows available callbacks up to 120 draws per second. If the device repeatedly misses its high-refresh budget at minimum resolution, Auto targets 60 for about eleven seconds before retrying. **60 Hz** limits draw requests and asks Android for a mode up to 60 Hz. **120 Hz** asks for the highest supported refresh up to 120 Hz. Android and WebView decide which callbacks are available. The counter shows submitted frames and a linear resolution scale relative to the selected quality. It cannot measure display scanout.
- Physics runs in fixed 1/480 s steps. Excessive stalls beyond 75 ms are capped for stability. Live telemetry and video delay buffers sample this state. The camera interpolates between the two most recent poses, adding one 2.08 ms integration interval to the selected video delay. Draw cadence never defines a control gain. Balanced and High refresh the planar reflection up to 20 or 30 times per second at full scale, with a sky fallback beyond the cached view. Eco skips that pass. The resolution governor backs off under load and recovers gradually. Strong sustained GPU load can still cause low FPS.
- Color grades range from Natural to Vivid to Punch. Outdoor shaders handle selective vibrance, slope-dependent lighting, wet highlights, backlit leaves and water. Menu and practice views use display filters. Changes to the picture do not change flight forces.

## Firmware references and limits

| Virtual profile | Indexed names | Editable approximations | Reference only |
| --- | ---: | ---: | ---: |
| Betaflight 2026.12.2 | 937 | 149 | 788 |
| Betaflight 4.5.5 | 683 | 148 | 535 |
| INAV 9.0.1 | 659 | 23 | 636 |
| ArduPilot Copter 4.6.3 | 4,517 | 30 | 4,487 |

No controller has been validated as firmware-equivalent. Names are deduplicated across compile options and parameter groups, including identifiers unavailable on some vehicles. Read-only results do not affect the quad. UI layouts adapt familiar groupings to a touchscreen. The panels differ from the official applications in layout and coverage. The alternative models use their own gain scales converted to virtual torque, first-order filters, a simplified mixer and the shared flight physics. Flight assistance, synthetic latency and controller limits are game-specific. Navigation, hardware setup, missions, calibration of real sensors, motor tests, real firmware flashing and device protocols are excluded.

- [Betaflight coverage and generation](tuning/README.md). Betaflight tag-specific fields include assisted modes and mixer behavior. The generic yaw sensor assumes 16.4 counts per degree per second. Flight uses a reduced-order feedforward filter, angle intervention and a mixer in thrust space. Simulated yaw spin recovery holds a zero yaw command and prioritizes yaw torque. PID decimation holds the last command between updates. The 480 Hz base makes it unsuitable for reproducing high-frequency firmware behavior.
- [INAV 9.0.1 settings](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml), [multicopter control](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/flight/pid.c) and [configurator](https://github.com/iNavFlight/inav-configurator/blob/9.0.1/tabs/pid_tuning.html). CD responds to setpoint change. Rate inputs use units of 10 degrees per second. Level limits use tenths of a degree.
- [Copter 4.6.3 parameter reference](https://ardupilot.org/copter/docs/parameters-Copter-stable-V4.6.3.html), [multicopter rate defaults](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_AttitudeControl/AC_AttitudeControl_Multi.h) and [Mission Planner tuning](https://ardupilot.org/planner/docs/mission-planner-configuration-and-tuning.html). The model uses filtered rate targets, D on filtered error change, feedforward from desired rate and per-axis integrator caps. Game presets, precision and selectable ranges can differ from an individual vehicle.
- To regenerate the INAV and Copter identifier lists, download the linked settings YAML and Copter reference HTML and run `python3 garage/registry.py settings.yaml copter.html`. Only identifiers are retained. Active control metadata lives in `garage/firmware.js`.

## Product references

These examples informed the product categories. All credits, mass estimates, fit rules, efficiency, delay, power budgets, radio effects and appearance are fictional. Brand names identify the referenced classes. The project has no commercial affiliation or endorsement.

- Airframes, powerplants and batteries draw on [Air65](https://betafpv.com/products/air65-brushless-whoop-quadcopter), [CineLog35 V2](https://geprc.com/product/geprc-cinelog35-v2-hd-o3-fpv-drone/), [Nazgul Evoque F5](https://shop.iflight.com/Nazgul-Evoque-F5-V3-RTF-N3-Pro2592), [Chimera7 Pro](https://shop.iflight.com/product-cat123/Chimera7-Pro-V2-6S-Pro1947), [Gemfan 5144](https://www.gemfanhobby.com/5144-flash-pc-3-blade.html) and [LAVA cells](https://betafpv.com/collections/globo_basis_collection/products/lava-1s-300mah-75c-battery-5pcs).
- Board and stack examples include [SpeedyBee F405 V4](https://www.speedybee.com/speedybee-f405-v4-bls-55a-30x30-fc-esc-stack/) and [Flywoo GOKU F722](https://flywoo.net/products/goku-f722-mini-v2-45a-32bit-20x20-stack).
- Video references include [DJI O4](https://www.dji.com/o4-air-unit/specs), [HDZero Freestyle V2](https://docs.hd-zero.com/freestyle-v2), [Walksnail Avatar](https://www.caddxfpv.com/products/walksnail-avatar-hd-kit-v2-dual-antenna), [TBS Unify](https://www.team-blacksheep.com/media/files/tbs-unify-pro32-manual.pdf), [Rush Tank](https://rushfpv.net/en-ca/products/tank-solo-vtx) and [RunCam Phoenix 2](https://runcam.com/products/runcam-phoenix-2).
- Controls and accessories draw on RadioMaster [Pocket](https://radiomasterrc.com/products/pocket-radio-controller-m2), [Boxer](https://radiomasterrc.com/products/boxer-radio-controller-m2), [TX16S](https://radiomasterrc.com/products/tx16s-hall-radio-controller) and [RP1](https://radiomasterrc.com/collections/rp-series-receivers/products/rp1-expresslrs-2-4ghz-nano-receiver), [Flywoo GM10](https://flywoo.net/products/goku-gm10-nano-v3-gps), [VIFLY Finder](https://viflydrone.com/products/vifly-finder-v2-fpv-racing-drone-buzzer) and [NightFire LED strips](https://betafpv.com/collections/accessories/products/nightfire-rgb-led-strip).
