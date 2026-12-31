# TrueQuad FPV scenery pass

This is a local graphics revision. The 36 expansion layouts and three original parks keep their collision grids, activity routes, pilot saves, aircraft setup and physics. New geometry is visual. For example, the outer edge of a rounded rock can differ slightly from its simpler collision box. Do not use a preview to measure physical clearance.

## What changed

| Area | Implementation and scope |
| --- | --- |
| Silhouettes | Shared welded boulders and bevels. The original canyon closes the last ring of the arch and mesas explicitly. Alpine and coastal outcrops use continuous normals. The expansion terrain copies boundary normals, colours, UVs and positions into an exterior apron. |
| Relief and soil | The original renderer keeps its terrain patches and packed surface textures. Expansion stone uses triplanar projection, a small near-view parallax approximation, projected normals and a slope mask. The rock geometry is displaced. Flight terrain heights stay unchanged. Two scales of photographic ground grain help hide repetition. |
| Surfaces | Wetness affects roughness on terrain, walls and roads. Window colours vary with viewing angle and daylight. Segmented light panels, edge wear, joint lines and tyre shading are procedural. Vehicles use clearcoat. The existing garage has its own finish and close-up focus pass. |
| Sky and air | HDR-derived irradiance coefficients and photographic skydomes, time-dependent colour, sun direction and weather transitions. The expansion layer adds two samples of moving low haze with approximate forward scattering. Existing original-park sunlight shafts use more samples. These are mobile approximations. |
| Grounding | Static contact footprints plus a moving near-ground quad shadow. Outdoor expansions refresh a local directional shadow map at a limited rate and on large camera shifts. Indoor environments use the cheaper contact treatment. |
| Water | Expansion shorelines use a moving mesh, the eight wind modes of the water field, the terrain grid diagonal, Fresnel response, depth tint, glints, shallow transparency and a foam approximation. High settings can render a clipped mirror camera. It reuses the last image briefly, fades to the sky fallback and skips updates outside the shoreline view. The original coast keeps its own surf system. |
| Life | Nearby crown and twig clusters respond to wind. A reusable local detail window adds small stones, flowers and fallen leaves on suitable surfaces. Local air particles and existing map-specific moving traffic, wildlife, events and rain continue with the scene clock. |
| Camera | The existing game lens handles edge smoothing, highlight glow and focus in photos and cinematic replay. Normal FPV remains in focus. Expansion colour options also apply to the live viewport. |
| Scaling | The existing Low, Medium, High and Ultra menus and overrides control shadows, vegetation and reflections. Geometry batches use camera distance and hysteresis. Adaptive rendering can drop branch overlays and the mirror pass before restoring detail. Terrain and primary obstacles stay resident. Only local detail streams as the pilot flies. |

## Verification

From the project root run `npm run verify` for automated tests, the production web bundle and integration. `node --test test-scenery.js` exercises topology, seam data, unmodified collision samples, shadow settings, changing mist and the mirror budget.

With Playwright for Python, Pillow and Chromium installed, run the following steps. The capture checks use port 5184. The low-tier flight and original park checks build their own harnesses.

```sh
npm run dev -- --port 5184 --strictPort
# In another terminal
python3 checks/compact-views.py /tmp/expansion
python3 checks/compact-weather.py /tmp/shore
python3 checks/compact-flight.py
CHROMIUM=/usr/bin/chromium python3 checks/park-views.py /tmp/classic
```

The expansion gallery captures three 512 × 288 views per park. It fails on browser or shader errors, retained geometry, or more than one residual renderer texture. Three.js retains a shared 16 × 16 lookup table for physically based shading. The weather check changes the same coastal view and verifies pixel differences and repeatable cleanup. The low-tier test simulates 1,920 steps and draws 16 sampled frames per park at 240 × 135.

These are software-rendered correctness checks. Draw calls and triangle counts omit secondary passes and cannot predict display frame rate. Measure on Android using exported frame traces and `python3 checks/compact-device.py --help`. Check sustained frame pacing and thermal throttling, GPU memory and visual transitions while approaching obstacles. The procedural scenery still has repeated architectural forms, simplified materials, transitions between detail levels and stylized vegetation. It has not been validated as photographic reproduction.

### Local results

- 447 automated tests passed. Production web bundling and the integration suite passed. Input, pause and disposal exercised all 36 expansion parks using a renderer spy.
- 17 original-park views and 108 expansion views rendered. For the expansion camera samples the main pass median was 46 calls and 102,233 triangles. Peaks were 99 calls and 377,456 triangles. All parks returned to zero scene geometries and the single renderer lookup texture after disposal.
- 36 Low flights completed with no unexpected launch contacts. The highest sampled main pass used 73 calls by draw count and 173,596 triangles by geometry count. Peaks can occur in different frames.
- In the fixed Tropical Escape camera, switching from the mirror to the sky fallback changed 60,558 pixels by at least three luminance levels. Repeating the nine-view sequence returned identical counts and no additional retained resources.
