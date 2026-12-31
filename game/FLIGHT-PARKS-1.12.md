# TrueQuad FPV 1.12 · park flight test

**Historical test of Android build 13.** This report describes the 1.12 test APK before public release. [Get the current version and signed updates](README.md#android-download). Keep the current installation if you rely on stable saves. The test app shares its application ID and certificate. Android normally blocks installation of a lower version code over a higher one. Use a second device to keep your main installation separate. Uninstalling can delete local progress.

## Pick your line

| Park | Side / ceiling | Launches | Sights | Gaps | Secrets | Missions | Races | Subjects | Sightings |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Alpine Valley | 4000 / 1600 m | 15 | 33 | 61 | 20 | 10 | 10 | 4 | 1 |
| Red Canyon | 5000 / 1200 m | 15 | 33 | 61 | 20 | 10 | 10 | 3 | 1 |
| Pacific Coast | 6000 / 1100 m | 15 | 34 | 63 | 20 | 10 | 10 | 4 | 1 |

The 77 km² total includes water. Sights include the original four per park. Subjects count the train as one vehicle and include one stationary hiker. One optional ambient event loops in each park. Freestyle challenges use existing districts. There is no separate count of certified freestyle sites.

- **Fly a mission.** Choose a park, tap the activity name near Start Flight and scroll to Signature flights. Filter by category, review the brief and choose a scored run or practice. Movement starts the clock. Practice doubles the time and saves no XP, wear or records. A manual return is required for a scored finish. The map and orange guidance show the route. Camera tasks use the simulated FPV view even while following the quad in chase view. Use Acro for roll and flip tasks.
- **Race a ghost.** Under Activity, turn the teal personal-best ghost on or off and choose the gold pace pilot's speed. Pace is a non-colliding course spline. It can cut corners and does not simulate another physical aircraft. Personal-best poses are saved at 10 Hz for runs up to five minutes where local space permits. Splits use the simulation clock. A long finish still counts towards the best time.
- **Build a race.** Circuit Studio offers ten surveyed start pads per park. Choosing a different pad loads that district’s template. Edit 2–24 gates, yaw offset, position and radius. Gate order ends at the last gate. Use Undo or Test flight. Save circuit replaces one local layout per park. Changing it clears that layout’s record. Copy the local code to share the route. Codes are limited to 4,096 characters and checked against map identity, revision, units, orientation, bounds and spacing. Test launches also check the approach centreline against static surfaces. Validation does not establish flyability with every build.
- **Explore.** From the light and weather panel choose a launch, traffic, wildlife, sightings or guidance. In Free Flight, Pause → Map shows the timed star. Look for balloons near Foxglove Meadow, a formation at Dry Lake or a breaching whale off Surf Point. Enter the event area during its active interval to log a sighting. These are visual encounters. Bookmarks & clues stores eight positions per park, with the oldest replaced first. After 100 m, estimates extrapolate charge used per metre on a straight line. Keep extra energy for the return.
- **Review.** Pause → More → Flight film or the end screen shows the last 45 seconds. Scrub or play at ¼× to 2× in Chase, Orbit, FPV or Tripod. High and Ultra add depth focus where the camera pass is enabled. This uses a rolling buffer of 1,351 poses at 30 Hz, under 275 KiB of float storage. The film camera does not advance the solver, earn XP or affect damage. Use Save poses for a local JSON trace. The separate telemetry replay is still available.
- **Measure.** Pause → Graphics → Frame counter → FPS + resolution. Resume, fly, then return to Graphics → Save frame timings. JSON includes the last 14,400 draw intervals, frame submission times, input polling to submission, scene preset, WebView identification, simulation time and resolution. The worst gap and stall totals cover the full session since reset. Changing the graphics setup resets the log. No automatic upload occurs.

## Mission index

### Alpine Valley

| Flight | District | Category | Seconds |
| --- | --- | --- | --- |
| A01 · Mountain Surfing | Eagle Ridge | Racing | 180 |
| A02 · Train Chase | Summit Bridge | Cinematography | 150 |
| A03 · Waterfall Dive | Cascade Falls | Adventure | 130 |
| A04 · MTB Chase | Switchback Bowl | Cinematography | 150 |
| A05 · Cable Car Challenge | Gondola Base | Racing | 145 |
| A06 · Dam Dive | Granite Dam | Adventure | 135 |
| A07 · Alpine Rescue | Lakeside Camp | Adventure | 180 |
| A08 · Long Range Expedition | Eagle Ridge | Simulation | 420 |
| A09 · Forest Slalom | Pine Maze | Racing | 150 |
| A10 · Mountain Cinematography | Summit Bridge | Cinematography | 660 |

### Red Canyon

| Flight | District | Category | Seconds |
| --- | --- | --- | --- |
| R01 · Rally Chase | Dust Bowl Circuit | Cinematography | 170 |
| R02 · Canyon Run | Ribbon Narrows | Racing | 120 |
| R03 · Bando Freestyle | Concrete Skeleton | Freestyle | 180 |
| R04 · Freight Train Chase | Freight Junction | Cinematography | 200 |
| R05 · Death Dive | Devil's Chute | Freestyle | 145 |
| R06 · Mine Exploration | Dustwell Mine | Exploration | 150 |
| R07 · Motocross Filming | Coyote Jump Park | Cinematography | 165 |
| R08 · Gap Master | Horseshoe Rim | Racing | 225 |
| R09 · Industrial Racing | Kiln Works | Racing | 130 |
| R10 · Desert Endurance | Dry Lake | Simulation | 420 |

### Pacific Coast

| Flight | District | Category | Seconds |
| --- | --- | --- | --- |
| P01 · Wave Surfing | Surf Point | Racing | 180 |
| P02 · Speedboat Chase | Sea Organ Caves | Cinematography | 200 |
| P03 · Ship Landing | Pelican Platform | Simulation | 240 |
| P04 · Coastal Highway Chase | Ocean Drive | Cinematography | 165 |
| P05 · Shipyard Freestyle | Shipwright Yard | Freestyle | 190 |
| P06 · Lighthouse Dive | Lantern Island | Freestyle | 175 |
| P07 · Sea Cave Exploration | Sea Organ Caves | Exploration | 125 |
| P08 · Surfer Cinematography | Surf Point | Cinematography | 195 |
| P09 · Bridge Freestyle | Pacific Span | Freestyle | 165 |
| P10 · Offshore Expedition | Lantern Island | Adventure | 340 |

## What changed in the renderer

The [25-effect index](OPEN-WORLDS.md#graphics-coverage-and-test-index) documents the starting point, quality matrix and approximations. This pass adds roughness variation on bark, leaves and rooftops, relief shading on nearby rock and irregular mountain shoulders beyond surveyed approaches. Normal, colour and lighting detail remain tied to the terrain. A cached secondary camera approximates water reflections. Mist and shafts use a small number of samples. Mesh families and repeated building elements remain recognizable. The landscapes are fictional.

Base forest cells retain seeded transforms. Only cells in range are attached, with a 185 m eviction margin. Grass and high-order branches use conservative view bounds. Distant forest silhouettes serve reflections and the sun pass. Completely submerged terrain cells can skip drawing. Opaque land is drawn before the sky. Local discovery checks use a 24 m movement threshold and a safety margin around candidate volumes. Obstacles, weather and the 480 Hz solver remain independent of render quality. WebGL loss pauses the flight and switches to the map. Restoration invalidates cached targets.

Android requests the fastest available mode at the **same physical resolution** up to the chosen ceiling, including fractional rates. 30 Hz uses a paced draw cap. The OS, device power policy and WebView control the actual cadence. Auto can reduce render resolution and optional detail, then restore them. No mode promises simultaneous maximum fidelity and a fixed frame rate.


## Test evidence and remaining work

The source checks exercised 306 tests and the integration runs. One more regression was added for the chronological draw log before the production gate, bringing the suite to 307. Integration uses simulated input and a render spy. WebGL runs use production browser assets. The activity runner opens every briefing, starts A03, R07 and P03, switches film cameras, tests editor validation and flies a custom race start. The field tools check exercises a real WebGL context loss extension, the pause and map fallback, restoration, resumption, category filters, event pin, local bookmark, and both JSON export paths via a simulated save receiver. The Android document picker remains untested.

| Scope | Evidence | Still open |
| --- | --- | --- |
| 01–03, 09 · world and flight | Machine inventory, stable IDs, diagonal samples, static sweeps, launch tests, original challenge flow, solver scheduling, moving contact tests | Every-aircraft route traces, long-range recovery, swept contact for all objects and exhaustive older-save migrations |
| 04–06 · districts and missions | All 30 briefs selectable, ordered stage predicates exercised through synthetic paths, failure tests, static gate lines, 1,440 schedule samples per subject over 120 s | Continuous pilot completion of every mission, unique interiors and art at each site, denser connected infrastructure. Cave channels and tunnels use open spans |
| 07 · living world | 11 subject slots including the hiker, 3 looping scenic encounters, bird flocks, weather and day cycle | Rich schedules, full wildlife, all requested events, spatial sound and storm interactions |
| 08 · flight tools | Visible goals, retry, practice, saved mission records and splits, discovery badges, editor, ghost, pace path, clues and bookmarks, short film | Keyframes, video and sound encoding, reloading pose files, persistent photo albums, cosmetic rewards, more freestyle combinations, damage recovery searches, adaptive companions and outdoor A/B logs |
| G01–25 · rendering | [Detailed index](OPEN-WORLDS.md#graphics-coverage-and-test-index), 16 camera renders, 24 controlled pixel checks, time and tier tests | Full material calibration, some shared meshes, more site-specific detail. High and Ultra approximate depth blur and bloom. Cached reflections can lag. No claim of photorealism |
| 10–13 · Android | Signed test package, scheduling preferences, desktop WebGL draws, production and offline checks, local update reconstruction | Physical-device installation, input latency, sustained 30/60/90/120 Hz, memory, GPU presentation and thermal measurements, interrupted device updates. Production distribution held |

### Measured graphics costs

Short development samples in Chromium with ANGLE SwiftShader at 736 × 390 on four virtual CPUs. The same scripted inputs were used before and during the renderer changes, prior to the final activity tools, terrain refinements and Android package. The script holds lift, then pitches forward for 12 callbacks. Quality changes, rain on Ultra, simulation pacing and frame capture influence timing. The table counts draws and includes stalls. No row demonstrates sustained performance on a physical GPU.

| Departure | Tier | Start s | Draws | FPS before → sample | p50 / p95 / p99 ms | >100 ms | Peak triangles before → sample | Peak calls | JS heap MiB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Cascade Falls | Ultra | 16.13 | 30 | 1.02 → 0.82 | 766.7 / 3133.2 / 6683.2 | 28 | 812,970 → 609,540 | 443 | 53.4 |
| Sea Organ Caves | High | 12.67 | 31 | 1.29 → 1.22 | 649.9 / 1800 / 5499.7 | 26 | 302,204 → 275,928 | 227 | 63.5 |
| Kiln Works | Medium | 13.34 | 30 | 1.79 → 1.37 | 550 / 2566.5 / 2966.6 | 27 | 189,392 → 183,216 | 149 | 61.2 |
| Cascade Falls | Low | 11.92 | 29 | 1.18 → 1.83 | 483.3 / 1166.7 / 1500 | 25 | 310,212 → 279,308 | 261 | 53.6 |
| Dust Bowl Circuit | Medium | 8.23 | 31 | 1.82 → 1.85 | 400 / 1383.4 / 3133.1 | 28 | 150,378 → 142,418 | 146 | 61.1 |

Triangle submission decreased in all five samples. Three of five draw rates regressed. Alpine Ultra was the most expensive with a 6.68 s worst interval. JS heap is a snapshot and omits native and GPU memory. The in-game 1% figure uses 1,000 divided by the p99 interval in milliseconds. Counted times are between animation callbacks which drew frames. They exclude skipped draws as frames, and cannot measure presentation or input-to-photon delay. Every software-rendered run missed even 30 FPS. Use the [physical-device protocol](OPEN-WORLDS.md#next-engineering-pass-and-device-protocol) before considering a public release. Keep any 120 Hz report specific to its measured device and graphics settings.

### Final web asset stress sample

A second short pass used the production files embedded in the signed APK, running in desktop Chromium with SwiftShader at 736 × 390. The Alpine run overlapped the local update verifier. Each departure used the same input script as the development benchmark. Results include launch transitions, shader startup and capture overhead. Start measures the time from choosing Start Flight until the flight panel was visible and its dialog had closed. Poll p95 measures input polling to submission. The table reports JS heap snapshots only.

| Departure | Start s | Draws | FPS | p50 / p95 / p99 ms | Poll p95 ms | >100 ms | Peak triangles | Peak calls | Heap MiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Cascade Falls · Ultra | 18.34 | 30 | 0.83 | 900 / 3183.2 / 5249.8 | 2877.5 | 27 | 615,042 | 444 | 53.7 |
| Sea Organ Caves · High | 15.71 | 31 | 1.40 | 599.9 / 1416.5 / 3283.3 | 1308.8 | 27 | 277,640 | 227 | 61.7 |
| Kiln Works · Medium | 10.35 | 31 | 1.64 | 433.3 / 1933.2 / 3616.5 | 1164.6 | 28 | 183,216 | 149 | 62.5 |

The graphics target remains **unverified on Android**. The software renderer missed the frame-time budget in every sampled scene. Cascade Falls on Ultra remains the first candidate for profiling on a physical device. Keep the same route and weather and isolate secondary shadow, reflection and vegetation passes before changing the artistic settings.

### Controlled visual checks

The fixed cameras use the real scene modules. Each one-variable test counted changed RGB pixels at 960 × 540 and restored the original frame. Captures preceded the final adjustment of outer mountain shoulders. The comparison validates a response, without scoring visual realism.

| Park view | Grade | Haze | Sky irradiance | Rain | Focus | Additional checks |
| --- | --- | --- | --- | --- | --- | --- |
| Waterfall | 503,365 | 514,809 | 509,971 | 508,415 | 512,481 | spray 1,109, wind 28,832, cliff normal and roughness 204,093 |
| Ferry | 468,585 | 468,936 | 28,650 | 406,569 | 502,130 | planar reflection 249,185, swell 317,190, boat wake 58,239, clearcoat 47,534 |
| Industrial | 457,776 | 458,979 | 378,907 | 517,192 | 494,236 | instance shadow 259,135, ambient footprints 32,905 |

### Reproduce

See [contributor setup](CONTRIBUTING.md) and the [graphics protocol](OPEN-WORLDS.md#reproduction). Set CHROMIUM to the test executable. Use new output directories for every run.

```sh
npm run check-source
npm run release:verify
node checks/park-audit.mjs > parks.json
python3 checks/activity-run.py /tmp/activities
python3 checks/field-tools.py /tmp/field-tools
node checks/read-frames.mjs 60 /tmp/field-tools/sample.json
python3 checks/park-offline.py
python3 checks/park-views.py /tmp/scenes
SAMPLES=12 python3 checks/graphics-run.py /tmp/frames 0:3 2:2 1:1 0:0 1:1:13
```

The film JSON contains fixed-width rows. Columns 0–3 give simulation seconds, actor phase offset, gate and windmill phase. Columns 4–16 are XYZ position in metres, XYZW body quaternion, XYZ velocity and XYZ wind in m/s. Columns 17–20 are motor, throttle, frame wear and director present. Columns 21–32 follow weatherKeys. The four-element groups starting at 33, 37, 41 and 45 are rotor speed, rotor phase, prop wear and motor wear. The remaining columns are incident count, volts and camera tilt. The file contains virtual poses, with no executable controls or raw video. The FPV film camera uses body orientation and mount tilt. It omits video noise, receiver delay and assisted camera stabilization.

All new art in this pass is generated from local geometry and existing licensed assets. See [landscape attribution](LANDSCAPES.md). No remote maps or account are required.

## Signed test build and update checks

The release gate passed 307 tests with no skips or failures, followed by the production integration suite, OTA tests and gallery capture. Control replay produced identical fixed-step poses and battery values at 30, 60, 90 and 120 Hz render schedules. The network-disabled browser restored a saved build and took off at Pacific Coast after installing the 415-entry offline cache. This checks browser storage. Installation on an Android device, backgrounding, heat, actual offline disk use and long-session input performance remain open.

The signed package is **38,333,379 bytes**, up 569,763 bytes (1.51%) from 1.11. Android package inspection verified version code 13, the existing signing identity, alignment and both v2 and v3 signatures. All 415 game files matched the verified output. The SHA-256 digest of the test APK is `3b46692ce135f4c1722f21150edbd6d442f08a7bea061b550f75ca2525706280`.

**Private staging only.** The table records local reconstruction by the Android update verifier from each original APK and its most recent published pack. Each result matched all 415 game files. Transfer counts include the signed index and compressed blocks, excluding HTTPS overhead. The public feed is unchanged. The preferred display mode changes require the 1.12 APK. Versions through 1.4 lack the updater. The test APK already includes this content.

| Installed Android | Staged pack | Bytes from original | Bytes from latest pack |
| --- | ---: | ---: | ---: |
| 1.5 | 5 | 12,625,169 | 1,181,245 |
| 1.6 | 4 | 12,581,668 | 1,185,576 |
| 1.7 | 7 | 12,295,115 | 1,184,173 |
| 1.8 | 4 | 12,290,617 | 1,184,173 |
| 1.9 | 3 | 12,296,298 | 1,189,854 |
| 1.10 | 2 | 12,290,618 | 1,184,174 |
| 1.11 | 1 | 1,120,367 | No prior pack |

### Implementation guide

- `parks/activities.js`, `parks/life.js` and `parks/events.js` define the flight objectives, actor paths and timed sightings. `game.js` feeds them fixed-step state. The UI and records live in `main.js`.
- `parks/lines.js` validates the circuit editor and local import format. `parks/pace-line.js` handles the ghost and pace pilot. `parks/film.js` samples and interpolates flight poses without writing back into the running simulation.
- `parks/terrain.js`, `terrain-mesh.js`, `vegetation.js`, `grass.js`, `botany.js`, `landscape.js` and `surfaces.js` handle landscape geometry, detail budgets and surface shading. `parks/metrics.js` collects timing samples. `android/Player.java` requests the display mode.
- On a test device, install the APK, select a park and choose an activity. In Pause → Graphics select the desired refresh mode, enable FPS + resolution, resume, then use Save frame timings after the route. For a 120 Hz target run `node checks/read-frames.mjs 120 path/to/saved.json`. Follow the physical-device protocol above before drawing performance conclusions.
