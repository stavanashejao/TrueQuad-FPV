# TrueQuad FPV • 39-park local development build

Based on development/flight-feedback at bda8ebb. Original IDs 0, 1 and 2 remain Alpine Valley, Red Canyon and Pacific Coast. All 36 additions have loadable local maps, procedural scenery, collisions and objectives. **36/36 prototype maps, 0/36 signed off against the entire creative brief, 0/36 verified on Android.** No APK, signed content, external server, GitHub update or OTA is part of this work.

## Fly locally

Unzip the web archive into its own directory. From that directory run `python3 -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080 in a modern browser. Loading index.html directly from disk bypasses the origin required for workers and integrity checks. Use a fresh browser profile for isolated testing. Complete initial setup if prompted. Open Flight parks → All 39, choose Download free, then Select park. Pick the launch, Start flight or Activities. Move the throttle or press E. Use Pause → Map for clues, sightings, bookmarks and waypoints. The indoor loaner is optional. In free flight, traffic can be slowed to 50 or 75 percent. Timed activities keep the standard speed.

On the web the map source is the sibling map-packs directory. When building from source use Vite during development or copy map-packs next to the built index.html **after** the web build. Keep it outside the service worker asset list and outside Android packaging. Open file also accepts the matching individual JSON extracted from the packs ZIP. A previous installation of TrueQuad without this loader cannot use the JSON directly. Browser storage is per origin and may be cleared under pressure. Wait for the first service worker installation before going offline.

## Architecture, compatibility and size

- expansion/catalog.json pins schema 1 layouts by ID, revision, exact byte count and SHA-256. The runtime parses only verified declarative files and installs in a single IndexedDB transaction. Progress and circuits stay in the game's independent save store. Active park removal is disabled. The original world preference remains numeric for original parks and uses a namespaced string for a new park.
- The optional 36 layouts total **14,621 bytes**. Shared procedural buildings, vehicles, trees, terrain, mission definitions, shaders and collision logic are in the core. Local dist file totals are 60,329,604 bytes before and 60,683,757 bytes after, a 354,153 byte increase including 305,463 bytes of small previews. The sizes exclude filesystem and IndexedDB overhead. No map JSON was included in dist. No third-party map art or external image requests are required.
- No new flight solver or hidden vehicle retuning. Physics stays at 480 Hz. A resident mesh, full static contact grid and spatially batched instanced objects serve one active map. Motion uses simulation time. Desktop scene probes use three 512 × 288 views per park, distinct from the gameplay HUD. Numbered screenshots in views4 correspond to row number, with suffixes 0 launch, 1 second area, 2 collectible. The contact sheet uses those renders.
- Android local assets have no remote pack server. The JSON picker path is implemented, untested on device. The wrapper adds a bounded WebM document export bridge for WebViews with canvas capture and MediaRecorder. It needs a later APK. Older wrappers keep still and pose exports. No device playback, audio sync, orientation, interruption or storage certification. No change to OTA trust.

## Recovery ledger

All measurements below are local. Dimensions are square side lengths in metres. Downloads are actual UTF-8 bytes. Counts refer to authored and generated definitions with centre checks, not a tally of routes completed by a pilot. Each signature is an abbreviated activity. The peak calls and triangles are independent maxima across three scenery-only views. Android L/M/H means low, mid and upper device tiers. U means unverified.

|#|Park|Side m|Pads|Areas|Gaps|Secrets|Races|Lines|Missions|Signature|Bytes|Peak calls / triangles|Android L/M/H|Status|
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---|---|---|
|1|Neon Nights|850|5|10|20|6|3|5|6|Last service|464|47 / 72224|U/U/U|Prototype|
|2|Concrete Jungle|1050|5|10|20|6|3|5|6|Three setbacks|443|51 / 68276|U/U/U|Prototype|
|3|Skyline Rush|1200|5|10|20|6|3|5|6|Marina handover|427|65 / 66074|U/U/U|Prototype|
|4|Mumbai Madness|1100|5|10|20|6|3|5|6|Harbour service|421|61 / 60082|U/U/U|Prototype|
|5|Hillside Streets|950|5|10|20|6|3|5|6|Hillside cable|448|25 / 54758|U/U/U|Prototype|
|6|The Bando|420|4|8|16|5|3|4|5|Dock to roof|380|23 / 58512|U/U/U|Prototype|
|7|Forgotten Mansion|180|4|8|16|5|3|4|5|Three crests|369|24 / 18300|U/U/U|Prototype|
|8|Dead Industry|780|5|10|20|6|3|5|6|Furnace circuit|412|43 / 61580|U/U/U|Prototype|
|9|Ghost Town|850|5|10|20|6|3|5|6|Postcard trail|439|56 / 62232|U/U/U|Prototype|
|10|Unfinished Heights|480|4|8|16|5|3|4|5|Transfer floors|382|26 / 62184|U/U/U|Prototype|
|11|The Scrapyard|520|4|8|16|5|3|4|5|Four interiors|370|20 / 61208|U/U/U|Prototype|
|12|Lost Paradise|650|4|8|16|5|3|4|5|Last resort|364|41 / 69038|U/U/U|Prototype|
|13|Drift Paradise|900|5|10|20|6|3|5|6|Tandem transition|410|24 / 54980|U/U/U|Prototype|
|14|Desert Rally|1400|5|10|20|6|3|5|6|Dust breaks|413|61 / 60404|U/U/U|Prototype|
|15|Motocross Madness|850|5|10|20|6|3|5|6|Whip to flag|413|46 / 60440|U/U/U|Prototype|
|16|Grand Prix|1150|5|10|20|6|3|5|6|Tunnel exposure|405|49 / 59890|U/U/U|Prototype|
|17|Mountain Touge|1250|5|10|20|6|3|5|6|Three hairpins|416|26 / 54722|U/U/U|Prototype|
|18|Highway Pursuit|1350|5|10|20|6|3|5|6|Rolling overtake|426|61 / 60068|U/U/U|Prototype|
|19|The Alpine Valley — Glacier Cirque|1350|5|10|20|6|3|5|6|Cabin and falls|421|22 / 54566|U/U/U|Prototype|
|20|Himalayan Odyssey|1400|5|10|20|6|3|5|6|Convoy descent|443|32 / 55882|U/U/U|Prototype|
|21|Tropical Escape|1250|5|10|20|6|3|5|6|Twin sea frames|415|81 / 73202|U/U/U|Prototype|
|22|Emerald Rainforest|1150|5|10|20|6|3|5|6|Wildlife survey|403|69 / 71390|U/U/U|Prototype|
|23|Canyon Dive|1400|5|10|20|6|3|5|6|Three river bends|430|36 / 55202|U/U/U|Prototype|
|24|Land of Fire & Ice|1350|5|10|20|6|3|5|6|Glacier reveal|420|19 / 53942|U/U/U|Prototype|
|25|The Central Garden|480|4|8|16|5|3|4|5|Garden eight|368|38 / 78358|U/U/U|Prototype|
|26|Suburban Playground|550|4|8|16|5|3|4|5|Five backyards|370|36 / 62756|U/U/U|Prototype|
|27|University Campus|780|5|10|20|6|3|5|6|Faculty relay|425|56 / 64988|U/U/U|Prototype|
|28|Skatepark Sessions|320|4|8|16|5|3|4|5|Bowl transfer|361|27 / 60596|U/U/U|Prototype|
|29|The Countryside|1200|5|10|20|6|3|5|6|Harvest train|398|74 / 65626|U/U/U|Prototype|
|30|Container Chaos|950|5|10|20|6|3|5|6|Cargo code|418|49 / 60358|U/U/U|Prototype|
|31|The Mega Dam|1200|5|10|20|6|3|5|6|Spillway descent|421|34 / 55094|U/U/U|Prototype|
|32|Railway Kingdom|1400|5|10|20|6|3|5|6|Passing services|421|54 / 57728|U/U/U|Prototype|
|33|Home Alone|50|3|8|16|4|2|3|4|Three tabletops|326|20 / 15732|U/U/U|Prototype|
|34|After Hours|250|3|8|16|4|2|3|4|Closing time|341|22 / 57864|U/U/U|Prototype|
|35|Corporate Chaos|130|3|8|16|4|2|3|4|Desk delivery|348|21 / 18264|U/U/U|Prototype|
|36|TrueQuad Academy|600|13|13|26|5|3|4|5|Graduation|490|38 / 61676|U/U/U|Prototype|

Totals for the expansion in table order, from pads through missions, are 174, 341, 682, 201, 105, 165, 201.

## Reproduction and evidence

Use Node 24.22.3. A separate staging directory containing package.json and the lockfile failed plain npm ci when the optional ONNX Linux CUDA fetch was unreachable. `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci --prefer-offline --no-audit --no-fund` succeeded there. Project checks used the existing workspace dependencies.

|Check|Observed result|
|---|---|
|CHROMIUM=/usr/bin/chromium npm run gallery|Passed in an isolated copy of the production build before the last circuit and training audio fixes. Initial staging via a symlink failed the path guard. Reran with a physical copy, capturing all three original flights, Shop, repairs, pause, tuning, HUD and tour in the evidence directory.|
|npm run verify|Passed 444 tests, Vite production build, service worker generation and 3,444 render spy calls. The initial integration failure in training-venue audio was fixed and the command rerun. Vite warned about large chunks. Rechecked test-compact.js separately on the final circuit data.|
|python3 checks/compact-flight.py|Passed 36 short scripted ascents and yaw turns. A separately Vite-built production scenery harness draws 16 frames per map at 240 × 135 during four simulated seconds using Flight and the static collision grid. No static contact flags or retained geometry counts. This excludes the full app, long approaches, dynamic contacts, HUD and device timing.|
|node checks/compact-replay.mjs|Passed 36 maps, 90 identical states per park with the same assisted inputs at 480 Hz grouped into 30/60 Hz intervals. Includes pose-film save/load, wrong revision and incompatible traffic speed rejection. Three seconds per run on terrain alone.|
|npm run check-source|Passed the earlier source snapshot, 442 tests and 3,444 render spy calls.|
|node checks/park-audit.mjs|Passed. Alpine Valley, Red Canyon and Pacific Coast returned empty issues arrays. Original meshes, Digital Twin, Shop and physics source unchanged.|
|node checks/park-audit.mjs --compact|Passed again after circuit refinement. The standalone command below runs just the expansion.|
|node checks/compact-audit.mjs|36 digests and profile minimums checked. 174 launch centres, 682 two-way centre sweeps, 201 secret centres and 1,050 directional gates. All 105 pad-to-finish polylines pass the custom editor’s 0.34 m static check at 0.4 m sample spacing. Off-centre and moving obstacles remain unverified.|
|node checks/compact-scoring.mjs|201 positive mission score and timeout fixtures passed. Synthetic isolated inputs exercise logic. They skip transit, occlusion and genuine pilot control.|
|node --test test-compact.js|Passed objective bounds, actor rewind, invalid ID/revision, WebM chunk identity and cancellation fixtures. This test inspects freestyle stages without validating the actual manoeuvres.|
|node checks/flight-performance.mjs|Separate run, milliseconds per 8 solver ticks, p50 / p95 / p99. Hover 0.531 / 4.432 / 15.399, gusts 0.445 / 2.862 / 8.812, descent 0.778 / 3.109 / 6.138. CPU only.|
|npm run test:ota|Local wrapper regression passed using ECJ, including integrity, recovery and rollback. No release prepared.|
|Java wrapper|Compiled using `java -jar "$ECJ" -nowarn -source 1.8 -target 1.8 -classpath "$ANDROID_JAR" -d /tmp/maps/classes android/*.java` with API 36. No device or emulator attached.|

Python capture dependencies are Playwright, Pillow and /usr/bin/chromium. Run `node_modules/.bin/vite --port 5184` and in another terminal `python3 checks/compact-views.py /tmp/maps/views4 > /tmp/maps/render4`. With `node checks/compact-audit.mjs > /tmp/maps/audit`, run `python3 checks/compact-report.py /tmp/maps` to reproduce the ledger. The captured scenery predates the final race offsets. It contains no race overlay. The 108 views peaked at 81 draw calls and 78,358 triangles. Renderer counters returned to zero geometries and textures after each disposal. The separate two-second assisted ascent probes only sample ground. These are neither stress routes nor memory measurements of the entire game.

After npm run build, `python3 checks/compact-install.py /tmp/maps/ui` serves the production browser build with the optional local packs. The final production test exercised touch-sized menus, no initial pack requests, a mock exhausted quota, corrupt file rejection, retry, all downloads, Academy removal and file reinstallation, service worker offline reload, a Home Alone launch, keyboard, pause and atlas. Screenshots include simulated mobile viewports. The earlier original-park SwiftShader baseline via `CHROMIUM=/usr/bin/chromium PARK_DIST=/tmp/maps/base python3 checks/park-run.py /tmp/maps/original` had extremely slow median draw intervals of 833, 983 and 1,500 ms respectively. Hardware comparisons cannot be made from those numbers.

The downloadable archive was checked against every catalogue SHA-256 and expected byte length. Each profile and square dimension matches its numbered brief entry. Development trees before the final circuit offset change can need a clean redownload of their test packs. No issued public pack or existing saved pilot was migrated.

## Device test still required for every row

1. On a future authorised test wrapper build, open the local pack files using Open file. On low, mid and high Android tiers include Motorola Edge 60 Pro if available. Record OS, WebView, model, SoC/GPU, RAM, power mode, refresh, resolution and build SHA. Retest a cold and warm start and restart in airplane mode. Keep one test profile with all 36 installed. Test interrupted replacement, actual storage exhaustion and cross-version recovery.
2. Use identical quad, map, launch, seed, graphics quality and weather. Choose a 30, 60 or 120 target. Use Frame counter in graphics settings. Warm up first, then fly 90 seconds. Follow the first race, yaw back at the densest structures, then repeat with the heaviest weather and chase traffic. Time loading separately. Repeat on the original parks using the baseline build and candidate on the same phone.
3. Pause and select Save frame timings. Run `python3 checks/compact-device.py 60 *.json` in a folder of timing files. This reports draw intervals, average FPS, nearest-rank p95/p99, 1% low as 1,000 divided by mean slowest 1% interval, over-budget counts, stalls and first/last minute rates. The 14,400-sample buffer wraps. Threshold logic was checked with generated fixtures. Pair with Android Perfetto FrameTimeline to measure presented frames, missed deadlines and input latency. Record native and renderer PSS, graphics allocations, thermal throttling, JS heap and resource peaks separately. Use adb shell dumpsys meminfo games.apexfpv.valleys and adb shell dumpsys thermalservice on a connected test device.
4. Repeat 20-minute hot runs, retaining early and late samples, and 20 alternating world switches with memory snapshots. Test background/foreground, context loss, Bluetooth, repair, tuning, saves, exports, cutouts and orientation. Require average ≥95% of target, p95 ≤1.10 budgets, p99 ≤2 budgets, no repeating 100 ms stalls, leaks, crashes or simulation slowdown. No tier has passed these gates here.

## Outstanding scope

The implementation is a first playable pass across all groups. Geometry uses stylised procedural parts, repeated spans and visible collectibles. Several maps share silhouettes. The full architectural layouts, unique art, local soundscapes, hidden routes, biome-specific weather and scripted events are incomplete. Two shared ambient effects and a simplified actor path do not reproduce each requested scene. Vehicle dynamics, road decks, variable water surfaces, contact materials, custom glass, obstacle clearance, viewer readability, airborne trajectories and moving-object occlusion need more work.

Signature names correspond to simplified objectives. There is no sign-off on connected routes, mission timing, line-of-sight through vehicles, full trick combos, ghost determinism, RC response, all supported craft, camera grading, auto crash edits, drone damage during a challenge or every location-specific mechanic. Academy has 13 launch bays and access to the circuit editor. Its complete graded curriculum, instrumented tuning course and free placement of arbitrary obstacles remain open. Standard races use generated gate layouts and the third circuit uses night lighting.

All packs target this core and use a single atomic write with clean retry. There is no public distribution backend, cross-release pack updater, incremental resume or certified low-space migration. Deferred detail streaming, portal culling, comprehensive LODs, GPU timing, Android performance and extended memory stability are still outstanding. Keep these maps in development until the remaining art, playtesting and device checks are complete.
