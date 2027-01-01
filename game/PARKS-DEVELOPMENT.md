# TrueQuad FPV · Flight park development notes

These changes follow signed test build 1.12, commit fe88f4a. The 1.13.1 APK and signed game updates include these changes. No firmware or hardware interaction has been added. The simulation still advances at 480 fixed steps per simulated second.

## Where to fly

| Park | Side | Ceiling | Launches | Sights | Gaps | Secrets | Missions | New combo lines | Races | Tracked subjects | Events |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Alpine Valley | 4 km | 1600 m | 15 | 33 | 61 | 20 | 10 | 10 | 10 | 4 | 4 |
| Red Canyon | 5 km | 1200 m | 15 | 33 | 61 | 20 | 10 | 10 | 10 | 3 | 2 |
| Pacific Coast | 6 km | 1100 m | 15 | 34 | 63 | 20 | 10 | 10 | 10 | 4 | 4 |

The six original modes remain separate. Launches, gaps, races and new freestyle activities can share physical sites. These counts come from the map catalogue and geometry sweeps in `checks/park-audit.mjs`.

- Open **Challenges → Freestyle lines**. Enter the main arch, fly the two tricks in Acro, then clear the side slot upright. Link the two recoveries within 12 simulated seconds for 60 bonus points. Each stage scores 100 points. The detector integrates body rates in radians per second, checks motion relative to the roof and requires a stable exit. Practice doubles the overall time and eases rotation and distance thresholds. Contact resets a pending trick. A partial turn, a reversed entry or an assisted return cannot finish a competitive line.
- Pick a **Park race**. The preview shows the route from above, approximate distance, difficulty, gate heights, day or night, target time and personal best sectors. The target assumes 14 m/s plus 0.6 seconds per gate. It is an estimate with no calibrated medal times. **Practice a section** starts on the same mat and lets you join at any gate, facing the original crossing direction. Practice skips XP, ghost records and permanent wear.
- Choose **Free Flight → Pause → Map → Sightings**. Pin a site, approach within 180 m during its active window and complete the flight to keep the discovery. Replays use a separate clock and earn no repeat points. Toggle sightings in park options. Alpine has balloons, a mountain train, bikes and a rockslide with green arrows. The canyon has a flypast and rally start. The coast has a whale, an offshore squall, a cargo vessel and pier fireworks after dark. These are decorative scenes. They cannot block a route or change physical weather. Traffic with collision geometry remains separate.
- **Alpine Valley → Park options → Night aurora** enables ribbons at night from Medium upward with effects active. Use the weather director at 23:00 in clear weather. The sky also has stars and occasional meteors. Reduced motion freezes the ribbons and omits meteors.
- After flying, open **Pause → More → Flight film → Director tools**. Choose Chase, Orbit, Tripod or FPV at a moment and add a key. Repeat at another time, then choose Keyframes. The camera travels between up to 32 saved positions and follows the quad. Save poses includes the camera track. Open film accepts local version 1 JSON up to 2 MB for the matching park, revision, seed and venue. It validates pose times and transforms. Imported poses cannot control or score a flight. The replay uses the current scene and quad. It does not reconstruct every earlier cosmetic, impact or activity.
- Save still exports JPEG. Browsers with canvas capture and MediaRecorder can also capture short WebM clips with the game mix where supported. The native Android save bridge supports JPEG and JSON. WebM is hidden in the Android wrapper. Pilot Log shows up to 16 recent photos. IndexedDB stores JPEGs up to 5 MiB each locally when available. Losing app storage can delete this gallery. Save important photos separately.

## Rendering changes

The forest now compacts visible instances into two main buffers. One independent secondary buffer handles mirrors and sun silhouettes. Grass uses per-root range and camera checks with motion margins. Ground patches are submitted near to far using per-patch layer masks so culling a parent cannot hide a visible child. The sun and mirror recover their own view, and only the mirror clips the submerged bed. Distant patches use the existing distant material outside its blend range. Flat pads can skip two unused texture projections. Nearby overlapping cliff shelves share instance transforms with a depth pass before material shading. This trades extra vertices for less repeated fragment shading. It can raise peak triangle submissions even when draw counts fall.

Low, Medium, High and Ultra retain their selected quality controls. Automatic resolution and the existing optional-effect fallbacks still operate under pressure. This can temporarily soften the image or reduce automatic tree and reflection detail. Changes do not guarantee identical pixels or eliminate every hitch. Fullscreen bloom, water, animated leaves and close terrain remain sensitive to GPU bandwidth.

## Test evidence

The park development suite passed 345 tests including 38 new cases. Three additional audio tests brought the 1.13 gate to 348. Wind and film regression tests brought 1.13.1 to 350. Production integration exercised the maps, controls, six classic modes and pause/resume with a render spy. Scripted mobile-sized Chromium runs opened 60 briefs and 30 previews, entered four rehearsals and a section practice, exercised the custom circuit editor, and reloaded a two-key film export. A separate check forced WebGL context loss and restoration. Fixed cameras captured 17 views and 26 controlled pixel comparisons. These validate visible changes, not photorealism. Freestyle success and failure tests use synthetic individual stage trajectories. They do not prove a continuous manual run for every quad. The three map audits returned no geometry or duplicate-ID issues in their sampled paths.

### How to reproduce

Use the dependencies in CONTRIBUTING.md and set CHROMIUM to a Playwright-compatible Chromium binary. Run the timing test by itself.

```sh
npm run verify
node checks/park-audit.mjs > parks.json
node checks/flight-performance.mjs
python3 checks/park-views.py results/views
python3 checks/activity-run.py results/activities
python3 checks/field-tools.py results/tools
python3 checks/park-offline.py
SAMPLES=18 python3 checks/graphics-run.py results/ultra 1:3 0:3 2:3
```

### Remaining validation

No phone or physical Android GPU was available. The frame-rate targets correspond to 16.67 ms at 60 Hz and 8.33 ms at 120 Hz. No sustained Android frame times, presentation latency, thermal soak, actual native memory, Bluetooth input, video encoder, or APK upgrade path was tested here. For device validation enable the frame counter, fly the same route for at least ten minutes per tier and refresh mode, then use Pause → Graphics → Frame report → Save frame timings. Compare warm and cold repeats with Android frame presentation, memory and temperature data.

Outstanding world work includes hand-authored site interiors and structures, more varied wildlife and daily schedules, more localized environmental sound sources beyond traffic, storm and scenery interactions, adaptive companions, damage recovery searches, outdoor experiment comparisons and native video with sound. These scenes use stylized procedural geometry and approximate atmosphere and water. The existing licenses and asset credits still apply. The additions use generated geometry and shaders with no additional asset downloads.

## Software-rendered timings

These are short mobile viewport samples in headless Chromium, ANGLE SwiftShader on four virtual CPUs at 736 × 390. The script loads a saved quad, lifts off, then pitches forward for 18 callbacks. It measures actual drawing intervals. Ultra uses a fixed 16:00 shower. Each case runs once per pass. Due to different frame rates, adaptive detail, simulated time and CPU load, the camera path and work per frame can vary. Treat changes as directional only. All samples show long stalls.

| Scene | Level | Draws | Start s | FPS | p50 ms | p95 ms | p99 ms | Over 100 ms | Peak calls | Peak triangles | JS heap MiB |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Alpine Valley · Cascade Falls | Ultra · 1.12 | 36 | 16.5 | 0.84 | 833.3 | 4299.8 | 4299.8 | 33 | 445 | 615902 | 54.5 |
| Alpine Valley · Cascade Falls | Ultra · Mid | 36 | 14.2 | 1.39 | 566.6 | 2016.6 | 2066.7 | 33 | 235 | 631018 | 56.3 |
| Alpine Valley · Cascade Falls | Ultra · Dev | 36 | 16.5 | 1.08 | 750 | 2016.5 | 2133.3 | 32 | 242 | 374994 | 53.7 |
| Red Canyon · Kiln Works | Ultra · 1.12 | 38 | 8.5 | 1.76 | 466.7 | 1499.9 | 2549.9 | 33 | 158 | 193062 | 63.0 |
| Red Canyon · Kiln Works | Ultra · Mid | 38 | 9.2 | 1.76 | 466.7 | 1500 | 3349.8 | 33 | 138 | 190168 | 61.0 |
| Red Canyon · Kiln Works | Ultra · Dev | 37 | 12.8 | 1.23 | 583.3 | 2316.6 | 4166.5 | 33 | 155 | 315362 | 61.9 |
| Pacific Coast · Sea Organ Caves | Ultra · 1.12 | 37 | 15.2 | 0.92 | 883.4 | 2733.2 | 5666.4 | 32 | 232 | 280102 | 64.0 |
| Pacific Coast · Sea Organ Caves | Ultra · Mid | 37 | 12.5 | 1.45 | 566.7 | 1599.9 | 3333.2 | 31 | 220 | 293654 | 63.3 |
| Pacific Coast · Sea Organ Caves | Ultra · Dev | 37 | 18.8 | 1.32 | 600 | 1683.2 | 4149.9 | 33 | 220 | 293654 | 64.6 |
| Red Canyon · Kiln Works | Medium · 1.12 | 37 | 9.1 | 1.97 | 416.7 | 1149.9 | 2533.3 | 34 | 149 | 183216 | 61.9 |
| Red Canyon · Kiln Works | Medium · Mid | 37 | 9.3 | 2.48 | 350 | 983.2 | 1833.3 | 32 | 129 | 160056 | 77.2 |
| Pacific Coast · Sea Organ Caves | High · 1.12 | 37 | 12.2 | 1.22 | 683.3 | 1733.3 | 3766.5 | 33 | 226 | 277568 | 62.5 |
| Pacific Coast · Sea Organ Caves | High · Mid | 37 | 12.7 | 1.54 | 550 | 1316.7 | 3383.2 | 33 | 218 | 278804 | 60.4 |

Mid includes the first pass on terrain, grass, cliffs and tree batching. Dev includes the subsequent flat-ground shader, night and activity changes. The two lower tiers were sampled only on the first pass. Heap is a browser estimate sampled at pause. It excludes GPU resources and native allocations. CPU-only traces of eight solver ticks with telemetry and haptics gave p95 values of 0.90 ms in hover, 1.01 ms in gusts and 1.45 ms in descent on this host. They exclude rendering and Android presentation.


In the Red Canyon Ultra sample, average frame rate fell from 1.76 to 1.23 and the 95th-percentile interval increased. The runs differed in scene order and the number of streamed detail tiles reported at the end, from zero to 22. This result needs further investigation. The comparison predates the final sound mix and is unsuitable for claims about Android frame rates.


### Red Canyon repeat with the same launch order

A second check ran Kiln Works first, in a fresh browser for each version with the same input script, `SAMPLES=18 python3 checks/graphics-run.py results/canyon 1:3`. Production game files from 1.12 and 1.13 were used. This comparison predates the replay audio patch.

| Version | Cold start | Draws | FPS | p95 interval | Peak calls | Peak triangles | Tiles | JS heap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.12 | 12.38 s | 37 | 1.39 | 2049.9 ms | 266 | 322118 | 18 | 62.3 MiB |
| 1.13 | 10.00 s | 37 | 1.65 | 1649.9 ms | 157 | 315398 | 24 | 62.4 MiB |

The first comparison included a warm canyon with no streamed tiles. In this repeat both versions streamed detail. The p95 improvement in this pair and the regression in the earlier test show why neither short run can establish a device frame rate. Both still missed the requested frame budget on the software renderer.
