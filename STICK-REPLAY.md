# TrueQuad FPV • Same-command flight replay

Four flights of Fawkes on Betaflight 2025.12.0-RC4 supplied recorded inputs for TrueQuad's Betaflight 2026.12.2 model. The 12:27:32 flight supplied the motor fit. The other three supplied 145 separate one-second comparisons, totaling 69,600 scored simulation steps per configuration. They share a craft and recording session. The transfer to other builds is unknown. [Recordings](https://github.com/mdimitri/bbx-analyzer/tree/7cf2aeb0b37901533dc257b95d905b60d0eb9a47/logs)

## What to try

In **Physics Lab → Experiment B → Airframe**, choose **TrueQuad 5″**. Set Motor lag and Motor KV scale to 100%, then use **Set B as A**. Enable **Fawkes motor response** on B and run a throttle change. Watch rotor speed and tracking. The preset is confined to the practice racer. Workshop Betaflight setups use their selected receiver rate for automatic smoothing. Manual cutoffs take priority. A practice model with no link specified retains the original 120 Hz assumption.

## What matched

RMS error in degrees per second, pooled by the number of ticks in each comparison flight with equal axis weights. Lower values indicate closer agreement.

| Configuration | Requested angular rates | Roll | Pitch | Yaw | Combined rotation |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original smoothing and stock racer | 0.866 | 7.39 | 8.11 | 4.54 | 6.85 |
| Recorded 150 Hz link and stock racer | 0.369 | 7.65 | 8.25 | 4.58 | 7.01 |
| Recorded link and Fawkes motor fit | 0.369 | 7.10 | 7.48 | 3.99 | 6.38 |

The combined change reduced requested-rate error by 57.3% and motion error by 6.8%. Receiver timing alone increased motion error by 2.3%. Individual results vary. On the 12:45:26 flight roll error increased from 4.25 to 4.34°/s. On the fit flight pitch error was 16.09°/s for a recorded signal of 19.78°/s RMS. This is a large unresolved discrepancy. [Per-flight results](docs/fawkes-flight.csv)

The separate motor check initializes RPM from measurements and supplies motor outputs for 19 ticks (39.58 ms). Across 8,274 comparison windows, predicting constant speed gave 319 RPM RMS error, the stock model gave 1,256 RPM and the fitted model gave 169 RPM. That is an 86.5% reduction relative to stock for this specific motor test. [Motor replay](docs/fawkes-rpm.csv)

## Assumptions and exclusions

- The historical decoder prints ANGLE_MODE for mask bit zero. The firmware writes the activated switch mask, where bit zero is ARM and bit one is ANGLE. We keep only bit zero alone. The rate curve comparison checks that interpretation. [Blackbox writer](https://github.com/betaflight/betaflight/blob/2025.12.0-RC4/src/main/blackbox/blackbox.c) · [Mode assignments](https://github.com/betaflight/betaflight/blob/2025.12.0-RC4/src/main/fc/rc_modes.h)
- Blackbox records processed RC commands. The original transmitter gimbal positions are unavailable. The replay accounts for 10× resolution, the recorded deadbands and the linear throttle profile. It disables duplicate deadband and input delay. The latest available four channels drive the game at 480 Hz. Measured gyro, motor outputs and setpoints never drive this stick replay. [RC processing](https://github.com/betaflight/betaflight/blob/2025.12.0-RC4/src/main/fc/rc.c)
- Each 1.25 s segment starts in simulated level hover with calm weather and a fresh battery. A 250 ms warmup precedes scoring. Gaps above 2.5 ms, nonmonotonic time, throttle below 8% and other switch modes break the segment. The reference at each tick is the latest available sample at command time or at the end of the motion step. We compare simulated body rates with logged filtered gyro rates. Flight position, altitude, continuous trajectory, sensor equivalence and other modes remain unvalidated.
- Each log supplies rate parameters, PID and feedforward gains, D Max, smoothing, selected filters and attenuation. The game retains its own loop clock, preset values for unmapped fields and simplified controller. The automatic cutoff uses the selected nominal receiver cadence, multiplied by 1.5 and divided by one plus the smoothing factor divided by ten, with a 15 Hz floor. Hardware estimates cadence from received packets. [Betaflight 2026.12.2](https://github.com/betaflight/betaflight/blob/2026.12.2/src/main/fc/rc.c)
- The header lists 1,960 KV and 14 poles. The closest catalog reference by KV is the 1,950 KV 5″ racer. Its 465 g mass, 210 mm span, 6S pack and 5 × 4 prop geometry are proxies. The logs omit voltage. The fit assumes 3.7 V per cell. Scale and voltage sag are confounded. The fitted loaded speed is 19,971 RPM at that voltage, curvature 0.629291 and effective time constant 52.83 ms. These are simulator estimates, including response delays. The fit uses 2,065 approximately 40 ms windows from the first recording, seven pole pairs and a 48–2047 output scale. The independent game motor check uses the actual 480 Hz step and excludes output clipping.
- The comparison recordings were inspected during development. The observed errors apply to the tested segments. One craft cannot establish accuracy across the catalog.

## Reproduce

Use Node 24, Python with NumPy and SciPy, curl and the [decoder used in the earlier study](https://github.com/betaflight/blackbox-tools/tree/113c9c91af89ee801345af5a2828280b81bd123d). Supply the executable path in BLACKBOX_DECODER. Run in Bash from the source directory after npm ci. The fetcher checks all four original file hashes. The log files stay outside the game.

```bash
samples="$(mktemp -d)"
python3 checks/fawkes-data.py "$samples" "$BLACKBOX_DECODER"
python3 checks/fawkes-drive.py "$samples"/fawk{0..3}.01.csv
node checks/fawkes-rpm.mjs "$samples"/fawk{0..3}.01.csv
node checks/stick-flight.mjs "$samples"/fawk{0..3}.bbl
npm run verify
```
