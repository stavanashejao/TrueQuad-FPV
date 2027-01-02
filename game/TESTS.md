# Verification and validation status

## TrueQuad FPV 1.21

- 572 automated tests passed. The production walkthrough and interrupted update test passed.
- In Chromium every page of the three firmware editors fitted without sideways scrolling at 640 × 360, 740 × 360, 932 × 430 and 1280 × 720. Pausing, tuning, saving, discarding and resuming passed for each firmware.
- Android build 23 passed its signature check with the same certificate as 1.20. The updater reconstructed the game from 17 published APK baselines and the packs before this one. Every one of the 636 files matched.
- Android hardware, sustained frame rates and real-world flight equivalence remain unverified.

## TrueQuad FPV 1.20

- 568 automated tests passed. The production walkthrough and interrupted update test passed. All 39 parks opened in Chromium without errors.
- Android build 22 passed its signature check with the same certificate as 1.19. The updater reconstructed the game from 16 published APK baselines and the 15 packs before this one. Every one of the 636 files matched.
- New tests cover add-ons, sticks, failsafe and hold settings, and the file types that installed apps accept in updates.
- Android hardware, sustained frame rates and real-world flight equivalence remain unverified.

## TrueQuad FPV 1.19

- 518 automated tests passed with no skips. The production walkthrough, interrupted update test and every browser check passed.
- 126 flights covered seven loaner frames, three firmware families and six flight modes in wind. All stayed upright except Betaflight Horizon after a flip beyond its tilt limit, where that firmware stops leveling too.
- 87 throttle release trials on 29 frames recovered within 1.05 s. All 39 parks loaded online and offline.
- Android build 21 passed signature and alignment checks. All 540 game assets matched production. The updater reconstructed the game from 15 published APK baselines and 14 previous packs.
- Android hardware, sustained frame rates and real-world flight equivalence remain unverified.

## TrueQuad FPV 1.18

- 479 automated tests passed with no skips. Production checks included flight, thermal interference, branch contact, haptics, input, pause and disposal. See the [flight model study](FLIGHT-LOADING.md) for calibration limits.
- Android build 20 passed signature and alignment checks. All 540 game assets matched production. The updater reconstructed the game from 14 published APK baselines and 74 earlier pack states.
- Android hardware installation, sustained frame rates and real-world flight equivalence remain unverified.

## TrueQuad FPV 1.17

- 470 automated tests passed with no skips. Production checks included flight, thermal interference, branch contact, haptics, input, pause and disposal. See the [flight model study](FLIGHT-LOADING.md) for calibration limits.
- Android build 19 passed signature and alignment checks. All 520 game assets matched production. The updater reconstructed the game from 13 published APK baselines and 61 earlier pack states.
- Android hardware installation, sustained frame rates and real-world flight equivalence remain unverified.

## TrueQuad FPV 1.16

- 449 automated tests passed with no skips. Production integration checks covered menu selection, controls, flight, pause and disposal. The [park row check](checks/park-strip.py) tested 39 selections online and offline, touch scrolling, keyboard, wheel, retries, delayed downloads, rotation and reload in Chromium. The [offline check](checks/compact-install.py) tested the installed web app and flight after an offline reload. With the Android asset origin emulated, all 36 bundled expansion layouts opened without network requests for map packs.
- Android build 18 passed signing and alignment checks. All 484 game assets matched the production output. The OTA reconstruction check covered 12 published APK baselines and 49 previously published packs, with restart, confirmation and a repeat check.
- See [scenery tests](docs/scenery.md) for the renderer checks. Software WebGL cannot establish sustained Android frame rates. Installation, rendering speed, storage pressure and rollback on physical phones remain unverified.

## TrueQuad FPV 1.14

- 408 automated tests passed with zero skips. The production integration exercised all three parks, six modes, touch and keyboard input, the update bridge, thermal interference, haptic events and pause controls. The gallery ran on software WebGL. The touch viewport check switched a 3″ setup from 99° to 45° and back, then verified a 150 m game limit and six wind levels in portrait and landscape.
- [Camera and climb checks](WATER.md) cover field of view overrides, frame-specific gameplay caps, gusts, density and the shared water surface. [Performance checks](PERFORMANCE-PASS.md) describe the limits of software-rendered timings. Physical Android installation, real controller feedback and sustained 60 or 120 FPS remain unverified.
- Android build 16 passed alignment and signing checks. All 424 game assets matched the production output. The updater reconstructed these files from ten clean installs and 28 prior packs. The bytes below include the signed index and compressed blocks. The last column starts with the most recent pack available before 1.14, or the installed APK for 1.13.1.

| APK | New pack | From fresh install, bytes | From previous content, bytes |
| --- | ---: | ---: | ---: |
| 1.5 | 6 | 15,854,998 | 742,228 |
| 1.6 | 5 | 15,806,758 | 741,820 |
| 1.7 | 8 | 15,520,205 | 740,417 |
| 1.8 | 5 | 15,520,205 | 740,417 |
| 1.9 | 4 | 15,525,886 | 740,418 |
| 1.10 | 3 | 15,520,206 | 740,418 |
| 1.11 | 2 | 4,419,091 | 670,931 |
| 1.12 | 2 | 3,914,254 | 668,976 |
| 1.13 | 2 | 658,347 | 658,347 |
| 1.13.1 | 1 | 658,347 | 658,347 |

## TrueQuad FPV 1.13.1

- 350 automated tests passed with no skips. Production integration covered all six modes, the three parks, controls, telemetry and pause. [Park tests and limitations](PARKS-DEVELOPMENT.md) include the software renderer timings.
- Chromium decoded all 16 music, ambience and sound effect files offline. The audio tests covered five tracks, mute, stereo direction and a motors-only replay export. [Flight audio](FLIGHT-AUDIO-1.13.md) documents the measurements and synthetic sources.
- APK signatures, alignment and 424 packaged game files passed verification. The update verifier reconstructed all 424 files from 28 starting states across nine APKs. No physical Android frame rate, thermal, Bluetooth audio or installation measurements are available.

## TrueQuad FPV 1.11

- **Simulation and menus** · 201 Node tests passed. Production integration covered all three parks, six flight modes, a simulated Android update bridge, touch and keyboard controls, haptic event generation, pause and resume, the tuning panels and lab recordings.
- **Flight study** · Running `node checks/run-flight-study.mjs` reproduced the three [study files](FLIGHT-STUDY.md#reproduce-the-checks) byte for byte. The 1,508 prop and frame trials, 319 weather trials and 42 controlled changes are synthetic cases. They check repeatability and the modeled responses. They cannot establish flight accuracy for real hardware.
- **Rendering** · The card generator rendered 342 catalog entries in Chromium. All camera variants responded to separate red and blue reflection probes. Geometry and finish checks distinguished variants within each part family. All 342 GLB files exported and loaded again with matching bounds.
- **Repairs** · `python3 checks/workshop-damage.py` ran on the production bundle in Chromium with software WebGL and mobile touch emulation. Rapid swaps triggered the fitting animation, and reduced motion suppressed it. A synthetic eight-part damage record opened the inspection views. Replacing the pack cleared its wear and retained the other seven entries. The flight scene loaded with the remaining damage.
- **Content updates** · The updater tests covered skipped versions, signature checks, partial downloads, retry, integrity, rollback and replay protection. The signed Android 1.11 APK passed Android v2 and v3 signature checks with the existing certificate. The published updater implementations reconstructed all 410 game files from the six Android 1.5–1.10 baselines and all 13 prior packs in local tests. Each updated game reopened and reported current. [Download sizes by version](ota/README.md). The Android package code advances to 12. There are no new native features relative to 1.10.
- **Still unverified** · Physical Android frame times, WebView startup and updater behavior on individual devices, controller vibration strength, and calibration against a measured hardware build.

## Android 1.9 game content on previous releases

- The published APKs for 1.5 through 1.9 passed the Android signer and release checksum checks. Their embedded baselines were used directly.
- The 1.5–1.8 releases contain identical update engine source. Its Java implementation installed the downloaded public packs and compared all 68 game assets byte for byte with 1.9. We checked 155 block downloads across the two repository addresses and the four public indexes.
- Each of these starting states passed. Reopening the confirmed update and checking again returned current.

| APK | Starting states | End state |
| --- | --- | --- |
| 1.5 | Bundled, Pack 1 | Pack 2 |
| 1.6 | Bundled | Pack 1 |
| 1.7 | Bundled, Packs 1, 2 and 3 | Pack 4 |
| 1.8 | Bundled, Pack 1 | Pack 1 |
| 1.9 | Bundled | Bundled |

- Mobile Chromium with a simulated Android update bridge went from the original 1.7 menu through Pack 4 to the 1.9 menu, retaining the selected build and starting an automatic check. This checks the UI separately from the Java reconstruction. No physical phone was used.
- The multi-build planner discovered all five APKs. A second pass made no changes to the live feed snapshot. The OTA regression suite uses temporary keys to test separate pack numbers, a changed file shared across builds, signature failures and baseline mismatches.

## Android 1.9 build checks

- All 175 Node tests passed. Production integration exercised six game modes, two practice venues, twelve park starts, GPS gating, lift-off, pause, thermal video effects and control feedback.
- Mobile Chromium exercised firmware-specific pause and resume, draft isolation, persistence, GPS setup, moving a compass instrument and the reduced-motion menu. The ready update state used a simulated native bridge.
- [588 paired response comparisons and 28 class trials](PRESETS.md) cover the seven frames and four virtual controllers. They are repeatability checks on synthetic models.
- Android 1.9 uses versionCode 10. The APK passed ZIP integrity, alignment, v2 and v3 signature verification. Its signer matches 1.8. All 68 game assets match the web build.
- The 1.8 release APK matched its published SHA-256. Using its embedded index and its version of Updates.java, signed Pack 1 reconstructed all 68 files byte for byte. The updater test suite covered interrupted downloads, offline preparation, integrity and rollback.
- Physical Android installation, gamepad vibration, sustained frame pacing and real-world flight accuracy remain unverified.

## Earlier development checks

- 159 Node tests passed. Production web integration passed, including switching loaners, retaining the tuned gain, opening the selected model in the shop, and a simulated Android bridge with no update dialog.
- Mobile Chromium passed all three firmware cases with touch stick visibility, manual video delay, restore to Auto, cancelled drafts and resume.
- Android Java sources compiled against API 36. The OTA tests passed including verification of prepared content after an offline relaunch, installation, interruption, rollback and rejection of invalid data.
- The preceding source checks were run before 1.9 packaging.

## In-flight tuning and control changes · Android 1.8 and 1.7 Pack 3

- The Java updater reconstructed all 80 game files from both the original 1.7 APK and Pack 2. Each file matched the 1.8 APK. Signature, rollback and interrupted download checks passed.

- `npm run verify` passed all 155 tests on Node 24, built the production web assets and passed the integration checks. Vite still warns about large chunks.
- The stick tests cover analog and digital response, full deflection, throttle, release, holding a touch across mode changes and recovery from a bank in the Betaflight, INAV, ArduPilot and loaner models. Integration checks exercise the mode buttons, number keys and a simulated D-pad, including preservation of the active position, battery state and recording.
- `checks/pause-flight.py` runs the production game with mobile touch emulation. It opens each fitted editor from Pause, saves one gain, discards a second draft, checks the saved gain, changes stick settings, checks the secondary menus and resumes the flight. It checks the pause layout at 360 × 770, 568 × 320 and 800 × 360.
- All three browser cases passed in Chromium. A separate Alpine Valley run with simulated GPS paused at 0.9 s, saved a Betaflight gain and resumed in Horizon. The HUD checks included a 390 × 820 phone layout with the plot toggled.
- The browser uses software WebGL. These checks do not measure frame rate, controller latency or comfort on physical Android devices. The ArduPilot and loaner Horizon assists are game approximations.

To repeat the optional touch test, install Python Playwright and its Chromium browser. After `npm run build`, run `python3 checks/pause-flight.py`. Set the `CHROMIUM` environment variable to use a local Chromium executable.

## Android 1.7

- 152 automated tests passed on Node 24. The production web build and integration checks passed. The bundler warns about large JavaScript chunks.
- Mobile-sized Chromium with software WebGL reproduced VTX 0% and the black digital view using a saved DJI O4 selection and the released APK assets. The same selection showed the Alpine Valley scene at VTX 100% after the fix. The hardware test covers every catalog transmitter and explicit firmware power-off. With WebGL disabled, Chromium showed the overhead backup map.
- Three 42-second virtual return trials started about 78 m horizontally from launch, with 4 m/s ambient wind, a nonzero initial heading, a simulated ridge, and a GPS-equipped Halo. Betaflight, INAV and Copter models each ended within 1.6 m of the original airborne spawn. Tests also cover indoor and missing receivers, delayed acquisition, lost fix, override, and D-pad input.
- Checked the main-menu update button in mobile-sized Chromium and tested the update flow with a simulated Android bridge, including progress after closing the panel. Phone and physical controller validation remain pending.

## TrueQuad FPV Android 1.6

All 144 automated tests passed. The production build and integration checks passed, including touch and keyboard flight, simulated update bridge, haptic events and survey saves. Verified APK alignment, signing certificate continuity and launcher metadata. Physical device upgrades and Bluetooth hardware remain unverified.

## Android 1.5 · signed content pack 1

**144 tests passed with zero failures or skips** on Node 24.22.3. The web build, integration checks and `npm run test:ota` passed. The web build warns about large JavaScript chunks.

- The [1.5 APK](https://github.com/stavanashejao/TrueQuad-FPV/tree/android-1.5) matched its published checksum and verified with Android v2 and v3 signatures. Its manifest reports versionCode 6. Pack 1 uses the baseline and public key extracted from that APK. No new APK was built.
- The Java updater from the 1.5 source reconstructed all 81 packaged game files exactly against the production output. The actual signed pack passed simulated interruption and resumption, a failed trial launch followed by rollback, a confirmed restart, a repeated update check and restore. The signed index is 9,212 bytes and the 65 compressed blocks total 547,208 bytes. [OTA details](ota/README.md)
- A scripted Chromium check at 844 × 390 with software WebGL loaded the APK game files, saved a Halo build, switched to the reconstructed files and retained Red Canyon and the build. It exercised the new Betaflight editor, launch, flight input, HUD placement, pause and the Android 1.5 JSON view. The bridge status was simulated. Separate Java tests exercised the actual update store. Physical Android WebView installation, clipboard limits, storage pressure, phone frame timing and gamepad feedback remain unverified.

## Virtual systems · earlier source verification

**142 tests passed, zero failures or skips** on Node 24.22.3 with `npm run verify`. The production web build and integration checks passed. The renderer and Android export bridge in the automated tests are simulated. The Java sources compiled against Android API 36. The large web bundle warning remains. No APK or OTA was generated for this change.

- Repeated the [375 core probes](docs/firmware-audit.csv) with identical results. [New probes](docs/virtual-systems-audit.csv) covered the 922 additional controls and one derived readout. All 923 names matched the original candidate list and upstream references. A positive probe establishes a change for the tested inputs. The [test scope](VIRTUAL-SYSTEMS.md#what-the-tests-establish) describes the isolated upstream comparisons and remaining limitations.
- The suite covers the board alignment start check, overlay-only edits during flight, INAV idle logging, virtual video load, a matching battery profile and the separation of navigation sensor faults from true motion. Hardware, phone layouts, sustained Android frame rates and the native file picker still need device testing for this change.

## Local intelligence · source only

* The 125 Node tests passed, including command restrictions, audio clip checks, fitted weather and load response, forecast recovery and optional crossflow energy loss. The production browser bundle and integration suite exercised maps, menus, firmware, the lab, controller setup, thermal effects and canopy contact.
* Chromium compiled the terrain shader and ran Whisper Tiny English locally. The worker transcribed a Piper-generated “Show tracking.” clip correctly. A longer P explanation contained recognition errors. No live microphone, physical Android controller or phone frame-rate measurements were made.
* Five Node runs of 100,000 paired crossflow and frame forecast calls averaged 41.8, 10.6, 0.7, 2.1 and 1.6 microseconds per pair on this shared host. This excludes rendering. It cannot establish 60 or 120 FPS. Held-out synthetic blur recovery reduced normalized luminance RMS error on cliff_side from 0.01849 to 0.01449. The in-game shader uses mip levels, so visual quality still needs device review.
* Weather, damage, crossflow and diagnosis use synthetic targets. Historical flight trials predate this impact model. No measured crash, outdoor weather or crossflow validation has been performed.
* The haptics integration check missed one pulse in an early run under load and passed in two later full runs. Device vibration is unverified. The local delta test exercised resumption, rollback and integrity checks with test keys. No APK or live update was produced.
* Chromium loaded Qwen3 1.7B Q4 with separated weights and emitted 21 token callbacks before the external seven-minute test cutoff. A complete response and its quality are unverified. This path is experimental and too slow for live coaching on the test host.

## Delta updates and controller audit · source only

**116 automated tests passed with zero failures or skips** in `npm run verify` on Node 24.22.3. The production web build and integration suite passed, including the Android menu with a simulated update bridge. The service worker test uses an in-memory cache and checks changed-file downloads, integrity and old-version availability.

- Ran the [1,260 trial studies](VALIDATION.md) and repeated all 550 [firmware probes](docs/firmware-audit.csv) with identical CSV results on the final probe run. Four [real-log replays](REALISM.md) cover the optional VX3.5 model. The first log was used for fitting.
- All Java sources compiled with ECJ against the Android 36 SDK using Java 8 compatibility. D8 successfully converted the classes for minimum API 26. `npm run test:ota` used ephemeral keys and local files. A small insertion in a renamed 2 MiB asset plus a changed entry point needed two blocks totaling 40,450 uncompressed bytes. A separate entry-point edit to the production bundle required one 1,348-byte compressed object and a 2,782-byte signed index, excluding network headers.
- The Java tests exercised rejection of tampering, wrong build, corrupt data and downgrade, resume after interruption, zero-data updates, startup rollback, confirmation and restore. The production asset fixture also passed Java assembly and opening the new entry point and unchanged icon.
- No APK or live update feed was released. Physical Android storage, WebView, Bluetooth feedback, frame pacing and live HTTPS delivery still need device testing. See [update instructions](ota/README.md).

## Earlier source changes after Android 1.4

**111 automated tests passed, zero failed or skipped** on Node 24.22.3. The web integration run also exercised an FPV video signal with a hot virtual VTX and after cooling, and a live brush through an Alpine Valley pine. The unit tests cover overlapping foliage, a second pass after leaving the canopy, guard protection, the damage switch, trunk deflection, shop wear persistence and repair, four LED modes and virtual crash disarm.

Chromium at 393 × 852, 844 × 390, 667 × 375 and 1280 × 720 was used to check the main navigation. The phone-sized workflow included equipping a Halo, selecting Sequence lighting, saving Betaflight BEEP from Tune and adjusting resolution, reflections and blur during pause. Physical Android hardware and frame pacing still require device tests. The web build reports a large main bundle. See the [realism audit](REALISM.md) for the 394 setting probes and 10,838 real-log windows. These source changes have no Android release yet.

## Source changes after Android 1.3

**108 automated tests passed, zero failed or skipped.** Ran `npm run check-source` on Node 24.22.3. Integration checks passed for the shop and controller flow, six game modes, pause, resume, settings, haptic requests, lab recordings, quizzes, mapped areas and survey saves. These are source tests. The integration renderer is a spy.

- The [simulation report](VALIDATION.md) includes four CSVs with 1,260 virtual trials. Regression tests cover free fall at two mass scales, motor power and charge balance, the analytical thermal solution, idle heat and cooling, drive limiting, wake feedback and impact priority. [Controller results](RESPONSE.md) include failed settling criteria and four public flight-log comparisons.
- Touch-enabled Chromium with software WebGL exercised a landscape phone layout at 844 × 390, including an INAV flight, the phone feedback test with a mock bridge, dual output selection, a thermal bench load and airflow change, plot inspection, Live physics, field of view, resume and exit. The [workshop](docs/views/workshop.png) and camera flow were also checked at phone sizes including 393 × 852. [Night before](docs/views/night-before.png), [Moonlight](docs/views/night.png) and [Bright](docs/views/night-bright.png) show Oeschinen Lake at midnight at 720 × 360. Dim was also selectable in Pause.
- The Android player and input bridge compiled with ECJ using the Android 36 SDK and Java 8 source compatibility. A mocked phone and gamepad verified routing, muting and cancellation. Physical vibration strength, timing, Bluetooth driver behavior, on-device frame pacing, OLED black levels and battery costs remain unmeasured. The APK linked below predates this work.
- `node approach-benchmark.js` times only the grass update at 2.5 m above terrain. The high-detail path has 120 warm-up and 1,200 measured calls at 0.42 m forward intervals. Over three alternating runs against the 1.3 grass code, terrain lookups fell from 4,391,455 to 189,664. Median run p95 fell from 3.450 to 0.175 ms and p99 from 6.280 to 1.064 ms on the development CPU. This excludes rendering and device scheduling. Timing tests also cover synthetic 120 Hz display jitter and 60 Hz pacing. Neither benchmark guarantees Android frame rate or zero stutter.


## Android 1.3

**87 tests passed, zero failed** on Node 24.22.3 with `npm run check-source`. The integration checks cover the mandatory first build, a change to an INAV roll gain, switching to a loaner and returning to the saved build, menus, settings, all six game modes, both practice spaces, controller input, haptic requests, the lab and mapped landscapes.

- The catalog checks cover reachability of all 169 entries, frame/video/receiver matching, checkout without double billing, insufficient funds, switching parts and damage persistence. A hard-impact case verifies that replacing the damaged pack changes loaded voltage while leaving the worn ESC in place.
- All six starter frames hover in the synthetic still-air scenario under each of the three workshop controller families. The tests exercise every editable INAV and Copter parameter in a selected maneuver, check Betaflight profile defaults, numeric extremes and controller-specific responses, and run the existing deterministic replay tests. This does not validate equivalence to any firmware or physical airframe.
- The scheduler tests use generated callback times at 60, 90, 120 and 144 Hz, plus a 30 Hz overload and a high-refresh recovery scenario. They check frame selection, reflection scheduling and resolution changes. Physical display refresh and sustained mobile FPS remain unmeasured.
- In touch-enabled Chromium using software WebGL at 393 × 852 and 844 × 390, a fresh session built a Halo 3.5″ with Walksnail, chose a finish, virtually flashed Copter and reloaded. A simulated worn battery replacement cost 30 credits, retained the Copter editor and cleared the pack wear. The walkthrough checked gamepad indicators, switched back to Betaflight, saved roll P, started the indoor gym and opened Repairs from pause. A separate 720 × 360 pass rendered the lake in Punch mode and the gym with the counter and radio visible. No shader errors were reported. Controller input was simulated.
- Compiled the Android activity and gamepad adapter against the Android 36 platform with ECJ. The production integration checks passed. APK version code 4 has the same application ID and signing certificate as 1.2. Verified v2 and v3 signatures, alignment and all 66 packaged assets. The main JS chunk exceeds the Vite warning threshold. Physical Android performance remains unverified.

### Recorder cost

For a local comparison against commit `cfe1f05`, the recorder was warmed with 1,920 ticks of a Halo 3.5″ in Level with the current Betaflight preset. Each timing batch pushed the same warmed state 12,000 times. Nine batches per implementation alternated order, with garbage collection before timing. Two runs produced median times of 157 and 234 ms for the older recorder, and 16 and 20 ms for the current recorder. This isolated Node measurement excludes integration, rendering, audio and input. Scheduling variance was substantial. The old and new samplers also returned identical values for all 77 fields over 2,000 changing states with a timed prop fault.

[Workshop details and model limits](WORKSHOP.md) · [Betaflight coverage](tuning/README.md)

## Android 1.2

**74 tests passed, zero failed** with `npm run verify` on Node 24.22.3. The production integration harness passed all six game modes, both practice spaces, the three mapped regions, control selection, saved preferences and the haptic flight sequence. Vite reported a large JavaScript chunk. Performance on older Android devices is unverified.

Android Build Tools 36.0.0 verified v2 and v3 APK signatures and four-byte alignment. Version 1.2 uses version code 3, minimum SDK 26, target SDK 36 and the same package name and signing certificate as 1.1. The only requested permission is `android.permission.VIBRATE`. All 66 packaged web assets matched the production output byte for byte. The DEX contained the activity, controller adapter and multi-channel vibration support.

APK SHA-256 `4535228b967e8447835c8c087f68351715bd16bd10f28cf1c8a83bb1272532a2`

A separate touch browser test read the signed APK directly at the Android asset origin, blocking external requests. At 844 × 390 it loaded the animated Halo preview, sent a test command to a simulated Android controller bridge, started Free Flight on Oeschinen Lake, changed camera, paused, applied a bent propeller fault and observed a second rumble command on resume. This exercises packaged JavaScript in Chromium with software WebGL. No Android runtime or physical gamepad was connected.

Six feedback tests cover contact speeds, component faults, both web actuator paths, rejected effects, Android bridge messages, calibration profile migration, strength zero, selection and disconnection. They also inspect the propeller meshes on all six frames with two, three and four blades, opposing rotation, and a still pose. The integration harness runs a gym flight with a simulated controller. It checks a bent propeller, repair, cancellation, a light landing with wear off, an impact with wear on, and a terminal crash with one combined pulse.

A touch-enabled Chromium session with software WebGL checked the menu and controller panels at 844 × 390, 390 × 844, 1340 × 810, 667 × 375 and 360 × 640. It covered tapping, dragging, keyboard rotation, saved animation pause, reduced motion, changing from Vortex to Halo, and accessing the saved 40% test strength through the in-flight settings. An instrumented browser actuator received the expected test commands. This verifies output requests only. The Android Java sources compiled against API 36 with ECJ. Current source requests the normal Android vibration permission. Bluetooth drivers, motor ordering, actual intensity and device performance still need physical testing.

Twelve weather and damage tests cover time rollover, input validation, adaptive decisions, repeatability at different display rates, atmospheric response, impact geometry, guard wear, fault scheduling and repair, rotor dynamics, all six frames under faults, weather rendering state and matched lab runs. The integration harness also checks weather selection and persistence, pause restrictions, indoor isolation, deliberate faults, repairs, all eleven quizzes and the replay plots.

Touch-enabled Chromium with software WebGL tested the weather and damage panels at 390 × 844 and the flight HUD at 844 × 390. The session saved a shower, reloaded it, flew the practice field, changed to crosswind, applied a rear-right bent prop, resumed, repaired wear, canceled a scheduled fault and switched off impact damage. It then flew Oeschinen Lake in evening rain and restored map lighting. A separate Balanced-quality test rendered the Alpine Valley through morning, noon, evening, night and static lighting without WebGL errors. None of these tests establish device frame rate or physical calibration.

Six tuning tests check the two firmware catalogs and control coverage, saved profile isolation, five rate curves, paused retuning, deterministic flight across six frames and bounded output at parameter extremes. The source integration test also exercises settings search after a redraw, direct PID editing, RPM filter weights, save and refresh, controller switching and preservation of the paused flight and replay.

A separate touch-enabled Chromium session using software WebGL tested 844 × 390, 390 × 844 and 1390 × 960 viewports. It exercised profile copy, Show all PIDs, keyboard search, a reference tab, Quick rates, filter weights, controller options, cancel, reload, paused weight adjustment, switching to 4.5.5 and resuming a gym flight. It completed without page errors. These checks cover browser behavior. They do not establish pixel parity, real-world fidelity or native Android performance.

The seven stick tests cover both Acro hold layouts, Radio, Spring, three throttle mappings, zero-throttle descent with residual motor RPM, Level isolation, simultaneous touch, lost pointer capture, cancellation and held gamepad input at 30, 60 and 120 Hz. The three audio tests cover motor and blade-pass frequencies across six frames and three blade counts, wake response, panning, camera and duct effects, indoor masking, asset availability and mix settings.

A touch-enabled Chromium check at 844 × 390 selected Left hold and Zero, cycled the score, muted audio, reloaded and opened the indoor gym. The HUD showed 0% at center and 63% on release after a tap above center. The recenter and pause controls worked. The mixer was also inspected at 390 × 844. A separate Web Audio test with music disabled measured zero peak output after pause and mute, nonzero output on resume, suspension on blur and recovery on focus. All seven local audio assets decoded. A 16-second stereo offline render with a simulated Halo 3.5″ and scheduled game cues measured peak magnitudes of 0.286 and 0.264. Those levels describe that test sequence only.

Android WebView audio behavior, physical Bluetooth stick feel, interruptions, phone speakers and long-session performance require device testing. The earlier Android 1.1 tests and source log below apply to the previous version.

## Android 1.1

The earlier 40 tests and production integration harness passed on Node 24.22.3.

The release run used `npm run verify` followed by a clean Android build. Android Build Tools 36.0.0 verified v2 and v3 APK signatures, the same signer as the earlier local package, and four-byte alignment. The packaged manifest reports version code 2, minimum SDK 26, target SDK 36 and no requested permissions. The DEX includes both Player and PadInput. All 48 files in the production web bundle matched the corresponding APK assets byte for byte.

The packaged game ran in a touch-enabled 844 × 390 Chromium session using software WebGL 2. The test served requests from the signed APK at the Android asset origin. It loaded 23 assets with no script, console or missing resource errors during map selection, launch into Oeschinen Lake, camera change, pause and exit. The test covered the web assets. Native code did not run on a phone or emulator.

APK SHA-256 `d472c00aa7d763e64ccd88e2e6f9b4a31ee19eb105dbab34e1e3921d8fd36618`

## What was checked

| Check | Evidence and scope |
|---|---|
| Fundamental dynamics | Weight versus hover, density, square-law rotor speed, diameter scaling at constant coefficient, positive inertias, physical inertia inequalities, thrust projection at 0°, 60°, 90° and 180° of bank. |
| Conservative limit | 60 simulated seconds of torque-free tumbling. Relative errors in kinetic energy and spatial angular momentum stayed below 1 in 10⁹ at each one-second check. The pure constant-torque test requires angular error under 10⁻⁵ rad at 480 Hz and ratios above 3.95 on two successive step halvings. This convergence result applies to the attitude subproblem. |
| Descent and interaction | Analytic quadratic drag fall from rest after one second, speed tolerance 0.012 m/s and distance tolerance 0.01 m. Ring centerline limit and sign reversal outside the disk. Downwind drift, history advection, cross-rotor overlap, decay and normalized axial versus transverse descent. |
| Environment | Moisture, pressure, temperature, indoor override, wind direction, hub gradients, gusts, boundary distances and disabled effects. |
| Hardware | Battery circuit power balance in the feasible branch, charge units, polarization recovery, motor heating, KV, lag, ESC response and voltage sag. |
| Controller and sensors | Delay, PID and feedforward, specific force, torque exchange, directional roll/pitch/yaw, stabilization, noise, vibration and sensor filtering. |
| Contact | Friction, angular impulse, restitution, non-increasing collision energy in a reference impact, simulated damage and opt-out. |
| Numerical regression | All 18 scenarios sampled for finite telemetry with six profiles represented. Another sweep used 96 deterministic hardware, atmosphere and controller combinations with 600 ticks each. Identical command ticks at 30, 60 and 120 Hz presentation schedules yielded identical final samples. Fixed ticks do not synchronize arbitrary real input-device timestamps. |
| Lab | Physical controls exercised during a moving maneuver, effect switches, invalid values, intersecting disks, known 47 Hz spectrum tone, rolling timestamp order and exact position/quaternion correspondence. |
| Gamepad | Mock Gamepad API and native event snapshots. Asymmetric endpoints, incomplete calibration rejection, center, deadband, inversion, axis reassignment, button conflicts, held buttons, save/restore, loss of device, reactivation at neutral. |
| Integration | DOM interaction, all channel groups, eleven quizzes, saved pairs, map and frame selection, all six flight modes, two practice venues, camera changes, throttle, a full Acro flip, live chart and controller-loss pause. Three scene graphs and 30 gate centerlines were checked with no sampled course contacts. |

## Landscape checks

All 24 scenic sights and the 12 real starting views passed height and map-bound checks. Nine gap approach paths passed collision checks. The 30 timed-course segments retained zero contacts. The three aerial landscapes also ran under a virtual clock with a renderer spy. Map selection, local elevation loading, marking a pin, placing a custom pin, climbing, pausing and saving passed.

Terrain patch tests verified that each triangle appears once and that shared edge positions and normals use the same buffer. A photo regression compared per-channel changes at the seven source joins in each direction against each mosaic's mean adjacent-pixel difference. Each direction was within the 25% regression limit. This statistic cannot exclude isolated visible seams.

Local headless Chromium with WebGL 2 and SwiftShader rendered the outdoor maps and the same Swiss tree from several angles. With one tree isolated, the wind test counted changed pixels in the green channel at 432 × 300 with a threshold of three levels. Time passing in calm air changed 0 pixels. Introducing wind changed 5,472 pixels, advancing time in wind changed 5,200 pixels and moving the camera around the tree changed 6,555 pixels. No WebGL error was reported.

Automated views covered 1260 × 740, 844 × 390, 667 × 326 and 390 × 844. The interaction pass selected lighting and a launch, switched collections, entered Free Flight, placed an atlas pin, took a picture and verified one gallery entry after leaving flight.

## Published data check

The fitting procedure in `prop_fit.py` was run on nine public UIUC data files. It separates static, fit and holdout sweeps for each test propeller. The 31 withheld points were used to compute the errors in the [study](FLIGHT-STUDY.md). The JS regression suite spot-checks one withheld point per curve. Accuracy on isolated axial propeller sweeps does not imply accurate dynamic flight, especially for the ducted 3.5-inch proxy.

## Timing sample

One local run of `node benchmark.js` performed five seconds of mixed motion per vehicle after one second of warmup. Includes the recorder. Excludes WebGL, browser layout, wireless input, sound and worker messaging. Elapsed times reflect one host run and can vary with scheduling.

| Synthetic profile | Elapsed ms / simulated s |
|---|---:|
| Vortex 5″ | 59.1 |
| Halo 3.5″ | 30.4 |
| Kestrel 7″ | 36.9 |
| Midge 1.6″ | 27.4 |
| Quill 3″ | 55.7 |
| TrueQuad 5″ | 27.9 |

One 2.5 s descent pair took 398.2 ms before serialization.

## Still unverified

- Software WebGL checks cannot establish phone GPU throughput, frame pacing, physical touch ergonomics or perfect photographic continuity. The quality presets need on-device profiling.
- Actual Bluetooth pairing, button layout on the user's pad, Android lifecycle, native photo export, offline installation and sustained thermal behavior of a phone require physical-device checks.
- Flight tests on a matched quad, withheld real flight traces, measured inertia, motor and duct coefficients, and independent review are missing. The solver does not resolve deformable propellers, individual tip filaments, chemical battery dynamics, ESC switching, or a complete three-dimensional atmospheric flow field.
- Developer comparison values and thresholds describe synthetic scenarios. No space agency or Betaflight project has validated or endorsed this software.

## Reproduction

Run `npm run check-source` in this directory with the locked dependencies installed. The log below is the earlier 1.1 baseline with routine npm setup lines removed.

```text
✔ Center, asymmetric sweep, partial calibration rejection, linear dead zone and inversion (3.985366ms)
✔ Held buttons, conflict resolution, neutral safety, unplug and reconnect (1.669393ms)
✔ Native snapshots, calibration UI, mapping persistence and no stuck inputs after loss (383.891215ms)
✔ Moments are realizable for all frames, spreads and weights (5.636555ms)
✔ Torque-free tumbling conserves both energy and world angular momentum for 60 s (169.878651ms)
✔ Constant torque follows the analytical rotation, with second order convergence (13.859058ms)
✔ A turning rotor exchanges equal and opposite angular momentum with the body (0.326922ms)
✔ Wake strength, delay, advection and memory depend on past motion (21.3437ms)
✔ Normalized descent into a fresh rotor wake causes greater exposure than lateral flight (559.096727ms)
✔ No negative dissipation from body drag, hover holds per axis and finite battery power at slider limits (989.054949ms)
✔ Ring quadrature agrees with the centerline limit and reverses sign outside the disk (0.453839ms)
✔ Per-hub wind gradients act through local rotor flow and the no-wind switch removes them (1.284603ms)
✔ All six aircraft and every lab scenario stay finite with all channels sampled (3771.634686ms)
✔ Wind, pressure, moisture and temperature at fixed conditions (1.574356ms)
✔ Equivalent circuit, coulomb counting, sag, polarization, heat, ESC delay and KV (48.40101ms)
✔ Normal restitution, sliding, angular impulse, damage and damage opt-out (0.832447ms)
✔ RC queue delays, specific force, feedforward and center of thrust (1.341669ms)
✔ Spectrum resolves a known tone, rolling telemetry preserves exact state (12.000351ms)
✔ Same solver ticks give identical output across 30, 60 and 120 Hz render schedules (141.209492ms)
✔ Parameter validation and non-overlapping disks (10.257611ms)
✔ Each physical control influences the intended live calculations in an excited maneuver (2469.057895ms)
✔ Effect isolation switches reach the appropriate physical state (322.049264ms)
✔ 96 seeded hardware and weather combinations stay finite for 600 mixed ticks each (3584.151637ms)
✔ All three survey grids decode, align with the vertices and support 24 unique sights (497.508004ms)
✔ Both sides of a terrain join reference the same attributes and every triangle is rendered once (279.919183ms)
✔ Tapered trunk, radial limbs and secondary shoots have valid indexed cross sections (29.877927ms)
✔ Gap rewards require passing through two faces without exiting sideways or backing out (634.746931ms)
✔ Photo joins stay within 25% of the map's own average pixel contrast (1845.901406ms)
✔ Weight = mg, level hover and density at altitude (343.32754ms)
✔ Mass, geometry, prop and motor lag influence independent terms (4.889317ms)
✔ Wind moves an uncorrected quad downwind and closed loop brakes when sticks release (906.051869ms)
✔ Gust, wake and surfaces with directional motion (343.148879ms)
✔ Reaction yaw, rate PID, latency, gyro vibration and battery sag (89.177416ms)
✔ Signal attenuation, terrain shadow and band (0.527125ms)
✔ Deterministic mixed maneuvers and stable state under gusts (5732.515867ms)
✔ Each paired experiment has a finite, measurable effect on all frames (3235.301407ms)
✔ Held-out UIUC propeller points, separate RPM sweeps (0.746567ms)
✔ Bank reduces vertical support, inverted thrust adds to gravity (4.757812ms)
✔ Roll, pitch and yaw signs, torque cancellation and return to zero rate (127.294625ms)
✔ Gravity and drag compare with analytic quadratic-drag fall from rest (48.412865ms)
ℹ tests 40
ℹ suites 0
ℹ pass 40
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 16072.437846
UI logic passed · maps, aircraft, menus, six modes and settings
Physics lab navigation, twin recording, all channels, saved settings, quizzes, controller panel passed
Alpine Valley 5630 pines 86 colliders 0 course contacts []
Five seconds forward [ '4.0', '17.2', '178.8' ]
Red Canyon 0 pines 177 colliders 0 course contacts []
Five seconds forward [ '3.9', '17.5', '166.6' ]
Pacific Coast 4944 pines 113 colliders 0 course contacts []
Five seconds forward [ '-9.2', '17.1', '185.9' ]
All game modes advanced under touch and keyboard input, camera toggle, pause, resume and exit. Render spy calls 1165
Survey starts, map pins, elevation files, moving and saving passed on all three real areas.
```

## Android 1.10 release checks

The simulator suite passed 181 tests. The production integration run covered all six activities. Mobile Chromium emulation verified saving HUD changes during pause and resuming in Betaflight, INAV and ArduPilot. Each of the 212 PNG cards loaded and the GLB exports were checked by reimporting them. The 1.7 bridge simulation retained the saved quad after Pack 5. Verification also checked signatures, the 280 game files in the APK, and reconstruction from the 1.5–1.9 baselines and previous packs. These checks do not measure performance or installation on a physical Android device.
