# Signed game updates

## Android 1.9 and 1.8 Pack 1

[Install Android 1.9](../README.md#android-download) for the new Android download worker. On **1.8** use **Game updates → Check for updates → Install changes → Restart game** for [Pack 1](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/9.idx). Build 9 receives the game files only. The 64 compressed blocks and 8,595-byte signed index total 545,675 bytes before transport overhead. SHA-256 of the index is `e58542497380f67a9c9d3593970abab380fc57dc66834023b569b8513d027137`. The 1.7 and 1.5 feeds retain their previous versions.

### How Android 1.9 updates

Opening or returning to the app checks GitHub. The Android worker fetches missing blocks while the app is running. It verifies the signed index, blocks and assembled files, then saves a prepared snapshot. Closing the app during download can interrupt it. Verified blocks are reused on the next check.

The menu icon shows progress and **Install update**. With a verified snapshot ready, one tap activates it and restarts the game. The app can also apply a prepared update offline. Reopening the app before tapping keeps the old game active. Failed trial launches roll back on the following start.

The background preparation step needs the new Android wrapper. Older compatible wrappers running the updated menu will check automatically and wait for a tap before downloading, installing and restarting. Native changes always need a new APK.

## Android 1.8 and 1.7 Pack 3

Android 1.8 bundles the new pause menu, live mode switches and stick response curves. On 1.7 open **Game updates → Check for updates → Install changes → Restart game** to receive the same game files via [signed Pack 3](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/8.idx). Only changed content downloads. The installed Android version stays at 1.7.

## TrueQuad FPV 1.7

Pack 1 replaces the Q in the game header with the launcher drone. Open **Game updates → Check for updates → Install changes → Restart game**. The updater shows 91 KiB before compression. Five compressed blocks plus the signed index total 40,574 bytes.

Build 8 includes the new main-menu Game updates button with status. Tap it to open the update panel. Checking for new content is optional. Install the [current APK](../README.md#android-download) for the new launcher name and icon. The following Pack 1 instructions apply only to Android 1.5.

## Android 1.5 · Pack 1

Install the [Android 1.5 APK](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/android-1.5/Apex-FPV-1.5.apk) once. If already installed, go directly to **Settings → Game updates → Check for updates → Install changes → Restart game**. Check this page again in the game for **Pack 1**. The Android version remains 1.5.

Pack 1 adds [Virtual systems](../VIRTUAL-SYSTEMS.md), revised controller behavior and analog and digital video effects. In Android 1.5, synthetic logs can be copied as JSON. Browser downloads and the newer native file picker are separate export paths.

| Release detail | Value |
| --- | --- |
| Supported package | `games.apexfpv.valleys` versionCode 6, content sequence 1 |
| Distribution | [Signed index](https://raw.githubusercontent.com/stavanashejao/TrueQuad-FPV/ota/6.idx) and 65 compressed blocks |
| Transfer from the bundled build | 547,208 bytes of compressed data plus a 9,212-byte index before HTTPS overhead |
| Size displayed in the game | 1,492 KiB before compression |
| Signed index SHA-256 | `74a24caee3271f4a55e42d9d2ef4b3891b1bbe18d2fc2c43d604c524d5400242` |

The [release checks](../TESTS.md) include reconstruction of every file, a simulated interruption and rollback. Physical phone testing remains outstanding.

## Using the updater

The existing Android 1.4 installation needs a new APK once. It has no updater. On an updater-enabled installation use **Settings → Game updates → Check for updates**. Android 1.7 Pack 2 also checks GitHub automatically on launch and return to the foreground unless a check, update or restart is already pending. Installation requires a tap. It sends no account data, diagnostics, controller state or flight data. GitHub sees normal connection information including your IP address. A 404 means no compatible pack was found. Offline play requires no check.

Choose **Install changes** to download missing data. The displayed size counts missing bytes before compression, excluding the signed index and HTTPS overhead. **Restart game** tries the new content. If the game fails before its menu acknowledges startup, close it fully and relaunch to return to the last confirmed version. A working menu also offers **Restore bundled version**. Restoring changes files only. Keep saves backward compatible. A crash after confirmation will not trigger a rollback.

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

## Preparing a content update

With the exact archived baseline and its adjacent public key, the same signing key and a clean production web build, choose a strictly increasing sequence per Android build. The following example uses versionCode 6 and a subsequent sequence. Check the published sequence before choosing a number.

```sh
npm ci
npm run verify
npm run test:ota
export APEX_OTA_KEY="$HOME/apex-update-keys/update-private.pem"
export APEX_OTA_BASE="$HOME/released-bases/6/baseline.idx"
node ota/package.js dist build/feed 6 2
```

The packager makes local files only. Publish only after testing and release approval. The configured feed reads `6.idx` and `objects/<sha256>` from the public `ota` branch. Keep earlier objects available for clients in progress. Publish objects before the index or together in an atomic commit. Include the corresponding source and license notices with distributions. Do not put credentials or private keys on that branch.

- The signed index includes the SHA-256 fingerprint of the exact APK baseline, build number, sequence, final file set and digests. Unchanged files reference the embedded index. The client accepts only the embedded RSA key and verifies SHA256withRSA before applying file entries.
- Content-defined blocks of up to 64 KiB allow reuse across renames and insertions. Each feed snapshot can service skipped versions. It omits all blocks present in the original APK. The client also skips any blocks present in the current version or verified partial downloads. Compression is per block. A tiny edit can require an entire block.
- Files are assembled in private storage, bounded, verified and moved into place before the pending index is committed. The running WebView keeps its snapshot. The last confirmed files remain available during a trial. Local storage must accommodate old and new content plus temporary blocks. A fresh installation resets the local rollback floor.
- `npm run test:ota` requires Java and javac or the `ECJ` compiler jar path. It uses ephemeral keys, local fixtures and the real web output if present. Validate actual Android WebView startup, device storage pressure, network interruption and rollback on a test device before publishing. For build 6 the first published sequence is 1. Use a higher sequence for subsequent content updates.
