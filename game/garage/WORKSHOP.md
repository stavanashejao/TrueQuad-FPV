# TrueQuad workshop and flight HUD

## Build a virtual quad

Start with an empty bench. Pick a frame card to see its bare structure. Add individual components or install both boards with a stack. The preview, running mass and price follow fitted slots. A radio is handheld, so choosing it opens its own view. Select **Quad** to return. Drag to rotate, pinch to zoom, or use the arrow keys and plus or minus. **Scale** compares different frames at a shared scale. **Inspect** expands the turntable.

Unpurchased drafts are retained per frame while the workshop remains open. Already purchased models open with their equipment restored. **Fill & review** is a shortcut for the remaining required slots. Check the rows marked **Auto** before confirming. Returning to editing preserves the original partial selection. Suggestions can change for empty slots. Manually fitted equipment stays installed, even when it creates a conflict. Finish and geometry adjust existing components. Optional accessories have a **None** choice.

Open **Video → Video transmitter** and pick a transmitter. Digital models manage power automatically. Analog models offer **Auto** plus their own simulated power levels. Auto uses the lowest supported level by default. An enabled firmware video override takes priority during flight. The power choice stays with the saved build. Switching transmitters starts the new model in Auto. Old, unsupported power choices also fall back to Auto.

**All parts** opens the full catalog. Use **Matched** to narrow the suggestions and check the virtual bench before buying. The 29 frames span 1.2 to 12 inches. There are 48 motor sets, 52 prop sets, 56 packs, 29 flight controllers, 29 ESCs and 29 paired stacks, plus accessories. All are illustrative game packages. Dimensions, cell options and performance values are unsuitable for physical fit, purchase or electrical decisions.

Open **Airframe → Construction** to experiment with materials, battery placement, wiring, electronics protection, hub fit, serial ports and the antenna. Compare your build with a stock kit and try weather experiments in the lab. See [the flight study](../FLIGHT-STUDY.md) for interpretation, tests and limitations.

The shop builds original Three.js meshes in millimeters. The monitor and phone layouts use the same models. Selected class, wheelbase, rotor diameter and geometry inform the preview. Smaller electronics and battery mounts use approximate locations and sizes. Assembly is visual and allows out-of-order part selection. The menu uses the assembled model for purchased aircraft. Flight uses lighter meshes. Devices without WebGL 2 show the still renders of the selected parts.

## Inspect wear

Fitting parts triggers a short movement in the 3D view. Watch the props spin down to a slow idle or the battery contacts spark. The quad floats gently until you drag it or expand the view. Damaged rotors stay still. Reduced motion disables automatic movement. A damaged board or pack can spark on the menu, with smoke at higher wear. These are visual cues for simulated wear. They do not measure heat or predict an electrical fire.

In **Repairs**, tap **Inspect damage** to isolate a part. Tap **View quad** to return to the assembly. Tapping the main card replaces that part immediately and retains wear on other parts. A replacement leaves the construction and motor settings intact. Check those settings if a fault repeats.

## Change the flight display

Open **Tune → OSD → Flight HUD** from the main menu or pause screen. Use the individual switches or **Hide all**, **Show all** or **Defaults**, then save. Double-tap open sky to pause if the pause button is hidden. Physical controls and keyboard shortcuts continue to work with their HUD buttons hidden.

The game HUD and firmware instruments are independent. Use **Arrange OSD elements** for the firmware layer. Individual modes also require the flight mode group. Setpoint and gyro traces affect the tracking channel. Satellite readout, return home, gamepad gimbals, shutter and warning displays appear only when applicable. Hidden touch sticks are unavailable for touch input. The visibility of the FPS counter and gamepad display follows the existing global graphics and controls options. Other switches are stored in the OSD layout. The graph button toggles the live panel during flight. Saving from pause records its current visibility.

## Recreate the images

From the project root, install dependencies with `npm ci`. The renderer also needs Python Playwright and Chromium. Set CHROMIUM to your local binary or omit the variable when using Playwright's installed Chromium.

```sh
CHROMIUM=/usr/bin/chromium python3 checks/render-shop.py
node checks/catalog-sheet.mjs /tmp/truequad-art
node checks/export-models.mjs /tmp/truequad-art
node --test test-shop-models.js
```

The first command renders the transparent PNG cards in `public/parts`. To refresh a subset, set `SHOP_CATEGORIES="frame prop"` for example. The second writes the galleries and catalog CSV outside the game bundle. The third exports and reloads the GLB models in meters. The final command checks the cards, assembly sequence, HUD options and tracking plot.

## Visual references

Product photography informed the silhouettes and packaging. All game geometry and renders were created for this project. No third-party photos, logos or CAD files are included.

- [HGLRC Petrel 120X toothpick](https://www.quadkart.in/hglrc-petrel-120x-3-inches-toothpick-fpv-frame-kit/)
- [GEPRC CL35 V3](https://geprc.com/product/gep-cl35-v3-frame/)
- [Open carbon racing frame](https://www.amazon.com/Carbon-Racing-Quadcopter-Digital-Transmission/dp/B0F1F5YSMS)
- [iFlight Chimera7 ECO](https://www.racedayquads.com/products/iflight-chimera7-eco-7-frame-kit)
- [iFlight Nazgul XL10](https://newbeedrone.com/products/iflight-nazgul-xl10-v6-10-inch-frame-kit)
- [SpeedyBee F405 V4 stack](https://www.speedybee.com/speedybee-f405-v4-bls-55a-30x30-fc-esc-stack/)
- [CNHL micro batteries](https://chinahobbyline.com/collections/whoop-tiny-fpv-drone-batteries)
