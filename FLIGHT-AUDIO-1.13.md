# TrueQuad FPV 1.13 · Flight audio

Try this with headphones at a comfortable level. In **Settings → Sound**, take Music to zero and leave Motors and Wind on. Fly the Halo 3.5″, climb, release the throttle and roll. Swap to Chase, fly past the moving train and return to FPV. Compare the same flight with a larger open frame. In **Pause → Sound** bring the music back. These experiments are entirely virtual.

## What feeds the mix

| Source | What changes |
| --- | --- |
| Four motors | The solver supplies revolutions per second for each shaft. One harmonic voice tracks shaft frequency and another follows shaft frequency times blade count. Four offset copies of a generated rotor recording add broadband texture, pitched continuously from a 208 Hz reference. Pitch follows RPM with a soft limit at the extremes. Load and throttle transients move the level. |
| Propellers and ducts | Prop damage modulates shaft pitch and level. A lost blade assembly removes that rotor's prop tone and texture. Guards alter spectral balance and propwash drives flutter and low-frequency buffeting. Ground proximity and camera distance shape the direct and reflected mix. |
| Air and water | Airspeed changes rush, bandwidth and playback speed. The camera right vector determines stereo direction. The park, height, water and rain drive the local bed. The indoor gym omits outdoor beds and adds short echoes. |
| Traffic | In Free Flight, the nearest simulated train, ferry, speedboat or rally car within 180 m has a motor and wake layer. A radial Doppler approximation uses 343 m/s and the quad velocity. Camera location and orientation determine range and pan. |
| Contacts | Brush, trunk strikes, gravel, vehicle hits, severe impacts, water entry and electrical smoke combine triggered samples with short synthesized transients. Repeated hits have independent cooldowns by sound family and a budget of seven sampled tails. |
| Workshop and navigation | Part fitting, pack connection, checkout, virtual flash and repairs have distinct cues alongside shutter, camera, gates and achievement feedback. |
| Score | **Thrust Vector** opens the menu and **Blue Hour** opens Pacific Coast Free Flight on Auto. Summit Light, Slipstream and Tideline remain in the playlist. Manual track selection repeats one piece. Music crossfades and ducks as speed, power and wash rise. |

The sounds were generated with OpenAI Sound and edited for the simulator. The game combines Opus samples with Web Audio oscillators, filtered noise and delay lines. The RPM inputs are solver values. The timbre, sound pressure, early reflections, perspective and acoustic propagation are illustrative. No field measurements or manufacturer recordings were used to calibrate this mix. Replays and saved WebM clips still lack synchronized sound.

## Cost and validation

Seven short stems use a single sequential decode queue. At 32 kHz they occupy about 4.8 MiB of PCM plus decoder overhead. Motor loops reuse that bank and stop on pause. The full tracks are decoded on demand and may briefly overlap. Devices with limited Web Audio or Opus support may lose layers. Synthesized cues continue if a short sample is unavailable.

Run `npm test` and `npm run build`. With CHROMIUM set, run `python3 checks/sound-menu.py` against the local build. Start `npm run dev` on loopback for the audio render and run `python3 checks/audio-flight.py preview.wav`. Set VITE_ORIGIN if the server uses another port.

The 23-second offline stereo render used a simulated throttle and attitude sequence and separately scheduled example incidents. The leading rotor ranged from 51.3 to 522.4 revolutions per second. The highest absolute sample values were 0.802 on the left and 0.775 on the right, where 1.0 is full scale. All 16 game music, ambience and effect assets decoded. This test checks a representative mix. Peak levels may differ for other combinations. Bluetooth latency, speaker response, thermal performance and audio dropouts require a physical phone.
