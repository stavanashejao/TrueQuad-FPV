# Weather, time and component failures

## Run a flight

1. Open **Hangar → Weather director**, or tap the light and wind reading under the map name. Choose **Adaptive AI**, **Fixed weather** or **Seeded sequence**. **Map settings** keeps the original map lighting and wind. Selecting a static light preset also switches the director off.
2. Pick a starting condition and hour. For a sunset flight, try **Passing rain**, **17:00** and **300×**. The light will reach sunset in 12 seconds of flight. The clock and scheduled faults stop while paused and while waiting for the first control input.
3. Try **Open field** or a mapped landscape. In the air, open **Pause → Quick → Weather**. The conditions panel shows wind, air temperature and pressure. The heading indicates where the air is moving, in degrees clockwise from north. Expand **Director decisions** for the last eight choices. Apply changes to resume from your existing position.
4. In Free Flight, choose **Pause → Quad & air → Damage & repairs**. Pick a rotor, a fault and a delay. Choose **Apply practice fault**, go back and resume. Only one pending fault runs at a time. You can cancel it or repair in-flight wear. Your configured front-left starting fault remains until you change it in Quad tuning.
5. Open **Plot** or **Pause → More → Telemetry replay**. Compare motor commands, shaft speed, rotor thrust and vibration in the same time window. Rotor numbers run clockwise from the front left, then front right, rear right and rear left. Orange indicates lost propeller or motor effectiveness in the replay.

Weather preferences are local to the device. Mid-flight weather edits restart the schedule and save the selected settings for the next flight. The indoor gym excludes outdoor weather. New physical impacts can be disabled independently of deliberate fault drills. Restarting clears accumulated damage, incident history and pending drills. Challenges support collisions but exclude intentional faults and mid-flight repairs.

![A simulated passing shower around Oeschinen Lake at dusk](docs/views/shower.png)

*Oeschinen Lake. In-engine view using ©swisstopo and Copernicus terrain data. [Source credits](public/THIRD-PARTY.txt)*

## Compare identical inputs

In **Physics Lab → Guided experiments**, choose **A bent propeller**, **Motor failure** or **A passing shower**. Make a prediction and select **Run controlled pair**. The exercise resets both profiles to the selected frame's defaults. The same control inputs drive A and B. Only B gets the event. The scenario menu can also use your own two profiles, so check other differences before interpreting the result.

With the synthetic Halo 3.5″ at default settings, the following readings illustrate two distinct failures. The event occurs at 0.600 s in each 2.5-second replay. The first post-event sample is one solver step later.

| Front-left rotor | First sample, RPM | First sample, thrust | At 0.700 s, RPM | At 0.700 s, thrust |
| --- | ---: | ---: | ---: | ---: |
| A, healthy | 16,793 | 0.771 N | 16,784 | 0.770 N |
| B, bent prop | 16,793 | 0.493 N | 19,209 | 0.646 N |
| B, motor failure | 15,964 | 0.696 N | 1,487 | 0.006 N |

The bent prop initially generates less force at the same speed. As the controller compensates, RPM rises. A motor failure removes the drive and the shaft coasts down. Both can produce a roll disturbance. RPM and command traces help tell them apart. These numbers are synthetic and depend on the model and initial conditions.

## How conditions change

The local director uses weighted rules and a seeded random stream. It runs offline and has no account, remote inference service, forecast feed or control over pilot inputs. Flight time drives the clock. The time scale only accelerates the day and night cycle. The weather interval is measured in seconds of active flight.

| Mode | Behavior |
| --- | --- |
| Adaptive AI | Uses the map category and sunlight to weight conditions. It avoids immediate repeats and discounts the previous pattern. It checks for sustained saturation or steep bank, charge below 18%, significant rotor damage and clearance below 1.2 m. Under those conditions it favors a return to fair weather. |
| Seeded sequence | The starting pattern, seed and interval determine the sequence independently of workload. Repeat the same aircraft settings, pilot inputs, map and starting position to reproduce the trajectory. |
| Fixed weather | Keeps one pattern with a time-varying, spatially sampled wind field. Select **Frozen** to hold the solar hour. |
| Map settings | Restores the chosen static sky and base map weather. Other wind, hardware and controller settings still apply. |

The six fronts are synthetic. Each has a mean wind scale, directional shift, turbulence, gusts, vertical flow, temperature and pressure offsets, moisture, mist, rain and thermal strength. Front changes blend over six simulated seconds. The wind field samples the body and each rotor hub. Existing shear, wind scale, manual gusts and shelter remain in effect. Disabling the wind field suppresses all of these flows. Moisture, temperature and pressure influence density and the powertrain's ambient temperature.

Daylight follows an idealized 24-hour cycle with sunrise at 06:00 and sunset at 18:00. Terrain, vegetation, reflections, fog, scene lights and wind-driven rain share the simulated environment. The sky panorama is tinted. On Balanced and High the shadow map updates after a change of about 5.7° in light direction. Eco omits that pass. Reduced-motion preferences hide rain streaks. The weather system does not model local astronomical tables, a meteorological fluid solver, rain ingestion, water damage or wet-surface friction.

## What damage means

The collision solver uses a rigid-body impulse and an approximate contact plane. The body-frame normal identifies the leading hubs. A flat hit can affect multiple corners. Closing speed includes angular motion at each hub. A hub closing at 2.5 m/s or less receives no new wear. Above that threshold a bounded game rule uses squared hub speed, proximity, rotor speed, exposure and guard integrity. The constants in [damage.js](damage.js) are synthetic. Hard impacts above the existing 16 m/s flight cutoff still end the run.

- Propeller loss scales aerodynamic lift, torque, drag and rotor inertia. Partial loss excites vibration at the affected shaft speed. A fully lost prop leaves the shaft and hub spinning with no blade thrust.
- Motor wear reduces drive authority, slows response, adds friction and changes heating. Full failure drives the speed target to zero. Controller requests remain visible on a separate channel.
- Guard wear reduces protection on later side strikes. Frame wear changes the resonance and vibration response. Repairs restore component effectiveness while keeping the current attitude, momentum, charge, motor temperatures and replay.
- Chipped, bent and broken prop drills remove 14%, 36% and 100% of remaining modeled prop effectiveness. Motor wear and failure remove 35% and 100% of remaining drive authority. The displayed percentage is a model variable. It cannot predict the percentage of material lost or whether a real part is safe.

The simulator approximates blade loss and component wear without a fracture solver, exact blade contact geometry, flying debris, detailed winding faults or measured failure thresholds. It cannot assess real aircraft safety. See [flight physics](FLIGHT-STUDY.md), [coverage](COVERAGE.md) and [validation](TESTS.md).
