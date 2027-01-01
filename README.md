<img src="game/public/icon192.png" alt="TrueQuad FPV" width="64" align="right">

# TrueQuad FPV

### **Fly it. Break it. Tune it. Fly it better.**

A free, open-source FPV drone simulator for Android and the web. Build your own quad, feel how it flies, explore diverse environments, and learn what your tuning changes actually do — without sacrificing real hardware.

**[⬇ Download Android 1.18 APK](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.18/TrueQuad-FPV-1.18.apk)** · [Latest release](https://github.com/stavanashejao/TrueQuad-FPV/releases/latest) · [Run on the web](#run-the-web-version-from-source)

> **1.19 is ready in the source and web version.** It brings crashes that follow energy, land and fly on, six flight modes and a curved FPV lens. [See what changed](game/REAL-FLIGHT.md). The signed Android 1.19 app and in-app update are still to come, so the Android download is 1.18.

**39 flight parks · 480 Hz physics · 1,301 editable virtual controls**

<p align="center"><img src="game/docs/views/tour.gif" alt="Actual in-game tour of flight, workshop, tuning, and repairs" width="680"></p>

## Why TrueQuad?

**More than a flying game. A complete virtual FPV experience.**

- **Build:** assemble a quad from frames, motors, props, batteries, cameras, flight controllers and video systems. Inspect your build in 3D.
- **Tune:** experiment with PID, rates, expo, feedforward, filters and OSD using educational Betaflight, INAV and ArduPilot Copter profiles.
- **Fly:** practice in Acro, Level, Horizon, Angle, Altitude hold or Position hold with touch, keyboard or a compatible gamepad. Land, flip over and take off again. Switch between FPV and chase views.
- **Crash & repair:** damage can persist on equipped components. Inspect damaged props, motors and frames, replace parts, then compare how the quad flies.
- **Learn:** use Physics Lab, guided experiments, paired flight comparisons, live plots, telemetry replay and Digital Twin studies to understand flight response.

<p align="center">
  <img src="game/docs/views/workshop.png" alt="3D quad assembly workshop" width="48%">
  <img src="game/docs/views/tuning.png" alt="Virtual PID tuning panel" width="48%">
</p>

## Flight parks

**Dive a canyon. Skim the surf. Thread a warehouse gap. Chase a train.**

- **39 playable parks:** 3 original large landscapes and 36 compact, procedural parks in development.
- Explore mountains, coastlines, cities, industrial sites, gardens, indoor spaces and motorsport-inspired locations.
- Free Flight, racing, freestyle, photo challenges, landing drills and signature flights.
- The compact expansion includes **214 missions, 165 freestyle lines and 105 race circuits**, with moving subjects and exploration objectives.

<p align="center">
  <img src="game/docs/parks/train.jpg" alt="Train and bridge in Alpine Valley" width="48%">
  <img src="game/docs/parks/ferry.jpg" alt="Ferry on the Pacific Coast" width="48%">
</p>

[Explore the full park inventory & development status](game/COMPACT-PARKS.md)

## Realism that changes the flight

The fixed-step solver runs at **480 simulated updates per second** (not screen FPS).

- **Flight dynamics:** gravity, mass, inertia, centre of gravity, drag, thrust, torque and motor response.
- **Aerodynamics:** propwash, rotor wakes, wind, turbulence, ground/surface effects and altitude-dependent air density.
- **Power & heat:** LiPo/Li-ion behaviour, voltage sag, power draw, simulated motor/ESC/VTX heating and cooling.
- **Environment:** weather, vegetation contact, water waves, spray, dust and rotor-driven surface effects.
- **Damage:** energy-based impacts on grass, sand, snow, asphalt or rock, tumbling, wear, damaged-prop vibration, virtual component failures and repairs.
- **FPV & radio:** curved FPV lens, 4:3 or 16:9 picture, jello, analog noise, digital breakup, video delay, independent control/video link degradation, GPS reception and simulated Return to Home.
- **Feedback:** motor sound tracks rotor speed; impact and propwash feedback depend on device support.

[Model coverage & limitations](game/REALISM.md) · [Research and evidence](game/RESEARCH.md) · [Flight study](game/FLIGHT-STUDY.md)

> TrueQuad models flight for learning and recreation. Virtual firmware is not real firmware; the simulator does not connect to or tune real aircraft. Device FPS and some realism claims still need physical validation.

## Android download

**[Download TrueQuad FPV 1.18](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.18/TrueQuad-FPV-1.18.apk)** (69.8 MB) · [Checksums](https://github.com/stavanashejao/TrueQuad-FPV/releases/download/v1.18/TrueQuad-FPV-1.18-SHA256.txt)

- Android 8.0+, OpenGL ES 3.0 and a recent WebView with WebGL 2 support.
- Install the APK, assemble a quad, select Level mode and start Free Flight. Tap **Arm** on the mat and raise the throttle.
- Already on 1.5–1.17? Use **Game updates** to install the signed content update. [Update & recovery guide](game/ota/README.md)

## Run the web version from source

Use Node.js 24:

```bash
git clone https://github.com/stavanashejao/TrueQuad-FPV.git
cd TrueQuad-FPV/game
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Go deeper

[Full pilot & developer guide](game/README.md) · [Documentation index](docs/README.md) · [Contribute](CONTRIBUTING.md) · [Report an issue](https://github.com/stavanashejao/TrueQuad-FPV/issues/new)

**Built for the FPV community.** Star the project if you enjoy it, share your flight experience, or help improve the simulation.

[GPL-3.0 license](LICENSE) · [Third-party credits](game/public/THIRD-PARTY.txt)
