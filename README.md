# Signed game updates

## Current game content · TrueQuad FPV 1.21

You can skip any number of game packs. The app requests the index matched to its installed APK. A pack number belongs to one Android build. **1.7 Pack 15** and **1.8 Pack 12** contain identical game files. The installed Android version stays the same.

| Installed APK | Build | Current game content | Bytes from a fresh installation |
| --- | --- | --- | ---: |
| 1.5 | 6 | [Pack 13](https://raw.githubusercontent.com/stavanashejao/apex-fpv/ota/6.idx) | 43,321,706 |
| 1.6 | 7 | [Pack 12](https://raw.githubusercontent.com/stavanashejao/apex-fpv/ota/7.idx) | 43,273,466 |
| 1.7 | 8 | [Pack 15](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/8.idx) | 42,986,913 |
| 1.8 | 9 | [Pack 12](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/9.idx) | 42,986,913 |
| 1.9 | 10 | [Pack 11](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/10.idx) | 42,992,594 |
| 1.10 | 11 | [Pack 10](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/11.idx) | 42,986,914 |
| 1.11 | 12 | [Pack 9](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/12.idx) | 42,992,593 |
| 1.12 | 13 | [Pack 9](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/13.idx) | 42,492,596 |
| 1.13 | 14 | [Pack 9](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/14.idx) | 39,318,794 |
| 1.13.1 | 15 | [Pack 8](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/15.idx) | 39,318,794 |
| 1.14 | 16 | [Pack 7](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/16.idx) | 39,318,794 |
| 1.15 | 17 | [Pack 6](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/17.idx) | 39,288,615 |
| 1.16 | 18 | [Pack 5](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/18.idx) | 38,583,857 |
| 1.17 | 19 | [Pack 4](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/19.idx) | 23,987,109 |
| 1.18 | 20 | [Pack 3](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/20.idx) | 10,875,813 |
| 1.19 | 21 | [Pack 2](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/21.idx) | 10,875,813 |
| 1.20 | 22 | [Pack 1](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/22.idx) | 763,926 |
| 1.21 | 23 | Bundled | 0 |

Transfer sizes include compressed blocks and the signed index, before HTTPS overhead. Previous packs can reduce the download. The in-game size on older versions is measured before compression. Index links are for inspection only.

## Installing an update

1. From the original 1.7 menu, tap **Game updates → Check for updates**. Look in **Settings** on 1.5 or 1.6. Android 1.7 Pack 2 and later game content checks automatically on launch or return to the app.
2. If offered, tap **Install changes**, let it finish, then **Restart game**. On a newer menu tap the glowing download icon and keep the app open while it updates. GitHub may temporarily serve a previous index. If the game still reports the old pack, try again after a few minutes.
3. Swipe the **Flight parks** row past Pacific Coast to see Neon Nights and the other expansion parks. Install the [latest APK](../README.md#android-download) over the existing app for Android-specific improvements, including display mode selection on versions before 1.12. Versions 1.4 and earlier require the APK.

### What the app can update

On 1.9 and later, the app checks GitHub on open and on return. It downloads changed blocks in the background while open and verifies them before enabling **Install update**. Tapping the icon activates prepared content and restarts the app. Prepared updates also work offline. Older Android wrappers wait for a tap to download and install. A game pack cannot replace the Android updater, permissions, launcher or other native code.

No account, diagnostics, flight data or controller state is sent. GitHub receives normal connection information, including the IP address. Offline play does not depend on a successful check. If a trial fails before its menu acknowledges startup, fully close the app and reopen it to restore the last confirmed content. A crash after confirmation cannot trigger this recovery. Keep game saves backward compatible.

The Android shell, key, permissions, WebView integration and any other native changes require an APK. The updater handles the packaged game, including JavaScript, styles, audio, terrain and images. No APK, DEX or native library transport is provided. A heavily rebuilt game may still need a large download. The browser edition updates independently using a service worker that reuses identical files and activates after the old clients close.

## Preparing a base

For a new distributor, change the fixed HTTPS origin in [GameUpdates.java](../android/GameUpdates.java) to your own controlled feed. Generate an update signing key once, separately from Android signing. Store both private keys outside the checkout with secure backups. The following example uses a private directory on a local signing machine.

```sh
umask 077
mkdir -m 700 "$HOME/apex-update-keys" || exit 1
cd "$HOME/apex-update-keys" || exit 1
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out update-private.pem
openssl pkey -in update-private.pem -pubout -out update-public.pem
export APEX_OTA_PUBLIC="$PWD/update-public.pem"
```

Back in the checkout, follow the [Android build instructions](../README.md#building-an-apk-from-source). The build embeds **only** the public key and the original asset index. Archive `build/ota-assets/baseline.idx` and `build/ota-assets/update.der` together for each released versionCode. Do not regenerate them from later source. Use a new versionCode for each new APK. Losing the private key requires distributing a new APK.

## Preparing a content update for every supported APK

The distribution repository keeps one `android-X.Y` branch per published version, containing the exact signed APK and matching `-SHA256.txt` file. Keep these branches and the public `ota` branch. The tool checks published version tags and release branches from 1.5 onward. Missing APKs, unknown indexes, duplicate builds, wrong identities or a changed feed stop preparation before any publication. A distributor with a different signing identity must configure its own certificate fingerprint and app ID in [all-builds.js](all-builds.js).

Run this in a trusted release checkout with Git, Node 24, unzip, tar, Android Build Tools, Java 21 and either javac or the ECJ compiler. Keep release keys outside the checkout. Set `TOOLS` to the Android Build Tools directory and `APEX_OTA_KEY` to the external OTA private key. For a simultaneous APK release, the new APK already includes the game. Publish its versioned branch to register the baseline for all future packs.

```sh
npm ci
npm run release:verify
npm run ota:all -- dist build/ota-feed
git -C build/ota-feed status --short
```

Use a fresh worktree path for each run. The planner verifies the published APK, package ID, version, APK signer, embedded baseline, pinned OTA key and signed previous index. It creates one independent sequence per installed version, shares identical compressed blocks and leaves an already current build untouched. [VerifyFeed.java](VerifyFeed.java) tests each bundled installation and its previous update, including restart, confirmation and another check. No game files are published by preparation.

With release authorization, review the version table, include the corresponding source and licenses, and update the feed README. Commit changed indexes, shared objects and release information together on the feed worktree. Push with `git -C build/ota-feed push origin HEAD:refs/heads/ota`. Never force-push or remove old objects. A racing change requires a fresh run. Verify the index and missing blocks using each version’s actual URL without redirects. Android 1.5 and 1.6 use the original `apex-fpv` URL. Later apps use `TrueQuad-FPV`. Test reconstruction from those public files before reporting success.

- The signed index includes the SHA-256 fingerprint of the exact APK baseline, build number, sequence, final file set and digests. Unchanged files reference the embedded index. The client accepts only the embedded RSA key and verifies SHA256withRSA before applying file entries.
- Content-defined blocks of up to 64 KiB allow reuse across renames and insertions. Each feed snapshot can service skipped versions. It omits all blocks present in the original APK. The client also skips any blocks present in the current version or verified partial downloads. Compression is per block. A tiny edit can require an entire block.
- Files are assembled in private storage, bounded, verified and moved into place before the pending index is committed. The running WebView keeps its snapshot. The last confirmed files remain available during a trial. Local storage must accommodate old and new content plus temporary blocks. A fresh installation resets the local rollback floor.
- `npm run test:ota` requires Java and javac or the `ECJ` compiler jar path. It uses ephemeral keys, local fixtures and the real web output if present. Validate actual Android WebView startup, device storage pressure, network interruption and rollback on a test device before publishing. For build 6 the first published sequence is 1. Use a higher sequence for subsequent content updates.

### Including a signed test baseline

For a test APK already distributed before its version branch exists, append a separate `version=sha256=path` argument after the new feed path. Obtain the digest from the original release record. For example, use `npm run ota:all -- dist build/test-feed "1.12=$TEST_SHA=$TEST_APK"`. The checked APK must have the release signer, app ID, named version and valid embedded baseline. This option adds to published versions and rejects duplicates. Preserve the exact APK on its own version branch when promoting a feed that references it.
