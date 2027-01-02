<img src="public/icon192.png" width="76" align="right" alt="Orange TrueQuad drone">

# TrueQuad FPV – Real Physics Drone Simulator

## Build it. Tune it. Fly it.

**[Download Android 1.21](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21.apk)** · [Altitude, wind and water](WATER.md) · [Video and radio](RF-MODEL.md) · [Explore the parks and performance tests](PARKS-DEVELOPMENT.md) · [1.12 missions and race circuits](FLIGHT-PARKS-1.12.md)

Skim the surf in a 3″ toothpick. Fly the same stretch in a 10″ cruiser. Watch the shoreline change in the lens, feel the crosswind on the climb and check the battery after the turn.

**How many props will you break before you nail that gap?**

You’re lined up under Summit Bridge. A gust pushes you wide. You clip a branch and the picture starts to shake. Is it a chipped prop or a problem with your tune?

Here, you can afford to find out.

**TrueQuad FPV** is a free, open-source first-person view drone simulator for Android and the web. You choose the parts, tune the flight controller, and fly the quad you just built. When something feels wrong, you can pause, read the flight data, and find out why.

[![Android 1.21 APK downloads](https://img.shields.io/github/downloads/stavanashejao/TrueQuad-FPV/v1.21/TrueQuad-FPV-1.21.apk?label=Android%201.21%20downloads&color=ff7518)](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21.apk)

**[Download Android 1.21](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21.apk)** · [First flight](#android-download) · [Run the latest source](#run-the-web-version-from-source) · [Join the project](CONTRIBUTING.md)

## Chase the train. Dive the falls. Land on a moving ferry.

| Alpine Valley · 4 × 4 km | Red Canyon · 5 × 5 km | Pacific Coast · 6 × 6 km |
| --- | --- | --- |
| [![Train on Summit Bridge](docs/parks/train.jpg)](docs/parks/train.jpg) | [![Kiln Works in the late afternoon](docs/parks/industrial.jpg)](docs/parks/industrial.jpg) | [![Ferry approach](docs/parks/ferry.jpg)](docs/parks/ferry.jpg) |

Choose **Activity → Signature flights** and open a briefing. Try the practice line with extra time and no lasting wear. When you have a clean run, check the footage under **Pause → More → Flight film**. These pictures use fixed cameras in the game renderer with the HUD hidden.

## One quad, ten scenes

![A ten-scene tour of TrueQuad FPV from the flight menu and assembly bench to tuning, three flights and the repair shop](docs/views/tour.gif)

<details>
<summary>Browse the ten stills at your own pace</summary>

[Menu](docs/views/alpine-valley.jpg) · [Workshop](docs/views/workshop.png) · [Stack](docs/views/stack.png) · [Tune](docs/views/tuning.png) · [Flight HUD](docs/views/hud-options.png) · [Launch](docs/views/launch.png) · [Alpine Valley](docs/views/alpine-flight.jpg) · [Red Canyon](docs/views/canyon-flight.jpg) · [Pacific Coast](docs/views/coast-flight.jpg) · [Repairs](docs/views/repairs.png)

</details>

## Flight parks

![TrueQuad FPV Flight parks menu with Alpine Valley selected, the Halo 3.5-inch quad in Level mode and Free Flight ready to start](docs/views/alpine-valley.jpg)

**Alpine Valley · Free Flight** — Find Summit Bridge and Mirror Lake at your own pace. Try the same turn in Level and Acro to feel how releasing the sticks changes your flight.

| Red Canyon · Time Trial | Pacific Coast · Water Rush |
| --- | --- |
| [![Red Canyon menu at sunset with Time Trial selected](docs/views/red-canyon.jpg)](docs/views/red-canyon.jpg) | [![Pacific Coast menu at midday with Water Rush selected](docs/views/pacific-coast.jpg)](docs/views/pacific-coast.jpg) |
| Fly through ten gates in order. Arm and raise throttle to start the timer. | Skim 350 m over the water below 5 m while keeping your speed above 18 km/h. |

All six classic modes remain in each park alongside the new flights and circuits. Watch for small flocks crossing the sky. Your device’s reduced motion setting stills the preview and menu animations.

## Why does the same turn feel different on two quads?

We’ve spent many hours studying flight mechanics, aerodynamics, wind, and real flight logs to answer questions like that. A heavier battery adds energy, but it also adds mass. Where you mount it changes the balance of the frame. Now try arresting a dive just above the river.

The simulator calculates motion **480 times per simulated second**. Your sticks request a manoeuvre. The controller reacts to gyro feedback, the motors take time to spin up, and the props produce thrust and torque. As the quad moves, the air it meets changes too.

| Try this | Watch for this |
| --- | --- |
| Fly a 3.5-inch ducted cinewhoop, then a 5-inch freestyle quad | How quickly each rolls, brakes, and settles after a turn |
| Descend straight down, then repeat with forward speed | How crossing your own propwash changes the wobble |
| Repeat a line in still air and a crosswind | How far you drift and how much bank it takes to hold the line |
| Leave the quad powered at idle, then take off | How airflow changes the cooling of the virtual motors, ESC, and video transmitter |

See the [Fawkes flight replay](STICK-REPLAY.md) for recorded stick commands, estimated hardware and measured rotation errors.

Try **Physics Lab → Rotor studies** in the development source to compare moving blades and explore a measured motor curve. Select **Downwash pass** for a paired flight experiment. The [research report](RESEARCH.md) covers the seven simulation goals, test results and remaining gaps. The [earlier validation report](EVIDENCE.md) covers the first changes after Android 1.14.

We compare the math with [repeatable flight trials](FLIGHT-STUDY.md) and [public Blackbox recordings](RESPONSE.md). Our [realism audit](REALISM.md) shows where the model agrees with measurements and where it still falls short. If you can explain a difference, we’d love to see your experiment.

## From an empty workbench to your first clean line

**1. Start with the frame.** Spend unlimited development credits in **Shop**. Pick a frame and geometry, match motors and propellers, choose a battery and stack, then fit a camera, video transmitter, receiver, and lights. Rotate your build in 3D. Check the weight before you buy.

**2. Give it a tune.** Choose a virtual **Betaflight**, **INAV**, or **ArduPilot Copter** controller. Open **Tune** and try a roll. Rates change what your thumb asks for. PID gains, feedforward, and filtering change how the quad follows that request. Open **Plot** to see both traces. The [coverage table](VIRTUAL-SYSTEMS.md) explains which of the 1,301 editable controls affect flight, instruments, or other simulated systems.

**3. Fly your own way.** Start in Level with touch controls or a [Bluetooth gamepad](#bluetooth-gamepad). Switch to Acro when you’re ready to manage the attitude yourself. Chase a gate time in Red Canyon, skim Pacific Coast, or thread the gaps in [Alpine Valley](#flying-the-landscapes).

**4. Crash. Inspect. Repair.** A brush with a branch can nick a blade. A harder hit can damage a motor or frame. Tap **Damaged** next to your quad on the main menu. Tap a worn part in Repairs to replace it, then try the same line. Did the vibration disappear?

**5. Test your theory.** In **Hangar → Physics Lab**, fly two virtual setups side by side through the same inputs and disturbances. Change one thing. Compare the traces. The tuning coach suggests what to look for and leaves the decision to you.

TrueQuad uses educational controller models. It cannot flash or control an aircraft. Keep experimental tunes in the simulator.

### Your first takeoff

![The quad on the mat in Alpine Valley with a GPS-equipped build](docs/views/launch.png)

Choose an M8 or M10 under **Shop → Control → GPS**. The quad starts on a circular mat with your pilot standing behind it. Watch satellites appear. **Tune → GPS** can require a fix before launch. The default allows immediate flight. Open sky helps, buildings and trees can cost you reception. A compass-equipped module unlocks the compass tape in **Tune → OSD**. Drag it into place, apply and save.

Tap **Arm**, press **B** on the keyboard or use **LB** on a standard gamepad. Raise throttle to take off. **Disarm** cuts motor power, including in the air. A disarmed airborne quad falls and tumbles. After a landing the flight goes on, so you can arm again. Tap **Finish flight** or press Enter to end it. Upside down, tap **Flip over** or press **T**. With the button hidden in Tune → OSD → Flight HUD, open Pause to find the same control.

Tap **RTH**, press **G** or **D-pad up**, or select **Return to Home** in Pause. With a good fix, the quad climbs, returns and descends toward launch height. Watch for trees and structures. Move a stick or tap **Cancel** to take over. Loss of fix interrupts the assist.

Under **Tune → GPS**, the three virtual controller profiles have different [return settings](FLIGHT-STUDY.md#return-settings-and-upstream-references). A map scan checks the route and can raise the return altitude or reject a blocked climb. Keep watching for obstacles and drift. It uses virtual coordinates only. Indoor practice and builds without a GPS have no return assist.

## Android download

**[Download TrueQuad-FPV-1.21.apk](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21.apk)** · [Release notes](https://github.com/stavanashejao/TrueQuad-FPV/releases/tag/v1.21) · [SHA-256 checksums](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21-SHA256.txt) · [Matching source ZIP](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.21/TrueQuad-FPV-1.21-source.zip)

**New in 1.21** · [Firmware screens, clear flight view and picture menus](#what-changed-in-android-121).

Swipe the Flight parks row or use its arrows to browse all 39 parks. Tap a card to select it, then press Start Flight. The Android app includes all 39 layouts. On the web, selecting a new park saves its free layout for offline use. Open **All 39** for search, favourites, local import and pack management.

![The in-flight pause menu](docs/views/flight-pause.jpg)

**Already playing on Android 1.5–1.20?** Get the 1.21 game content directly. Open **Game updates → Check for updates → Install changes → Restart game**. On some older builds, Game updates is under Settings. A newer menu may show a glowing download icon instead. Tap it and keep the game open.

| Your installed app | [Signed game update](ota/README.md) |
| --- | --- |
| 1.5 | Pack 13 |
| 1.6 | Pack 12 |
| 1.7 | Pack 15 |
| 1.8 | Pack 12 |
| 1.9 | Pack 11 |
| 1.10 | Pack 10 |
| 1.11 | Pack 9 |
| 1.12 | Pack 9 |
| 1.13 | Pack 9 |
| 1.13.1 | Pack 8 |
| 1.14 | Pack 7 |
| 1.15 | Pack 6 |
| 1.16 | Pack 5 |
| 1.17 | Pack 4 |
| 1.18 | Pack 3 |
| 1.19 | Pack 2 |
| 1.20 | Pack 1 |
| 1.21 | Bundled |

You can skip earlier packs. An OTA changes the game content and keeps your installed app version. A phone showing 1.7 with Pack 15 has the 1.21 game content. If an update takes a few minutes to appear, reopen the game and check again.

**When to install the APK** · Use the APK on 1.4 or earlier. On versions before 1.12, install it for improved Android display mode selection. Versions before 1.19 need it to keep the game open when a gamepad connects mid-flight. Versions before 1.9 also need it for background downloads while the app is open. Android frame rates, sound and controller feedback still need physical device testing.

![The pulsing install control shown with a simulated ready update](docs/views/update-ready.png)

Use Android 8.0 or newer, OpenGL ES 3.0 and a recent Android System WebView with WebGL 2 support. The APK is signed with the project's test certificate. Device performance and controller vibration vary.

1. **Install or update.** Open the APK in Downloads. Choose **Install** or **Update**. If Android asks, allow this installer to open the APK and disable that permission afterward. Keep your existing installation to retain local progress. Version 1.4 and earlier need this APK once to get the updater.
2. **Build your first quad.** The workshop opens on a fresh install. Choose **Halo 3.5″ → Fill & review → Buy & equip**. Select **Betaflight → Flash virtually**, choose **Level** and tap **Equip & finish**. Returning pilots can open **Shop**.
3. **Fly.** Pick **Alpine Valley → Free Flight → Start Flight**. Tap **Arm** and raise the left stick to lift off from the mat. For a simpler practice area try **Hangar → Open field**.

Play offline after installation. The [update check](ota/README.md) contacts GitHub automatically on launch. In 1.9 and later, installing a prepared update requires a tap. Microphone access is optional for voice commands. If an update fails before the menu loads, close the app fully and reopen it. You can also choose **Restore bundled version** in **Game updates**.

<details>
<summary>Earlier Android releases and screenshots</summary>

## Android 1.5 · OTA Pack 1

![In-game first-person view over the Red Canyon river with the virtual voltage, timer and speed overlay](docs/views/pack1-red-canyon.jpg)

*Red Canyon at launch in the simulator with the analog video effect and Betaflight overlay enabled. [Pack 1 source](https://github.com/stavanashejao/TrueQuad-FPV/tree/android-1.5-pack-1) · [Update details](ota/README.md)*

- **Tune → Virtual systems** brings the total to [1,301 editable controls](VIRTUAL-SYSTEMS.md) across Betaflight 2026.12.2, INAV 9.0.1 and ArduPilot Copter 4.6.3. Experiment with filters, simulated sensors, power limits and an on-screen display. Settings for instruments and displays can change what you see without changing motion.
- **Pause → More → Live physics → Virtual instruments & logs** shows synthetic readings when virtual systems are configured. Use **View synthetic JSON → Copy JSON** on Android 1.5. The browser version supports file downloads. The native Android file picker requires a later APK.
- **Analog and digital video** respond differently to simulated reception problems. Watch for monochrome noise on analog and block breakup on digital.
- **Betaflight 2026** is the only selectable Betaflight profile in the pack. Compatible fields migrate from older saves. See the [controller guide](FIRMWARE.md), [core tests](docs/firmware-audit.csv) and [additional tests](docs/virtual-systems-audit.csv) for coverage and limitations.

Want to help? [Report a reproducible issue](https://github.com/stavanashejao/TrueQuad-FPV/issues) with your device, pack number, virtual frame and steps. [Contributors](CONTRIBUTING.md) can improve the flight model, build courses, test controllers or add lessons.

## New in Android 1.5

[Local AI and voice guide](AI.md) covers weather, impact response, optional crossflow, frame pacing, rock detail, diagnostic hints and Piper lessons. Whisper commands and Qwen3 questions need separate local model packs. Qwen3 is experimental and very slow in desktop CPU testing. The standard tuning coach and Piper clips work immediately.

- **Response test → Tuning coach** explains measured behavior and suggests a manual experiment. Remember B measurements to compare before and after. The coach never edits your tune. [Coach and learned motor lag guide](AI.md)
- **Physics Lab** adds optional learned motor lag to the VX3.5 model. Outdoor maps now include slope-driven airflow, brief canopy disturbances and rotor-driven vegetation motion.

- **Settings → Game updates** adds optional [signed downloads](ota/README.md) of changed game content on Android. Version 1.4 needs one APK upgrade to receive the updater.
- **Physics Lab → Halo 3.5″ → VX3.5 motor response** compares an empirical drive curve against the stock model. Review [held-out flight results](REALISM.md) before interpreting the difference.
- **Tune** includes receiver calibration, battery monitoring and RPM limits. See the [controller guide](FIRMWARE.md).

- **Brush a tree** in a mapped landscape. Branches slow the quad and can nick a spinning prop. Guards reduce the wear. A solid trunk can still cause a crash.
- **Tune** sits next to **Shop**. Finish the build first, then open the installed virtual controller from the main menu or pause screen. Betaflight gains Level Race Mode and crash recovery settings.
- **Airframe → LEDs** offers Static, Flash, Sequence and Rainbow after you fit a light. Monitor VTX temperature as the transmitter heats up. Watch for analog interference or digital breakup in FPV.
- **Pause → Graphics → Fine detail** adds resolution, water reflections and motion blur. See the [realism audit](REALISM.md) for motor prediction errors, firmware coverage and test conditions.

## New in Android 1.4

- **Pause → Graphics → Picture → Night visibility** offers Dim, Moonlight and Bright. Moonlight lifts dark terrain and preserves a cool night sky. Compare [before](docs/views/night-before.png), [Moonlight](docs/views/night.png) and [Bright](docs/views/night-bright.png) from the same midnight position.
- **Pause → Quick → Vibration** controls phone and gamepad feedback for impacts, damage and propwash. The game prefers a vibration-capable controller. You can also run both together.
- **Pause → More → Live physics** shows the pack, motors, ESC and video transmitter. **Thermal test** in Pause or Hangar runs a separate three-minute comparison without advancing your flight. Explore [1,260 flight, response and thermal trials](VALIDATION.md).
- **Pause → Camera → Lens presets** gives a live preview against the paused scene. Switch between FPV and Chase, adjust tilt or drag the vertical field of view from 25° to 120°. Tap **Apply** to save it or close to cancel.
- **Pause → Graphics** changes detail, frame pacing, color, the controller overlay and the frame counter without restarting. The camera now interpolates delayed poses and keeps its heading through vertical flips. Grass and nearby branches use less work on close passes. See [test results and device limits](TESTS.md).
- **Shop** has unlimited development credits and 212 illustrated cards. Compare frame sizes at a common scale from the 73 mm Pico to the 446 mm Summit. Rotate the [3D preview](docs/views/workshop.png), inspect LEDs, and check [visible damage](docs/views/repairs.png) after a crash. Buy parts first. Only the first build and newly purchased or replaced flight controllers require setup.
- **Response test** compares the equipped controller with its reference settings on identical stick inputs. See [315 virtual trials, example logs and limitations](RESPONSE.md) and the [workshop guide](WORKSHOP.md).

[See the current camera panel](docs/views/camera-panel.png)


## New in Android 1.3

- **Build your first quad.** Select a frame and compatible components from 169 choices across 16 categories. Review weight and cost, choose a virtual controller, then tune and fly. Earn credits, inspect crash wear and buy replacements. Returning players can find the workshop under **Shop**.
- **See your inputs.** The twin-gimbal display shows the calibrated pad and the stick command separately. Pick a compact, box or full-size radio style in the shop.
- **Adjust the picture.** In **Settings** try **Vivid** or **Punch**. Start with **Auto** and **Balanced** graphics. Choose **60 Hz** for a lower frame budget or **120 Hz** on high-refresh screens. Enable **Frame counter** to check the result. Sustained performance depends on the GPU, operating system and WebView.
- **Compare controllers.** Explore Betaflight, INAV and ArduPilot Copter through touch-friendly settings panels. These are educational models with a subset of editable settings. [Workshop guide, parameter counts, sources and limitations](WORKSHOP.md).

</details>

## Run the web version from source

Install [Node.js 24](https://nodejs.org/) with npm and Git. Use a browser with WebGL 2.

```sh
git clone https://github.com/stavanashejao/TrueQuad-FPV.git
cd TrueQuad-FPV/game
npm ci
npm run dev
```

Open the local address Vite prints, usually [http://localhost:5173](http://localhost:5173). On first launch choose **Halo 3.5″** in the workshop. Tap **Review build → Buy & equip**. Select **Betaflight → Flash virtually**, choose **Level**, then tap **Equip & finish**. Use **Tune** next to **Shop** when you want to adjust the controller. Then try **Alpine Valley → Start Flight**. If performance is limited, select **Eco** in Settings. Progress and settings stay on the device. To run the automated source checks, use `npm run check-source`.

**Development graphics.** [Compare flight lighting, review preset limits and see the 39-map render checks](FLIGHT-LIGHTING.md). High and Ultra add adjustable emissive bloom, contact shading and optional edge blur above 60 km/h.

## Inspect the quad

Equip your build in **Shop** or pick a free practice quad in **Hangar**, then return to **Fly**. Drag the hovering 3D quad to rotate it, or focus it and use the left and right arrow keys. Tap the quad to speed up the propellers. With reduced motion enabled, the preview stays still until you rotate it.

The four props use the selected blade count and spin in opposing pairs at a deliberately slow display speed. The preview uses the same base geometry as the chase camera. The shop fits the quad to the available area. Switch to Scale to compare actual relative sizes. The menu is framed for detail. Flight uses the simulated shaft speeds. The menu stops rendering the quad during flight and while a dialog is open.

[See the Halo 3.5″ menu](docs/views/alpine-valley.jpg)

## What changed in Android 1.21

- **Firmware screens in their own style.** Betaflight, the INAV Configurator and Mission Planner each keep their own colors, menus and layout. Live 3D quad, instruments, receiver bars, motor test, rate and filter curves, mode ranges, battery, failsafe and fence pictures follow the values you edit.
- **Clear view in flight.** The screen shows the power button, battery and signal gauges, speed and height. One button opens every other control, which hides again by itself.
- **Pictures in the menus.** Flight modes, stick response, camera, lens, graphics and hangar use drawings and dials in place of small print.
- **Landscape only.** A phone held upright asks you to turn it.
- **Fixed:** changing the view straight after moving the camera tilt could undo the tilt.

## What changed in Android 1.20

**Better parts, steadier sticks, a living landscape.**

- **New workshop.** Redrawn drones and parts, clearer catalog cards with comparison bars, and about 90 more parts: prop guards, bumpers, capacitors, antennas, goggles, action cameras and position sensors.
- **Compatibility warning.** If chosen parts do not belong together, the game asks you to check their specifications before you confirm.
- **Sticks like a real radio.** The throttle stays where you leave it. Roll and pitch respond without jumps.
- **Firmware that changes the flight.** Failsafe, height and distance fences and hold settings work in Betaflight, INAV and ArduPilot. ArduPilot adds Loiter, Brake, Circle, Land and Flip.
- **More natural parks.** Scanned plants, weathered mountains, bedded rock, mist, puddles and moving cloud shadows.
- **Rotor wash** moves trees, grass, water, sand, snow and loose leaves.
- **Signal limits are optional.** Switch them off separately for video and radio.

[Flight and sticks](REAL-FLIGHT.md) · [Workshop](WORKSHOP.md) · [Firmware](FIRMWARE.md)

## What changed in Android 1.19

**Land it, flip it over, fly on.**

- **Crashes follow energy.** Every part has its own strength. Grass, asphalt and snow hurt differently. Quads tumble to rest.
- **Land and take off again.** Upside down? Tap **Flip over** and two motors push the quad back on its feet.
- **Six flight modes.** Angle, Altitude hold and Position hold join Acro, Level and Horizon.
- **A real FPV view.** Curved lens, 4:3 or 16:9 picture, a camera fixed to the quad and jello from broken props. Each has an easier option.
- **Stronger, more honest power.** Motors match published bench tests, props run out of thrust at speed and LiPo voltage falls like a real pack.
- **Real-size race gates**, a sun that follows place and season, new menus and optional graphics effects.

[What changed and where the numbers come from](REAL-FLIGHT.md)

## What changed in Android 1.18

### Try a lighter quad

Fly the Quill in Level, start a descent and release the stick. Smaller builds now arrest excess sink sooner. Hover trim accounts for the receiver threshold and throttle curve. Acro and Horizon still use manual throttle. The simulator models drag from the fitted props and body while gravity stays the same across builds.

### Fly after dark

Visit Neon Nights on High or Ultra. Enable **Particles & camera effects** and toggle **Emissive bloom** to see light spill around signs and windows. Optional motion blur starts above 60 km/h. The 39 parks share updated lighting, instancing and textured surfaces with normal and roughness detail.

### Verification

479 automated tests passed. The [flight study](https://github.com/stavanashejao/TrueQuad-FPV/blob/v1.18/game/FLIGHT-LOADING.md) covers 87 frame and controller combinations. [Graphics comparisons](https://github.com/stavanashejao/TrueQuad-FPV/blob/v1.18/game/FLIGHT-LIGHTING.md) include slower software-rendered frames. Android device performance and sustained 60/120 FPS remain unverified.

## What changed in Android 1.17

**Arm on the mat. Brush a branch. Feel the difference between a toothpick and a ten-inch build.**

- Arm and disarm in flight view. Check the arm status before raising throttle.
- Yaw control is steadier. Light builds have revised acceleration and descent drag. Analog and digital video hold up better near launch.
- Light impacts cause less damage. Guards protect props, and impact direction and part material affect wear. Fault reports explain likely causes and what to check next.
- Cross a park boundary and you have 20 seconds to return. A crash that leaves the quad unable to fly ends the session.
- All 36 expansion parks now have full HD menu backgrounds.

## What changed in Android 1.16

**Swipe from Alpine Valley to Neon Nights.** All 39 parks share the same row. Tap to select a park and press Start Flight. The game brings the last selection back into view when you reopen it. Use the arrows or mouse wheel to browse on a desktop, or choose with the arrow keys and Enter.

![Neon Nights selected beside Pacific Coast on the scrolling flight menu](docs/views/park-strip.jpg)

**See the air move.** Fly low over sand, grass or water to see the response to rotor wash. Crosswinds carry dust and spray. Rain settles the dust. Photographic materials, rounded rocks, curved shelters, palm fronds and changing light add detail to the parks. These visual effects keep the existing flight physics. See the [graphics notes and per-park measurements](docs/scenery.md) for costs and limitations.

## What changed in Android 1.15

Chase a train under neon signs, film a motocross jump or slip through a living room in a tiny whoop. The 36 new development parks add 214 missions including 13 Academy drills, 165 freestyle lines and 105 circuits. The original three parks are still available. See the [map inventory and test limits](COMPACT-PARKS.md).

The Shop now handles analog transmitter power by model. Digital Twin and Rotor studies let you explore flight logs, motor curves and rotor wakes. Results are educational approximations. Some parks still share procedural features and simplified challenges. Sustained 60/120 FPS on Android remains unverified.

## What changed in Android 1.14

- **See the size difference.** With the same stock lens, a 3″ toothpick gets a 98° vertical view and a 10″ cruiser gets 66°. The view follows the camera mount in replay. Manual field of view remains available.
- **Fly the valley twice.** Hold your altitude as you cross a ridge. The distance to the terrain changes the wind. Height above launch sets the gameplay ceiling, while elevation changes the air density and power needed to hover. [Compare seven virtual climbs](WATER.md).
- **Read the water.** Wind builds waves over time. Look for breaking crests near shore, spray and wakes. Water contact and the visible surface share a wave model.
- **Trace a dropout.** The video feed and control link can fade independently. Try flying behind trees or a ridge and compare the indications. A mismatched camera and transmitter show a signal warning. [Explore the link models](RF-MODEL.md).
- **Inspect a hard landing.** Check which arm took the impact and how prior damage affected it. [Review simulation checks and limitations](VALIDATION.md).

| Pause → Camera | Pause → Weather |
| --- | --- |
| ![Size-based field of view and manual control for a 3-inch camera setup](docs/views/camera-panel.png) | ![Wind, air density and hover RPM at six heights](docs/views/wind-height.png) |

The flight limits are game design choices. These virtual measurements cannot establish a real quad’s operating limits. [Release tests](TESTS.md) cover the software. Sustained Android frame rates still require device testing.

## What changed in Android 1.13.1

- **Listen to the quad.** Motor pitch follows the four simulated shaft speeds and blade counts. Compare the 3.5″ Halo and 10″ Atlas with the music muted. Listen for propwash, wind, impacts and electrical failures. [Explore the sound design](FLIGHT-AUDIO-1.13.md).
- **Pick a line.** Try 30 signature flights, 30 freestyle lines and 30 park races across three expanded landscapes. Practice a section, design a circuit or look for timed sightings. [See the park guide and performance results](PARKS-DEVELOPMENT.md).
- **Replay a pass.** Open **Pause → More → Flight film** to switch cameras, save keyframes and hear your flight again. Android can save poses and photos. Compatible browsers can also record a WebM with game audio.

## What changed in Android 1.11

- **Build beyond the suggested kit.** Open **Shop → All parts** and try a small prop on a large frame. Compare thrust with weight on the bench. Try a different hub fit, move the battery or change the frame material under **Airframe → Construction**.
- **See what broke.** Spin up props as you fit them, catch reflections in the lens and inspect scuffed, bent or burned parts. In **Repairs**, use **Inspect damage** for a close look. Tap the part card to replace it.
- **Fly the same wind twice.** Use **Physics Lab** to compare your aircraft with a stock build. Follow the effect of wind, temperature, air density and precipitation through the recorded traces. [Check the experiments and limitations](FLIGHT-STUDY.md).
- **Check the corners.** In **Tune → Motors**, change the virtual output order, direction or prop orientation. **Tune → GPS** now gives each controller profile its own return settings. The simulated return uses map data and can still miss obstacles.

## What changed in Android 1.10

- **Shop** starts with an empty bench for a new pilot. Pick a frame to see it alone. Fit each part or use **Fill & review** to see compatible suggestions before buying. Select **Part** to inspect a component up close.
- **Tune → OSD → Flight HUD** works from the main menu and during pause. Hide individual mode buttons, sticks, telemetry and graph traces. If you hide Pause, double-tap open sky to bring it back. Use **Arrange OSD elements** for the firmware instruments.

## What changed in Android 1.9

- **Tune** opens the selected model. The first checkout offers virtual firmware setup. Repairs keep the controller settings. Use the firmware selector in Tune to change family later. Each loaner keeps its own settings. The shop remembers parts by frame and saved settings by controller.
- **Quad preset** follows the fitted build until you edit the tune. **Reset tune** restores the active preset. Save to keep it. **Tune → OSD** lets you [move the instruments](docs/views/drag-osd.png).
- **Shop** offers 195 choices, including four GPS modules and both LiPo and Li-ion packs. Hardware affects the simulated mass, inertia, drag, power or equipment. Cosmetic finishes stay cosmetic.
- **Settings → Controls** has separate visibility controls for the two touch sticks and the gamepad display. Pause stays accessible when the sticks are hidden.
- **Pause → Camera → Lens presets, video delay & vibration** shows the fitted video delay. Auto uses the transmitter profile, from 3–4 ms for analog to 8–27 ms for the digital options. These are game assumptions. Select Manual for 0–150 ms. Swapping transmitters restores Auto. Chase view bypasses FPV delay.
- **Gamepad** lets you map individual direction buttons, throttle, yaw, direct mode selection, immediate reset and flip recovery. Assignments are optional. Each button has one action. Hold a direction to steer. The current stick release rules still apply. Flip recovery is a game assist for a nearly stationary, inverted quad on the ground. It keeps wear and battery state. A crash disarm requires a restart.
- **Game updates** downloads signed game changes while the new Android app is open. Tap **Install update** on the menu to apply and restart. See [update behavior by Android version](ota/README.md).

## Change settings during flight

Open the pause sheet with the pause icon, **P** or the controller Menu button. It opens on **Quick**, which holds the settings pilots change most. Most controls apply at once. Tap **Resume** at the top to carry on with the same flight. It also appears on most detail screens, so you can skip the way back. Editors with unsaved changes need Save or Back first.

Settings on the main menu uses the same tabs in the same order. Tap the magnifying glass in either place to search for a setting by name.

**Pause → Tune → Save → Resume** keeps you in the same flight. The Tune tile names the controller on your quad. It opens the corresponding virtual editor directly. Close the editor to discard a draft. Saving takes you back to Pause, where the orange Resume button continues the flight.

| Fitted controller | Editor | Apply changes |
| --- | --- | --- |
| Betaflight | PID Tuning | Save |
| INAV | PID gains | Save and Reboot |
| ArduPilot Copter | Extended Tuning | Write Params |
| TrueQuad loaner | Virtual settings | Save |

These controls only affect the simulation. Even **Save and Reboot** preserves your flight. To switch families, open **Tune** from the main menu.

| Tab | What is there |
| --- | --- |
| Quick | Flight only. Flight mode, stick response, view, camera tilt, volume, graphics and touch sticks. Shortcuts to Tune, Weather and Vibration. |
| Controls | Flight mode, stick response, stick release and throttle behavior. Set up a gamepad, vibration or advanced input. |
| Camera | FPV or chase, field of view, tilt, lens, picture shape and view in Level modes, with a live preview. During a flight, also lens presets, video delay and camera vibration. |
| Graphics | Preset, frame rate and frame counter. Open Picture or Fine detail for the rest. Actual refresh depends on your device. |
| Sound | Balance the motors, wind, music and effects, or pick a track. |
| Quad & air | Tune, weather, video & radio, and the optional climb limit. During a flight, also damage & repairs and quad & physics. |
| More | Live physics, flight film, telemetry replay, response and thermal tests, and the flight guide. |

The **Hangar** has three tabs: My quad, Practice & tests, and Physics.

![In-game PID Tuning panel showing profile controls, sliders and an axis table](docs/views/tuning.png)

New builds start with the controller chosen in the workshop. The **TrueQuad** teaching controller remains available on loaners and in the Physics Lab. For a first experiment, choose Acro, activate the 2026.12.2 model and open **Rate Profile Settings**. Watch the curve as you change roll expo. Save, resume and compare gentle stick movement with full deflection. Open **Plot** to compare requested and measured rates.

**Save** applies the draft locally. **Refresh** restores the saved values. Closing the editor cancels the draft. Gamepad vibration, calibration and bindings are stored separately. The simulation keeps its position, battery, score and replay when you retune. Held stick inputs clear on pause.

**Search settings** or **Ctrl/Cmd + K** looks up English labels and firmware identifiers. The [coverage report](tuning/README.md) distinguishes editable approximations from read-only entries. The layout draws on Betaflight App. Hardware pages and CLI entries are references. No device operations or executable commands are available.

### Weather and damage

Open **Hangar → Weather** to choose the starting weather, time of day and speed of the clock. Try **Adaptive AI** to let local rules select conditions using the environment and the quad’s workload. **Seeded sequence** lets you practice the same series of changes. Map settings remain the default.

In Free Flight open **Pause → Quad & air → Damage & repairs** to inspect the four corners, schedule a simulated propeller or motor fault, or temporarily repair rotors and frame. For lasting repairs on owned components, open **Shop → Repairs** after a flight and replace worn parts. Development credits are unlimited. For a first comparison, try **Physics Lab → Guided experiments → A bent propeller**. The two traces start together. Only B loses blade effectiveness at 0.6 seconds.

[See the weather controls](docs/views/director.png) · [Read the scenario and damage guide](SCENARIOS.md) · [View a simulated evening shower](docs/views/shower.png)

### Flight modes and stick response

Tap **Acro**, **Level**, **Horizon** or **Angle** on the [flight screen](docs/views/flight-modes.jpg). Tap the last button again for **Altitude hold** and **Position hold**. The keyboard shortcuts are **1** to **6**. D-pad down cycles through the modes by default. Position hold needs a GPS. A mode selection hands control back to the pilot during Return to Home. Freestyle tricks score in Acro.

**Level** adds self-leveling, braking and climb assistance. **Horizon** blends leveling near center with rate commands at larger inputs, with manual throttle. Horizon on TrueQuad and ArduPilot is a simulator assist. Switching from Level to either manual mode uses your saved throttle mapping immediately. With **Zero** selected, a centered stick commands zero throttle.

[**Pause → Quick → Stick response**](docs/views/stick-response.jpg) changes the pilot input before the rate curve. Balanced, the default, reduces roll, pitch and yaw sensitivity near center by 25%. Soft reduces it by 45%. Direct restores the original input. All three preserve full stick travel and throttle. These preferences leave the firmware rates and lab test signals unchanged.

Select **Hangar → Flight mode → Acro**. Acro commands angular rates. Returning pitch or roll to center requests zero rotation and leaves the quad at its current attitude, subject to momentum and disturbances. A held pitch or roll input keeps the quad rotating. Level has two spring-return sticks and ignores the stored Acro layout and throttle mapping.

| Acro stick release | Left stick on release | Right stick on release |
|---|---|---|
| Right hold (default) | Throttle and yaw center | Pitch and roll stay put |
| Left hold | Throttle and yaw stay put | Pitch and roll center |
| Radio | Throttle stays put and yaw centers | Pitch and roll center |
| Spring | Both axes center | Both axes center |

**Acro throttle at center** is independent of stick release. **Zero** maps center and below to 0% and the upper half linearly to 100%. **Midpoint** maps the entire vertical travel to 0–100%, with center at 50%. **Hover trim** (default) maps center to the initial hover power estimate. Motor lag, the idle floor and attitude corrections can keep props turning at a zero command. Battery sag and bank angle still affect lift. The ready screen waits for input before advancing physics.

Touch a held stick to place it. On a spring-return gamepad, deflect a held axis to move its virtual position and release to leave it there. The software cannot change the physical springs. An orange knob identifies a retained command. Tap **Center**, use **H**, or press the assigned button (R3 by default) to recenter. With Midpoint, resetting throttle to center commands 50%. Pause and controller loss clear held inputs. On a canceled touch the affected stick clears. Controller calibration displays physical input before applying the virtual hold.

The axis assignment follows [Spektrum's Mode 2 layout](https://my.spektrumrc.com/Articles/Article.aspx?ArticleID=2105). The two whole-stick hold options are custom simulator controls. See [Betaflight flight modes](https://betaflight.com/docs/wiki/app/auxiliary-tab), [rate curves](https://betaflight.com/docs/wiki/guides/current/Rate-Calculator), and [Microsoft thumbstick input](https://learn.microsoft.com/en-us/windows/win32/api/xinput/ns-xinput-xinput_gamepad). Level adds simulated braking and climb assistance. No firmware equivalence is implied.

### Sound & music

Open **Settings → Sound** or use **Pause → Sound**. Master, music, motors, wind, environment and effects are saved locally. The speaker button mutes the whole mix. Select a track for repeat playback, or Auto to choose an opening track based on the location or activity and then cycle through the score. Music gets quieter during flight. Keep music at zero to focus on the motors.

Choose **Thrust Vector**, **Blue Hour**, **Summit Light**, **Slipstream** or **Tideline**. Four motor voices track shaft speed, blade count and load. Listen for propwash, the direction of the wind and traffic, the difference between brushing leaves and clipping a trunk, or the crackle of a failing component. These [generated and synthesized sounds](FLIGHT-AUDIO-1.13.md) play locally. The game needs no microphone or network service for the mix.

## Building an APK from source

Use Node 24, Java 21, zip, the Android 36 platform, Android Build Tools 36.0.0 and Eclipse ECJ 3.40.0. In a clean checkout run `npm ci` and `npm run verify`. Set `ANDROID_JAR` to the platform android.jar, `TOOLS` to the build tools directory, `ECJ` to the compiler jar and `APEX_KEY` to the path for your own keystore outside the project. Set `APEX_OTA_PUBLIC` to the [separate RSA public key](ota/README.md#preparing-a-base) for content updates. Provide the keystore password via the `APEX_PASS` environment variable. Run `bash android/build.sh` from the project root. The script creates a key if the file is absent, signs `build/TrueQuad-FPV.apk` and verifies the signature. Keep the same key for your future updates. The distributed source excludes private keys and signing credentials.

## Flying the landscapes

**Alpine Valley, Red Canyon and Pacific Coast** span 4, 5 and 6 km per side respectively.
Tap the light and wind display below the map title. Choose a light preset and, in Free Flight, one of 15 launch areas. Use **Pause → Map**, **M** or the mapped controller button to set a sight or a custom pin. The pin is a visual guide. Use the shutter, **F** or the photo button to add a view to the local gallery. **Pilot Log** keeps up to 16 recent photos when local storage is available. Save favorites separately.

In a park, fly all the way through a lettered gap in either direction to earn 120 XP. Passing close to a landmark and flying through a gap are separate achievements. Timed challenges retain their fixed park starts.

See [Landscape sources and limitations](LANDSCAPES.md) for mapping methods, vegetation, graphics profiles and caveats.

## Explore

- Open **Hangar → Physics Lab**. The paired exercises use the TrueQuad controller. Sending B to the Hangar selects TrueQuad and preserves the separate Betaflight slots. Start with Halo 3.5″, then choose a scenario. The orange B trace starts with altered motor lag. A is the saved baseline. Select **Adjust physics** to edit B. Run both traces, set B as A, restore A, or send B back to the virtual Hangar.
- Beginner surfaces seven main controls. Intermediate adds hardware, gyro and power choices. Advanced exposes 64 numeric controls and 19 effect switches. Some require a suitable situation, such as a nearby surface, warm motor or descending airflow. The camera options affect the flight view only.
- The time slider, play control and four playback speeds share one cursor across both 3D body views, movement insets and channel plots. The two aircraft share a command sequence and a seed. You can save named pairs and restore them locally. The instructor applies explicit rules to the synthetic measurements. Eleven guided experiments include a prediction, an explanation and a saved mastery mark.
- During flight tap the waveform icon to display a live channel group. Choose **Pause → More → Telemetry replay** to examine up to the last four seconds. In-flight rate and PID channels show roll. The controlled pitch and yaw steps select their respective axes automatically. The spectrum uses a Hann-windowed segment. The maximum plotted frequency is 240 Hz.
- Free Flight, Time Trial, Water Rush, Photo Run, Freestyle and Precision Landing remain available on the original three maps. Training spaces in Hangar offer an indoor gym and an open field. These use simpler geometry for repeatable practice.
- Level mode helps brake and maintain vertical speed. Acro commands rates. Acro stick release and center power are independent preferences. FPV and chase cameras use the same simulation. Graphics options are Low, Medium, High and Ultra.

## Bluetooth gamepad

Pair in Android Bluetooth settings first. The Android source has a shortcut to the system settings. The browser uses the standard Gamepad API. Press A so the device becomes visible, then release the sticks. Open **Settings → Controls → Gamepad**, select the pad, assign the axes, and invert any reversed directions. Tap **Calibrate sticks**, leave them centered during the reading, then rotate both through their entire travel. Finish the sweep and check the four indicators. Adjust the dead zone only as needed. Select a button assignment and press the intended button. A button can own one action at a time. Profiles are stored locally per reported device type. Identical devices may share one profile.

| Input | Default action |
|---|---|
| Left stick | Throttle and yaw |
| Right stick | Roll and pitch |
| Right stick click (R3) | Center held axes in Acro |
| Left bumper (LB) | Arm or disarm |
| Right trigger | Start flight from the main menu |
| Menu | Pause or resume |
| Y | Change camera |
| X | Open the map during outdoor flight |
| D-pad up | Start or cancel Return to Home with virtual GPS |
| D-pad down | Cycle the flight modes |
| A | Take a picture in Free Flight or Photo Run |
| View | Open the restart prompt |

If the selected controller disconnects during flight, the game pauses. A reconnected pad must return to neutral. Touch and keyboard still work. Keyboard controls are B to arm or disarm, W/S pitch, A/D roll, E/Q throttle, Z/X yaw, C camera, P pause, R restart, F shutter, T flip over, Enter finish flight and 1–6 flight modes. Touch may still be needed in settings and menus.

### Flight vibration

Open **Settings → Controls → Gamepad** or **Pause → Controls → Gamepad**. Select your controller and tap **Test gamepad**. Strength defaults to 100% for new controller profiles and is saved with the controller profile. Set it to zero to switch vibration off. Sound and rumble are independent.

Phone strength starts at 90% in **Settings → Controls → Vibration**. Existing saved levels are preserved. The selected controller takes priority when its driver reports a usable actuator. Check **Vibrate both devices** to enable both outputs. A muted controller still takes priority. If its driver reports an actuator but drops the request, use the dual setting to keep phone feedback.

- **Settings → Controls → Vibration** has independent gamepad, phone and flight vibration levels. In flight use **Pause → Quick → Vibration**. Lower flight vibration to soften the effects of turbulence, frame vibration, propwash and bumps while keeping impacts. The simulator samples changes in airflow and frame vibration over 50 ms windows. The strength and timing are designed for feedback. Hardware response depends on your controller and driver.
- Wake exposure and current thrust determine propwash pulse spacing and strength. Collisions interrupt these softer pulses.
- Branch brushes and small changes in acceleration give short, spaced taps. Faster hits last longer and use more of the strong motor. Damage adds a sharper pulse to the same hit. Water contact has a separate cue.
- A simulated propeller or motor fault gives a brief shudder when it takes effect in flight. A fault applied while paused is felt when the simulation runs again. Repairs, canceled drills and replay are silent on the pad.
- Nearby contact samples are combined to avoid sustained buzzing. Pausing, disconnecting, leaving flight or switching controllers cancels active feedback. A final crash pulse can finish on the results screen.

**Compatibility** depends on the controller, operating system, connection and browser. Xbox and PlayStation controllers can report sticks and buttons even when their rumble is inaccessible. If vibration is unavailable, check whether the controller supports another connection mode. Test sent means the request was accepted or queued. Only a physical test can confirm delivery.

The Android wrapper uses the normal `VIBRATE` permission with the selected joystick's [InputDevice](https://developer.android.com/reference/android/view/InputDevice) vibrator. Android 12+ can expose two channels. Their order varies by driver. Single motors combine channels and drivers with fixed strength use pulse length. The web version uses [GamepadHapticActuator](https://developer.mozilla.org/en-US/docs/Web/API/GamepadHapticActuator) with dual rumble or a legacy pulse. Phone feedback uses the Android system vibrator or the [Vibration API](https://developer.mozilla.org/en-US/docs/Web/API/Vibration_API) in supporting browsers. There is no direct Bluetooth or flight hardware interface.

## Engineering

- Simulation lives in `physics.js`, `dynamics.js`, `air.js`, `propellers.js`, `wake.js`, `systems.js` and `contact.js`. The clocks and state are independent of rendering.
- `settings.js` contains units, bounds and descriptions for the teaching controls. These are virtual parameters independent of Betaflight CLI values. The optional versioned controller, profile handling, search data and editor live in [tuning/](tuning/README.md).
- `telemetry.js` records state and computes metrics. `lab-worker.js` runs paired experiments off the main thread when available. The fallback runs locally and may pause briefly during recalculation. `lab.js`, `scope.js`, `guidance.js`, `bench.js` and `tutor.js` contain the scientific views and exercises.
- [garage/](garage/) contains the catalog, compatibility rules, credits and persistent wear, the radio display and the INAV and Copter models.
- `game.js` handles rendering and input scheduling with the adaptive draw budget in `pacing.js`. `practice.js`, `world.js`, `landmarks.js`, `landscape.js` and `craft.js` construct geometry. `controller.js` contains the independent gamepad adapter and calibration. `rumble.js` handles actuator output and `menu-quad.js` renders the menu preview. Android source is in `android/`.
- Source verification uses Node 24 and npm. With dependencies installed, run `npm run check-source`. This command executes tests directly against source. It neither packages an APK nor publishes anything. Run `node experiments.js` for measurements and `node benchmark.js` for local timing. The optional propeller fit script uses Python 3 and NumPy.
- [Altitude, wind and water](WATER.md) compares camera views, climb limits, hover power and simulated weather across the three parks.
- [Flight study](FLIGHT-STUDY.md) gives evidence and units. [Edition 1](FLIGHT-STUDY-1.md) records the earlier flight model. [Test report](TESTS.md) records actual checks and missing validation. [Coverage matrix](COVERAGE.md) describes assumptions and computational cost.

## Licensing

Original simulator code is licensed under GPL-3.0-or-later. The combined distribution uses [GPL version 3](LICENSE) with Betaflight App material. The game includes Betaflight-derived control calculations and English setting labels. Three.js, Lucide, Inter, Open Sans, Barlow Condensed, geographic data, textures and audio have their own [credits and terms](public/THIRD-PARTY.txt). UIUC propeller measurements are reduced to fitted coefficients.

TrueQuad FPV is independent of Betaflight, space agencies and hardware manufacturers. Its synthetic plots and scores cannot certify flight readiness, thermal safety, motor life or real tuning choices.

## The next pilot starts here

I’m keeping TrueQuad FPV open source for the FPV community. I want someone who has never held a radio to be able to install the game, learn what goes into a quad, understand a tune, and fly their first clean line before spending money on parts.

**New to FPV?** Tell us where you got stuck. **Already flying?** Tell us which manoeuvre feels different from your own quad. **Like building things?** Bring a test flight, a better model, a clearer lesson, or a fix for the phone in your pocket.

[Share a flight report](https://github.com/stavanashejao/TrueQuad-FPV/issues/new) · [Make your first contribution](CONTRIBUTING.md) · [Take your first flight](#android-download)

**Build it. Tune it. Fly it.** Then help the next pilot get airborne.
