# TrueQuad FPV repository instructions

The public GitHub landing page is `README.md`. The entire existing playable project, original detailed README, technical reports, media, tests and release tooling are now in `game/`. Run commands from **`game/`**, not the repository root. Its `AGENTS.md` contains the release workflow and remains authoritative for game work.

- Preserve the concise public README: one in-game tour GIF, compact screenshots, verified version/features and direct download links. For every release, keep both the root landing page and detailed `game/README.md` current; do not publish stale screenshots.
- Run `cd game && npm run check-source` for source verification; for an explicit build/release request, run the complete workflow in `game/AGENTS.md`, including `npm run release:verify`, signed APK, source ZIP, checksums, OTA verification and publication.
- Package the source archive with `game/` as the project root so existing source ZIP consumers retain the original build layout (e.g. archive the `HEAD:game` tree).
- The separate `ota` and versioned APK branches/tags are not reorganized; do not change their published route structure.
- `docs/README.md` is a documentation index. Legacy root guide files and gallery paths remain solely for links in older releases and should not be treated as the current source. Current gallery captures are under `game/docs/views/`.
- Keep credentials and signing keys outside Git. Do not trigger a new app build or release for a documentation-only change unless explicitly requested.
