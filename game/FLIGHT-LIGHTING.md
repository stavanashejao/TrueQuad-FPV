# Flight lighting and materials

Local development work on the 39 flight parks. The three original parks use their existing terrain shaders. The 36 installed parks use Three.js materials with custom surface and lighting code. Both paths feed the same flight camera. There are no changes to map-pack schemas, collisions, saved flight profiles, or the physics clock in this graphics change.

[Compare the same camera poses](docs/parks/flight-lighting.jpg) · [Read the measurements](docs/parks/flight-lighting.csv)

The left column shows the previous renderer, the right column shows this change. From top to bottom the views are Neon Nights, Alpine Valley, Red Canyon, Pacific Coast, Tropical Escape and Emerald Rainforest. The images are WebGL captures. The game HUD, receiver effects and final CSS colour options are outside the capture.

## Graphics upgrade (unreleased)

[See six parks before and after](docs/parks/graphics-upgrade.jpg) · [Read the measurements](docs/parks/graphics-upgrade.csv)

Every technique in the table below already existed in some form. This pass works on what still looked artificial. It changes drawing only. Collision boxes were compared before and after for all 36 expansion parks and are identical. Map packs, controls, physics and saved settings keep their format. No image files were added to the game.

| Area | Change |
| --- | --- |
| Light | Clear daylight is one strong sun and a weak blue sky, about five to one. Shadows reach farther when you climb, fade out at their border and hold still while you move. |
| Contact shading | New half-size pass on High and Ultra that darkens corners, feet of walls and gaps. Switch it with **Contact shading** in Graphics, Fine detail. |
| Reflections | Windows, painted steel and wet ground reflect the sky photograph. Puddles mirror nearby signs and walls on Ultra, or on High with Water reflections set to High. Rough surfaces use a plain sky gradient to save time. |
| Buildings | Edges a few centimetres wide. Window frames, sills, curtains, blinds and rooms seen through the glass. Some windows light up at dusk. |
| Containers and steel | Pressed ribs, door rods, corner castings, rust and streaks. Indoor walls read as painted boards. |
| Rock, ground and snow | Fractured rock with the average size that collisions expect, weathering, damp patches, drifted snow and snow on the trees in Glacier Cirque. Loose litter takes the colour of the local ground. |
| Horizon | Creased ridges with rock, forest and snow chosen by slope and height. |
| Colour | Each park has its own shadow tint, highlight tint, contrast and haze. Low and Medium share the film curve of the lens. |

**Limits.** Alpine Valley, Red Canyon and Pacific Coast have their own terrain shaders. They gain contact shading, colour and motion blur, not the new building, rock or snow materials. Puddle mirrors can only show what is already on screen. Trees are still simple shapes on Low.

### Cost

Two versions ran side by side under the same load, with 39 maps and three frames per map, in the same Chromium software renderer described under Verification. Values compare the fastest frame of each map.

| Preset | 36 expansion parks, median | 3 original parks, median | Triangles summed over 39 views |
| --- | ---: | ---: | ---: |
| Low | 19% slower | 1% slower | 2.57 M to 2.60 M |
| Medium | 18% slower | unchanged | 3.79 M to 3.77 M |
| High | 18% slower | 4% slower | 4.39 M to 4.97 M |
| Ultra | 36% slower | 4% slower | 4.58 M to 5.61 M |

Individual samples vary by roughly 15% on this host. These are processor times for small frames, not phone frame rates. No Android device or GPU was available. Contact shading, bloom and puddle mirrors switch off by themselves when resolution falls to 75% and return at 90%.

## What to try

In the display menu, choose **High** or **Ultra** and enable **Particles & camera effects**. Switch **Emissive bloom** off and on in Neon Nights. Compare the edges of signs and the lit windows. Set **Motion blur** above zero, accelerate past 60 km/h and watch the edges of the frame. Analog signal softness is a separate simulation. The HUD stays outside the lens.

| Setting | Behaviour |
| --- | --- |
| Low | Smaller ETC2 mip base, distant meshes, sky fallback for automatic water, static contact shading, direct rendering |
| Medium | Ground detail, normal and roughness maps, automatic low resolution reflection and shadow tiers, direct rendering |
| High | Filtered shadows, camera grading and edge smoothing, byte colour target, optional quarter-width bloom, contact shading with six samples and high-speed edge blur |
| Ultra | Contact shading with nine samples, puddle mirrors, larger shadow map, longer detail distances, half-float colour when the WebGL extension is available, depth-sampled sun shafts in the bloom pass |
| Adaptive | Reduces optional detail at 75% scale and recovers at 90%. Manual foliage and water overrides remain effective. Photos can restore the lens. |

Auto is the recommended starting point for the refresh setting. Shadow, vegetation and water controls override the preset. Restart the flight after switching out of Low for full-resolution material uploads. Maps only load their initial texture set on entry. Sky radiance likewise loads on entry at High or Ultra. The dedicated practice venues and transparent garage previews use separate render paths.

## Rendering coverage

| Technique | Implementation and limits |
| --- | --- |
| 1. Procedural noise | Continuous cubic world-space noise breaks up ground colour and wet patches. The physical height field stays fixed. |
| 2. High-resolution materials | CC0 1024² colour photographs for terrain, asphalt, concrete, brick, timber and foliage. Repetition is still possible. |
| 3. Normal mapping | Packed tangent XY channels on floors and facades. Rock slopes use triplanar detail. The original terrain blends detail into a coarse, filtered distant normal. |
| 4. Roughness | The blue channel holds roughness. Rain changes reflectance, with tyre tracks, material grain and local variation. Moving painted shells use clearcoat. |
| 5. Golden hour | Low solar elevation warms the horizon and direct light. Cloud cover reduces its contribution. |
| 6. Dynamic soft shadows | The original sun atlas uses comparison filtering. The expansion parks use a timed moving shadow camera with tier-dependent resolution outdoors. |
| 7. Ambient occlusion | Static footprint atlas or instanced soft contact patches, local terrain cavity shading and a height-sensitive quad shadow. High and Ultra add half-size screen-space shading from the lens depth. This approximates short-range occlusion. |
| 8. HDRI | Three CC0 panoramas, log-encoded radiance and precomputed spherical harmonics. The log layer stores up to 63 times unit radiance. Weather and time affect the sky and ambient light. |
| 9. Planar reflections | Existing mirrored cameras, shoreline visibility and timed reflection reuse on water. Sky fallback when the pass is unavailable. Wet ground marches the lens depth on Ultra. Dry floors use material shading. |
| 10. Leaf transmission | Backlighting follows the direction and strength of the sun. Packed park foliage uses a thin-leaf approximation. The original tree shaders retain their own backlight. |
| 11. Particles | Existing bounded pools use wind, rain, location and rotor wash for leaves, dust, snow and spray. Indoor maps omit outdoor weather. |
| 12. Light shafts | Eight jittered depth samples toward the projected sun in the optional small glow target, plus existing haze scattering. Off-camera sources and geometry outside the view have limited influence. |
| 13. Volumetric fog | Height-dependent haze, drifting banks, directional scattering and distance fog approximate the volume. No 3D fluid grid runs in the renderer. |
| 14. Emissive bloom | Signs, lamps, windows and headlights contribute bright radiance. Four source samples feed a 1/16-area target. Two mip levels spread the glow. High uses a lower threshold for its byte target. The same switch controls the extra depth shafts. |
| 15. Adaptive motion blur | Zero through 60 km/h, smooth ramp to 132 km/h, maximum base radius 2.65 render pixels at 100%. Camera-space velocity sets direction. Centre, stills, replay and reduced-motion users are exempt. |
| 16. Colour grading | The three large parks have authored balances. Each expansion park derives its balance from the facade, ground and climate palette and adds its own shadow tint, highlight tint and contrast. Natural, Vivid and Punch controls remain available. |
| 17. ACES | The flight lens uses Three.js ACES Filmic with a luminance-dependent blend. The shoulder takes over at high intensity to preserve dark FPV detail. This is a display approximation. |
| GPU instancing | Up to 49 ground-detail cells share one visible draw. Two cells can load per update. Unchanged visibility reuses buffers. Each expansion fleet shares a moving batch with per-instance lamp masks and a conservative moving sphere. Individual collision bodies keep their original poses. |

### Texture memory

Each 1024² ETC2 colour chain uses 699,064 bytes of block payload through 1², versus 5,592,404 bytes for equivalent RGBA8 mips. Low uploads 174,776 bytes from 512². The CPU still fetches the full chain. These are format sizes, not total process memory. JPEG remains available if ETC2 is missing or loading fails. The 16 binary chains, replacement photographs, packed maps and log panoramas increase the terrain folder by 12.33 MiB. Binary KTX1 assets use the already accepted `.ktx.bin` route. Normal and roughness channels use ordinary image uploads to preserve their values. The half-float scene buffer uses eight bytes per pixel before depth, versus four for the byte fallback.

[Asset credits](public/THIRD-PARTY.txt) include the original Poly Haven links. To regenerate, run `python3 checks/pack-surfaces.py INPUT` with Pillow, etcpak 0.9.15 and the named 1K JPG sources. Run `node checks/pack-sky.mjs INPUT` with the same Radiance sources as the park light bake. Both tools run from `game/`.

## Verification

The capture tool uses Python Playwright, Chromium, Pillow, Vite and the installed game dependencies. It bundles an isolated WebGL test page and serves local assets over loopback. It does not package the application.

```sh
npm run check-source
python3 checks/flight-look.py OUT/low "$(seq -s, 0 38)" 0 2
python3 checks/flight-look.py OUT/ultra "$(seq -s, 0 38)" 3 5
CHECK_LENS=1 FALLBACK=1 python3 checks/flight-look.py OUT/high 3,1,4,37 2 3
python3 checks/flight-look.py OUT/medium 0,1,2,3,4,16,24,35 1 3
CHECK_LENS=1 python3 checks/flight-look.py OUT/optimized 3,0,1,2,4,6,16,21,23,24,35,37,5 3 5
```

Each map opens in a fresh page. The test draws two initial frames, then synchronizes each sample with one pixel readback. The camera and simulation time are fixed, while streaming can still populate nearby cells. The last sample supplies draw calls, triangles, live renderer texture count and JS heap. The latter excludes GPU allocations. A failed shader, context loss, page error or near-blank frame fails the check. The lens test repeats the same geometry at several speeds and compares pixel sums inside and outside a central ellipse. A separate draw disables bloom.

### Recorded results

Chromium 156, ANGLE SwiftShader on Linux x86-64, 448 × 252, Node 24.22.3. These are CPU software rendering costs including forced readback. The sample size is small, other work shared the host during some runs, and the measurements omit control input, full-game overlays and display synchronization. Timing comparisons are exploratory. No physical Android device or GPU was available.

| Run in CSV | Maps | Samples per map | What was checked |
| --- | ---: | ---: | --- |
| before | 12 | 5 | Original Ultra renderer on the same camera poses |
| after | 39 | 5 | First Ultra pass with ETC2, PBR, bloom and fleet batching |
| ultra | 39 | 5 | Moving bounds and ground batch, before final lens and texture filtering adjustments |
| low | 39 | 2 | Reduced mip base and direct rendering |
| high | 4 | 3 | JPEG fallback, byte target, bloom switch, speed and centre tests |
| medium | 8 | 3 | Direct rendering with intermediate detail |
| optimized | 13 | 5 | Revised filtering, corrected sand and final lens checks, including all 12 baseline views |

All 39 Low and Ultra scenes passed the WebGL and nonblank checks. Across the two full Ultra sweeps the combined draw count dropped from 1,795 to 1,593, an 11.3% reduction. The 13 final Ultra lens probes and four High fallback probes detected zero changed pixels at the threshold, zero motion-blur changes in the central test ellipse at 140.4 km/h, and changes at the edges. Disabling the effect at speed reproduced the stationary image. In Neon Nights, disabling bloom reduced the sum of the Ultra frame's RGB bytes by 1,264,369. Some daylight views had no pixels above the bloom threshold.

| Matched Ultra views | Previous | Revised |
| --- | ---: | ---: |
| Maps × frames | 12 × 5 | 12 × 5 |
| Draws summed across last frames | 583 | 560 |
| Median synchronized sample | 189.85 ms | 320.10 ms |
| 95th percentile, nearest rank | 704.8 ms | 639.2 ms |
| Slowest sample | 1,025.5 ms | 831.1 ms |
| Largest JS heap snapshot | 143.7 MiB | 148.3 MiB |

The new image processing has a measurable cost. Typical samples were slower on this host even with fewer draws. Some maps gain a draw for bloom. Alpine Valley rose from 40 to 41 draws and its median sample changed from 763.5 to 639.2 ms. Results from the individual park sweeps should not be used to estimate the phone's frame rate or total memory.

Before publishing, fly repeated routes on physical Android hardware at both refresh rates, including low passes over Alpine Valley trees and water, rain, neon at night and transitions through dense scenery. Record the in-game frame log after warm-up and again after thermal soak. Compare CPU and GPU frame time, 95th and 99th percentiles, missed frames, resolution scale and process memory through repeated park changes. Frame budgets are 16.67 ms at 60 Hz and 8.33 ms at 120 Hz. Neither target has been verified here.

For the graphics upgrade, `npm run check-source` passed 484 tests and the production build completed. All 39 maps drew on all four presets without shader errors. Eight Ultra lens probes again found zero changed pixels in the central ellipse at speed, and four High views passed on the JPEG and byte fallback. The built game was also flown in Neon Nights, Glacier Cirque and Container Chaos, paused, switched between contact shading off and on, and resumed without errors.

For the earlier flight lighting work, `npm run check-source` passed 479 tests with no skips and completed integration with 3,498 render-spy calls. The integration checks cover the saved bloom setting, analog softness, sharp digital video during yaw, pause, resume, controller events and all 36 expansion park starts. The spy tests control flow. The separate Chromium checks above exercise the actual shaders.
