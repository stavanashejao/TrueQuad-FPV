# What the flight model gets right and where it breaks down

These 1,260 trials use the game’s simulation code. They test physical limits, repeatability and differences between configurations. They do not measure the feel of a physical quad. Apart from the limited [comparison with four flight logs](RESPONSE.md#independent-log-checks), there is no paired real-aircraft ground truth for these builds. Treat all temperatures, currents, damage and response figures below as virtual measurements.

| Trials | Reproduce with the project dependencies installed | Raw results |
| ---: | --- | --- |
| 511 | `node flight-study.js docs` runs 14 scenarios for each of 7 frames and 5 controllers, plus 3 unpowered drops per frame | [Flight and damage](docs/flight-trials.csv) |
| 378 | The same command varies 7 frames, 3 video setups, 3 loads, 2 airspeeds and 3 temperatures | [Thermal bench](docs/thermal-trials.csv) |
| 56 | The same command varies roll control on 7 frames with 8 configurations | [Tune sensitivity](docs/tune-trials.csv) |
| 315 | `node response-study.js > docs/response-study.csv` varies 7 frames, 5 profiles, 3 axes and 3 stick amplitudes | [Step response](docs/response-study.csv) |

The archived flight series uses TrueQuad, two Betaflight versions, INAV and the Copter game preset. The step series swaps TrueQuad for the Copter reference. The [flight study](FLIGHT-STUDY.md) covers units and aerodynamic assumptions. [Tests and device limits](TESTS.md) are separate from these parameter sweeps.

See the [additional realism audit](REALISM.md) for real-log motor errors, controller coverage and tree contacts.

## Flight, wind and failures

Free-flight tests start at 120 m with the floor moved out of reach. The solver advances at 480 Hz. The strike test applies a single 9 m/s normal impact with 1 m/s tangential velocity, then integrates the response in free space. This isolates the contact impulse from subsequent bounces. Fault cases introduce a single fault at 0.2 s. Hover and fault cases have level assistance. The other trials use rate control.

| Test | Observation | Interpretation |
| --- | --- | --- |
| Drop from rest for 1 s with zero rotor speed and drag disabled | All seven frames at standard mass and 30% more mass fell 4.903325 m and reached 9.80665 m/s down. | Matches `g t² / 2` and `g t`. The test also checks zero accelerometer specific force. |
| Restore air resistance | Drops shrank to 4.316–4.750 m. The 301.9 g Halo fell 4.417 m. | Drag opposes descent. In contrast, zero throttle starts with spinning rotors, residual thrust and idle control. |
| Two-second assisted hover | All 70 standard and heavy cases stayed within 1 cm vertically. | This checks the calculated hover initialization in still air. It would overstate real pilot precision. |
| 0.25 s full throttle on Halo with TrueQuad | At 301.9 g the quad gained 0.825 m and reached 7.49 m/s up. At 392.47 g it gained 0.606 m and reached 5.57 m/s. | More mass lowers acceleration for similar thrust. The controller also encounters drive limits. |
| 6 m/s crosswind for 1 s | Median horizontal displacement was 0.813 m. Halo with TrueQuad moved 1.244 m. | The air-relative velocity changes drag. Separate gust tests include fluctuating wind and a pulse over 1.5 s, so distances are not a matched-duration comparison. |
| Descent at the ideal induced velocity for 80 ticks | With no lateral motion the median peak wake score was 95.6%. Adding lateral speed at 1.25 times induced velocity reduced it to 10.1%. | Lateral movement helps leave the modeled wake. This is an exposure score, not a percentage of thrust lost or a prediction of vortex ring onset. |
| Halo with TrueQuad and one affected rotor | Peak body rate over 0.6 s was 51°/s for the bent prop, 89°/s for the bearing fault and 303°/s for a motor stop. The strike produced 560°/s. | Asymmetric thrust and contact torque disturb the attitude. Peak rate combines all three axes. Damage fractions and contact impulses use synthetic material properties. |

The drop checks use [NASA Glenn’s vacuum model](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/free-fall-without-air-resistance/) and [fall with drag](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/falling-object-with-air-resistance/). The [wake model](wake.js) approximates induced flow and recirculation. It does not resolve individual blade vortices.

## Controller response

On the Halo 3.5″ with the virtual Betaflight 2026.12.2 profile, a 48% roll pulse commands 171.84°/s. Each row starts fresh. A dash means the response never met the settling criterion during the pulse. See [measurement definitions and all three axes](RESPONSE.md).

| Change from reference | Rise ms | Overshoot | Settling ms | RMS tracking error °/s |
| --- | ---: | ---: | ---: | ---: |
| Reference | 18.75 | 22.74% | 127.08 | 18.13 |
| Lower P | 66.67 | 33.42% | — | 40.34 |
| Higher P | 14.58 | 66.70% | — | 28.75 |
| Zero D and D Max | 16.67 | 70.74% | — | 41.73 |
| Zero feedforward | 27.08 | 17.52% | 91.67 | 21.60 |
| Zero I | 18.75 | 21.87% | 110.42 | 17.83 |
| Slower gyro filter | 18.75 | 40.68% | 227.08 | 22.60 |
| Extra processing and sensor delay | 16.67 | 82.62% | — | 61.12 |

The first crossing can be fast even as overshoot worsens. Removing I slightly reduces average error here but raises residual body rate from 0.11 to 2.85°/s. A single score would miss that trade-off. A gain change, filtering and delay can produce similar symptoms. Compare their individual traces in **Pause → Response test**. Some Copter reference runs remain unstable on the smaller frames. The game preset is a distinct starting point. These comparisons do not establish firmware equivalence.

## Power and heat

The previous voltage feedback could alternate between large and small currents under sustained throttle. The [electrical solver](systems.js) now evaluates shaft load and acceleration energy together with terminal voltage before committing one motor update. Each trial uses the same previous rotor state. The high-voltage solution satisfies `U (Uoc − U) = R P(U)` when feasible. At the maximum-power boundary the pack is limited. The per-channel ESC ceiling is quasi-static and does not constrain every transient. Large current peaks are particularly uncertain. In the Atlas 10″ TrueQuad test the largest voltage change between adjacent steps in the last quarter of the full-throttle trial was 0.021 V. The [regression](test-flight-systems.js) also checks charge, voltage drop and feasible power balance across all seven builds.

Open **Pause → Thermal test** or **Hangar → Thermal test**. The separate bench uses the same electrical and heat equations with a fixed rotor operating point every 50 ms. It runs for up to 180 s or until depletion. Hover fixes nominal hover RPM subject to available drive. High load uses 78% drive. The airflow control changes cooling without integrating aircraft motion, PID or aerodynamic loading. On the flight Ready screen the electronics consume power and heat up with stopped motors. Pausing freezes the live state. The first stick input starts the existing airborne scenario at its initial rotor speeds.

For each thermal node, `C dT/dt = Q − K (T − Tamb)`. The exact update per constant interval uses heat input in W, conductance in W/K and thermal capacity in J/K. The pack dissipates `I²R`. The ESC draws idle power and receives a share of each rotor’s conversion loss capped at that loss, using `I²Rbridge + 0.008 I U` as an estimate. The remaining conversion loss heats the motor. Video heat uses electrical input less modeled radiated power. Conductance depends on part size, airspeed and approximate rotor airflow. The model has no detailed enclosure, thermal contact, phase current or chemistry simulation.

**Halo with the simulated O4 option at 30.04°C ambient**. All six runs lasted 180 s. These values are peak temperatures in °C.

| Load | Air m/s | Hottest motor | ESC | VTX | First heat limit |
| --- | ---: | ---: | ---: | ---: | --- |
| Powered idle | 0 | 30.04 | 31.98 | 87.67 | 49.05 s |
| Powered idle | 10 | 30.04 | 30.57 | 46.84 | None |
| Hover | 0 | 37.06 | 33.11 | 67.23 | None |
| Hover | 10 | 34.13 | 31.52 | 46.02 | None |
| High | 0 | 56.83 | 39.75 | 61.73 | None |
| High | 10 | 47.87 | 35.62 | 45.59 | None |

The stopped motors stay at ambient while the transmitter heats up without propeller cooling. Under high load the motor losses grow, while more air reaches the transmitter. Across the matrix 139 of 378 runs reached a modeled heat limit. Limits start above 68°C for video power, 70°C for motor speed and 85°C for ESC authority. The video choices are Unify-class analog at 25 or 1,000 mW and the O4 game option. All limits, cooling coefficients, heat capacities and video loads are illustrative. **None are manufacturer thresholds or safe operating temperatures.**

[Saemi, Whitson and Benedict’s wind-tunnel measurements](https://www.mdpi.com/2226-4310/11/5/401) motivate airflow-dependent cooling. [Texas Instruments](https://www.ti.com/lit/an/slyt664/slyt664.pdf) describes MOSFET losses. [DJI’s O3 low-power guidance](https://support.dji.com/help/content?customId=en-us03400007240&documentType=artical&lang=en&paperDocType=paper&re=US&spaceId=34) illustrates the idle problem for a different product. None supplies calibration for these virtual parts.

## Device-dependent effects

The wake signal and thrust relative to weight control pulse strength and timing. The model emitted 35 wake cues in the 35 vertical wake trials and 8 in the 35 lateral trials. Hover produced none. Crosswind produced 10, so an isolated cue cannot diagnose a vertical wake. The CSV counts requested cues before driver filtering. Impact speed and actual damage events override weaker pulses. Actuator output stays outside the physics loop. See [phone and gamepad settings](README.md#flight-vibration) for device limits.

The [midnight comparison](docs/views/night.png) uses the same scene and time as the [earlier view](docs/views/night-before.png). Night visibility changes the rendered light and shadow response only. Real Android display contrast, haptics, sustained frame rate and perceived flight feel still require physical testing.
