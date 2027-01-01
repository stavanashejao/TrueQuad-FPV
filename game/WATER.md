# TrueQuad FPV · Altitude, wind and water

**A small quad can win a short climb and still have less endurance.** In a controlled simulation at 2,500 m above sea level, the stock 3-inch toothpick gained 18.42 m in two seconds at 55% throttle. The 10-inch cruiser gained 9.81 m. In a separate crosswind trial the toothpick drifted 3.58 m and the cruiser 2.90 m. In five seconds of calm assisted hover they consumed 0.409% and 0.301% of their respective packs.

The numbers are virtual measurements. The size-based view and climb limits are design choices. They are unsuitable for estimating a real flight envelope, operator permissions or safe operating heights.

## What the pilot sees

- **Hangar** lists the loaners' automatic views and climb limits. **Shop → Virtual bench** shows the selected frame and camera's automatic view, even if the player currently prefers manual. Changing the propeller changes lift, load and handling while keeping the frame's class.
- **Pause → Camera → By size** uses the wheelbase to move the viewpoint towards the nose and above the centre plate. The same mount follows attitude in FPV replay. The [Three.js perspective camera](https://threejs.org/docs/pages/PerspectiveCamera.html) takes a vertical field of view. A smaller frame gets a wider view. Camera choice adds a smaller lens adjustment. A preset or slider sets manual FOV. Apply saves it. Reset or By size restores automatic selection. Old saves containing a factory angle are assumed automatic. Previously customised angles are retained where distinguishable.
- **Pause → Quick → Weather** shows local air, hover power, the effective climb limit and a six-height column of predicted wind, density and hover RPM. Before launch the column is referenced to the map datum. In flight the local surface is the reference. The column describes the air even at heights the current build cannot reach.
- **Live graph and telemetry** include elevation, height above launch versus the cap, mean versus actual horizontal wind, hover versus actual RPM, arm damage, lift offset, water elevation and breaking intensity. The controlled Physics Lab experiments can run above the outdoor gameplay cap to isolate density effects.

### Stock builds and virtual climbs

| Frame and class | Auto FOV | Climb cap | Calm | Crosswind | Wind at top | Pack left in wind |
|---|---:|---:|---:|---:|---:|---:|
| 1.6″ Tiny whoop | 107° | 60 m | 12.6 s | 13.2 s | 7.84 m/s | 98.5% |
| 3″ Toothpick | 98° | 150 m | 29.1 s | 30.1 s | 8.78 m/s | 96.9% |
| 3.5″ Cinewhoop | 94° | 200 m | 37.6 s | 39.5 s | 9.03 m/s | 94.6% |
| 5″ Recreational race | 84° | 360 m | 60.5 s | 61.9 s | 9.33 m/s | 95.0% |
| 5″ Freestyle | 84° | 360 m | 59.8 s | 61.1 s | 9.33 m/s | 94.1% |
| 7″ Long range | 76° | 560 m | 95.0 s | 97.0 s | 9.40 m/s | 91.7% |
| 10″ Large cruiser | 66° | 850 m | 140.9 s | 143.5 s | 9.41 m/s | 88.3% |

The stock shop lens in these trials had a nominal 92° game value. Loaners use the neutral lens adjustment. Other frame sizes interpolate between anchors in `envelope.js`. The 29 frames span 1.2 to 12 inches with gameplay limits from 40 to 980 m. The 5-inch racing and freestyle builds have the same nominal field of view and ceiling. Their mass, power train and handling differ.

### Three different heights

**Height above launch** is the change in vertical position since takeoff. The outdoor gameplay cap is fixed to this origin. Flying up a slope never raises it. The existing map ceilings stay at 1,600 m in Alpine Valley, 1,200 m in Red Canyon and 1,100 m on Pacific Coast, all measured from their own terrain datum. The game retains two metres below that boundary. The open practice field uses its existing 980 m boundary. The indoor gym has a physical roof.

**Height above the local surface** drives wind shear and near-ground effects. Flying out over a valley can increase this height with no climb. **Elevation above sea level** sets the atmospheric state. It is the sum of the map elevation, the altitude offset and the vehicle's world Y. A high-altitude launch already starts in thinner air. A [manufacturer's maximum takeoff altitude](https://www.dji.com/mini-2-se/specs) describes elevation and does not establish a universal height gain for an FPV frame.

**Approaching the cap.** At each 480 Hz step, the game looks ahead using upward speed and motor lag. A stopping-distance curve with a 3 m/s² design deceleration blends into a proportional speed target close to the limit. The governor only reduces positive vertical thrust requests. It accounts for tilt and converts the reduced request back into each virtual mixer's command scale. It cannot give extra lift to an underpowered quad. A final one-sided boundary removes upward velocity only if momentum or an updraft still pushes through. This last safeguard is artificial and dissipates mechanical energy. Inverted manoeuvres and extreme disturbances can reach it.

The HUD warns on approach. Fixed route targets that appear above the cap trigger a preflight warning. The check does not prove a route is flyable. Moving targets, required bank, obstacles and available energy still matter. A simulated return that needs a higher path is declined with an explanation.

## Air and propulsion

The atmosphere model uses the [NASA Glenn metric troposphere fit](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/earth-atmosphere-equation-metric/) and an ideal mixture of dry air and vapour. Temperature and pressure offsets are independent scenario controls. The [FAA helicopter handbook, chapter 8](https://www.faa.gov/sites/faa.gov/files/regulations_policies/handbooks_manuals/aviation/faa-h-8083-21.pdf#page=62) describes the density-altitude effect. That principle transfers to a quad. The performance charts of a particular helicopter do not.

For each propeller, thrust in newtons is **CT ρ n² D⁴**, and shaft power in watts is **CP ρ n³ D⁵**. Here n is revolutions per second, D is diameter in metres and ρ is density in kg/m³. Four identical intact rotors hovering in still air require **n = √(mg / (4 ρ CT D⁴))**. The displayed requirement can exceed what the motors deliver. The solver includes the installed propeller, drag, voltage drop, charge, temperature, output limits and damage. On a weak build, full throttle may still result in descent.

### Elevation study

| Class | Mass | Hover RPM at 0 m | RPM at 2,500 m | Shaft power at 2,500 m | 2 s rise | 2 s drift |
|---|---:|---:|---:|---:|---:|---:|
| Tiny whoop | 55.5 g | 33,530 | 38,136 | 6.5 W | -1.18 m | 4.76 m |
| Toothpick | 126.3 g | 14,642 | 16,654 | 12.6 W | 18.42 m | 3.58 m |
| Cinewhoop | 301.9 g | 16,347 | 18,650 | 37.8 W | 4.78 m | 4.62 m |
| Recreational race | 421.5 g | 7,971 | 9,018 | 52.0 W | 35.34 m | 2.91 m |
| Freestyle | 521.5 g | 8,867 | 10,031 | 71.6 W | 25.10 m | 3.05 m |
| Long range | 806.5 g | 8,130 | 9,358 | 104.4 W | 11.58 m | 3.11 m |
| Large cruiser | 1817.1 g | 5,980 | 6,817 | 232.9 W | 9.81 m | 2.90 m |

Rise and drift are separate trials at 2,500 m. A negative rise means the quad lost height at that input. It says nothing by itself about full-throttle capability. Comparing drift over a common time window avoids giving the larger quad a longer exposure to wind.

**Empirical correction.** Small propellers can have a measurable Reynolds-number dependence. See [Deters, Ananda and Selig](https://m-selig.ae.illinois.edu/pubs/DetersAnandaSelig-2014-AIAA-2014-2151.pdf) and [controlled multirotor experiments](https://doi.org/10.1007/s10846-021-01392-4). I used 77 static samples from five curves in the UIUC propeller database [volume 1](https://m-selig.ae.illinois.edu/props/volume-1/propDB-volume-1.html) and [volume 2](https://m-selig.ae.illinois.edu/props/volume-2/propDB-volume-2.html). At fixed geometry and rotation rate the Reynolds ratio scales with ρ/μ. The model uses [Sutherland viscosity](https://www.grc.nasa.gov/www/k-12/airplane/Images/naca1135.pdf#page=23) relative to 288.15 K and 1.225 kg/m³.

| Static sweep | Samples | CT exponent | CP exponent |
|---|---:|---:|---:|
| GWS 3 × 2 | 16 | 0.053534 | 0 |
| MI 3.2 × 2.2 | 18 | 0.101003 | 0.077949 |
| MIT 5 × 4 | 11 | 0 | 0 |
| MagF 7 × 4 | 16 | 0.171837 | −0.152631 |
| APC E 10 × 5 | 16 | 0.076148 | 0 |

The fit uses log coefficient versus log RPM. An R² threshold of 0.70 suppresses weak trends. Zero means no extra correction was selected. Reference CT and CP are multiplied by the Reynolds ratio raised to these exponents. Slopes interpolate by diameter and use the nearest endpoint outside 3–10 inches. The ratio is bounded to 0.5–1.25. This isolated density and viscosity correction leaves the existing advance-ratio curves in charge of axial flight. A square-root factor approximates changes in forced cooling.

These static sweeps varied RPM. They did not directly measure altitude, hot motors, ducted props or every shop product. Mach number, blade shape, flex and Reynolds number can covary. Extrapolation to tiny whoops, high RPM and nonmatching geometries is particularly uncertain. The coefficients are proxies, not a validation of any real product.

## Wind at different heights

The 10 m horizontal reference speed comes from map wind, the wind scale and the weather director. The neutral profile is **U(z) = U10 ln(z/z₀) / ln(10/z₀)** for z above the roughness length z₀. The surface is calm at and below z₀. The land roughness values of 0.075, 0.035 and 0.018 m model different exposures on the three fictional maps.

| Height above land | Alpine Valley | Red Canyon | Pacific Coast |
|---|---:|---:|---:|
| 2 m | 1.61 m/s | 2.93 m/s | 4.17 m/s |
| 10 m | 2.40 m/s | 4.10 m/s | 5.60 m/s |
| 50 m | 3.19 m/s | 5.27 m/s | 7.03 m/s |
| 100 m | 3.53 m/s | 5.77 m/s | 7.64 m/s |
| 300 m | 3.95 m/s | 6.40 m/s | 8.41 m/s |
| 600 m | 4.02 m/s | 6.49 m/s | 8.52 m/s |

This table uses map weather, default wind scale, zero extra shear and no gusts. It excludes obstacles and wakes. Over open water, the same 10 m reference can yield stronger near-surface flow because the surface is smoother. The solver blends the logarithm of roughness through a shoreline band to avoid a sudden force change.

- The first 100 m use the logarithmic profile with an integrated Businger–Dyer stability correction. A director-controlled synthetic stability estimate depends on sun, rain and mist. Above 100 m the gradient smoothly decays on a 100 m scale. This is a bounded game extrapolation. The surface-layer law alone is inadequate throughout the atmospheric boundary layer.
- Extra wind shear adds a user-selected m/s per 10 m up to 50 m. A negative value can weaken the wind. Firmware wind overrides take precedence when enabled. Indoor and wind-off tests suppress the field. Gusts, thermal motion, obstacle flow, ridges, canopy wakes and four individual rotor locations then determine local air velocity.
- The wind acts through relative airspeed. Body drag depends on area and density, while acceleration depends on force divided by mass. Wind does not push every frame by the same amount. The shape, ducting, controller and rotor loading also matter.
- Real wind can weaken, veer or reverse with height. Local inversions, low-level jets and mountain rotors require observations or a richer atmospheric model. These sites do not use forecasts.

References include [DTU wind shear](https://wasp.dtu.dk/support/frequently-asked-questions/wasp-faq/wind-shear-exponents), [surface-layer stability functions](https://journals.ametsoc.org/view/journals/apme/36/10/1520-0450_1997_036_1416_iosfci_2.0.co_2.xml), [NREL wind data](https://www.nrel.gov/docs/fy14osti/60429.pdf#page=29) and [NOAA training on shear and inversions](https://www.weather.gov/media/zhu/ZHU_Training_Page/Met_Tutorials/Meteorological_Techniques.pdf#page=78).

## Water from the mountains to the coast

**Generation and propagation.** Wind transfers momentum to the surface. Its strength, duration and unobstructed distance over water influence the wave field. The simulation evolves a wind vector with a short memory of 3, 2 or 7 seconds, independently of the render frame rate. Eight directional components redistribute energy as the wind turns. Pacific Coast also has two incident swell components of 49 m and 29 m wavelength. They survive local calm conditions. Inland lakes settle to flat water in calm conditions.

The dispersion calculation uses **ω² = (gk + σk³/ρ) tanh(kh)**, with k in radians per metre, depth h in metres, gravity 9.81 m/s², surface tension 0.072 N/m and water density 1,000 kg/m³. Group velocity is dω/dk. The source relations come from MIT's [gravity wave notes](https://ocw.mit.edu/courses/8-04-quantum-physics-i-spring-2013/b5df068bbb4f0747ecc5e079da574e40_MIT8_04S13_ps2_sol.pdf#page=1) and [capillary waves lecture](https://ocw.mit.edu/courses/18-357-interfacial-phenomena-fall-2010/229785489c81648500f89044a97c0e51_MIT18_357F10_Lecture19.pdf#page=2).

**Wind fetch.** The [US Army Corps of Engineers Homer study, appendix A](https://www.poa.usace.army.mil/Portals/34/docs/civilworks/publicreview/HomerNavImprovements/AppendixAHydraulicsandHydrology.pdf?ver=sSEVPJU5ZJYacJ3umNm2KQ%3D%3D#page=47) gives a worked example. With U10 of 15.39 m/s and 25,100 m of fetch the unbounded calculation reproduces about 1.30 m significant wave height and a 4.10 s peak period. See also [NOAA on wind, fetch and duration](https://www.weather.gov/media/marine/SeaState.pdf#page=4).

The effective fetches are 610, 245 and 8,200 m, chosen per map. The represented wind sea is capped at 0.17, 0.12 and 0.36 m significant height respectively. Energy weights use the [four times RMS convention](https://downloads.psl.noaa.gov/BLO/Air-Sea/bulkalg/writeups/coare26_rev/bulk_alg_rev2c.pdf#page=24). Fixed directional bins, limited bandwidth, short time constants and synthetic wind exposure keep it usable on mobile. A distant storm and several hours of wave growth are outside this model.

**Shore and spray.** In shallow water the swell slows and its wavelength shortens. The solver preserves frequency while computing local wavenumber, and uses group velocity to approximate shoaling. A 128-entry table integrates phase along an idealised 1:8 beach. The terrain under each sample supplies depth. A breaking scale of about 0.78 times water depth limits wave growth, with a shallow swash transition and a final ±0.65 m displacement clamp. Foam, spray and surf audio react to breaking. See [USGS coastal processes](https://pubs.usgs.gov/circ/1417/circ1417.pdf#page=74) and the [USACE Elim study](https://www.poa.usace.army.mil/Portals/34/docs/civilworks/reports/Elim/ElimAppendixCHydraulicsandHydrology.pdf?ver=ODKbjL7WniFvwFC-CsOzFQ%3D%3D#page=185). There is no overturning mesh, fully resolved run-up, sediment transport or inundation.

**Wind back onto the quad.** [Taylor and Yelland](https://journals.ametsoc.org/abstract/journals/phoc/31/2/1520-0485_2001_031_0572_tdossr_2.0.co_2.xml) relate roughness to wave steepness. The game uses the fetch estimate to bound z₀ between 0.00002 and 0.012 m. Near the water, surface velocity plus wind across the slope adds a vertical perturbation with an exp(−kz) envelope, bounded to ±2 m/s and tapered out by 10 m. The envelope is an approximation informed by [wave-coherent airflow research](https://journals.ametsoc.org/view/journals/phoc/aop/JPO-D-23-0144.1/JPO-D-23-0144.1.xml). It uses a common centre sample and a first-order hub offset. It omits gradients of the shoaling table and does not solve two-way turbulent fluid dynamics.

**Optics and game integration.** Water normals, rain rings, shallow sand, angle-dependent Fresnel reflection, wavelength-dependent extinction, hull wakes and rotor disturbance share the local surface. Per-map extinction colours are art-directed. Reflection quality follows the existing quality tier and mirror cache. An adaptive grid concentrates geometry near the camera and attenuates distant displacement. The 2D fallback remains a navigation display. The boat schedule, low-flight scoring, contact, telemetry and recorded weather history use the same clock and water field. Old recordings without wave history fall back to recorded local wind. See [NASA ocean colour](https://science.nasa.gov/blogs/earth-expeditions/2022/11/21/nasas-s-mode-mission-sea-ing-through-rainbow-colored-glasses/), [NASA ocean optics protocols](https://oceancolor.gsfc.nasa.gov/files/resources/docs/technical/protocols_ver4_voliii.pdf#page=51) and [GPU Gems on real-time water](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models).

## Remaining fidelity gaps

| Area | Implemented and tested | Still approximate |
|---|---|---|
| Blade loading | Eight radial stations and 16 azimuths estimate the first moment of lift. Crossflow shifts the effective thrust lever, affecting roll and pitch. A cached table avoids integration on every tick. | [Blade element theory](https://ntrs.nasa.gov/api/citations/20100031158/downloads/20100031158.pdf#page=63) with synthetic taper, helical twist and bounded lift. No moving-blade CFD. |
| Frame damage | Closing speed, effective contact mass, lever, restitution, shielding and previous wear drive damage at four roots. Damage persists, affects motion and can be repaired. Replay retains each corner. | [FAA composite damage guidance](https://www.faa.gov/media/83006#page=136) motivates residual strength. Thresholds are synthetic. There is no laminate or crack-front solver. |
| Hardware | [DJI O4](https://www.dji.com/o4-air-unit/specs) and Pro use the separate modeled transmitter and camera masses. Racing-mode minima are 20/24 ms and 15/19 ms with Goggles 3/N3 respectively. [HDZero Freestyle V2](https://docs.hd-zero.com/vtx-summary) uses 22.3 g and an updated power model. | Quoted minima are conditional. The camera mass split uses differences between listed assembly weights. RF, codec, heat, power interpolation and firmware profiles remain educational models. |

## Verification and reproduction

- **408 automated tests passed** with the production web build and integration checks. The suite covers the simulator, menus, camera, telemetry, old recordings, repair persistence and input paths. The web build still reports large JavaScript chunks.
- **14 full climbs** used a level, dry pad at the sea-level datum and full upward stick in Level mode. The wind trial used 6 m/s at 10 m, with no added gusts, no route obstacles, no link failures and no pilot correction. Success required reaching within 0.5 m at under 0.6 m/s vertical speed. All reached that band. The controlled launch fixture prevents penetration of the pad. This test does not prove a return flight, valid radio coverage or a real service ceiling.
- **116 separate approaches** started 15 m below the cap at 7 m/s upward. The 29 frame presets ran through Level and the three manual firmware paths. Every case braked, remained below its limit and descended at least 2.35 m during the following second. Peak vertical speed in the final metre was 1.21 m/s or less. None required the hard stop in these trials.
- **105 short flights** used seven classes, five initial elevations and three independent tests. The initial position was 30 m above flat ground. The harness shifted the map datum to 0, 1,000, 2,500, 4,000 and 5,500 m initial elevation. These are atmospheric test points, not climb permissions. The tests used five seconds of assisted hover, two seconds at 55% throttle in Acro, and two seconds at neutral trim with 6 m/s reference crosswind. Noise and gust settings were held fixed.
- **4,524 bench checks** used every frame and prop combination with other parts at defaults at three elevations. At each elevation, 594 had interference and 914 had clearance. Of those with clearance, 365, 422 and 474 had static thrust below weight at 0, 2,500 and 5,500 m. This is a fresh-pack calculation before protection or damage. Clearance alone does not imply component compatibility.
- **462 wind samples** span three maps, seven weather states, two surfaces and eleven heights. **3,456 shader samples** exercised the actual vertex height function over terrain at three wind vectors and three times. Maximum absolute differences from the CPU were 0.0264 mm, 0.0220 mm and 0.1164 mm on Alpine, Canyon and Coast. These are numerical agreement checks at sampled points. Interpolation between vertices, reduced distant geometry and the physical model itself introduce other errors.
- **Touch browser checks** used Chromium with software WebGL at 800 × 360 and 360 × 780. A DJI O4 camera fixture on the toothpick saved 99° automatic, 45° manual and restored 99° automatic, selected 24 ms and opened the wind profile. Separate fixed cameras rendered all three parks. The included surf clip was rendered frame by frame.
- **Timing** used 60 simulated seconds per family with a 1,200-box obstacle fixture in Node. The 95th percentiles for batches of eight 480 Hz physics steps were 2.00, 1.45 and 1.05 ms for Betaflight, INAV and ArduPilot. The longest batch was 31.96 ms. These exclude drawing, Android input and display. A physical device is still needed to measure sustained 60 or 120 Hz.

Run from the project root with the existing web dependencies. Optional research and screenshot scripts use Python 3 with NumPy, Playwright and Chromium. The Reynolds script downloads public UIUC sweeps if missing. Gameplay itself needs no research services.

```sh
npm run verify
node checks/altitude-study.mjs build/air
node checks/climb-study.mjs build/air
node checks/ascent-study.mjs build/air
node --expose-gc checks/flow-stability.mjs
python3 checks/reynolds.py build/props
CHROMIUM=/usr/bin/chromium python3 checks/air-camera.py build/ui
CHROMIUM=/usr/bin/chromium CAPTURE_ENTRY=checks/water-views.js python3 checks/fixed-ultra.py build/views
CHROMIUM=/usr/bin/chromium WATER_CLIP=1 CAPTURE_ENTRY=checks/water-views.js python3 checks/fixed-ultra.py build/frames 2
```
