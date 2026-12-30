# TrueQuad FPV release workflow

When the project owner says “Build it”, include all three deliverables unless they specify a narrower scope.

Before packaging, run `npm run release:verify` with the dependencies in CONTRIBUTING.md. Include the refreshed docs/views screenshots and tour.gif in the same source commit as every APK or content-only OTA update. Check the scenes visually. Never publish stale images after a capture error.

1. Build and verify the signed Android APK, source archive and checksums. Keep the application ID and signing identity compatible with earlier releases.
2. Prepare a signed incremental OTA for every compatible published Android build using `npm run ota:all` with the verified game output. Follow [the multi-build release steps](ota/README.md). Check every baseline and prior pack, publish all changed indexes and blocks together, and verify each public route. Include the new versioned APK branch for future releases. Report any unsupported versions and native changes requiring the APK.
3. Update the GitHub source, release notes, download links and GitHub Release assets. Verify the public APK and OTA feed and report the links and installation steps.

Keep credentials and signing keys outside the repository. If any step is blocked, report the specific missing deliverable. For ordinary edits, wait for a build or release request.
