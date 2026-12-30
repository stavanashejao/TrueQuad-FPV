"""Regenerate transparent product views from the same geometry as the turntable."""
import base64
import os
from pathlib import Path
import subprocess
import tempfile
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
    page.on("pageerror", lambda e: print(e))
    page.add_script_tag(path=Path(tmp) / "cards.js")
    items = page.evaluate("shopItems")
    chosen = os.environ.get("SHOP_CATEGORIES", "").split()
    for i, item in enumerate(items):
        if chosen and item["k"] not in chosen:
            continue
        if os.environ.get("SKIP_RENDERED") and (out / (item["id"] + ".png")).exists():
            continue
        url = page.evaluate("(i)=>renderCard(i)", i)
        assert url.startswith("data:image/png;base64,")
        (out / (item["id"] + ".png")).write_bytes(base64.b64decode(url.split(",")[1]))
    print("Verified render list of", len(items), "parts")
    browser.close()
