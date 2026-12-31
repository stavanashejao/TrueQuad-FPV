# TrueQuad virtual video and control links

Use Settings → Video & radio or Pause → More → Video & radio. Start with quiet conditions and matching antennas. Change one interference control at a time. The HUD reports separate VTX and RC percentages. Tap NO SIGNAL to switch to chase view. Mismatched camera warnings remain available with the optional video warning turned off.

The [development experiments](RESEARCH.md) cover changes to terrain diffraction and the relative sensitivity of selectable ExpressLRS packet rates. The distances below describe reference conditions. A different packet rate can change simulated control range independently of the video feed.

## What the numbers mean

The game uses the following unobstructed reference distances before fading, orientation and interference penalties. These are zero-margin inputs to the link model. Do not use them as real flight ranges or safety limits. The maps are smaller than some reference distances.

| Virtual equipment | Reference distance | Basis |
|---|---:|---|
| Unify class | 4 km at 1000 game mW | Illustrative analog class |
| Rush Tank class | 4.8 km at 1600 game mW | Illustrative analog class |
| DJI O4 | 10 / 6 km | FCC / CE, DJI ideal conditions with Goggles 3 |
| DJI O4 Pro | 15 / 8 km | FCC / CE, same conditions |
| Avatar HD V2 | 4 km | Caddx nominal figure |
| Freestyle V2 / Whoop Lite | 6 / 1.6 km | Illustrative HDZero profiles |
| Avatar Mini | 2.6 km | Illustrative |
| ELRS 2.4 / ELRS 900 / Crossfire / 4-in-1 | 12 / 20 / 24 / 1.8 km | Synthetic RC scenarios, no measured receiver sensitivities |

References include [DJI O4 specifications](https://www.dji.com/o4-air-unit/specs), [Caddx Avatar HD V2](https://www.caddxfpv.com/products/walksnail-avatar-hd-kit-v2-32g) and [HDZero technology](https://www.hd-zero.com/technology). HDZero's platform demonstration does not establish the range of either shop unit. Digital automatic power uses the existing game's 100 mW normalization. FCC and CE here select DJI distance scenarios only. They do not enforce regional regulations.

## Approximation boundaries

The path starts 1.6 m above the launch origin. A 48 m spatial grid indexes static collision boxes, tree crown and trunk boxes and rocks. Terrain sampling steps are about 3 m, capped at 1024 samples. The shared path updates about 20 times per simulation second. Very narrow ridges, moving objects, decorative geometry and gaps in tree canopies can be missed. All solid boxes use the same material assumption.

Each link uses 20 log10(reference distance / distance) in dB. Reference distance scales with square root of video power and inverse frequency. Attenuation for obstacle depth, rain, tilt, antenna placement, polarization mismatch, ripple and interference uses synthetic coefficients. The two links can share interference when their bands overlap. Only video suffers camera and VTX damage or VTX heat. Percentages represent simulated quality. Firmware RSSI displays remain scaled proxies.

Above 1 mW the game adds 2.35 dB of video receiver margin for analog and 1.7 dB for digital. A further close-range allowance for tilt, antenna alignment and partial cover falls to half at 55 m. Multiple thin obstacles receive a smaller penalty near launch. See the [20 m checks around all 39 parks](FLIGHT-LOADING.md#video-checks-around-launch). A curved fade keeps more detail in marginal reception. The video model discounts partial foliage and wall intersections because the collision geometry includes empty space. Deep cover can still lose the entire picture. RC retains its own attenuation and receives no extra margin.

Analog develops snow. DJI and Walksnail reduce image detail, repeat blocks and hold frames at different rates. HDZero adds localized errors over moving video. The decoder runs on the FPV picture only. It does not emulate proprietary codecs, error correction or specific goggle firmware. RC input under degradation uses repeatable packet drops, a 250 ms hold and then a low command (descent in assisted Level). An already active home routine continues. This is a game policy, not firmware-specific failsafe logic.

Run npm run verify for unit, production web build and integration checks. test-rf.js exercises all catalog combinations, synthetic obstacles, band and interference settings, loss and recovery and canvas behavior. No physical RF equipment or Android GPU was used. Field validation would require synchronized measured signal, packet and video traces for each hardware combination.
