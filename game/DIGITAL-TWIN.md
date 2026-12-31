# TrueQuad FPV | Digital Twin study

## Use your recordings

Open **Physics Lab → Practice → Experiment B → Digital Twin · Import CSV**. Pick a close practice frame first. Decode each Betaflight session separately with [blackbox_decode](https://github.com/betaflight/blackbox-tools/tree/113c9c91af89ee801345af5a2828280b81bd123d). Uploads to a server are unnecessary. A local worker reads up to 96 MiB per CSV and 144 MiB combined. Trimming unrelated columns can help. Raw BBL import is offline through the decoder.

Use time in microseconds, motor[0–3] in DShot units and eRPM[0–3] in hundreds. Match motor poles, battery cells and voltage units across flights. If pack voltage is absent, the assumed voltage and the speed constant cannot be separated. For optional metrics include vbatLatest (V), amperageLatest (A), accSmooth[2], gyroADC and setpoint. Enter actual flying mass, prop diameter, density, acc_1G and the Blackbox high-resolution flag. An incorrect scale can produce plausible errors.

Use a second flight of the same build with unchanged hardware and logging settings. Otherwise the last quarter of each series checks the fit. This split is weaker because neighboring observations share flight conditions. Duplicate CSVs and substantial overlap in sampled motor windows are rejected. The check cannot identify every overlap or verify hardware identity.

**Estimate** shows errors before any change. Motor fit is required. Optionally include supported lift or battery estimates, then choose **Use on B**. Compare the same inputs against A. Saving a pair keeps numerical settings locally. Removing the twin restores the earlier drive scales, mass, diameter, resistance and overrides. Workshop builds retain their own specifications. No setting is sent to a physical aircraft.

## How much evidence is there?

[200 source files](docs/twin-sources.json) from 40 public repositories contained [543 sessions](docs/twin-screen.csv). Each manifest entry links a Git blob ID to repository, revision, path and byte count. A session ID adds the one-based log index. The screen retained 222 distinct motion traces from 32 repositories, about 5.77 hours or 28,825,781 decoded rows. Of those, 146 contain eRPM, 196 have voltage and current columns, and 221 have RC channels. Column presence alone says little about calibration.

The screen excludes 192 sessions by metadata, firmware, size or motor count, 92 with too little motion or duration, 22 from uncertain sources and 15 exact trace duplicates. It requires four motors, at least four seconds, 1,000 samples, 250 readings over 20°/s on any axis and motor command range above 100. Duplicate fingerprints include timestamp differences, three gyro axes and four motor channels. Some sources are public software fixtures. We cannot certify every trace as an independent physical flight. Multiple sessions may share a pilot, battery or aircraft. The catalog's track field is recorded gyro versus recorded setpoint RMS in °/s, a screening statistic unrelated to simulator accuracy.

## Separate-session results

Eight craft labels had suitable paired logs for this selected comparison. Each uses one training session and one or more disjoint check sessions. Some share a container file. The frame, mass, density and propeller choices are proxies. Labels alone cannot confirm identical builds. The Pavo20 Pro comparison in particular uses a smaller 2S practice reference. The results do not establish coverage of toothpicks, long-range builds or every size.

Median motor prediction errors in RPM across sessions, lower is better. The last two columns count estimates that met the application criteria over those scoreable.

| Label | Checks | Reference | Hold speed | Twin | Lift | Sag |
|---|---:|---:|---:|---:|---:|---:|
| Pavo20 Pro | 6 | 3785 | 617 | 402 | 0/6 | — |
| Cine1 | 5 | 7032 | 875 | 364 | 3/5 | — |
| aosmini | 1 | 4998 | 812 | 279 | 1/1 | 1/1 |
| flipmini | 1 | 4043 | 937 | 327 | 0/1 | 1/1 |
| Maia | 1 | 3608 | 433 | 304 | 1/1 | — |
| Cinelog 30 V3 | 4 | 2515 | 473 | 256 | 4/4 | 1/4 |
| VX3.5 | 3 | 3843 | 1648 | 550 | 3/3 | 0/3 |
| Fawkes | 5 | 1350 | 308 | 125 | 5/5 | — |
| All | 26 | 3765 | 568 | 315 | 17/26 | 3/9 |

[Per-session errors](docs/twin-checks.jsonl) include all checks, including estimates the game declines. The 35,372 motor windows use measured initial speed, commands and available voltage. The first-order response described in [Practice validation](PRACTICE-VALIDATION.md) beat holding initial RPM and a linear reference using nominal frame speed and lag in all 26 comparisons. The generic reference is a weak baseline. These are short predictions of shaft speed, and the application criteria use the check session. A third unseen session is desirable for independent testing.

The optional body-Z specific force estimate regresses accelerometer g against summed rotor revolutions per second squared over approximately 100 ms intervals. Its reference slope is density × diameter⁴ × static thrust coefficient / weight in SI units. This assumes thrust dominates the body axis. Vibration, airspeed, alignment and induced flow can bias it. Accepted factors scale static thrust, leaving unmeasured torque unchanged.

Battery estimates use changes in per-cell millivolts versus changes in current plus a quarter of the model's 0.85 s filtered current. Changes under one ampere and implausible voltage steps are excluded. The slope estimates effective mΩ/cell over short intervals. Load timing, temperature and current calibration matter. Neither estimate is offered without 25 training and 10 check observations, over 5% lower RMS error and a bounded value (0.65–1.55× lift or 2–22 mΩ/cell). These are software guards. They do not certify hardware.

## From stick inputs to motion

I repeated the [Fawkes replay](STICK-REPLAY.md) using the original single-flight motor import. The three comparison flights reproduced [the prior results](docs/personal-flight.csv) exactly, with combined body-rate RMS error of 6.50°/s versus 7.01°/s using the same receiver timing and stock drive. This is a regression check on 145 short segments, not evidence of a new improvement from lift or sag.

For a new [same-input replay](docs/twin-stick.csv), I applied the training flight's 1.28266× thrust estimate to the imported motor model and compared it with the same motor model alone. Two additional Fawkes sessions used standard and high-resolution logging. Across 158 segments and 75,840 scored ticks per model, pooled body-rate RMS error fell from 3.117 to 3.041°/s (2.5%). Roll and pitch errors fell in both sessions. Yaw error increased slightly in both. These flights were also among the proxy checks, so this is exploratory evidence for one aircraft. No battery improvement can be inferred because the logs lack voltage.

## Reproduce the comparisons

Use an isolated Linux working directory with ample disk, Python 3, NumPy, pandas, curl, GNU timeout and the decoder linked above. Install the game's dependencies in the source directory. Set BLACKBOX_DECODER to the absolute decoder path. The research helper downloads public files and verifies Git blob IDs. Inspect upstream terms before reuse. Keep raw files and local metadata private. The game never runs the downloader.

```bash
root=$PWD
mkdir -p /tmp/twin-repro
cd /tmp/twin-repro
python3 "$root/checks/twin-dataset.py" --pairs
node "$root/checks/twin-validation.mjs" "$PWD" > results.jsonl
i=0
for key in d9a0c 0dd2a 78e96 48371 e02bb 582d3; do
  cp "$key"*.bbl "fawk$i.bbl"
  "$BLACKBOX_DECODER" "fawk$i.bbl"
  i=$((i+1))
done
DRIVE_CSV="$PWD/fawk0.01.csv" CHECK_LIFT=1.2826570155005208 node "$root/checks/stick-flight.mjs" fawk5.bbl fawk4.bbl
```

Omit --pairs to regenerate the full screen. Old logs may require specific decoder versions. Smoke checks covered 442 automated tests, game integration on three maps and a mobile-sized Chromium import of two separate Fawkes recordings, application and removal. The production web build warned about large JavaScript bundles. No APK was built. Android frame pacing, full-trajectory positions, propwash, radio links, GPS, material failures and manufacturer-specific firmware accuracy remain outside this validation.
