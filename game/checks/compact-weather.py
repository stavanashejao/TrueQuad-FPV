"""Run against the development server on port 5184."""

import os
import base64
import io
from pathlib import Path
import sys
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=[
            "--enable-unsafe-swiftshader",
            "--disable-dev-shm-usage",
            "--use-gl=angle",
            "--use-angle=swiftshader",
        ],
    )
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console", lambda m: errors.append(m.text[:1000]) if m.type == "error" else None
    )
    page.goto("http://localhost:5184/checks/compact.html")
    page.wait_for_function("!!window.coastalStudy")
    resources = []
    for _ in range(2):
        r = page.evaluate("()=>window.coastalStudy()")
        resources.append(r["resources"])
        print(resources[-1], flush=True)
        frames = {}
        for name, url in r["views"].items():
            image = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert(
                "RGB"
            )
            image.save(out / (name + ".png"))
            frames[name] = image
        for name, image in frames.items():
            if name == "day":
                continue
            h = ImageChops.difference(frames["day"], image).convert("L").histogram()
            print(name, sum(h[3:]), flush=True)
            assert sum(h[3:]) > 100, name
    for index, label in [(13, "dust"), (20, "spray"), (24, "grass")]:
        r = page.evaluate("i=>window.surfaceStudy(i)", index)
        assert not r["resources"]["geometries"] and r["resources"]["textures"] <= 1
        samples = {}
        for name, url in r["views"].items():
            image = Image.open(io.BytesIO(base64.b64decode(url.split(",")[1]))).convert(
                "RGB"
            )
            image.save(out / (label + "-" + name + ".png"))
            samples[name] = image
        for start, end in [
            ("idle", "powered"),
            ("powered", "gust"),
            ("gust", "rain"),
            ("idle", "reset"),
        ]:
            h = (
                ImageChops.difference(samples[start], samples[end])
                .convert("L")
                .histogram()
            )
            changed = sum(h[3:])
            print(label, start, end, changed, flush=True)
            if end == "reset":
                assert changed < 20
            else:
                assert changed > 100
    browser.close()
    assert not errors, errors[:2]
    assert resources[0] == resources[1] and not resources[1]["geometries"], resources
