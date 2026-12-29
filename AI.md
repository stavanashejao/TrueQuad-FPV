# Offline tuning coach and learned motor lag

## Try the coach

1. Open **Hangar → Response test** or **Pause → Response test** with a workshop firmware profile. Choose the axis and stick amplitude. A uses the firmware reference and B uses your settings.
2. Read **Instructor · Evidence → Tuning coach**. Check for worn components, output limiting and mismatched commanded rates first. Look at the gyro alongside the setpoint. Does the trace reach the command late, pass it or keep moving after release?
3. Tap **Remember B measurements**. This replaces one local measurement snapshot. Close the test, open **Tune** and decide whether to try the suggested experiment. You choose and save every setting yourself. Note your previous value before changing one field. Direct edits can disable simplified sliders.
4. Repeat the same axis and amplitude with the same airframe, parts, wear and firmware. The coach reports differences from the saved B. Check tracking error, overshoot, settling and noise together. Undo a change manually if the trade-off is worse. Other model settings can affect comparisons.

The flight replay summarizes observed disturbances. A controlled pulse isolates the rate response. The advisor uses transparent rules for all firmware profiles. When only one axis gain differs and a response metric worsens, it can suggest testing that specific P, I, D or feedforward term closer to the reference. Otherwise it uses simple response heuristics. High clipping, wear, very different targets or a missing step can prevent gain advice. The advisor has no path to edit gains. These are experiments inside the game only.

For Betaflight 2026.12.2 at 48% roll near 171.84 °/s, the coach also compares against [56 synthetic cases](docs/tune-trials.csv). It uses nearest-neighbor retrieval on standardized log-transformed rise, overshoot, settling, RMS error, residual motion and clipping. Missing times map to the 600 ms pulse length. It suppresses distant examples. This is a similarity search. Even the closest match cannot establish causality or diagnose a real aircraft. Regenerate the examples with `node intelligence/examples.js` after changing the study. The coach uses no cloud service or language model.

## Learned lag experiment

In Physics Lab select the **Halo 3.5″** loaner. Enable **VX3.5 motor response**, set Motor lag to 100% and capture this setup as A. Enable **Learned motor lag** on B. Compare the Rotor speed traces in a throttle experiment. Both options are off by default. This profile never overrides a purchased motor.

A four-unit neural network takes current speed and speed error. It scales the calibrated first-order time constant by a factor bounded by exp(±0.85). It cannot change the equilibrium command curve, write pilot commands or select gains. A small JavaScript forward pass runs offline in the actual motor solver. NumPy and SciPy are used only for development.

With the [decoded logs](RESPONSE.md#independent-log-checks), train using `OPENBLAS_NUM_THREADS=1 python3 intelligence/train.py first.csv`. The script samples every third rotor-window pair in log 1. It uses an unrolled 19-step prediction, errors at steps 10 and 19, bounded L-BFGS optimization and a fixed initialization seed. Run the [replay procedure](REALISM.md) to compare the measured speed in [all four recordings](docs/reality-check.csv).

| Held-out log | Fixed lag RMSE, RPM at 39.58 ms | Learned lag RMSE, RPM at 39.58 ms |
| --- | ---: | ---: |
| 2 | 542.29 | 394.17 |
| 3 | 481.08 | 391.27 |
| 4 | 509.64 | 388.25 |

All three are recordings of the same named aircraft. Generalization to different hardware, steady flight, extreme commands, thermal response and longer horizons remains unverified.

## Environment and damage

Outdoor terrain slopes deflect wind vertically. Canopy contact produces a brief wind-dependent disturbance. Foliage density, contact speed, rotor speed and guards affect blade wear. Grass and foliage shaders bend in a small region beneath spinning rotors. These are procedural approximations with synthetic coefficients. There is no training dataset for crash materials or airflow here. The simulator does not resolve a full wake behind every tree. Physical Android performance and GPU rendering need device checks.
