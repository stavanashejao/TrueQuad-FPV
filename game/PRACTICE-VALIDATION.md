# TrueQuad FPV | Flight practice and Blackbox evidence

See the [Digital Twin study](DIGITAL-TWIN.md) for two-flight checks, optional lift and battery estimates and the larger sample.

This development version adds local motor response estimation, flight review, gamepad update age and CPU-side performance changes. No real flight controller is connected or configured. The results below describe two recorded builds. The game does not infer a complete aircraft from one log.

## Try it

1. In Physics Lab, choose Experiment B, then a practice airframe close to the logged build. Select **Digital Twin · Import CSV**. Select a decoded Betaflight CSV up to 96 MiB. Raw BBL and proprietary radio recordings are unsupported. Nothing is uploaded. The CSV is processed in a dedicated worker, which stops when the dialog closes.
2. Check the pole count, pack cell count and average loaded cell voltage. The importer prefers the recorded pack voltage if available. A wrong pole count directly scales mechanical RPM. Use the same cell count as the selected practice model.
3. Choose **Estimate**. Compare RPM error with simply holding the first speed over the same intervals. If the fit beats both that baseline and the reference motor model and falls within the practice model's broad speed guard, **Use on B** applies the fitted response. It resets five drive scales and disables other learned overrides. Compare rotor speed on a throttle change. Save the experiment to retain the coefficients, or remove the fit to restore the pre-import settings. Workshop parts keep their own specifications.
4. Fly manually for at least a second and open Flight data or the results screen. Expand **Practice review**. The simulation samples at 60 Hz after liftoff, excluding automatic return and reported contacts. It counts banks lasting at least half a second with a lateral body axis vertical component of at least 0.3 and upright component of at least 0.5. A drop is measured from entry in world height. An intentional dive can qualify. Wake exposure uses a simulation threshold of 0.18. No settings are changed by the review.
5. The controller panel shows the age of the most recent browser input timestamp when available. It can increase while the sticks are still. It cannot measure physical Bluetooth or display latency.

## Measured inputs and estimates

[Betaflight's Blackbox writer](https://github.com/betaflight/betaflight/blob/2025.12.0-RC4/src/main/blackbox/blackbox.c) records eRPM divided by 100. Mechanical RPM equals the logged field times 200 divided by total magnet poles. The importer reads time (us), motor[0–3] as raw DShot values and eRPM[0–3], with optional vbatLatest (V). Only contiguous, powered, unsaturated 40 ms windows with sample spacing from 0.1 through 2.5 ms qualify. For memory control, long recordings are thinned by whole windows. At most 2,000 windows are scored or fitted per recording.

For each candidate lag and bend, integrate the normalized command u = (motor − 48)/1999 using the simulator's curve u(1+bend)/(1+bend×u). The speed target equals this fraction times voltage times loaded RPM/V. The state approaches the target exponentially over each measured time interval. End speed is affine in RPM/V, so least squares gives that scale for each candidate. Choose minimum squared error on the earliest 75% of retained intervals, then score the last 25%. This is a first-order empirical approximation. The fitted scale incorporates loading and any errors in voltage, pole count and motor mapping. It is unsuitable as a physical motor KV specification.

[Eight recording results](docs/motor-import.csv) cover four [Fawkes recordings](STICK-REPLAY.md) with assumed 6S at 3.7 V/cell and four [VX3.5 recordings](RESPONSE.md) with logged voltage and 4S selected. Fourteen poles assumed throughout. Each fit beat constant RPM on its own later 500 windows. Fawkes errors ranged from 76 to 116 RPM and VX3.5 from 468 to 633 RPM. These short horizon checks initialize from observed speed and use logged motor commands. Later portions of the same flight can be correlated with training data.

## Independent flight segments

Only the first Fawkes flight, 12:27:32, supplied the imported fit for this separate comparison. The importer returned 908.87 loaded RPM/V, 55 ms and curvature 0.6. Three other flights of that aircraft supplied 145 non-overlapping segments. Each starts in level hover and has 250 ms warmup and 1 s scoring. We replay processed RC commands with the logged profile and compare simulated body rates against measured gyro at 480 Hz. Neither gyro nor motor traces drive this test. The 69,600 samples per model are correlated. They are not independent flights.

| Model | Roll | Pitch | Yaw | Combined RMS error (°/s) |
|---|---:|---:|---:|---:|
| Original stock + original smoothing | 7.39 | 8.11 | 4.54 | 6.85 |
| Stock + recorded receiver timing | 7.65 | 8.25 | 4.58 | 7.01 |
| Imported response + recorded timing | 7.24 | 7.61 | 4.04 | 6.50 |
| Existing Fawkes preset + recorded timing | 7.10 | 7.48 | 3.99 | 6.38 |

The importer reduced combined error by 7.3% against the matching receiver baseline and 5.2% relative to original stock. The existing specialist preset performed better. Roll error increased in some segments. The comparison does not establish agreement in position, altitude, thrust, strong wind, propwash, thermal behavior, radio loss or another craft. The Blackbox firmware differs from the simulator's reference version. [Import results](docs/personal-flight.csv) · [Baseline results](docs/fawkes-flight.csv)

## Frame pacing

At 60 and 120 Hz the entire pipeline gets 16.67 and 8.33 ms respectively. [Android frame pacing guidance](https://developer.android.com/games/sdk/frame-pacing) explains presentation timing. This WebView project does not expose native Swappy presentation timestamps.

The flight loop now rejects distant wake packets once across all four hubs, evaluates only the selected stick curve and retains HUD number nodes between readings. Terrain rendering caches rock bounds and avoids selecting main-view cliff and rock instances before the mirror replaces them. The final main view is restored even on a cached reflection. No view distance or mesh quality setting was lowered by these changes.

Node CPU timings below are milliseconds per eight 480 Hz ticks including recording and feedback, excluding drawing and Android. Numbers vary with host scheduling. The original and both new traces had identical hashes in each scenario. All original Blackbox replay results also reproduced byte for byte.

| Scenario | Original p50 / p99 | New run 1 p50 / p99 | New run 2 p50 / p99 |
|---|---:|---:|---:|
| Hover | 0.430 / 4.536 | 0.520 / 11.535 | 0.518 / 4.147 |
| Gusts | 0.437 / 4.414 | 0.488 / 5.030 | 0.511 / 3.156 |
| Descent | 1.056 / 11.327 | 0.654 / 3.229 | 0.885 / 5.012 |

Descent improved on both runs. Hover and gust medians regressed. The synthetic callback test skipped no post-warmup callbacks at 60 or 120 Hz with 0, 1.2 or 2.8 ms jitter. That only tests scheduling. Android GPU performance and thermal stability remain unverified. Test with the in-game meter and export frame timings from Pause → Graphics on each target device, then compare frame intervals, render scale, submit and GPU time over repeated routes after thermal warmup. Check motion-to-photon delay separately with external instrumentation.

## Reproduce

Follow [recording setup](STICK-REPLAY.md) for Fawkes and [VX3.5 fixtures](RESPONSE.md) for the remaining logs. Use the same log order as the tables. Raw recordings are excluded from the source archive.

```sh
npm ci
npm run verify
node checks/motor-import.mjs /tmp/fawk{0..3}.01.csv /path/to/{611..614}.01.csv
DRIVE_CSV=/tmp/fawk0.01.csv node checks/stick-flight.mjs /tmp/fawk{1..3}.bbl
node checks/stick-flight.mjs /tmp/fawk{0..3}.bbl
node checks/stick-reference.mjs
node checks/flight-performance.mjs
node checks/cadence.mjs
node checks/park-audit.mjs
CHROMIUM=/usr/bin/chromium python3 checks/park-sample.py
```

## Verification

All 438 automated tests passed with zero skips. The web production bundle and integration suite passed across Alpine Valley, Red Canyon and Pacific Coast, including 1,032 renderer spy calls. Those calls test behavior without measuring a GPU. A separate offline Chromium run loaded the first Fawkes CSV, displayed the expected 55 ms fit and accepted and removed it. The scalar reference harness checked 183,183 inputs against pinned Betaflight, INAV and Copter source functions. The largest Betaflight discrepancy was 0.001716 °/s after rounding up. This only checks the selected stick curves. See [pinned sources](checks/pinned.mjs).

### Ultra software rendering

Short offline Chromium runs used SwiftShader at a 480 × 270 mobile viewport, Ultra preset, 120 Hz requested and existing adaptive scaling enabled. The monitor samples 12 browser callback intervals per park after climbing through one metre and starting forward motion. These are callbacks, not measured presentations or GPU frame times. Browser heap excludes GPU memory and is approximate. The initial run timed out during the third map. The table uses the subsequent run after eliminating duplicated terrain selection, with Pacific Coast first. Different host load, cache and ordering preclude a reliable speedup estimate.

| Park | Median interval (ms) | Worst (ms) | JS heap (MiB) |
|---|---:|---:|---:|
| Alpine Valley | 450.0 | 766.7 | 81.8 |
| Red Canyon | 716.6 | 1216.6 | 77.1 |
| Pacific Coast | 1033.2 | 2116.6 | 70.8 |

All three missed both targets. Sustained 60/120 FPS remains unresolved. No APK was built.
