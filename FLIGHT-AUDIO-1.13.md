# TrueQuad FPV 1.13.1 · Flight audio

Try this with headphones at a comfortable level. In **Settings → Sound**, take Music to zero and leave Motors and Wind on. Fly the Halo 3.5″, climb, release the throttle and roll. Swap to Chase, fly past the moving train and return to FPV. Compare the same flight with a larger open frame. In **Pause → Sound** bring the music back. These experiments are entirely virtual.

## What feeds the mix

| Source | What changes |
| --- | --- |
| Four motors | The solver supplies revolutions per second for each shaft. One harmonic voice tracks shaft frequency and another follows shaft frequency times blade count. Four offset copies of a generated rotor sample add broadband texture, pitched continuously from a 208 Hz reference. Pitch follows RPM with a soft limit at the extremes. Load and throttle transients move the level. |
| Propellers and ducts | Prop damage modulates shaft pitch and level. A lost blade assembly removes that rotor's prop tone and texture. Guards alter spectral balance and propwash drives flutter and low-frequency buffeting. Ground proximity and camera distance shape the direct and reflected mix. |
| Air and water | Airspeed changes rush, bandwidth and playback speed. The camera right vector determines stereo direction. The park, height, water and rain drive the local bed. The indoor gym omits outdoor beds and adds short echoes. |
| Traffic | In Free Flight, the nearest simulated train, ferry, speedboat or rally car within 180 m has a motor and wake layer. A radial Doppler approximation uses 343 m/s and the quad velocity. Camera location and orientation determine range and pan. |
| Contacts | Brush, trunk strikes, gravel, vehicle hits, severe impacts, water entry and electrical smoke combine triggered samples with short synthesized transients. Repeated hits have independent cooldowns by sound family and a budget of seven sampled tails. |
| Workshop and navigation | Part fitting, pack connection, checkout, virtual flash and repairs have distinct cues alongside shutter, camera, gates and achievement feedback. |
| Score | **Thrust Vector** opens the menu and **Blue Hour** opens Pacific Coast Free Flight on Auto. Summit Light, Slipstream and Tideline remain in the playlist. Manual track selection repeats one piece. Music crossfades and ducks as speed, power and wash rise. |

The sounds were generated with OpenAI Sound and edited for the simulator. The game combines Opus samples with Web Audio oscillators, filtered noise and delay lines. The RPM inputs are solver values. The timbre, sound pressure, early reflections, perspective and acoustic propagation are illustrative. No field measurements or manufacturer recordings were used to calibrate this mix.

## Cost and validation

Seven short stems use a single sequential decode queue. At 32 kHz they occupy about 4.8 MiB of PCM plus decoder overhead. Motor loops reuse that bank and stop on pause. The full tracks are decoded on demand and may briefly overlap. Devices with limited Web Audio or Opus support may lose layers. Synthesized cues continue if a short sample is unavailable.

Run `npm test` and `npm run build`. With CHROMIUM set, run `python3 checks/sound-menu.py` against the local build. Start `npm run dev` on loopback for the audio render and run `python3 checks/audio-flight.py preview.wav`. Set VITE_ORIGIN if the server uses another port.

The 23-second offline stereo render used a simulated throttle and attitude sequence and separately scheduled example incidents. The leading rotor ranged from 51.3 to 522.4 revolutions per second. The highest absolute sample values were 0.802 on the left and 0.775 on the right, where 1.0 is full scale. All 16 game music, ambience and effect assets decoded. This test checks a representative mix. Peak levels may differ for other combinations. Bluetooth latency, speaker response, thermal performance and audio dropouts require a physical phone.


## Playing back a flight

**Pause → More tools → Flight film** plays motor, airflow and surroundings with the selected view. The film stores thrust per rotor, propwash and wall influence at 30 Hz in six optional channels alongside the 52 existing pose values, plus up to 512 timed contact, smoke and gate cues. The additional sample buffer is 32,424 bytes. Older films derive an approximate load from rotor speed. Quiet timeline scrubbing skips impacts, and a large rendering stall can omit cues older than 250 ms. Speed controls change the replay clock while retaining the simulated motor pitch. Music continues independently. Playback uses the current quad's materials and audio preferences, so an imported flight can sound different.

On browsers supporting WebM capture and the Web Audio stream destination, **Director tools → Record WebM** includes the post-compressor stereo mix. It captures game output only. The Android wrapper plays flight films with sound and saves pose JSON and JPEGs. Its native file bridge does not save WebM.

Run `python3 checks/film-audio.py clip.webm` after building, with ffmpeg and ffprobe installed. This test turns off every channel except Motors, then flies, plays the recording and verifies a VP8 video with a non-silent Opus track. A local Chromium run measured a 0.145 peak and 0.024 RMS. `python3 checks/park-offline.py` verified all 16 music, environment and effect files decoded with networking disabled. These tests do not measure Android speaker or Bluetooth performance.

## Listening comparison

The 20-second comparison places Midge 1.6″, Halo 3.5″, Vortex 5″ and Atlas 10″ five seconds apart. Each starts at the same virtual location and receives the same lift, descent and roll commands. The only audible bus is Motors. The synthetic models differ in mass, propeller diameter, ducting and shaft speed. These are listening examples from the game, with no real-aircraft acoustic calibration.

## 1.13.1 staged update

The APK uses version code 15 and the established signing certificate. Its 424 game files matched the production build. The public update feed remains on hold for phone testing. The package includes these changes already. Android 1.4 and earlier do not have the updater. Versions before 1.12 need an APK upgrade to receive the native display scheduling changes.

| APK | Staged pack | Starting states tested | Bytes from original APK | Bytes from latest prior pack |
| --- | ---: | ---: | ---: | ---: |
| 1.5 | 5 | 5 | 15,817,751 | 4,373,827 |
| 1.6 | 4 | 4 | 15,769,511 | 4,373,419 |
| 1.7 | 7 | 7 | 15,482,958 | 4,372,016 |
| 1.8 | 4 | 4 | 15,478,460 | 4,372,016 |
| 1.9 | 3 | 3 | 15,484,141 | 4,377,697 |
| 1.10 | 2 | 2 | 15,478,461 | 4,372,017 |
| 1.11 | 1 | 1 | 4,308,210 | — |
| 1.12 | 1 | 1 | 3,744,482 | — |
| 1.13 | 1 | 1 | 366,108 | — |

Every tested state reconstructed the same 424 assets using the local Android update verifier. Transfer counts include compressed blocks and the signed index and exclude HTTP overhead. The paths include test APKs 1.12 and 1.13. Earlier unreleased staging packs were never sent to devices. A public release still requires verification against the live distribution URLs.

The test APK is 41,516,587 bytes. Its SHA-256 is `2fb5ac472f124a19972c9e28bb29f6b8b4fba6915661aee03634934c64d42bc9`.
