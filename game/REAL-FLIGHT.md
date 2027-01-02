# Closer to real flight · 1.19

A tick of the simulator still takes 1/480 s. What happens inside it changed. This page lists the new behavior, where its numbers come from and what remains a game estimate. No flight log or crash test of a matching quad was available.

## Power

| Part | Now | Source or check |
|---|---|---|
| Loaner motors | Pull as hard as the matching shop build. The Vortex 5″ peaks at about 1,230 gf per motor | [P2207](https://www.ligpower.com/product/p2207-v3-fpv-motor.html), [F1404](https://www.ligpower.com/product/f1404-kv4600-fpv-motor.html), [F1204](https://www.ligpower.com/product/f1204-fpv-motor.html) bench tables |
| Props at speed | Thrust fades to zero near the prop's pitch speed, then the prop brakes | UIUC curve shape, extended |
| Top speed in Acro | 145 km/h Vortex 5″, 151 km/h TrueQuad 5″, 113 km/h Kestrel 7″, 114 km/h Atlas 10″, 77 km/h Quill 3″, 69 km/h Halo 3.5″, 57 km/h Midge | [Level flight in still air](docs/top-speed.csv) |
| Disarm | Rotors coast down | Prop and bell inertia |
| LiPo voltage | Drops fast from full, holds a plateau, falls off a cliff near empty | [Rested voltage table](https://www.circuits-diy.com/tools/lipo-voltage-to-charge-percentage-estimator) |
| Cell resistance | Grows as the pack gets smaller | Game fit |
| Long full throttle | Heats and sags the pack. It no longer burns out within two seconds | Game fit to one-minute bench currents |

## Air

- Rotation damping depends on frame size, rotor speed and air density. It fades on a disarmed quad, which rocks and tumbles as it falls.
- Air pushes on the body in a side slip, so a fast sideways slide needs a little correction.
- Gusts follow a random spectrum. Free flights get new gusts each time. Time Trials and missions repeat the same air so runs stay comparable.
- A dead quad settles between its flat and edge-on terminal speed, 24–26 m/s for the Vortex 5″. In still air it never gains energy. See the [energy trials](docs/energy-balance.csv).
- The climb limit is off. Turn it on under **Settings → Quad & air**.

## Crashes and landings

- Damage follows impact energy against the strength of each part. There is no special speed at which a quad suddenly breaks. Mass counts.
- Ground is grass, dirt, sand, snow, gravel, wood, asphalt, concrete or rock, by park and place. Each has its own give, bounce, grip and wear.
- Feet, prop tips, battery and top plate all touch the ground. The quad tumbles to rest on its real outline.
- A spinning blade that scrapes the ground chips and kicks the quad sideways. A broken prop shakes harder than a chipped one. A bare hub runs smooth.
- **Land, disarm, arm and take off again.** The flight continues until you tap **Finish flight** or press Enter.
- Upside down, tap **Flip over** or press **T**. Two motors spin in reverse and push the quad over, like turtle mode. Blades wear if they dig in.

The [impact data](docs/impact-study.csv) cover 39 assemblies, 4 directions, 4 surfaces and 5 speeds. Break speeds are game estimates.

## Firmware

- Gyro filters run several times per physics step and motor noise reaches the gyro. Too little filtering with high D heats the motors.
- An idle set too low can stall a motor in a falling recovery. A wrong motor direction setting spins the quad out.
- New pilots start on Betaflight. Existing saves keep their controller.
- ArduPilot Acro also holds its attitude, as Copter does by default. Set `ACRO_OPTIONS` to rate loop only to switch that off.

| Key | Mode | Throttle | On stick release |
|---|---|---|---|
| 1 | Acro | Manual | Keeps its attitude |
| 2 | Level | Climb speed | Levels and brakes. A game assist |
| 3 | Horizon | Manual | Levels. Full stick flips |
| 4 | Angle | Manual | Levels and keeps coasting |
| 5 | Altitude hold | Climb speed | Levels, holds height, drifts with the wind |
| 6 | Position hold | Climb speed | Stops and holds its spot. Needs a GPS |

## View

| Setting | Default | Choice |
|---|---|---|
| Lens | Real FPV lens. Squeezed corners, same vertical view | Flat |
| Picture shape | Full screen | 16:9 or 4:3 |
| View in Level modes | Fixed to the quad | Steady horizon |

Damaged props bend the picture into jello, line by line, at the shaft frequency. Flat leaves it out. The curve eases on very wide screens so the middle stays sharp.

**Activities → Race gates** switches park circuits to 1.52 m (5 ft) square gates, the [MultiGP](https://www.multigp.com/?p=99) opening. Records are shared with the larger park gates.

The sun rises in the east and sets in the west. Its path follows the latitude of the place behind each park and the season you pick under **Weather**.

## Rotor wash on the surroundings

`parks/wash.js` holds one air jet that plants, dust, snow, leaves, cloth and water all read. Visual only.

- Speed comes from momentum theory (a 700 g five-inch at hover: about 15 m/s just below the rotors), then falls with distance like a free round jet: about 8 m/s at 2 m and 4 m/s at 4 m.
- The jet follows the tilt of the quad, trails behind in fast flight, drifts with the wind and stops at roofs.
- At the ground it turns into a sheet running outward that slows with radius.
- Each surface has its own starting speed: snow 2.6 m/s, dirt 4, sand 4.5, water spray 8. Rain holds dust down.
- Loose leaves are simulated one by one (`parks/leaves.js`). Plants ring down in about a second.
- Only the player's own quad makes wash. The game has no rival quads.

## Sticks

- New pilots, and saves still on the old defaults, use radio-style sticks: the throttle stays where you leave it and runs from 0% at the bottom to 100% at the top. Change it under Controls.
- The stick starts where your thumb lands, so a tap does not move the throttle. Full roll and full pitch fit together.
- Centering the sticks puts a radio-style throttle at the bottom on the ground and at hover in flight.

## Still open

- Past `horizon_limit_degrees` Betaflight Horizon stops leveling. Roll or pitch the rest of the way yourself. INAV and ArduPilot recover by themselves.
- Measured on no Android phone. The lens copies the finished picture once per frame. Select Flat if the frame rate drops.
- A steady hover lasts 12–14 minutes on the Vortex 5″ before the pack reaches 20%. Its motors give 4.2 gf/W near 230 gf, where the P2207 bench shows 4.0. Expect shorter real flights, because pilots climb, turn and race.
- Crash strength, gust strength, jello size and prop scraping are estimates.
- Generic reference tunes still oscillate on some frames. The fitted presets do not. See [response experiments](RESPONSE.md).
