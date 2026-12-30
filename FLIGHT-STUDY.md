# TrueQuad FPV flight study

**Can four 3-inch props lift a 10-inch Atlas?** The rotating discs fit in this experiment. At full command, the virtual bench estimates 1.71 N of thrust against 17.18 N of weight. On a short throttle test in free air the aircraft falls. Look at prop size and shaft speed before blaming the controller.

This branch turns component selection, assembly errors and changing weather into repeatable game experiments. The labels and thresholds describe synthetic equipment. Never recreate these fault tests on a physical aircraft or use the results as a parts guide, a safe flight envelope or a firmware configuration.

## Try the experiment

1. In **Shop**, select Atlas and use the suggested kit. Review the virtual bench. Change only **Powertrain → Propellers** to a 3-inch set with **All parts** selected. Compare thrust, weight and current. The full-command estimate assumes a fresh pack, nominal air density and steady rotation. A positive margin alone cannot predict a successful takeoff.
2. In **Airframe → Construction**, change the hub fit from adapter to direct only and review again. A diameter-class mismatch can now prevent rotation. Switch back to an adapter to separate obstruction from loss of lift.
3. With a purchased aircraft open the lab and select **Stock vs my build · same conditions**. Both copies receive the same pilot input. The stock side also resets wear, assembly choices and tune. Change one variable on an otherwise stock aircraft to isolate a cause. Select **My build · A / B conditions** for the same equipment on both sides. Compare drift, rate error, current, heat and rotor RPM. After a terminal fault the replay holds the last sample. A frozen trace is no longer a flight measurement.
4. In **Weather director → Wind and air**, adjust the mean wind, heading, gusts, shear, turbulence, vertical wind, thermal, temperature, pressure, humidity and elevation. The preview estimates drag at rest in the map wind and the equivalent tilt from a static force triangle. During flight, relative velocity, attitude and local airflow change those forces. Indoor maps isolate the aircraft from wind and rain.
5. In **Tune → Motors**, inspect the four physical corners. Compare an incorrect prop hand with a correctly handed prop fitted upside down. Compare the physical motor traces and peak tilt. Restore the original layout before changing any gains.
6. Use **Tune → GPS** to compare the three return profiles. A map clearance override can raise the commanded altitude. This game feature uses direct access to virtual map geometry.
7. The lab uses copies of the build. In free flight with persistent damage enabled, a failed part can require replacement in **Repairs**. Replacing a failed part leaves the assembly choices in place. An unresolved conflict can cause the same failure again.

## What each model covers

| Study topic | Change and observe | Model boundary |
| --- | --- | --- |
| Fit and structure | The [catalog](garage/parts.js) and [additional kits](garage/fleet.js) feed the [construction model](garage/construction.js). Frame span, arm shape, rotor discs, duct size, mounting groups, hub adapters and materials affect clearance, mass, stiffness, drag and wear. | Approximate groups and dimensions. No CAD fastener, bolt depth, cable length, lens occlusion or individual solder pad checks. |
| Balance | [Airframe](airframe.js) accounts for fitted mass, weight, arm geometry, hub and centre mass, battery and camera offsets, inertia and resonance. [Flight](physics.js) integrates three-axis translation and rotation in fixed 1/480 s steps. | Diagonal inertia and reduced vibration model. No deformable frame or fracture mechanics. |
| Propulsion | [Power](systems.js) and the [bench](garage/bench.js) share the loaded motor and battery calculation. Prop diameter, relative pitch, blade count, material, inertia, voltage, KV and load affect speed, thrust, torque and current. | Prop classes and fitted multipliers stand in for individual measured maps. Printed pitch uses a class reference. Static thrust scales with air density, revolutions per second squared and diameter to the fourth power. |
| Energy and heat | Cells, chemistry, capacity, resistance, charge, connector losses, pack temperature, board input range, accessory demand, motor load, ESC current and video heat influence power and faults. [Exposure](garage/exposure.js) integrates excess load over time. | Accelerated game thresholds. A low cell count can prevent startup without damaging a pack. High KV alone does not imply immediate failure. No cell chemistry, real discharge rating, arc or fire prediction. |
| Control and video | Radio and receiver compatibility, shared or disconnected ports, camera and transmitter pairing, power choice and antenna condition influence control, GPS or image quality. [Motor layout](garage/rotors.js) remaps actuator commands, direction and prop fit. | Logical connections and approximate link strength. No real RF, pinouts, serial traffic or ESC programming. Reversed thrust and upside-down efficiency use illustrative factors. |
| Air and water | [Atmosphere](air.js), [site preview](garage/site.js), [dynamics](dynamics.js) and [exposure](garage/exposure.js) couple density, wind, cooling, liquid film, uneven ice, surface lag, dew point, drying and ingress. Protective choices can trap heat. | The wetness and ice fractions are normalized scenario states. No resolved fluid dynamics, material-specific waterproof rating, long-term corrosion or forecast. |
| Pilot feedback | [Telemetry](telemetry.js), [lab](lab.js) and the [weather panel](scenario-panel.js) show loads, atmosphere, moisture, temperature, current, command and response. Faults identify the first simulated stop. | The displayed cause explains the game rule that fired. In a real incident several explanations might fit the same trace. |

## Measurements from the simulator

The following experiments use the configurations in [checks/flight-study.js](checks/flight-study.js). CSV rows contain synthetic measurements. A blank fault column means the trial ended without a recorded stop.

| Experiment | Scope | Result |
| --- | --- | --- |
| Selection | 51,774 disjoint item or stack pairs | Explicit choices survived the fit function. This checks inventory selection only. |
| Mass distribution | 12,528 evaluations across all frame and motor sets, with three prop and three battery choices per pair | Inertias, mass, motor speed limit and lag stayed finite and positive. This is a numerical check. Some choices repeat and many assemblies cannot fly. |
| [Bench and short throttle tests](docs/study-fit.csv) | 29 frames × 52 prop sets. Each swap keeps the rest of the suggested kit. Start from rest at 30 m, command 60% for up to 0.35 s. | 594 obstructed, 365 clear with static thrust below weight, 549 clear with at least unit thrust-to-weight. The test also checks finite state, normalized attitude and bounded commands. |
| [Weather](docs/study-weather.csv) | 29 frames × 11 conditions. Two seconds of neutral Level input from 30 m with seed 411. | In the 22 m/s case, Sprig drifted 19.07 m, Halo 18.06 m and Atlas 11.99 m. This compares short-term drift without position hold. |
| [Controlled changes](docs/study-controls.csv) | 42 trials in 12 groups. Numeric variants follow the zero-based choices in [Construction](garage/construction.js). | One wrong hand reached 178.48° of tilt. An upside-down blade reached 1.90° and reduced climb. Compare 0.03° in the matched trial. |
| Exposure | Fixed squall at idle, then separate 130-second dry video heating trials | The open model reached a wet board stop at 29.5 s. The coated and enclosed models completed 45 s. In the heating trials the enclosed transmitter reached 82.09 °C versus 80.38 °C open. These times and temperatures are synthetic. |

Airborne trials cap initial rotor speeds at what the loaded motors can deliver. A build that cannot hover begins to descend. Ground launches start from rest.

The lab also offers high wind, highland, heat, humidity, cold pack, freezing rain and squall comparisons. The cold scenario uses the editor’s minimum offset of −20 °C. The preset lab scenarios reset the map wind and offsets to make the comparisons repeatable. The short weather sweep cannot predict endurance or cumulative damage. The selected trials do not cover every possible combination of components, tunes, locations, pilot inputs and failures.

## Return settings and upstream references

[Return fields and conversions](return-profile.js) expose 10 Betaflight, 14 INAV and 12 ArduPilot settings. [Navigation](navigation.js), [map sampling](return-map.js) and the [return controller](home.js) use local game coordinates and metres internally. The editor retains the displayed firmware units. No serial connection, flash image, hardware mixer or real navigation interface is involved.

- Betaflight 2026.12.2 uses the [CLI definitions](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/cli/settings.c), [rescue settings](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/pg/gps_rescue_multirotor.c) and [autopilot settings](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/pg/autopilot.c) as references for altitude, speed and descent.
- INAV 9.0.1 uses the [settings registry](https://github.com/iNavFlight/inav/blob/9.0.1/src/main/fc/settings.yaml) for climb, altitude, heading, descent and landing options. A manual return treats failsafe-only landing as a hold.
- ArduCopter 4.6.3 uses [parameters](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/ArduCopter/Parameters.cpp), [RTL](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/ArduCopter/mode_rtl.cpp) and [waypoint navigation](https://github.com/ArduPilot/ardupilot/blob/Copter-4.6.3/libraries/AC_WPNav/AC_WPNav.cpp) for climb, cone, speed, hold and terminal height. The game uses a forward-facing yaw preset of 1 instead of the upstream default of 2.

All three profiles use an educational controller. The map scan samples a straight corridor and checks terrain, tree and building bounds. It can reject a blocked ascent. It cannot guarantee clearance in wind or around every obstacle. This differs from onboard sensing and from the original firmware state machines.

## Reproduce the checks

Use Node 24 and the dependencies listed in [CONTRIBUTING.md](CONTRIBUTING.md). The study runner rewrites the three CSVs. The full source checks also require the project's browser test dependencies.

```sh
npm ci
node --test test-flight-study.js
node checks/run-flight-study.mjs
npm run check-source
```

An isolated V8 harness passed 61 synchronous tests across the flight study, navigation, physics, workshop, garage, return and preset suites. It loaded the project's modules and Three.js source with a test adapter and used a lightweight DOM for the radio display. Separate checks exercised shop purchases, wind controls, motor assignment and comparison modes. All 342 part images were checked for distinct content and 322 × 230 dimensions. The 3D geometry checks covered 342 cards and 116 assembly stages.

The harness cannot verify Android frame pacing, WebGL rendering, touch layout or the complete browser and Node integration suite. These checks and release verification remain outstanding.

## Physics and hardware reading

These references support the mechanisms and the choice of variables. They do not validate the catalog or the game's numerical damage thresholds.

- [NASA Glenn — The drag equation](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/drag-equation/)
- [NASA Glenn — Propeller thrust](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/propeller-thrust/)
- [NASA Ames — Wind Tunnel and Hover Performance Test Results for Multicopter UAS Vehicles](https://ntrs.nasa.gov/citations/20160007399)
- [Picard et al. — Revised formula for the density of moist air](https://nist.gov/system/files/documents/calibrations/CIPM-2007.pdf)
- [Dhulipalla, Samad & Hu — Drone propeller degradation due to rainfall](https://arc.aiaa.org/doi/10.2514/6.2024-4342)
- [Drones 9 (11) — Full-vehicle investigation of propeller icing](https://mdpi.com/2504-446X/9/11/729)
- [The Innovation — All-temperature area battery application](https://pmc.ncbi.nlm.nih.gov/articles/PMC10336268)
- [DTU — Condensed water, leakage current and electrochemical migration](https://orbit.dtu.dk/en/publications/effect-of-condensed-water-layer-morphology-in-triggering-leak-cur)
- [Texas Instruments — Semiconductor and IC package thermal metrics](https://ti.com/lit/an/spra953c/spra953c.pdf)
- [maxon — DC and EC motor key information](https://maxongroup.com/medias/sys_master/8815460712478.pdf)
- [Tyto Robotics — Measuring propeller performance coefficients](https://tytorobotics.com/blogs/articles/how-to-measure-propeller-performance-coefficients)
- [UIUC — Propeller Data Site, Volume 1](https://m-selig.ae.illinois.edu/props/volume-1/propDB-volume-1.html)
- [SpeedyBee — F405 V3 BLS 50 A stack](https://speedybee.com/speedybee-f405-v3-bls-50a-30x30-fc-esc-stack)
- [SpeedyBee — F405 Mini BLS 35 A stack](https://speedybee.com/speedybee-f405-mini-bls-35a-20x20-stack)
- [Texas Instruments — Electrical overstress](https://ti.com/document-viewer/lit/html/SSZTC58/GUID-53CCC370-1AE5-4BEC-843B-EB52A4D15275)
- [DJI — O4 Air Unit specifications](https://dji.com/o4-air-unit/specs)
- [ExpressLRS — Protocol and compatibility FAQ](https://expresslrs.org/faq?h=tsnr)
- [ArduPilot — Measuring vibration](https://ardupilot.org/copter/docs/common-measuring-vibration.html)
- [ArduPilot — Magnetic interference](https://ardupilot.org/copter/docs/common-magnetic-interference.html)
