"""Regenerate transparent product views from the same geometry as the turntable."""
import base64
import io
import os
from pathlib import Path
import subprocess
import tempfile
from PIL import Image
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = root / "public" / "parts"
out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    subprocess.run(["node", "--input-type=module", "-e", """
      import {build} from 'vite';
      await build({configFile:false,build:{outDir:process.argv[1],lib:{
        entry:'garage/render-cards.js',name:'cards',formats:['iife'],fileName:()=> 'cards.js'
      }}});
    """, tmp], check=True, cwd=root)
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),
                               args=["--enable-unsafe-swiftshader", "--no-sandbox"])
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_script_tag(path=Path(tmp) / "cards.js")
    items = page.evaluate("shopItems")
    chosen = os.environ.get("SHOP_CATEGORIES", "").split()
    if os.environ.get("SHOP_PART", "0/1").startswith("0/") and (not chosen or "camera" in chosen):
        for i, item in enumerate(items):
            if item["k"] != "camera":
                continue
            red, blue = page.evaluate(
                "(i)=>[probeTest(i,0xff0000),probeTest(i,0x0000ff)]", i)
            assert red[0] > blue[0]+25 and blue[2] > red[2]+25, (item["id"], red, blue, errors)
        print("All camera lenses responded to red and blue reflection probes", flush=True)
    if dest := os.environ.get("SHOP_TURNTABLE"):
        import math
        path = Path(dest)
        path.mkdir(exist_ok=True, parents=True)
        camera = next(i for i,p in enumerate(items) if p["id"]=="camera-0")
        for j in range(80):
            angle = -.91*math.cos(2*math.pi*j/80)
            url = page.evaluate("([i,a])=>renderCard(i,a,2)", [camera,angle])
            (path / f"{j:03}.png").write_bytes(base64.b64decode(url.split(",")[1]))
    # SHOP_PART=1/3 renders every third card, for running parts side by side.
    part, parts = map(int, os.environ.get("SHOP_PART", "0/1").split("/"))
    for i, item in enumerate(items):
        if i % parts != part:
            continue
        if chosen and item["k"] not in chosen:
            continue
        if os.environ.get("SKIP_RENDERED") and (out / (item["id"] + ".png")).exists():
            continue
        url = page.evaluate("(i)=>renderCard(i)", i)
        assert url.startswith("data:image/png;base64,")
        picture = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert("RGBA")
        # 256 colors keep the catalog small. Older installed apps accept PNG.
        picture.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(out / (item["id"] + ".png"), optimize=True)
    assert not errors, errors
    print("Verified render list of", len(items), "parts")
    browser.close()
