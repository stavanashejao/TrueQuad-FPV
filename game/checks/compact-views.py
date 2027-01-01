from playwright.sync_api import sync_playwright
from pathlib import Path
import os
import json, base64, sys
from PIL import Image, ImageDraw

covers = "--covers" in sys.argv
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
catalog = json.load(open("expansion/catalog.json"))
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=[
            "--enable-unsafe-swiftshader",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
        ],
    )
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console",
        lambda m: (errors.append(m.text[:2000]) if m.type == "error" else None),
    )
    url = sys.argv[3] if covers and len(sys.argv) > 3 else "http://localhost:5184"
    page.goto(url + "/checks/compact.html" + ("?covers" if covers else ""))
    page.wait_for_function("!!window.capture")
    for i, m in enumerate(catalog):
        result = page.evaluate("i=>window.capture(i)", i)
        if errors or result["geometries"] or result["textures"] > 1:
            raise RuntimeError(
                (m["name"], errors, result["geometries"], result["textures"])
            )
        for j, img in enumerate(result.pop("views")):
            file = out / (f"{i+1}.jpg" if covers else f"{i+1:02}-{j}.jpg")
            file.write_bytes(base64.b64decode(img.split(",")[1]))
            if covers:
                with Image.open(file) as cover:
                    assert cover.size == (1920, 1080) and cover.format == "JPEG"
        print(i + 1, json.dumps(result), flush=True)
    browser.close()
if covers:
    sys.exit()
sheet = Image.new("RGB", (1840, 12 * 145), "#0a1825")
d = ImageDraw.Draw(sheet)
for i, m in enumerate(catalog):
    x = (i // 12) * 612
    y = (i % 12) * 145
    d.text((x + 5, y + 4), f"{i+1:02}   {m['name']}", fill="#f5d076")
    for j in range(3):
        sheet.paste(
            Image.open(out / f"{i+1:02}-{j}.jpg").resize((200, 114)),
            (x + 5 + j * 201, y + 21),
        )
sheet.save(out / "sheet.jpg", quality=92)
