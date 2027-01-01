"""Production menu checks. Run after npm run build, from the project root."""

import os
import json
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
catalog = json.loads(Path("expansion/catalog.json").read_text())


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def translate_path(self, path):
        p = Path(super().translate_path(path)).resolve()
        if p.is_relative_to(Path("map-packs").resolve()):
            return str(p)
        return str(Path("dist") / p.relative_to(Path.cwd()))


def card(i):
    return f'#cards [data-act="loc:{i}"]'


def selected(i):
    page.wait_for_selector(card(i) + ".chosen")
    assert page.locator("#cards .chosen").count() == 1
    if i >= 3:
        cover = f"/art/covers/{i-2}.jpg"
        assert cover in page.locator("#cover").evaluate("el=>el.style.backgroundImage")
        assert page.evaluate("""async src => {
            const im = new Image();
            im.src = src;
            await im.decode();
            return im.naturalWidth === 1920 && im.naturalHeight === 1080;
        }""", cover)
    assert page.locator("#fly").is_enabled()
    assert not page.locator("#popup").is_visible()
    assert page.evaluate("JSON.parse(localStorage['apex.world'])") == (
        i if i < 3 else catalog[i - 3]["id"]
    )


def snap(name):
    page.wait_for_function(
        """() => [...document.querySelectorAll('#cards img')].every(im=>{
      const r=im.getBoundingClientRect(), box=im.closest('#cards').getBoundingClientRect();
      return r.right<=box.left || r.left>=box.right || im.naturalWidth>0;
    })"""
    )
    page.screenshot(path=out / f"{name}.jpg", quality=93)


with ThreadingHTTPServer(("127.0.0.1", 0), Local) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    )
    ctx = browser.new_context(
        viewport={"width": 844, "height": 390},
        has_touch=True,
        is_mobile=True,
        reduced_motion="reduce",
        service_workers="allow",
    )
    page = ctx.new_page()
    page.set_default_timeout(15000)
    errors, downloads = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request", lambda r: downloads.append(r.url) if "/map-packs/" in r.url else None
    )
    page.add_init_script("localStorage.setItem('apex.garageStarted','true')")
    page.goto(f"http://127.0.0.1:{server.server_port}/", wait_until="domcontentloaded")
    selected(0)
    page.evaluate("document.fonts.ready")
    assert page.locator("#cards .card").count() == 39
    snap("launch")
    # Touch scrolling across cards must not trigger an install or a selection.
    row = page.locator("#cards")
    box = row.bounding_box()
    y = box["y"] + box["height"] / 2
    cdp = ctx.new_cdp_session(page)
    for i in range(11):
        cdp.send(
            "Input.dispatchTouchEvent",
            {
                "type": "touchMove" if i else "touchStart",
                "touchPoints": [
                    {"x": box["x"] + box["width"] * (0.85 - i * 0.055), "y": y}
                ],
            },
        )
        page.wait_for_timeout(30)
    cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    page.wait_for_function("document.querySelector('#cards').scrollLeft > 50")
    selected(0)
    row.evaluate("r=>r.scrollLeft=0")
    page.mouse.move(box["x"] + 20, y)
    page.mouse.wheel(0, 370)
    page.wait_for_function("document.querySelector('#cards').scrollLeft > 50")
    assert not downloads
    page.locator(card(0)).focus()
    page.keyboard.press("End")
    assert page.locator(card(38)).evaluate("e=>e===document.activeElement")
    page.keyboard.press("Home")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    selected(1)
    assert not downloads
    print("Touch swipe, wheel and keyboard navigation passed", flush=True)

    # All cards should become fully visible using only the page buttons.
    for w, h in [(390, 844), (844, 390), (1280, 720)]:
        page.set_viewport_size({"width": w, "height": h})
        row.evaluate("r=>r.scrollLeft=0")
        page.wait_for_timeout(150)
        visible = set()
        for _ in range(24):
            visible.update(row.evaluate("""r=>[...r.children].flatMap((c,i)=>{
              const b=r.getBoundingClientRect(),a=c.getBoundingClientRect();
              return (a.left>=b.left-1 && a.right<=b.right+1) ? [i] : [];
            })"""))
            if 38 in visible:
                break
            page.locator("#nextParks").click()
        assert visible == set(range(39)), (w, sorted(set(range(39)) - visible))
        page.locator("#prevParks").click()
        print("All 39 cards reachable", w, h, flush=True)
    assert not downloads

    page.set_viewport_size({"width": 844, "height": 390})
    row.evaluate("r=>r.scrollLeft=0")
    # Hold a download, select another park, then let the response arrive late.
    held = []
    page.route("**/map-packs/tq.neon-nights.json", lambda r: held.append(r))
    page.locator(card(3)).tap()
    page.wait_for_function("document.querySelector('#fly').disabled")
    page.locator(card(2)).tap()
    selected(2)
    assert held
    held.pop().continue_()
    page.unroute("**/map-packs/tq.neon-nights.json")
    page.wait_for_timeout(350)
    selected(2)
    page.route("**/map-packs/tq.concrete-jungle.json", lambda r: r.fulfill(status=503))
    page.locator(card(4)).tap()
    page.wait_for_selector("#parkError")
    assert page.locator(card(2) + ".chosen").count() == 1
    page.unroute("**/map-packs/tq.concrete-jungle.json")
    page.locator('[data-act="retryPark:4"]').click()
    selected(4)
    print("Stale download and failed download recovery passed", flush=True)
    for i in range(39):
        page.locator(card(i)).evaluate("e=>e.click()")
        selected(i)
        if i in (3, 21, 38):
            snap(f"landscape-{i}")
        assert page.locator("h1").evaluate(
            "e=>e.getBoundingClientRect().right<=innerWidth"
        ), i
    assert len(downloads) == len(catalog) + 1, len(downloads)
    print(
        "39 menu selections, one download per expansion plus one failed attempt",
        flush=True,
    )
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_function("""() => {
        const c=document.querySelector('#cards .chosen'),r=c.parentElement;
        return c.offsetLeft+c.offsetWidth <= r.scrollLeft+r.clientWidth+1;
    }""")
    snap("last")
    # Verify full-size covers with the production offline cache active.
    page.wait_for_function("!!navigator.serviceWorker.controller", timeout=90000)
    ctx.set_offline(True)
    for i in reversed(range(39)):
        page.locator(card(i)).evaluate("e=>e.click()")
        selected(i)
        assert page.locator("h1").evaluate("e=>e.scrollWidth<=e.clientWidth+1"), i
        if i == 21:
            snap("portrait")
    assert len(downloads) == len(catalog) + 1
    ctx.set_offline(False)
    page.locator(card(38)).evaluate("e=>e.click()")
    selected(38)
    page.reload(wait_until="domcontentloaded")
    selected(38)
    page.wait_for_function("""() => {
        const c=document.querySelector('#cards .chosen'),r=c.parentElement;
        return c.offsetLeft+c.offsetWidth <= r.scrollLeft+r.clientWidth+1;
    }""")
    assert len(downloads) == len(catalog) + 1
    assert not errors, errors
    print(
        "Offline selections, long titles and last card after reload passed", flush=True
    )
    browser.close()
