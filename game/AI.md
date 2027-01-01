# Offline tuning coach and learned motor lag

## Try the coach

1. Open **Hangar → Practice & tests → Response test** or **Pause → More → Response test** with a workshop firmware profile. Choose the axis and stick amplitude. A uses the firmware reference and B uses your settings.
2. Read **Instructor · Evidence → Tuning coach**. Check for worn components, output limiting and mismatched commanded rates first. Look at the gyro alongside the setpoint. Does the trace reach the command late, pass it or keep moving after release?
3. Tap **Remember B measurements**. This replaces one local measurement snapshot. Close the test, open **Tune** and decide whether to try the suggested experiment. You choose and save every setting yourself. Note your previous value before changing one field. Direct edits can disable simplified sliders.
4. Repeat the same axis and amplitude with the same airframe, parts, wear and firmware. The coach reports differences from the saved B. Check tracking error, overshoot, settling and noise together. Undo a change manually if the trade-off is worse. Other model settings can affect comparisons.

The flight replay summarizes observed disturbances. A controlled pulse isolates the rate response. The advisor uses transparent rules for all firmware profiles. When only one axis gain differs and a response metric worsens, it can suggest testing that specific P, I, D or feedforward term closer to the reference. Otherwise it uses simple response heuristics. High clipping, wear, very different targets or a missing step can prevent gain advice. The advisor has no path to edit gains. These are experiments inside the game only.

For Betaflight 2026.12.2 at 48% roll near 171.84 °/s, the coach also compares against [56 synthetic cases](docs/tune-trials.csv). It uses nearest-neighbor retrieval on standardized log-transformed rise, overshoot, settling, RMS error, residual motion and clipping. Missing times map to the 600 ms pulse length. It suppresses distant examples. This is a similarity search. Even the closest match cannot establish causality or diagnose a real aircraft. Regenerate the examples with `node intelligence/examples.js` after changing the study. The default coach runs offline. The optional question panel below uses a local language model.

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

Outdoor terrain slopes deflect wind vertically. Canopy contact produces a brief wind-dependent disturbance. Foliage density, contact speed, rotor speed and guards affect blade wear. Grass and foliage shaders bend in a small region beneath spinning rotors. These are procedural approximations with synthetic coefficients. We have no measured crash-material or airflow training data. The simulator does not resolve a full wake behind every tree. Physical Android performance and GPU rendering need device checks.

## Local models in the simulation

* Dynamic weather uses small boosted trees to adjust the relative chances of the next front using daylight, recent rain or mist, coast and desert context. The seeded director selects the front and evolves wind, visibility and conditions. This is a game scenario generator, with no real forecast feed.
* Solid impacts use a tree prediction at each affected hub. Normal approach speed, effective mass, exposure and stiffness modify the existing contact load. Foliage keeps its separate low-damage contact model. No material failure tests support these severity estimates.
* Select the Halo 3.5 in the lab, enable **Learned crossflow drag** and compare the same oblique descent against the baseline. The correction samples speed, incidence and guards at 60 Hz. It can increase body drag by up to 12% and cannot add thrust. It is off by default.
* The coach scores lag, ringing and tracking patterns on the same 56 virtual trials used for retrieval. Scores above 0.62 can surface a hypothesis for the matched response test. These scores are uncalibrated. The small training set cannot establish generalization to other quads. Always test one change at a time in the simulator.
* Automatic graphics quality learns frame-time pressure using a normalized least mean squares predictor. Persistent misses can reduce render scale earlier. Fixed quality modes bypass prediction. Simulation time advances in fixed steps independent of the predictor.
* Higher graphics quality applies fitted luminance detail recovery to nearby rock surfaces. The shader uses texture mip differences. The offline test blurs a held-out texture and measures reconstruction error. This test cannot predict preference or frame rate on a phone.

Reproduce the tree export with Python, NumPy and xgboost-cpu 3.5.0 via `python3 intelligence/fit.py`. Inspect the synthetic targets there before interpreting results. The trees approximate designed relationships. They do not establish greater physical accuracy. For the texture fit use `python3 intelligence/texture.py` with NumPy, SciPy and Pillow. The exported JSON is checked in. Neither trainer runs during play.

## Voice lessons and optional model packs

Open the response test instructor and expand **Voice lessons & offline assistant**. **Hear a tip** picks one of the recorded explanations from your virtual measurements. P, I, D and FF each have an explanation too. These ten English clips were rendered offline with Piper. To regenerate them install piper-tts 1.9.3 and ffmpeg, download [the voice and its adjacent JSON](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ljspeech/medium) and run `python3 intelligence/voice.py /path/to/en_US-ljspeech-medium.onnx`.

For optional voice commands or chat, run either command from the project root with Python 3 and curl. This preparation requires internet access and saves both the original files and the combined pack in build/packs. Prepare Qwen on a computer with at least 8 GB of free disk space and install the ONNX converter with `python3 -m pip install onnx==1.24.0`. The packer checks the Q4 weight checksum and separates large tensors from the graph to reduce WebAssembly startup memory. Review the upstream [Whisper](https://huggingface.co/onnx-community/whisper-tiny.en) and [Qwen3](https://huggingface.co/onnx-community/Qwen3-1.7B-ONNX) model cards and licenses. The game ships without those weights.

```sh
python3 intelligence/pack.py whisper
python3 intelligence/pack.py qwen
```

Transfer the resulting whisper.apex (about 42 MiB) or qwen.apex (about 2.16 GB) to your device. Choose each trusted file under **Model pack** each session. The local worker runs only on request, with remote weights disabled. It keeps one model active at a time. Stop cancels inference. Closing the instructor releases the worker. Unload packs clears file selections.

* **Speak command** uses four seconds of microphone audio after permission. Use HTTPS or localhost. Try “show tracking”, “show motors”, “show vibration”, “show spectrum”, “show RPM”, “read advice” or “explain feedforward”. Recognition may fail on short words or noisy recordings. Audio stays local.
* **Ask Qwen3** sends the current virtual evidence, question and short conversation context to a local worker. This is experimental on high-memory devices. A process may run out of memory or hit the four-minute inactivity timeout. Responses may contain mistakes. Check them against the graph. Neither chat nor speech recognition can write tuning values, operate the quad or access real aircraft.

In the Chromium CPU test, Qwen3 produced 21 tokens in seven minutes before the test stopped. A complete answer was not verified. Use the standard coach for immediate feedback.
