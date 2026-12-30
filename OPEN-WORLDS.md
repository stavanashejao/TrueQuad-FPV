# TrueQuad outdoor expansion · development checklist

The reference for these IDs is the supplied **Implementation prompt for three expanded open worlds**. A quantity in the design inventory does not certify that an activity or a flight passed. Physical Android verification remains open.

| Brief | Scope | Ownership and evidence | Status |
|---|---|---|---|
| 01–02 | Preserve IDs, Hangar, modes, saves, baseline | world.js, game.js, checks/park-run.py, integration.js | In progress |
| 03 | Layered lines, recovery, sizing, detail, scenic routes | parks/, terrain-mesh.js, vegetation.js | In progress |
| 04 A01–A10 | Alpine districts, signature line, transport, nature, activities | parks/, checks/park-run.py | In progress |
| 05 R01–R10 | Canyon terrain, mine, factory, road life, activities | parks/, checks/park-run.py | In progress |
| 06 P01–P10 | Coast, port, sea traffic, waves, activities, moving decks | parks/, checks/park-run.py | In progress |
| 07 | Scheduled people, animals, transit, clock, light, fronts, sound, interactions, optional events | director.js, weather-view.js, wildlife.js, air.js, sound.js | Partial in 1.11 |
| 08a | Race and signature rules, scoring, retries, assists, progress | main.js, game.js, routes.js | In progress |
| 08b | Map, filters, hints, bookmarks, estimates, cinematic controls, badges and unlocks | atlas.js, main.js | In progress |
| 08c | Local editor and sharing, ghost, companions, keyframes, portable replay/video, crash recovery, lab comparison | lab.js, telemetry.js | Open |
| 09a | Park metadata, coordinates, archive, save migration, stable IDs, audit | parks/catalog.js, world.js | In progress |
| 09b–d | Worker, bounded streaming, collision, surface and water rules, actor schedules and traffic | parks/, landscape.js, landmarks.js | In progress |
| 10 | Frame budgets, GPU pressure, thermal, profiling, lifecycle and accessibility | pacing.js, checks/flight-performance.mjs, checks/pause-flight.py | Partial |
| 11–12 | Automated regressions, stress routes, device timing and visual QA | TESTS.md and checks/ | In progress |
| 13 | Reproduction guide, measurements, comparisons, remaining risks | OPEN-WORLDS.md | In progress |

## Baseline

The baseline for the park changes is 1.11 with the haptics changes in 8d46858. It retains the original park extents. A desktop Chromium software WebGL sample uses a 736 × 390 touch viewport and the local production assets. The first setup time includes workshop onboarding. The short samples include browser scheduling overhead. They cannot predict Android frame rate.
