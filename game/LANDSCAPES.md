# Landscapes and rendering

For the three expanded parks, see [the development graphics and performance report](OPEN-WORLDS.md).

Version 1.9 ships Flight Parks only. Keep future courses vibrant, with color separation between routes and obstacles, depth from atmospheric lighting and open ground for takeoff.

## Archived survey data

The source archive retains fixtures in `archive/` outside the game. The retired **Real places** collection contained three reconstructions with real elevations and aerial photography. The locations cover 2.2 × 2.2 km each, with additional scenery past the flight boundary. The game uses illustrative conditions and virtual starting views. It does not identify legal takeoff sites, current weather, safe routes or airspace permissions.

| Area | Approximate geographic center | Height source | Ground photography |
|---|---|---|---|
| Oeschinen Lake | 46.49839° N, 7.72888° E | swissALTI3D 2 m and Copernicus GLO-30 in the distance | SWISSIMAGE, ©swisstopo |
| Colorado Bend | 38.57823° N, 109.64355° W | USGS 3DEP 1/3 arc-second, n39w110 | USDA and USGS The National Map |
| Ecola Coast | 45.92441° N, 123.98071° W | USGS 3DEP 1/3 arc-second, n46w124 | USDA and USGS The National Map |

**Flight parks** retains the three procedural environments for close flying around original structures. Free Flight offers three additional passes on each map. Approach from either side and clear both faces of the opening. Reversing out or exiting to the side cancels the attempt. A park start near a gap automatically highlights that gap. The game saves unique completions in Pilot Log. Real places use scenic discovery and photo goals instead.

## Images from the renderer

These are landscape renders at selected camera poses. The game HUD and pilot model are hidden. [Swiss lake](docs/views/oeschinen.jpg) · [River bend](docs/views/colorado.jpg) · [Oregon coast](docs/views/ecola.jpg) · [Tree at eye level](docs/views/branches.jpg) · [Same tree from above](docs/views/crown.jpg)

## Geographic data

- The local origin is the center of each map. East is positive X, north is negative Z and up is positive Y. Horizontal distances use Web Mercator scaled by the cosine of the center latitude. This small-area approximation preserves distance at the center. The engine adds a representative water elevation to local height for the atmosphere calculation.
- GDAL assembled 8 × 8 aerial tiles at zoom 16 into each 2048 × 2048 local mosaic. The zoom-16 tile corners at the centers are (34175, 23184), (12808, 25145) and (10198, 23335). The inner coverage widths are 3367.509 m, 3824.334 m and 3402.887 m. The 1024 × 1024 horizon mosaics use zoom 14 with twice that ground width. Both layers use one origin. The shader blends their overlap and uses world-space rock, sand and ground textures for close detail.
- The height source was reprojected and bilinearly sampled to 505 × 505 little-endian unsigned decimeter values ordered from northwest to southeast. The central grid uses 6 m spacing. Outside 1,140 m on either axis the spacing expands. At offset i samples from the center, distance is 6|i| + 0.87 max(0, |i| − 190)² meters. The far Swiss horizon transitions to Copernicus outside the flight area. Ocean outside the Oregon source coverage defaults to sea level. DEM sampling at 6 m does not add surveyed detail to coarser sources.
- The two triangles per cell are shared by the renderer, height queries and water depth interpolation. Visibility patches contain separate index ranges into shared position, normal and lighting buffers. Heights at and below the selected water levels receive an illustrative submerged profile based on distance to shore. The lowered ground west of the Swiss basin is raised at the outside edge to keep the lake confined. A single water plane cannot represent multiple lake levels or the true river gradient.
- The data are packaged as files in `public/land`. The flight itself makes no external tile requests. See [credits and licenses](public/THIRD-PARTY.txt) for sources and rights.

## Vegetation and atmosphere

Aerial color, slope, elevation and seeded spatial variation guide vegetation placement. Individual trees are reconstructions. The same seed and terrain give the same roots across graphics settings. A minimum spacing check limits overlapping trunks. The generator varies height, width, lean, taper, branch angle, droop and color. Reusable mesh topology and textures keep the memory cost down.

Trees have a tapered trunk and a multi-layer crown. Nearby trees add 48 radial boughs, woody limbs and secondary shoots with upswept, textured needles. Distant shapes use fewer triangles. The foliage follows the wind vector sampled by the simulation, with local phase and height-dependent bend. Grass clumps are rooted in deterministic ground cells near the camera. A tapered solid trunk deflects the craft. The surrounding crown uses a porous volume based on tree height and generated width. Brushing it slows the quad and can nick a spinning prop once per pass. The collision shape ignores individual needles, wind sway, small shrubs and grass.

The four lighting choices use local photographed skies, direct and ambient light, haze and terrain shading. Balanced and High add a baked directional depth map with filtered shadows and a planar reflection pass. Eco uses sky reflections. Wind affects the water surface, and low passes disturb it according to the quad's position, throttle, height and velocity. Flocks move and spread as the quad approaches. Birds and wake ripples are visual effects. The visual system never supplies flight commands.

## Limits and verification

This is a mobile-oriented approximation. Source photos contain baked shadows, seasonal variation and objects without separate 3D geometry. Some orthophoto boundaries, steep rock stretching, airborne detail changes, simplified distant crowns, edge aliasing and shoreline facets may still be noticeable. Shadow maps are static for the flight. Exact tree species, branch positions, underwater relief, individual buildings, thermal behavior and handset frame rate are unverified.

Run `npm run check-source` for source-level checks. To repeat the isolated wind and angle test on Linux with Chromium and Python Playwright installed, run the local Vite source server on port 5178 and execute `python3 check-foliage.py`. See [test results](TESTS.md).
