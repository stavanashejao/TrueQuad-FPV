# TrueQuad FPV • 39 parks • second local pass

All 36 expansions have updated launch scenes, park thumbnails, individual route scripts, moving targets and local effects. The three original parks retain their IDs. The core uses the existing 480 Hz flight model, Shop, Digital Twin and save format. No package or update was published.

**Status** 36 playable development maps. The full creative brief, end-to-end human flight acceptance and Android frame pacing remain open. The scripted tests below exercise separate parts of the game.

## Fly locally

Unzip the web archive into its own directory. From that directory run `python3 -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080 in a modern browser. Loading index.html directly from disk bypasses the origin required for workers and integrity checks. Use a fresh browser profile for isolated testing. Complete initial setup if prompted. Swipe across Flight parks, use its arrows or scroll with a mouse. Tap a card to load and select it. On a keyboard, browse with the arrow keys, jump with Home or End and select with Enter. Press Start Flight or open the weather button to choose a launch. All 39 opens the searchable library for favourites, recent parks and managing layouts. Move the throttle or press E. Use Pause → Map for clues, sightings, bookmarks and waypoints. The indoor loaner is optional. In free flight, traffic can be slowed to 50 or 75 percent. Timed activities keep the standard speed.

On the web the map source is the sibling map-packs directory. When building from source use Vite during development or copy map-packs next to the built index.html **after** the web build. Keep it outside the service worker asset list and outside Android packaging. Open file also accepts the matching individual JSON extracted from the packs ZIP. A previous installation of TrueQuad without this loader cannot use the JSON directly. Browser storage is per origin and may be cleared under pressure. Wait for the first service worker installation before going offline.

## What changed

The local web distribution includes the 36 optional layouts (14,621 bytes combined) next to the core. Existing installed layout digests remain valid. The procedural art, routes and controllers live in the updated core. Reinstalling the same layout on a previous version will not bring in this work. Progress keys remain stable. Previous medals can refer to earlier, easier versions of the same missions. Existing replays may show changed scenery or traffic.

Each park now has a surface palette, skyline, street furniture or landscape treatment and a launch preview rendered from the game. Examples include the neon arcade and elevated rail in Neon Nights, the stacked stands in Grand Prix, the shrine road in Mountain Touge, the cherry canopy in The Central Garden and the workstations in Corporate Chaos. The renderer uses existing local sky and surface photos, procedural facade materials, clustered instancing, contact shading, wind-driven foliage and timed particle effects. Distant terrain is scenery. The playable ground uses the physics height samples. Flat surfaces use fewer polygons. Uneven ground shares buffers between 16 visibility cells. Low quality simplifies crowns and skips some texture sampling. Render work remains dependent on the camera and the GPU.

The signature routes now vary by location. Drift Paradise and Railway Kingdom check two targets together. Motocross Madness scores a continuous jump shot. Suburban Playground enforces a 6 m terrain-relative limit. The Scrapyard and Emerald Rainforest penalize obstacle contact by ending the scored attempt. Academy adds 13 selectable drills. Hover stages require level attitude and a low speed for two seconds. The map menu tracks all 214 missions, 165 freestyle lines and 105 circuits separately. The race layouts and secondary missions still reuse common generation rules.

## Recovery ledger

All measurements below are local. Dimensions are square side lengths in metres. Downloads are actual UTF-8 bytes. Counts refer to authored and generated definitions with centre checks, not a tally of routes completed by a pilot. Each signature is an abbreviated activity. The peak calls and triangles are independent maxima across three scenery-only views. Android L/M/H means low, mid and upper device tiers. U means unverified.

|#|Park|Side m|Pads|Areas|Gaps|Secrets|Races|Lines|Missions|Signature|Bytes|Peak calls / triangles|Android L/M/H|Status|
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|---|---|---|
|1|Neon Nights|850|5|10|20|6|3|5|6|Last service|464|21 / 38020|U/U/U|Playable draft|
|2|Concrete Jungle|1050|5|10|20|6|3|5|6|Three setbacks|443|23 / 30024|U/U/U|Playable draft|
|3|Skyline Rush|1200|5|10|20|6|3|5|6|Marina handover|427|33 / 73834|U/U/U|Playable draft|
|4|Mumbai Madness|1100|5|10|20|6|3|5|6|Harbour service|421|39 / 60764|U/U/U|Playable draft|
|5|Hillside Streets|950|5|10|20|6|3|5|6|Hillside cable|448|27 / 43178|U/U/U|Playable draft|
|6|The Bando|420|4|8|16|5|3|4|5|Dock to roof|380|22 / 15144|U/U/U|Playable draft|
|7|Forgotten Mansion|180|4|8|16|5|3|4|5|Three crests|369|37 / 48670|U/U/U|Playable draft|
|8|Dead Industry|780|5|10|20|6|3|5|6|Furnace circuit|412|18 / 20020|U/U/U|Playable draft|
|9|Ghost Town|850|5|10|20|6|3|5|6|Postcard trail|439|27 / 25994|U/U/U|Playable draft|
|10|Unfinished Heights|480|4|8|16|5|3|4|5|Transfer floors|382|21 / 18114|U/U/U|Playable draft|
|11|The Scrapyard|520|4|8|16|5|3|4|5|Four interiors|370|17 / 15460|U/U/U|Playable draft|
|12|Lost Paradise|650|4|8|16|5|3|4|5|Last resort|364|51 / 131640|U/U/U|Playable draft|
|13|Drift Paradise|900|5|10|20|6|3|5|6|Tandem transition|410|15 / 37476|U/U/U|Playable draft|
|14|Desert Rally|1400|5|10|20|6|3|5|6|Dust breaks|413|29 / 68568|U/U/U|Playable draft|
|15|Motocross Madness|850|5|10|20|6|3|5|6|Whip to flag|413|29 / 66280|U/U/U|Playable draft|
|16|Grand Prix|1150|5|10|20|6|3|5|6|Tunnel exposure|405|35 / 64350|U/U/U|Playable draft|
|17|Mountain Touge|1250|5|10|20|6|3|5|6|Three hairpins|416|18 / 43754|U/U/U|Playable draft|
|18|Highway Pursuit|1350|5|10|20|6|3|5|6|Rolling overtake|426|22 / 22660|U/U/U|Playable draft|
|19|The Alpine Valley — Glacier Cirque|1350|5|10|20|6|3|5|6|Cabin and falls|421|19 / 47170|U/U/U|Playable draft|
|20|Himalayan Odyssey|1400|5|10|20|6|3|5|6|Convoy descent|443|22 / 48432|U/U/U|Playable draft|
|21|Tropical Escape|1250|5|10|20|6|3|5|6|Twin sea frames|415|42 / 106172|U/U/U|Playable draft|
|22|Emerald Rainforest|1150|5|10|20|6|3|5|6|Wildlife survey|403|41 / 113082|U/U/U|Playable draft|
|23|Canyon Dive|1400|5|10|20|6|3|5|6|Three river bends|430|18 / 43368|U/U/U|Playable draft|
|24|Land of Fire & Ice|1350|5|10|20|6|3|5|6|Glacier reveal|420|16 / 38978|U/U/U|Playable draft|
|25|The Central Garden|480|4|8|16|5|3|4|5|Garden eight|368|45 / 112044|U/U/U|Playable draft|
|26|Suburban Playground|550|4|8|16|5|3|4|5|Five backyards|370|32 / 22684|U/U/U|Playable draft|
|27|University Campus|780|5|10|20|6|3|5|6|Faculty relay|425|37 / 21992|U/U/U|Playable draft|
|28|Skatepark Sessions|320|4|8|16|5|3|4|5|Bowl transfer|361|32 / 60416|U/U/U|Playable draft|
|29|The Countryside|1200|5|10|20|6|3|5|6|Harvest train|398|42 / 73368|U/U/U|Playable draft|
|30|Container Chaos|950|5|10|20|6|3|5|6|Cargo code|418|30 / 54376|U/U/U|Playable draft|
|31|The Mega Dam|1200|5|10|20|6|3|5|6|Spillway descent|421|19 / 40566|U/U/U|Playable draft|
|32|Railway Kingdom|1400|5|10|20|6|3|5|6|Passing services|421|17 / 13142|U/U/U|Playable draft|
|33|Home Alone|50|3|8|16|4|2|3|4|Three tabletops|326|8 / 8814|U/U/U|Playable draft|
|34|After Hours|250|3|8|16|4|2|3|4|Closing time|341|9 / 8948|U/U/U|Playable draft|
|35|Corporate Chaos|130|3|8|16|4|2|3|4|Desk delivery|348|8 / 12038|U/U/U|Playable draft|
|36|TrueQuad Academy|600|13|13|26|5|3|4|18|Graduation|490|13 / 28408|U/U/U|Playable draft|

Totals for the expansion in table order, from pads through missions, are 174, 341, 682, 201, 105, 165, 214.

## Reproduction and evidence

Use Node 24. The workspace already has the dependencies. If the optional Linux CUDA fetch fails, use `ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci`. Vite serves the web app locally.

|Check|Scope|
|---|---|
|npm run verify|444 tests, production build and integration run during development. Targeted tests, build and integration passed again after the final gameplay changes. The integration rerun caught a false obstacle contact at Emerald Rainforest. Obstacle challenge checks now start after liftoff.|
|node checks/park-audit.mjs --compact|All three original parks and 36 packs. Validates digests, pad and gate centres, two directions through openings, collectible centres and circuit segments.|
|node checks/compact-scoring.mjs|Synthetic state, rate and gap-crossing fixtures for 214 missions and 165 freestyle lines. Exercises wins and timeouts. Fixtures move directly between stages.|
|node checks/compact-sight.mjs|Checks fixed non-landing objectives and 1,200 instants per required moving subject with a synthetic camera, including paired views. Tests for a clear time window through static scenery.|
|node checks/compact-replay.mjs|90 identical state checkpoints per park across 30, 60 and 120 Hz tick grouping, plus film round trips.|
|python3 checks/compact-views.py OUTPUT|Start Vite on port 5184 first. Chromium SwiftShader drew 108 views at 512 × 288 and released scene textures and geometries after each map.|
|python3 checks/compact-install.py OUTPUT|Desktop Chromium with touch emulation. No cold downloads, rejected corrupt data and simulated storage exhaustion, installed all 36, removed and reimported Academy, restored Home Alone offline and opened its atlas after flight.|
|python3 checks/compact-flight.py|Standalone production flight and collision harness. Samples 16 rendered frames per map over four simulated seconds with a scripted climb and yaw. Low quality used 240 × 135. All 36 passed with zero contact in the sampled ascent and a peak of 53 calls and 94,502 triangles.|

The supplied render logs compare an intermediate art pass with the revised one across the same 108 camera placements. Average scenery draw calls fell from 33 to 24 and triangles from 79,360 to 43,412. Content also changed between runs. The revised peak was Lost Paradise with 51 calls and 131,640 triangles. These are submitted primitives. They exclude the HUD, post-processing and other gameplay costs. The tests do not measure delivered FPS or native memory.

## Device test still required for every row

1. On a future authorised test wrapper build, open the local pack files using Open file. On low, mid and high Android tiers include Motorola Edge 60 Pro if available. Record OS, WebView, model, SoC/GPU, RAM, power mode, refresh, resolution and build SHA. Retest a cold and warm start and restart in airplane mode. Keep one test profile with all 36 installed. Test interrupted replacement, actual storage exhaustion and cross-version recovery.
2. Use identical quad, map, launch, seed, graphics quality and weather. Choose a 30, 60 or 120 target. Use Frame counter in graphics settings. Warm up first, then fly 90 seconds. Follow the first race, yaw back at the densest structures, then repeat with the heaviest weather and chase traffic. Time loading separately. Repeat on the original parks using the baseline build and candidate on the same phone.
3. Pause and select Save frame timings. Run `python3 checks/compact-device.py 60 *.json` in a folder of timing files. This reports draw intervals, average FPS, nearest-rank p95/p99, 1% low as 1,000 divided by mean slowest 1% interval, over-budget counts, stalls and first/last minute rates. The 14,400-sample buffer wraps. Threshold logic was checked with generated fixtures. Pair with Android Perfetto FrameTimeline to measure presented frames, missed deadlines and input latency. Record native and renderer PSS, graphics allocations, thermal throttling, JS heap and resource peaks separately. Use adb shell dumpsys meminfo games.apexfpv.valleys and adb shell dumpsys thermalservice on a connected test device.
4. Repeat 20-minute hot runs, retaining early and late samples, and 20 alternating world switches with memory snapshots. Test background/foreground, context loss, Bluetooth, repair, tuning, saves, exports, cutouts and orientation. Require average ≥95% of target, p95 ≤1.10 budgets, p99 ≤2 budgets, no repeating 100 ms stalls, leaks, crashes or simulation slowdown. No tier has passed these gates here.

## Outstanding scope

- The art is procedural and still stylised. Several buildings, openings and trees share shapes. Detailed interiors, complete fictional street plans, distinctive local audio, shadows on uneven surfaces and natural rock contacts need further work. There is no claim of visual parity with the three original parks.
- Special challenges use abbreviated mechanics. Examples still open include a true car-to-yacht transition, a coded container puzzle with roof landing, multi-height tabletop landings, complete physical traffic and vehicle interactions, a full tuning syllabus and arbitrary obstacle placement. Some decorative pieces lack collision. Static contact uses box approximations. Routes have not been flown end to end with every supported frame or verified against every mobile input.
- One map is resident at a time. Visibility culling does not stream assets or eliminate all shader compilation stalls. Portal visibility, extended thermal and memory runs, Android WebView installation, presented 60/120 FPS, and recovery after storage eviction or an interrupted cross-version update remain unverified. No public pack server was provisioned.
