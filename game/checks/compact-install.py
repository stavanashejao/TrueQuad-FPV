"""Test the local production bundle with real IndexedDB, reload and offline service worker."""

import os, sys, threading, json, time
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def translate_path(self, path):
        p = Path(super().translate_path(path)).resolve()
        if p.is_relative_to(Path("map-packs").resolve()):
            return str(p)
        return str(Path("dist") / p.relative_to(Path.cwd()))


server = ThreadingHTTPServer(("127.0.0.1", 0), Local)
threading.Thread(target=server.serve_forever, daemon=True).start()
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
    ctx = browser.new_context(
        viewport={"width": 780, "height": 400}, has_touch=True, is_mobile=True
    )
    page = ctx.new_page()
    page.set_default_timeout(120000)
    page.on("pageerror", lambda e: print("ERROR", str(e), flush=True))
    page.on(
        "console",
        lambda m: (
            print("console", m.text[:180], flush=True) if m.type == "error" else None
        ),
    )
    downloads = []
    page.on(
        "request", lambda r: downloads.append(r.url) if "/map-packs/" in r.url else None
    )

    def click(q):
        page.locator(q).first.evaluate("el=>el.click()")

    def op(i, k):
        return f'[data-index="{i}"] [data-op="{k}"]'

    def act(k):
        click('[data-act="' + k + '"]')

    def snap(k):
        page.screenshot(path=out / (k + ".jpg"))

    page.goto(
        "http://127.0.0.1:" + str(server.server_port), wait_until="domcontentloaded"
    )
    for s in ["pick-frame-1", "next", "next", "fw-bf", "next", "next"]:
        click('[data-step="' + s + '"]')
    page.locator("#popup").wait_for(state="hidden")
    print("cold", downloads, flush=True)
    assert not downloads
    click("#openMaps")
    page.locator(op(3, "install")).wait_for()
    snap("library")
    page.evaluate("navigator.storage.estimate=async()=>({quota:1,usage:1})")
    click(op(3, "install"))
    page.get_by_text("Free some device storage first", exact=False).wait_for(
        timeout=8000
    )
    page.evaluate("delete navigator.storage.estimate")
    with page.expect_file_chooser() as chooser:
        click(op(3, "file"))
    pack = Path("map-packs/tq.neon-nights.json").read_bytes()
    chooser.value.set_files(
        {
            "name": "damaged.json",
            "mimeType": "application/json",
            "buffer": pack[:-1] + b"!",
        }
    )
    page.get_by_text("Wrong revision or damaged pack", exact=False).wait_for(
        timeout=8000
    )
    print("low quota and invalid digest rejected", flush=True)
    for i in range(3, 39):
        if i % 6 == 0:
            click("[data-next]")
        click(op(i, "install"))
        page.locator(op(i, "select")).wait_for(timeout=10000)
        print("installed", i, flush=True)
    click(op(38, "remove"))
    page.locator(op(38, "install")).wait_for()
    with page.expect_file_chooser() as chooser:
        click(op(38, "file"))
    chooser.value.set_files("map-packs/tq.truequad-academy.json")
    page.locator(op(38, "select")).wait_for()
    page.set_viewport_size({"width": 390, "height": 760})
    snap("portrait")
    page.set_viewport_size({"width": 780, "height": 400})
    click("[data-prev]")
    click(op(35, "select"))
    page.locator('[data-act="startCompact"]').wait_for()
    act("close")
    print("before", page.evaluate("localStorage['apex.world']"), flush=True)
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=30000)
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(1200)
    print(
        "restored",
        page.locator("#place").text_content(),
        page.evaluate("localStorage['apex.world']"),
        flush=True,
    )
    page.wait_for_function(
        "document.querySelector('#place').textContent.includes('Alone')"
    )
    print("offline restored", flush=True)
    click("#fly")
    page.wait_for_function(
        "!document.querySelector('#popup').open||document.querySelector('#errorText')"
    )
    if page.locator("#errorText").count():
        raise Exception(page.locator("#errorText").text_content())
    snap("ready")
    page.locator("#motorSwitch").click()
    page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    page.keyboard.down("e")
    page.wait_for_timeout(1500)
    page.keyboard.up("e")
    snap("air")
    print("active", page.locator("#play").is_visible(), flush=True)
    assert page.locator("#play").is_visible()
    click("#pause")
    act("atlas")
    page.locator(".atlas").wait_for(timeout=30000)
    snap("atlas")
    print("paused and opened atlas", flush=True)
    browser.close()
