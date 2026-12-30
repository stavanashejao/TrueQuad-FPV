# TrueQuad FPV · open worlds development handoff

**Playable web checkpoint, Android acceptance open.** Based on 1.11 at `687d894`. The haptics pass is `8d46858`, park expansion is `b4c42a5` and graphics are `0518a1e`. Release links and the gallery in README still describe published 1.11. No APK, OTA feed or public release changed here.

## Take a flight

1. Finish the workshop if this is a new save. Choose a park, **Free Flight** and the sky / departure panel. Scroll to **Free Flight start**. The original launch points are first. The same panel switches guidance, wildlife and traffic. Start the flight with touch, keyboard or the selected controller. On keyboard use E to lift off, W to pitch forward.
2. In **Alpine Valley** use **Cascade Falls** for the cliffs and spray, **Eagle Ridge** for the skyline and **Summit underpass** for the train. In **Red Canyon** try **Kiln Works**, then **Dust Bowl Circuit** in fair weather and rain. In **Pacific Coast** use **Sea Organ Caves** for the new channel or **Pelican Platform** and fly about 250 m south. With traffic enabled, match the ferry, settle on H and stay on deck for 1.5 s.
3. Open **Pause → Map** (M) to pan, zoom, filter or choose a point. Find the ten gate courses for the selected park under **Mode → Park races**. Race timing and records are separate from discoveries. Weather in races is fixed for repeatability.
4. **Pause → Graphics → Frame counter → FPS + resolution** enables diagnostics. Fly, pause again and reopen Graphics to see frame and resource statistics. Try **Low**, **30 Hz**, **Adaptive**, **Sky** reflections and **Baked** shadows first on limited devices. On faster hardware start with Medium and Auto. Keep the flight view sharp with motion blur at zero. A separate effects switch controls particles and the camera pass.
5. **Pause → More → Vibration** outdoors or **Pause → Vibration** in a hangar lets you turn flight texture off separately. A 50 ms window at the 480 Hz solver rate measures frame vibration and changes in wind. Steady wind alone stays quiet. Rotor wash and contact use their own paths with collision priority. Rumble is limited by the actuator, WebView and platform. Tests here used simulated actuators.

## What the inventory counts

Run `node checks/park-audit.mjs` for IDs, positions, clearances, headings and gates. X and Z are centred on zero. Bounds include the edge. The three squares total 77 km², including water. The hangars stay separate.

| Park | Side / ceiling in metres | Starts | Sights | Gaps | Secrets | Classic modes | Race layouts | Moving transport |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Alpine Valley | 4000 / 1600 | 15 | 33 | 61 | 20 | 6 | 10 | 1 train |
| Red Canyon | 5000 / 1200 | 15 | 33 | 61 | 20 | 6 | 10 | 1 train, 1 car |
| Pacific Coast | 6000 / 1100 | 15 | 34 | 63 | 20 | 6 | 10 | 1 ferry, 1 speedboat |

Counts include the original four sights and three gaps in each park. A compound train counts once. Birds are separate ambience. Secret locations share a standard discovery trigger. Ten layout families repeat across parks with local geometry. Each race has ten gates. The static sweep uses a 0.34 m radius and up to 0.2 m steps and found zero issues. It checks gap centres both ways and race centrelines with static terrain and buildings. Trees and moving hazards need separate testing. These counts do not certify playthroughs, unique art, unassisted return paths or optimal racing lines. There are no independently certified bespoke freestyle sites, dynamic events or complete signature missions yet.

## Graphics coverage and test index

**N** means a numerical, state or scene-graph check in `test-graphics.js`, `test-parks.js`, `test-weather.js`, `test-landscapes.js` or `integration.js`. **V** means fixed-camera or flight capture. **P** means the RGB readback changed in a controlled renderer comparison. **Partial** marks work still needed to meet the full request. A comparison demonstrates a rendering response. It cannot certify realism, hardware cost or complete visual coverage.

| ID | Effect and implementation | Evidence and limits |
|---|---|---|
| G01 | Elevation mesh shared with ground queries, irregular rounded cliff meshes, blended near normals and coarse filtered normals in surfaces.js | N V P · Partial. No per-texel height displacement. Rounded shelves use conservative box contacts. |
| G02 | MeshPhysicalMaterial clearcoat on workshop frames and instanced transport | N V P · Ferry hull comparison. Selected surfaces only, direct lighting highlights. |
| G03 | Single-channel baked contact field for rocks, buildings and trees, moving underside patches and a fading slope-aligned quad footprint | N P · Approximation. Static field resolution is 1024² across a park. |
| G04 | Three offline HDR captures integrated into nine spherical harmonic terms, evaluated above and below, blended by light and weather | N V P · Five light states tested. Diffuse sky approximation, no live HDR cube capture. |
| G05 | Packed roughness and normals, nonuniform wet glints, road film and building wear | N V P · Partial. Shared foliage and wood shading, limited independent surface calibration. |
| G06 | Sky reflection or cached planar render, culled by visible wet cells and view angle | N V P · Ferry, sky and water comparisons. Secondary passes omit nearby decoration, use coarse land and can lag motion. |
| G07 | Reusable 480-point local pool, rain volume, 216 spray particles per visible fall, dust, small drifting leaves and insect motes, snow and surface splash | N V P · Sprite approximations. Splash uses proximity, speed and motor wash. |
| G08 | Animated low haze by elevation and distance, three visibility samples for shafts near the sun on fine tiers | V P · Approximation. No full volumetric grid. |
| G09 | Depth-aware preview, magnified garage and still-photo focus. Zero depth blur in normal flight | N P · Partial. Replay has a softened backdrop only. |
| G10 | Environment colours, dawn and dusk response, night visibility and Natural, Vivid or Punch grading | N V P · HUD kept outside the effect. |
| G11 | Terrain material shader, textured standard architecture with packed normals, procedural metalness and physical vehicle finish | N V P · Partial. Several props share maps and some use scalar parameters. |
| G12 | Sun-oriented depth atlas with comparison filtering and optional nine taps, plus baked fallback | N V P · Regenerates on sufficient sun movement. Does not cast every moving detail each frame. |
| G13 | Moving sky, gradients, distance haze, directional glow, stars and moon | N V · Analytic approximation, no optical transport simulation. |
| G14 | Seeded foliage, clustered trees, grass, flowers, litter and stones | N V · Finite mesh families. Repetition remains visible. |
| G15 | Branch, spray and grass shaders read simulation time, gusts, wind and local rotor flow | N V P · Decorative sway leaves collision trunks fixed. |
| G16 | Pacific swell, boat wakes, wave normals, shore foam, shallow substrate and depth-dependent absorption | N V P · Transparency simulated from depth. Outer-ocean wave contact applies to Free Flight. Inland waters use surface shading. |
| G17 | Existing seeded director blends weather. Lighting, clouds, rain film and wind now follow it | N V · Fair, fog, shower and squall cases. |
| G18 | Slope, altitude, shore level and biome blend stone, gravel, leaf floor, sand and snow | N V · Triplanar cliff samples. Distant shader uses fewer layers. |
| G19 | Tyre tracks, cracks and film at Dust Bowl, painted ferry details, ground litter and rock weathering | V · Partial. Limited moss, dirt and site-specific decals. |
| G20 | Birds, moving trains, rally car, wake-producing boats and moving deck | N V · Partial. Sparse routes with no full human or animal schedules. |
| G21 | Single-pass highlight lift, tone compression and edge smoothing on High and Ultra | N V · Local bloom approximation. No temporal history. |
| G22 | Terrain, rocks, forest, districts and trim use independent distance tiers and frustum tests | N V · Coarse silhouettes and tier changes can still be seen. |
| G23 | Worker height generation with local fallback, 36 recycled fine terrain index sets, up to 49 undergrowth cells and distance-loaded district detail | N · Partial. Base heights, coarse geometry, static forest and collision records remain resident for the chosen park. |
| G24 | GPU instances for trees, rocks, undergrowth, vehicle pieces and district batches | N V · Counts in flight diagnostics include secondary passes. |
| G25 | Low, Medium, High and Ultra, resolution pacing, manual shadows, vegetation, reflections and effects | N V · Pause controls exercised. Android thermal, frame-presentation and memory acceptance open. |

### Image verification

The fixed cameras produced 16 images. On High, 24 one-variable checks used 960 × 540 RGB readback. The cameras, simulation clocks and cached secondary views stayed fixed. Restoring the inputs returned the exact original pixels for each of the three views. A count is the number of pixel positions with at least one changed colour channel. This checks rendering sensitivity. Perceptual quality still requires review.

| Change | Cascade Falls | Kiln Works | Ferry |
|---|---:|---:|---:|
| Grade | 503363 | 457774 | 468588 |
| Fog | 514808 | 458965 | 468938 |
| Sky irradiance | 509966 | 378896 | 28651 |
| Rain input | 508410 | 516459 | 406570 |
| Photo focus | 512482 | 494272 | 502132 |

The additional Alpine checks covered spray (1109), wind (28834) and cliff surface data (204092). The Canyon checks covered the sun atlas (259130) and static contacts (32901). The Coast checks covered planar reflection (249184), swell (317182), ferry wake (58237) and clearcoat (47535). A separate fair-weather and rain pair shows Dust Bowl Circuit. The viewer's first-pass images are intermediate scene revisions. The original 1.11 core flights are separate files in the evidence archive. The new districts had no matching camera positions in the original play area.

### Cost controls

| Preset | Pixel budget | Near terrain radius | Shadows | Water | Fine undergrowth cells | Camera pass |
|---|---:|---:|---|---|---:|---|
| Low | 540,000 | 225 m | baked | sky | 0 | off |
| Medium | 1,200,000 | 375 m | 1536² | 384 × 216 | 9 | off |
| High | 2,100,000 | 540 m | 3072² | 768 × 432 | 25 | on |
| Ultra | 3,200,000 | 720 m | 3072² | 768 × 432 | 49 | on |

The pacer can lower resolution. At scale 0.75 or below, adaptive detail reduces automatic vegetation and water, uses cheaper shadow filtering and reduces shading detail. The fine tier returns at 0.90. Manual reflection and foliage overrides survive this transition. A separate render-scale threshold skips the camera pass under load. Terrain keeps shared perimeters, prioritises the nearest tiles and uses a 70 m eviction margin. Two undergrowth cells fill per update. Nearby solid geometry and scoring stay independent of decoration. The HUD stays at display resolution. WebGL 2 is required.

## Reproduction

Use Node 24, npm 11, Python with Playwright and a local Chromium. The tested installation used Node 24.22.3 and npm 11.19.1. The optional CUDA download failed during the plain install on this CPU host. The skip flag leaves the web runtime intact. The OTA fixture also needs Java and ECJ as in CONTRIBUTING.md. Set ECJ to your local jar path.

```sh
ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci --no-audit --no-fund --prefer-offline
npm test
npm run check-source
npm run verify
npm run test:ota
node checks/park-audit.mjs > parks.json
node benchmark.js
node approach-benchmark.js
node checks/flight-performance.mjs
node checks/run-flight-study.mjs
export CHROMIUM=/usr/bin/chromium
SAMPLES=12 python3 checks/graphics-run.py /tmp/tq-flight 0:3 2:2 1:1 0:0 1:1:13
python3 checks/park-views.py /tmp/tq-scenes
python3 checks/park-run.py /tmp/tq-atlas 12,9,14
python3 checks/park-offline.py
python3 checks/pause-flight.py
```

For local play serve the built dist folder with `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist` and visit http://127.0.0.1:8080 in a WebGL 2 browser. Launch the same origin again to reuse local progress. The supplied development web archive contains the contents of dist, so omit the directory argument from inside the extracted folder. No paid or remote map service is required. The asset credits and CC0 HDR and material sources are in public/THIRD-PARTY.txt. To reproduce the precomputed maps use checks/bake-park-light.mjs with the source image directory. The four packed maps are 512 × 512 JPEGs.

## Results on the available host

The small-screen pause check saved a change, discarded the next draft and resumed in Horizon for Betaflight, INAV and ArduPilot. The source and production checks each passed all 230 tests, including 16 graphics tests, and the integration checks. The OTA compatibility, rollback, signature, resume and replay tests passed against fixtures. This does not publish an update. The physics study exercised 51,774 pairs, 1,508 builds, 319 weather configurations and 42 control trials. These are synthetic cases. The web cache installed 415 content hashes. The network-disabled web test reloaded a saved build and launched at Pacific Coast. The build contains 56,956,655 uncompressed bytes, up 631,353 from 56,325,302. The main bundle still exceeds the 500 kB Vite warning threshold. Android install size and cache overhead remain unmeasured.

The 30/60/90/120 Hz deterministic test compares the same 1,440 fixed simulation ticks for pose, battery and energy. Full race timing, incidents and scores across long recordings remain open. The CPU benchmark for eight ticks gave the following measurements on one run. The final pose trace hashes matched. High-percentile cost worsened in places. The vegetation approach test recorded p99 of 0.479 / 0.556 / 0.634 ms for the three foliage levels, excluding drawing.

| Case | Before p50 / p99 ms | After p50 / p99 ms |
|---|---|---|
| Hover | 0.416 / 3.614 | 0.385 / 4.215 |
| Gusts | 0.369 / 2.788 | 0.298 / 3.170 |
| Descent | 0.868 / 5.256 | 0.846 / 6.566 |

### Flight captures

Chromium 156.0.8078.79 running ANGLE SwiftShader on four virtual CPUs, 736 × 390 touch viewport. There was no physical GPU, Android emulator acceleration, phone or Bluetooth controller. The original 1.11 parks with the haptics changes showed p95 callback intervals of 1517 / 1033 / 1150 ms using park-run.py. These earlier callback measurements are unsuitable for draw-to-draw comparisons. The newer graphics-run.py samples the production game's active frame log. The frame clock uses timestamps for callbacks that drew the scene. It cannot report display presentation, GPU execution time or stick-to-photon latency. The timing includes startup effects and capture overhead between draws. Short samples and different weather prevent ranking presets by FPS. Raw trials include stalls.

| Departure | Quality | Start s | Draws | FPS | 1% proxy | p50 / p95 / p99 ms | >100 ms | Poll p95 ms | Peak calls / triangles | JS heap MiB |
|---|---|---:|---:|---:|---:|---|---:|---:|---:|---:|
| Cascade Falls | Ultra | 17.77 | 30 | 1.02 | 0.37 | 700 / 2699.8 / 2716.6 | 27 | 2353.6 | 441 / 812,970 | 53.4 |
| Sea Organ Caves | High | 12.07 | 30 | 1.29 | 0.25 | 650 / 1600 / 4049.8 | 25 | 1417.1 | 248 / 302,204 | 63.6 |
| Kiln Works | Medium | 11.44 | 31 | 1.79 | 0.31 | 400 / 1233.3 / 3183.1 | 27 | 924.4 | 149 / 189,392 | 60.6 |
| Cascade Falls | Low | 11.95 | 27 | 1.18 | 0.46 | 683.4 / 1633.3 / 2166.5 | 25 | 1603.7 | 261 / 310,212 | 55.4 |
| Dust Bowl Circuit | Medium | 9.66 | 30 | 1.82 | 0.3 | 366.6 / 1550 / 3383.2 | 26 | 879.4 | 146 / 150,378 | 60.9 |

Start is the elapsed time from Start Flight to the flight DOM being visible and the loading dialog gone, excluding first-time onboarding. Each case launches after a reload with shared browser caches. Poll measures from the input sampling path to submission. The 1% proxy is 1000 divided by p99 in ms. JS heap is one sample from performance.memory. It excludes driver memory, process RSS and GPU allocations. Texture and geometry counts, peak draw time and submission percentiles are in the JSON lines. The flight script holds lift until at least 4 m, then forward for 12 browser callbacks. Ultra starts at 16:00 in rain. The other cases use static weather.

**All five missed even the 30 Hz target on software WebGL.** Cascade Falls Ultra had the highest geometry load and worst average. Sea Organ Caves High produced the longest observed interval, approximately 4.05 s. Compare physical GPU presentation and CPU traces before assigning a cause to these stalls. An intermediate graphics build submitted a peak 1,083,180 triangles on the Alpine Ultra sample. The final sample reached 812,970, around 25% fewer. This is an observed count on short runs with different frame schedules. The first place to investigate is the world-wide sun pass, then the near-shore mirror pass, forest fill rate and startup geometry cost. Do not infer sustained Android performance from these runs.

## Open-world brief checklist

| ID | Delivered and checked | Outstanding |
|---|---|---|
| 01–02 | Bounds, corners, coordinate round trips, old core, archived locations, hangars, settings validation and classic flow checks | Long-distance boundary flights, imported older profiles and exhaustive save migrations |
| 03 | Alternate gap widths, ground detail, high passes and launches | Repetition, richer ground-level storytelling, complete recovery and scenic routes |
| 04 | Alpine districts, train and bridge, falls and spray, glacier | Bespoke mountain routes, lifts, village routines, cyclists and rescue scenes |
| 05 | Kiln Works, arches, Dust Bowl with rally loop and plume, train | More layered interiors, shafts, functioning mine, convoy and riders |
| 06 | Ship and speedboat, animated deck, channel, harbour and low-water passes | Connected cave interiors, dense marina, highway, surfers and complete ship routes |
| 07 | Seeded director, dynamic sky, vehicle schedules, bird ambience and existing wind audio | Integrated population schedules, independent wildlife, marine life, spatial audio and dynamic events |
| 08a | Six classic modes, 30 local gate layouts, ordered crossing, personal records and discoveries | Signature modes below, complete retry and scoring rules, progression and unlocks |
| 08b | Map projection, filters, pan, zoom, pins, guidance and search | Persistent bookmarks, complete travel and energy estimates, director UI and badges |
| 08c | Existing telemetry review and lab retained | Custom editor, route exchange, ghost, companions, keyframed video, portable replay, expanded crash recovery and comparison lab |
| 09 | Seeded height worker, LOD pools, collision, gate and moving platform queries | Stream base cover and structures, continuous swept tests for every obstacle, path and moving-hazard validation |
| 10 | Resource counters and adaptive tiers, haptics and pause UI fixes | Physical devices, sustained frame timing, context recovery, memory pressure and lifecycle |
| 11–12 | Source, production, web offline, graphics and fixture checks | Sustained stress routes, Android acceptance and complete visual review |
| 13 | Local source, web output, scene comparisons, log archive and this handoff | Full signature flight captures and physical measurements before release |

### Signature activities

The following are acceptance tasks, not a list of selectable modes. Free Flight lets a pilot try many of these actions informally. No separate signature challenge is complete. Present-day gate circuits are tracked separately.

| ID | Activity | Playable ingredient or open work |
|---|---|---|
| A01 | Mountain Surfing | Eagle Ridge terrain. Add clearance-band scoring. |
| A02 | Train Chase | Train and bridge. Finish tunnel handoff and reacquisition rules. |
| A03 | Waterfall Dive | Flyable falls. Link entry, descent and pull-out scoring. |
| A04 | MTB Chase | Open rider, course and composition tracking. |
| A05 | Cable Car Challenge | Gondola district. Add moving cabins and timed clearances. |
| A06 | Dam Dive | Granite Dam. Author continuous spillway route. |
| A07 | Alpine Rescue | Open hiker, signs, search and photo logic. |
| A08 | Long Range Expedition | Summits and battery model. Add route estimates and reserve objective. |
| A09 | Forest Slalom | Existing canopy and tree collisions. Author alternate slalom paths. |
| A10 | Mountain Cinematography | Existing photos. Add continuous sequence and framing score. |
| R01 | Rally Chase | Moving car and plume. Add pursuit scoring and alternate route. |
| R02 | Canyon Run | Terrain and openings. Add chained split route. |
| R03 | Bando Freestyle | Industrial district. Add trick-chain validation. |
| R04 | Freight Train Chase | Freight route. Add timed wagon transitions. |
| R05 | Death Dive | Open vertical chimney training and stage recovery. |
| R06 | Mine Exploration | Dustwell Mine district. Finish traversable passages and clues. |
| R07 | Motocross Filming | Open rider simulation and framing. |
| R08 | Gap Master | Gap crossings. Add progressive sequence. |
| R09 | Industrial Racing | Race layouts. Add purpose-built shortcut and bypass. |
| R10 | Desert Endurance | Consumption model. Add dedicated landing and range objective. |
| P01 | Wave Surfing | Moving waves. Add crest-relative scoring. |
| P02 | Speedboat Chase | Repeating path and wakes. Add chase sequence and framing. |
| P03 | Ship Landing | Free Flight detects deck-relative dwell and awards credit. Add separate attempt flow, briefing and full approach validation. |
| P04 | Coastal Highway Chase | Open sports car and highway sequence. |
| P05 | Shipyard Freestyle | Harbour and cranes. Add linked trick rules. |
| P06 | Lighthouse Dive | Open scored spiral and recovery. |
| P07 | Sea Cave Exploration | Sea Organ inlet and flyable spans. Finish connected chambers and exits. |
| P08 | Surfer Cinematography | Open surfer animation and scoring. |
| P09 | Bridge Freestyle | Spans available. Add linked bridge route and scoring. |
| P10 | Offshore Expedition | Platform and launch. Add inspection, reserve and return rules. |

## Next engineering pass and device protocol

1. Use an instrumented local build with the current save format on low, middle and high Android hardware, including Edge 60 Pro if available. Log revision, SoC, memory, Android, WebView, display resolution and refresh, power state, temperature, graphics settings, seed, recording state and duration. Start cold and record installation, offline storage, first usable menu, flight, respawn and map-switch times. Use a clean profile and a copy of an earlier save. Keep the original save untouched.
2. Capture actual presented frames with Perfetto FrameTimeline alongside the in-game draw log. Measure input to display with a high-speed camera. Record process PSS, GPU allocation where available and thermal state at minute intervals. Separate shadow and mirror work by repeating a fixed camera pass on Baked and Sky. Compare equivalent weather and stick recordings on three warmed runs. Report median and worst. Repeat for a 30-minute session per park. Compare first and last five warmed minutes. Separately loop park switches, reversals, cell edges, low passes and emergency stops.
3. Alpine route goes from forest through the canopy, along the falls, past the train to a tunnel and the evening village. Canyon follows a convoy to a mine and the factory trusses. Coast runs beside the speedboat through the sea cave, terminal and skyline to the ship. Use the departure list above for the available segments and record missing segments as blocked.
4. Confirm 60 Hz p95 ≤20 ms and p99 ≤34 ms or 30 Hz p95 ≤37 ms and p99 ≤50 ms. Record missed vsyncs, 1% lows and every gap over 100 ms. Require zero reproducible streaming stalls above 100 ms. Test 90/120 Hz only where supported. Optimise the measured bottleneck and repeat. Maintain the same solver inputs and obstacle locations.
5. Repeat offline in airplane mode. Exercise display rotation, notches, two-stick touch, keyboard, gamepad, rumble strength, disconnect, app switch, background audio, lock, low memory, context loss and restoration. Confirm neutral input on resume, stable memory, save recovery and no missing objects or targets. Run all release checks in AGENTS.md before distribution.
