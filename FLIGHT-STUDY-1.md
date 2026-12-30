# What makes a quad feel real?

## Flight study for TrueQuad FPV, edition 1

The first thing to try is **Hangar → Halo 3.5″ → Quick comparison → Lift in a bank**. Both craft start at the same throttle. One is level and the other is banked 60°. At that instant, only half of the banked quad’s thrust points up. It accelerates downward at about 4.90 m/s² while accelerating sideways at about 8.49 m/s². The pilot can feel this as a loss of height in a fast turn. Switch to **Acro → Hold** to experience the effect yourself. Level mode adds assistance.

The simulated Halo weighs about 3.09 N on Earth. At a mass of 315 g it needs about 0.772 N from each rotor to hover upright in still air. The virtual 315 g, 155 mm diagonal, 4S pack, 25 ms motor response and 172 Hz frame resonance are assumptions. No specific production cinewhoop was measured. None of the comparisons validates a physical aircraft, a tuning profile or a safe operating limit.

## Experiments on the Halo

These numbers come from the game’s equations. Run `node experiments.js` to reproduce them. The initial center is 20 m above the local origin with 500 m base altitude unless varied. The pack starts full. The bench isolates effects by turning off the default gusts, gyro noise and frame excitation. The roll step uses Acro and half stick. The voltage comparison uses the assisted climb command. The wake trials start at 6 m/s downward, use the same Acro trim and seed, and average 96 consecutive samples. The radio row evaluates the display function. Printed decimals are for reproducibility.

| Experiment, A then B | Virtual measurement | A | B |
| --- | --- | ---: | ---: |
| 315 g and 378 g | Hover RPM per rotor | 17122.234 | 18756.468 |
| 20 m and 2,020 m above sea level | Hover RPM per rotor | 16714.301 | 18437.774 |
| Standard temperature and 20 °C warmer | Hover RPM per rotor | 17122.234 | 17713.206 |
| Normal lag and 60% more lag | Absolute roll rate at 25 ms, rad/s | 1.248 | 0.897 |
| Normal lag and 60% more lag | Absolute roll rate at 83 ms, rad/s | 3.454 | 3.737 |
| Still air and 5 m/s crosswind, Acro | Downwind drift after 2 s, m | 0.000 | 3.167 |
| Hover and full climb | Voltage after 0.3 s, V | 16.696 | 16.614 |
| Vertical and moving at 8 m/s laterally | Mean wake exposure in first 0.2 s, % | 82.957 | 7.083 |
| Open view and ridge at 400 m | Video indicator at 5.8 GHz, % | 82.920 | 0.000 |
| Idle descent and full power, Acro | Vertical speed after 1 s, m/s | -7.768 | 15.148 |
| Half roll and half pitch sticks | Absolute rate at 250 ms, °/s | 160.734 | 160.749 |
| Half roll and half yaw sticks | Absolute rate at 250 ms, °/s | 160.734 | 96.742 |

At 25 ms, motor lag delays the roll. At 83 ms, extra lag lets angular speed build longer before opposing motor torque takes effect. A late peak and slow initial response can occur together. Look at the entire time course before judging a change.

The crosswind result above uses distributed rotor drag, density correction and local hub flow. The earlier single-body drag model had estimated 1.62 m. The sensitivity to these model choices illustrates why even a repeatable result needs validation against flight data.

## What the research changes

* **NASA Ames measured complete multicopters.** Russell and colleagues varied wind, rotor speed and orientation on five vehicles, measuring forces, moments and electrical power. A static thrust number alone cannot describe forward flight. This game uses body-relative airflow and separate motion at each rotor. [NASA Ames wind-tunnel and hover tests](https://ntrs.nasa.gov/citations/20160007399)
* **ESA explains drag during descent.** Its CanSat experiments relate the balance between weight and drag to area, shape and terminal velocity. The simulator tests a limiting case against the analytical falling-body equation. A parachute’s drag coefficient would be inappropriate for a quad. [ESA CanSat parachute design](https://cansat.esa.int/wp-content/uploads/2023/09/T10_Parachute_Design_EN.pdf#page=14) [NASA Glenn, falling with air resistance](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/falling-object-with-air-resistance/)
* **ISRO describes simulation and test as distinct steps.** Its PraVaHa overview describes resolving conservation equations for flow fields. The LEX series varied initial conditions and wind during testing of a winged vehicle. I used those sources for the distinction between a real-time reduced model, high-fidelity flow computation and physical validation. No launch-vehicle coefficients enter the quad model. [ISRO PraVaHa](https://www.isro.gov.in/PraVaHa.html) [ISRO LEX series](https://www.isro.gov.in/ISRO_Completes_RLV_Technology_Demonstrations_RLV-LEX3.html)
* **Small-rotor studies provide the directly relevant measurements.** The University of Illinois publishes static and wind-tunnel sweeps. I fitted the game’s propeller curves to those tables. The RotorPy paper gives a basis for decomposing air loads into body drag, rotor drag and flapping moments. Research on the Zurich NeuroBEM dataset shows why measurements of all four motor speeds and aircraft motion are valuable for residual errors that simple equations miss. [UIUC Propeller Database](https://m-selig.ae.illinois.edu/props/propDB.html) [Folk, Paulos and Kumar, RotorPy, §II](https://arxiv.org/pdf/2306.04485#page=2) [University of Zurich NeuroBEM](https://rpg.ifi.uzh.ch/NeuroBEM.html)

## 1. Weight, inertia, lift and falling

Mass determines how strongly a given net force accelerates the aircraft. Weight is a force. Add 20% mass and the required hover thrust rises by 20%. If the thrust coefficient and air density stay constant, rotor speed must rise by the square root of 1.2, or about 9.5%. Dropping a heavier craft does not increase gravitational acceleration. With the same drag area, drag decelerates the heavier one less at the same airspeed. [NASA Glenn, thrust and weight](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/thrust-to-weight-ratio/)

The engine integrates `m a = R Fbody − m g up` at 480 steps/s. R is the orientation from a normalized quaternion, and world Y points up. With an upright body, no powered rotors, still air and a constant drag area, the analytic speed downward is `v∞ tanh(gt/v∞)` with `v∞ = sqrt(2mg/(ρ Cd A))`. The automated test checks both speed and distance after one second. During gameplay, idle motors still rotate. A throttle cut starts a motor spin-down, so the first moments differ from an unpowered drop.

Real falling drag also changes with attitude, propeller windmilling and shape. The game uses a diagonal drag-area approximation, with larger resistance along the axis normal to the frame. It does not resolve individual free-spinning blades or a deforming airframe. [Wind-tunnel and CFD study of free-fall drag](https://link.springer.com/article/10.1007/s13272-023-00702-w)

## 2. Roll, pitch, yaw and balance

Moving mass outward at fixed total weight increases rotational inertia. In the simplified model a 30% increase in mass radius multiplies each principal inertia by 1.69. The same torque now produces about 59% of the original initial angular acceleration. Test **Rotational inertia**. An actual offset camera or battery may change each principal axis by a different amount.

A rotor at displacement r contributes `r × F`. Unequal left and right thrust produces roll. Front and rear thrust differences produce pitch. Yaw comes from unequal aerodynamic torques of counterrotating propellers and from reaction to their angular acceleration. During simultaneous movements the solver subtracts the body coupling term `ω × Jω` and includes the signed rotor angular momentum. The implementation uses diagonal body inertia with simplified angular damping. It omits off-diagonal inertia products. [RotorPy equations 1–9](https://arxiv.org/pdf/2306.04485#page=1) [Quadrotor propeller modeling](https://arxiv.org/abs/2010.08806)

A 5 mm lateral shift in the Halo center of gravity produces about 0.0154 N·m of roll moment at hover thrust before correction. The **Center of gravity** trace shows the transient. A rate loop may counter the torque and still leave a residual angle. A centered Acro stick requests zero body rate. A Level stick additionally asks the outer controller to restore attitude and slow drift.

## 3. Propeller measurements and what they cover

The model uses diameter D in metres, speed n in revolutions per second and air density ρ in kg/m³. Positive axial airspeed here means the hub moves through the air in its thrust direction. The advance ratio is `J = Vaxial/(nD)`. Thrust is `CT ρ n² D⁴`, shaft power is `CP ρ n³ D⁵`, and aerodynamic reaction torque magnitude is `CP ρ n² D⁵/(2π)`. [UIUC measurements and definitions](https://m-selig.ae.illinois.edu/props/propDB.html)

For each propeller the intercept comes from the highest measured static RPM. A least-squares quadratic in J fits the slope and curvature for positive J up to 0.45. Separate RPM sweeps were excluded from fitting. The table reports the root-mean-square **coefficient errors** against those excluded points. All coefficients are dimensionless. These figures say nothing directly about flight-path accuracy.

| Test propeller and its use | Original data | Independent check | Points | CT RMSE | CP RMSE |
| --- | --- | --- | ---: | ---: | ---: |
| Micro Invent 5 × 4, three blades, Vortex proxy | [Static](https://m-selig.ae.illinois.edu/props/volume-2/data/mit_5x4_static_0362rd.txt) · [6,057 RPM fit](https://m-selig.ae.illinois.edu/props/volume-2/data/mit_5x4_0366rd_6057.txt) | [5,053 RPM](https://m-selig.ae.illinois.edu/props/volume-2/data/mit_5x4_0365rd_5053.txt) | 6 | 0.003444 | 0.002602 |
| Micro Invent 3.2 × 2.2, two blades, scaled Halo proxy | [Static](https://m-selig.ae.illinois.edu/props/volume-2/data/mi_3.2x2.2_static_0519rd.txt) · [20,051 RPM fit](https://m-selig.ae.illinois.edu/props/volume-2/data/mi_3.2x2.2_0544rd_20051.txt) | [16,025 RPM](https://m-selig.ae.illinois.edu/props/volume-2/data/mi_3.2x2.2_0542rd_16025.txt) | 15 | 0.004446 | 0.001949 |
| Master Airscrew G/F 7 × 4, Kestrel proxy | [Static](https://m-selig.ae.illinois.edu/props/volume-1/data/magf_7x4_static_2911cm.txt) · [6,998 RPM fit](https://m-selig.ae.illinois.edu/props/volume-1/data/magf_7x4_2915cm_6998.txt) | [6,020 RPM](https://m-selig.ae.illinois.edu/props/volume-1/data/magf_7x4_2914cm_6020.txt) | 10 | 0.004317 | 0.000391 |

Reproduce the fits with `python3 prop_fit.py` and NumPy. The script fetches nine public text tables. The installed game already contains the coefficients and makes no such requests.

The game clamps the curves outside the fitted advance range, handles the descending wake separately and scales dimensions to the fictional quad. The rendered three-blade props are illustrative. Blade count, stiffness, duct geometry, Reynolds number and tip speed can differ markedly from the test rigs. The pitch slider scales coefficients and loaded RPM heuristically. The game has no measured reverse-flow curves. It cannot predict exact thrust at high advance ratio, inverted descent or outside the test RPM range.

## 4. Propwash, vortex rings and asymmetric loads

**Propwash is the air set in motion by the propellers.** A wake usually travels away from the disks. Vortex ring state is a particular flow regime involving recirculation. A rapid descent, strong vibration or roll wobble by itself cannot establish that a vortex ring formed. An experiment on a quad observed substantial changes in attitude near the hover induced speed. Smaller rotor tunnel tests show that the descent rate at the minimum thrust and the fluctuation magnitude vary with prop geometry. [Quadcopter descent experiments](https://www.sciencedirect.com/science/article/pii/S1877750325000055) [Shetty and Selig, AIAA 2011-1254, pp. 6–8](https://m-selig.ae.illinois.edu/pubs/ShettySelig-2011-AIAA-2011-1254-LRN-VSR-Props.pdf#page=8)

In hover an ideal actuator disk gives `vi = sqrt(T/(2ρA))`. It is a useful velocity scale. Recirculation violates the simple one-way flow assumption. Johnson’s NASA report studies a parametric extension for real-time simulation. Its rotorcraft tests are informative about the regimes of descent and are not measured thresholds for this small quad. [NASA TP-2005-213477](https://ntrs.nasa.gov/citations/20060024029)

The simulator uses the following reduction.

1. Determine each hub’s relative motion using translation, body rotation crossed with hub offset, and local wind. One side of a rolling aircraft can be rising while the other falls.
2. At 120 Hz, each rotor sheds a wake sample with position, disk normal, local wind, age and estimated induced speed. Each sample persists for up to 0.25 s. It is carried down and sideways by the modeled air motion. Memory allows different recent paths to produce different loads at otherwise similar states.
3. A circular filament approximation samples signed inflow from other rotors. The axial contribution uses midpoint quadrature of the regularized Biot–Savart integral. On the axis, with core radius zero, the result must match `ΓR² / [2(R² + z²)^(3/2)]`. Outside the disk the induced axial velocity can reverse sign. The simulator tests both. The circulation strength, spreading rate, entrainment and smoothing are illustrative. It uses no real-time fluid grid. [Vortex filament formulation](https://ir.cwi.nl/pub/32491/32491.pdf#page=3) [Twin rotor wake measurements](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/effects-of-rotorrotor-interaction-on-the-wake-characteristics-of-twin-rotors-in-axial-descent/1FAEF4FA6E110BE857DA9A6609F8739F)
4. The local descent envelope and overlap with recent packets drive a smoothed, bounded exposure state. It alters the mean and variability of disk thrust. A separate seeded noise sequence gives unsteady forcing. A 100% reading describes the internal envelope. It cannot be converted to a probability of VRS, a thrust-loss fraction or an accident risk.

**A discriminating experiment.** In Physics Lab, choose Vertical wake. Keep rates, PID gains and geometry fixed. Disable wake effects in B and inspect both the wake and angular-rate channels. Then repeat Moving descent. If the difference largely disappears, the modeled wake is a contributor. Persistent oscillation can also result from actuator delay, filtering, saturation, or the gyro responding to vibration. Compare target and actual rate before drawing a conclusion.

## 5. Air around objects and terrain

An aircraft drifting with the air has little relative airspeed even at significant ground speed. A stationary craft in a wind has the opposite condition. The game subtracts the wind vector before transforming airspeed to the body frame. At fixed yaw, a crosswind acts partly across the body. Rotating the craft changes which exposed area and which disks meet that flow. Anisotropic drag always opposes motion relative to air. It can increase kinetic energy relative to the ground when the wind accelerates the quad. [RotorPy §II.B](https://arxiv.org/pdf/2306.04485#page=2)

The weather model samples the gust field at **each hub**. A wind gradient can produce torque through unequal rotor loads. The model includes selectable mean direction, shear, pulse, unsteady eddies, vertical wind, a thermal centered near the start, and a simplified lee region near the closest wall. A fixed geometry in the Wind corridor scenario isolates the shelter term. Indoor gym overrides outdoor wind. The open field has a prevailing wind. Real obstruction wakes depend on shape, upstream conditions and stability. [FAA Aviation Weather Handbook](https://www.faa.gov/sites/faa.gov/files/FAA-H-8083-28A_FAA_Web.pdf#page=244)

The near-ground, wall and ceiling effects are separate smooth approximations. A floor changes wake development. A ceiling changes inflow to a rotor. A partial boundary can change the balance across the frame. The game samples local vertical offsets across the four hubs and a nearest side boundary. It does not solve pressure around intersecting walls. [Ground effect in multirotors](https://onlinelibrary.wiley.com/doi/full/10.1155/2017/1823056) [Near-boundary tests](https://proceedings.vtol.org/81/test-and-evaluation/effects-of-near-boundary-flight-on-quadrotor-performance-and-inflow)

Forward motion can change induced flow and blade loading. The game uses a small bounded transverse correction and a separate frame shadow. It uses no helicopter-specific transition speed. A duct can alter both static lift and drag, depending on shape, clearance and incidence. The simulation applies a small synthetic correction on the guarded frames. Its size and sign are assumptions. A protective ring need not perform like an airfoil duct. [FAA Helicopter Flying Handbook ch. 2](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/helicopter_flying_handbook/hfh_ch02.pdf) [NASA ducted fan wind-tunnel experiment](https://ntrs.nasa.gov/citations/20050009943)

Air density uses a standard tropospheric lapse and pressure approximation, modified by user offsets. For relative humidity, the simulator evaluates the saturation-pressure formula in Appendix A and uses partial pressures for a dry-air and vapor mixture. It omits real-gas corrections. Very cold or high-altitude scenarios may extrapolate beyond the reference range. [NASA atmosphere equations](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/earth-atmosphere-equation-metric/) [CIPM paper hosted by NIST](https://www.nist.gov/system/files/documents/calibrations/CIPM-2007.pdf#page=5)

## 6. The electrical and mechanical chain

The motor constant relates no-load angular speed to voltage. Torque, motor inertia, electrical losses and the propeller load determine what speed can be achieved and how fast. In the simulator KV is inferred from each profile’s assumed loaded speed and a synthetic load factor. It sets a voltage-dependent limit. A first-order ESC stage and different spin-up and braking time constants control the transient. Shaft torque and change in rotational kinetic energy enter the power budget. Individual motor gains, bearing loss, efficiency and thermal response are adjustable. No phase currents or ESC switching are resolved. [Maxon motor constants](https://support.maxongroup.com/hc/en-us/articles/360005873794-Motor-constants) [Motor delay identification](https://arxiv.org/abs/2404.07837)

A published dynamometer experiment used a 14-inch carbon propeller with a 530 RPM/V motor. It reports its measurement procedure and operating conditions. It is evidence for how to test motor and propeller efficiency together. Its motor constants are excluded from the 3.5-inch profile. Small-quad test work from Illinois also illustrates the difficulty of measuring low torque. [Experimental hover efficiency study](https://www.mdpi.com/1996-1073/12/2/261) [Deters et al., micro quad propulsion testing](https://m-selig.ae.illinois.edu/pubs/Deters-et-al-2018-AIAA-Paper-2018-4122.pdf#page=7)

Battery voltage at the terminals is the synthetic open-circuit curve minus an instantaneous resistive drop and a lagged polarization drop. Current is determined on the high-voltage branch of the electrical power balance. Coulomb counting updates charge. Load reduction restores voltage faster than the pack state of charge changes. A bounded iterative solve evaluates the rotor demand at trial terminal voltages within each step. Only the final candidate advances the drive. Demand above the electrical maximum trips the power limit. The model caps pack current there but does not solve individual phase currents or enforce an exact power allocation under overload. [Thermal trials](VALIDATION.md) cover powered idle, motor and ESC losses, video heating and forced cooling. Derating is synthetic. Do not interpret temperatures as motor or battery safety predictions. [UAV battery equivalent-circuit research](https://www.mdpi.com/2504-446X/9/4/247)

## 7. Sensing, control and what the pilot sees

A stationary IMU supported against gravity senses about 1 g upward. During ideal unpowered free fall it senses near zero specific force, even as ground-relative downward speed increases. Compare **Accelerometer** and **World acceleration**. The simulator adds noise, bias, delayed samples and filtering. Its accelerometer is an observer. The Level helper uses ideal pose and velocity and therefore omits attitude-estimation error.

The TrueQuad rate command passes through delay, deadband and an educational cubic expo curve. The [optional versioned models](tuning/README.md) provide five configurable rate laws and a separate filter and PID path. P responds to instantaneous rate error, I accumulates persistent error, D opposes changing measured motion, and feedforward responds to a changing command. When a motor would saturate, the mixer shifts collective lift first and compresses differential authority if necessary. Integral protection limits continued accumulation. This can change altitude while keeping the requested rotation closer to target. The control names refer to Betaflight 2026.12.2 concepts. The implemented coefficients, scales, filtering and loop timing are simulator choices. [Official rate code](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c) [Official PID code](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/flight/pid.c)

A forced, damped mode represents the frame. Twelve substeps per physics step plus prefiltering reduce aliasing before sampling. The vibration plot analyzes the modeled vibration input to the gyro with a Hann window. Its highest observable frequency is 240 Hz. Higher harmonics can still fold into the band. A peak at a plotted frequency cannot identify a particular damaged part. [Experimental frame dynamics](https://dergipark.org.tr/en/pub/ems/article/1685031) [Vibration and propeller faults](https://hiperlab.berkeley.edu/wp-content/uploads/2019/10/2019-Real-time-vibration-based-propeller-fault-diagnosis-for-multicopters.pdf)

The receiver display uses free-space attenuation and a synthetic penalty if terrain blocks the sampled line of sight. The result is a visual indicator with a fictional scale. There is no modulation, multipath, antenna pattern, fading or real control link. The video delay buffers poses. Blur is a display approximation. Neither changes simulated forces. [ITU-R P.525](https://www.itu.int/rec/R-REC-P.525/en) [ITU-R P.526](https://www.itu.int/rec/R-REC-P.526/en)

## 8. What would establish a real match?

1. Define the aircraft, configuration, environment, permitted maneuvers and error tolerances before comparing traces.
2. Obtain independently measured mass, three principal inertias, CG, wheelbase, duct clearance, thrust and torque maps versus inflow and RPM, motor step response, pack impedance, exact propellers and logged controller timing. Existing bench records and synchronized historical logs can be analyzed offline. No connection to aircraft is part of this software.
3. Separate fitting data from entirely withheld packs, conditions and maneuvers. Compare signed bias, RMS errors and response timing on all three axes. Use external pose measurements for translation. Check current, voltage, rotor speeds, disturbance spectra, wind direction and repeatability as well.
4. Report uncertainty over operating conditions and failures outside the supported range. Document independent review and an explicit acceptance decision before any high-consequence use. The current evidence supports educational comparisons. It does not establish training suitability. [NASA modeling and simulation standard](https://standards.nasa.gov/sites/default/files/standards/NASA/B/1/NASA-STD-7009B-Final-3-5-2024.pdf#page=29)
