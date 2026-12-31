# TrueQuad FPV | Second simulation pass

This report records an intermediate development pass included in TrueQuad FPV 1.14. See [release checks](TESTS.md) for the packaged version.

## Changes and remaining gaps

| Area | Implemented in this pass | Remaining evidence or modeling gap |
|---|---|---|
| Airframe | Directional drag based on longitudinal span, density and angular speed dependent damping, terminal descent test on seven classes | Measured drag tensors across attitude and speed |
| Rotor flow | Project both radial and axial ring velocities onto the receiving shaft, grow the vortex core with age, retain entrained flow during recovery | Assigned circulation, 0.25 s packet history and descent envelope still approximate upwash, downwash, wake transport, recirculation, vortex ring state and turbulence |
| Rotor interference | Pairwise geometry for swept frames, actual wall gap at each rotor, crossflow fade of floor and ceiling effects, partial loss of duct benefit on damaged guards, first-order flapping lag | No blade-resolved elasticity, calibrated guard resistance or measured ground, wall and ceiling maps |
| Weather | Local horizontal potential flow on a 25 × 25 grid with 1.5 m spacing near solid park objects, 24 relaxation sweeps at up to 15 Hz. Added slope separation turbulence and lee disturbance. Grass and branches respond to estimated thrust and wind drift | A bounded inviscid horizontal approximation. Full 3D viscous CFD, individual leaf physics and measured local weather remain open |
| Power | Current-dependent conversion loss, thermal protection with separate trip and recovery thresholds, updated cell retention during use, chemistry-specific cold penalties | An efficiency proxy cannot establish magnetic saturation, motor-specific efficiency or electrical safety limits. LiPo age and thermal thresholds remain synthetic |
| Damage | Prop remnants inherit motion, drift, tumble, bounce and expire. Maximum 12 instances and five seconds. A damaged frame worsens under vibration. Rain, airspeed and drying affect ingress, electrical demand and lingering surface wetness | Only complete impact-related prop losses release debris. Debris uses ground contact and cannot strike other objects. No verified fracture mechanics, mass redistribution, separated electronics, structural finite elements or debris replay |
| Receiver and video | Seeded correlated packet loss, independent held control samples, improved recovery from frozen video, quantized decoder sizes and three-axis shutter distortion in the higher quality pass | Illustrative burst timing, image degradation and readout. No vendor codec or matched receiver captures |
| Firmware and GPS | Betaflight and INAV pulse validation includes stick lift and freezes accepted values on rejected input. ArduPilot simulated GPS clears delayed fixes after signal loss. Satellite geometry evolves and wall reflections remain active with wind disabled | No complete flight-controller equivalence or real constellation ephemerides |
| Rendering | Conservative group rejection before individual tree tests. Reuse still-camera reflections briefly when pose and projection remain close. Preserve the selected graphics tier | Mobile GPU, memory pressure, heating, haptic and long-session measurements remain open |

## Checks and interpretation

379 automated tests passed including 12 focused additions. All three maps and six modes passed the source integration test. The haptic sequence used software checks. The web bundle compiled with a chunk size warning.

The primary settings probes found output differences for 194 Betaflight, 91 INAV and 90 ArduPilot entries. Another 923 extension entries had observable results. These are sensitivity checks. See firmware.csv and extensions.log.

The independent upstream script checked 923 identifiers, 65,536 OSD encodings, 88 VTX frequencies, 392 screen conditions, 603 current readings and 1,024 INAV filter pairs. Peak filter difference was 0.000798. See reference.log and checks/virtual-systems-reference.mjs for scope. Sources were [Betaflight 2026.12.2](https://github.com/betaflight/betaflight/tree/2026.12.2), [INAV 9.0.1](https://github.com/iNavFlight/inav/tree/9.0.1) and [Copter 4.6.3](https://github.com/ArduPilot/ardupilot/tree/Copter-4.6.3).

The earlier UIUC, NASA B0005 and Blackbox comparisons were rerun. See REALITY-UPDATE.md for methodology and earlier results. The generic motor prediction error remains large. Five additional UIUC sweeps covering 24 positive-thrust high-advance samples all improved thrust coefficient error relative to the original 0.45 clamp. Thrust coefficient RMSE fell from 0.05853 to 0.00580 and 0.06622 to 0.00338 on two 5-inch sweeps. The three small-prop runs improved more modestly. Power on the small prop remained unchanged. See extra.log. Retrieve the additional filenames listed in checks/advance-extra.mjs with .txt suffix from [UIUC volume 2](https://m-selig.ae.illinois.edu/props/propDB.html) and run the script with that directory as its argument.

The cloud physics-only benchmark measured p95 of 0.733, 0.479 and 1.162 ms per eight steps for hover, gusts and descent. This excludes the graphics pipeline and park grid. The additional flow-stability check runs a minute of free dynamics per controller without graphics, collisions or navigation, and records JavaScript heap snapshots after garbage collection. It is a stability check, not a route completion test.

## Reproduction

Run the following from the source root using the project dependencies. No Android tooling is invoked.

```sh
npm test
node integration.js --source
npm run build
node firmware-audit.js
node checks/extension-audit.mjs
node checks/virtual-systems-reference.mjs
node checks/flight-performance.mjs
node --expose-gc checks/flow-stability.mjs
CHROMIUM=/usr/bin/chromium SAMPLES=5 python3 checks/graphics-run.py /tmp/park-sample 0:3 1:1 2:2
```

The upstream reference check downloads tagged source and requires a C compiler. The graphics script uses Chromium SwiftShader with a 736 × 390 viewport. No measurements here certify Android frame rates or real-world flight safety.

## Timing results and unresolved stalls

Each virtual firmware completed 28,800 steps with finite state and normalized attitude. With the park grid and 1,200 synthetic obstacles, p95 for eight physics steps was 1.05 ms for Betaflight, 0.76 ms for INAV and 0.70 ms for ArduPilot. The worst individual batches were 32.4, 4.0 and 83.0 ms respectively. This includes runtime and host scheduling variability. Heap snapshots after warm-up were roughly 10–10.4 MB. This short check cannot rule out long-session leaks.

| Software renderer | Prior FPS | Repeat FPS | Prior p95 ms | Repeat p95 ms |
|---|---:|---:|---:|---:|
| Alpine Valley Ultra | 1.03 | 1.18 | 2350 | 2283 |
| Red Canyon Medium | 2.90 | 2.18 | 833 | 983 |
| Pacific Coast High | 1.90 | 1.73 | 1217 | 1200 |

These short samples vary significantly. The loaded folder preserves the earlier concurrent test before the fragment visibility correction. The repeat had no other active test suite. Neither run met the frame budget. On-device profiling is still needed to separate shader, draw, synchronization and thermal costs. The CPU-only results cannot be extrapolated to a 60 or 120 FPS claim.
