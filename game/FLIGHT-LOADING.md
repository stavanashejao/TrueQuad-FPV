# Flight loading and contact study

These are controlled simulations. The static motor tests below inform shaft speed. No instrumented crash, material coupon or matching flight log was used to validate the wear percentages or descent rates. Use this study for the game only.

## Why the toothpick felt heavy

The workshop applied the same loaded fraction of no-load RPM across very different motors. With thrust proportional to RPM squared at fixed prop and air density, a modest RPM error can make a substantial difference. [Loaded fractions](flight-loading.js) now use one published static point per small motor family. This uses the motor on the build, even if it moves to a different frame.

| Motor family | Static test | RPM | Loaded / (KV × V) |
|---|---|---:|---:|
| [F1204](https://www.ligpower.com/product/f1204-fpv-motor.html) | 5000 KV, 12.09 V, GF2540 | 32,065 | 0.530 |
| [F1303](https://www.ligpower.com/product/f1303-fpv-motor.html) | 5000 KV, 11.70 V, HQ3018 | 34,651 | 0.592 |
| [F1404](https://www.ligpower.com/product/f1404-kv4600-fpv-motor.html) | 4600 KV, 15.64 V, GF3016 | 40,053 | 0.557 |
| [P2207](https://www.ligpower.com/product/p2207-v3-fpv-motor.html) | 1750 KV, 24.8 V, P49436 | 33,011 | 0.761 |

The 1604 extrapolates the 1404 point. Other workshop families retain 0.76 as a rough reference. Matching the P2207 point does not establish its accuracy for other builds. Prop load, density and voltage sag still vary. Loaner motors use the same calibration since 1.19.

## Releasing the throttle

**Hover trim** returns a spring stick to the estimated receiver input for hover. The previous calculation sent the required mixer fraction straight to the receiver. The virtual receiver could then remove part of it through its low-end threshold or expo. For example, the stock Quill with Betaflight needs about 34.6% above idle at 100 m in still air. With a 1050 µs threshold that takes about 37.9% of receiver travel. In a four-second test from a stationary hover, that change reduced height loss from 12.73 m to 0.17 m in version 1.18.

The [trim calculation](tuning/mixer.js) works backward through the configured steady response at setup and retune. It uses the closest input on stepped curves and leaves the live filters alone. A saturated build may lack enough thrust to hover. Acro and Horizon keep manual throttle. Returning to trim cannot instantly stop an existing descent or compensate for tilt, sag or lost lift. **Zero** and **Midpoint** retain their explicit mappings, and a held throttle stays where you leave it.

**Level** requests vertical speed. A lower mass per effective drag area and smaller props give finer descent control and a quicker response to excess sink. Extra damping acts only on the unwanted downward speed. It leaves return-to-home speed commands alone. The stock INAV racer preset uses less roll and pitch D to avoid a surge after descent. Custom gains are preserved.

Run `node checks/throttle-release.mjs > docs/throttle-release.csv` to repeat the [87 frame and controller combinations](docs/throttle-release.csv). Each starts three separate flights in still air at 100 m. The first uses centered Acro Hover trim for four seconds. The second measures time and height lost after a one-second full cut when the pilot commands 35% of the travel above trim in Acro. The third holds full down in Level for one second and records the next two seconds after release. All ended the Level test upright with less than 0.01 m/s of vertical speed.

| Stock Betaflight build | Four-second hover loss | Extra drop after Level release | Manual recovery time | Manual recovery drop |
|---|---:|---:|---:|---:|
| Midge 1.6″ | 0.25 m | 0.50 m | 0.75 s | 2.66 m |
| Quill 3″ | 0.29 m | 0.65 m | 0.51 s | 2.05 m |
| Halo 3.5″ | 0.35 m | 0.57 m | 0.57 s | 2.22 m |
| Vortex 5″ | 0.24 m | 2.09 m | 0.30 s | 1.39 m |
| Kestrel 7″ | 0.24 m | 2.04 m | 0.50 s | 2.35 m |
| Atlas 10″ | 0.32 m | 2.28 m | 0.59 s | 2.94 m |

## Full throttle cuts

Gravity stays the same. Lower mass for a given drag area means greater deceleration from air resistance. The Midge falls slowly but has less thrust in reserve than the Vortex, so it can still take longer to pull out of a dive.

[Free-fall wind tunnel work](https://publications.rwth-aachen.de/record/974988/files/974988.pdf#page=11) distinguishes freely spinning and fixed propellers and shows a strong dependence on attitude. [Faessler et al.](https://arxiv.org/abs/1712.02402) discuss velocity-dependent rotor drag in quadrotor flight. The tunnel vehicles and their freely turning rotors differ from small FPV builds at powered idle. The following coefficients are game estimates.

For four nominal three-blade rotors the maximum extra drag area is 95% of the smaller of reference vertical body CdA and total swept area. It scales with fitted diameter squared, blade count and remaining intact prop area. The guard factor is 0.75. Added battery mass does not enlarge the prop discs. The axial force scales with dynamic pressure, fades with horizontal and induced flow and only applies to powered spinning rotors. A locked prop is covered by the base drag model. There is no freely windmilling shaft solver.

Run `node checks/flight-loading.mjs > docs/flight-loading.csv`. The [156 runs](docs/flight-loading.csv) use 29 frames plus 10 guard variants, stock virtual Betaflight, no wind and a fresh state at 120 m for each command. The columns give static bench estimates, vertical rise at half manual throttle after 2 s, downward speed 3 s after zero manual throttle, downward speed after 2 s at full Level descent and horizontal speed after 3 s forward in Level.

| Stock frame | Rise (m) | Cut (m/s) | Level descent (m/s) |
|---|---:|---:|---:|
| Midge 1.6″ | 5.23 | 8.91 | 2.39 |
| Quill 3″ | 13.47 | 10.09 | 2.86 |
| Halo 3.5″ | 10.98 | 9.40 | 2.51 |
| Vortex 5″ | 34.45 | 13.90 | 7.03 |
| Kestrel 7″ | 20.77 | 12.89 | 6.59 |
| Atlas 10″ | 19.54 | 14.56 | 6.99 |

## What absorbs the impact

[Air75 II](https://betafpv.com/products/air75-ii-brushless-whoop-frame), [Pavo Femto](https://betafpv.com/collections/frame/products/pavo-femto-brushless-whoop-frame) and [AOS Cine35](https://shop.iflight.com/AOS-Cine35-V5-Frame-Kit-Pro2297) illustrate polypropylene, PA12 with carbon and carbon guards. The material selections in the game are synthetic. A flexible polymer ring can absorb a glancing hit and spring back. A stiff laminate can transmit shock or delaminate internally. [Hexcel's repair guide](https://www.hexcel.com/wp-content/uploads/2026/01/Composite_Repair.pdf) discusses composite damage and [Protolabs' PA12 data](https://www.protolabs.com/services/3d-printing/plastic/nylon/pa12-black/) illustrates processing-specific properties. Neither gives a universal break speed.

| Assembly | Representation |
|---|---|
| Midge and other tiny whoops | Stock molded polypropylene body and guards |
| Cinewhoops | Carbon chassis with PA12 duct, carbon ring or foam over PA12, by design |
| Toothpicks | Open carbon by default. Optional PA12 ducts or carbon rings change mass, drag, clearance and protection |
| Other frames | Open carbon, with configurable lightweight, reinforced and polymer alternatives |
| Props and drive | Polycarbonate, glass-filled or flexible nylon blades. Aluminium motor bell and steel shaft, bearing wear proxy |
| Battery, camera and boards | Top LiPo or Li-ion pack, forward glass and polymer camera, central FR-4 and copper stack, rear video unit. Exposure and mounting dominate the lumped shock model. No individual solder joints or glass crack solver |

[Contact](contact.js) resolves the relative normal velocity and rebound against each surface. [Damage](damage.js) projects the surface into body space, includes angular velocity at each hub and distributes tied loads. [Arm sections](fracture.js) use effective mass, compression and bending work, previous wear and layup. [Material response](impact-materials.js) estimates mean local deceleration as v²/(2 × stopping distance × 9.80665), in g, following [constant-deceleration stopping kinematics](https://ntrs.nasa.gov/api/citations/19700001337/downloads/19700001337.pdf#page=118). This estimate uses assumed flex and surface travel. It cannot predict peak acceleration, IMU readings or exact fracture locations. First contact is inferred from orientation and leading hubs.

Damage starts at the yield energy of each part and rises smoothly to failure. The solver still handles every bounce. A second light contact below 6 m/s at the same corner within 140 ms adds no further wear. Intact guards take scuffs and absorb blade loads until incident energy exceeds remaining capacity. A crushed ring can expose a blade on a later hit. Foliage causes a small scuff per pass. Electronics fail by local shock, which depends on the mount. These strengths are game estimates.

Run `node checks/impacts.mjs > docs/impact-study.csv`. The [impact data](docs/impact-study.csv) cover 39 assemblies × 4 directions × 4 surfaces × 5 speeds, from fresh hover each time. Wear is the maximum percentage per part group. The stop column reports a part failure that leaves the quad unable to fly. Flight modes can impose other objectives.

Across 624 cases at each speed, the maximum exposed prop wear was 1.573% at 3 and 5 m/s, from spinning blades that scrape. Every protected blade remained intact in these cases. No motor, arm or frame was damaged at either speed. The maximum guard wear was 1.214%. At 9 m/s 40 of 624 cases left the quad unable to fly, at 14 m/s 176 and at 20 m/s 460. One 9 m/s left-side strike against a hard surface gave the stock Quill 59.28% wear on the leading props. With PA12 ducts the same strike produced 31.195% guard wear and no prop wear. At 14 m/s the duct failed and the prop lost 44.241%. These represent a single synthetic load case, not universal speed limits.

## Video checks around launch

Run `node checks/near-video.mjs > docs/near-video.csv`. The [path table](docs/near-video.csv) samples the default launch in all 39 parks. Each ray starts at the game's receiving point 1.6 m above the mat, extends 20 m horizontally and uses a level, undamaged, cool transmitter with a 25 mW simulation request. There are 16 equally spaced directions per park. Endpoints below ground are excluded. The remaining endpoints include positions behind or inside scenery. These tests isolate the link model. They do not fly a route or measure real equipment.

Columns 0–7 correspond to UNIFY PRO32 HV, Rush Tank, O4, O4 Pro, Avatar HD V2, Freestyle V2, Whoop Lite and Avatar Mini V3 game profiles. Values are rounded picture quality percentages. The two analog profiles retain a gradual fade. Short-range compensation decreases with distance and is disabled at pit power or when switched off. Thin overlapping obstacles at close range cost less than several full building crossings. Dense walls, terrain, antenna damage, overheating, incompatible parts and supply interruptions can still remove the picture. RC reception uses a separate budget.

The sweep retained 603 paths across 39 parks. Of those, 498 crossed no modeled obstacle or ridge. Their minimum rounded quality was 97% analog and 100% digital. Seven of 105 obstructed paths fell below 30% on at least one video model. The sweep does not cover every speed, antenna angle or installation. Separate tests bank the quad 90° into an antenna null and check thin rails, pit mode, supply cutouts and full obstructions.
