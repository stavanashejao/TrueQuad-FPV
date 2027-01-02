"""Optional mobile browser regression. Run after npm run build, with Python Playwright and Chromium."""
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
ORIGIN = "https://appassets.androidplatform.net"


def serve(route):
    # Use the local production bundle. No real update service, downloads or phone.
    url = urlsplit(route.request.url)
    path = (DIST / (url.path.lstrip("/") or "index.html")).resolve()
    if url.hostname != "appassets.androidplatform.net" or not path.is_relative_to(DIST) or not path.is_file():
        route.abort()
        return
    route.fulfill(path=path)


def check(browser, fw, key, value):
    page = browser.new_page(viewport={"width": 800, "height": 360}, has_touch=True,
                            is_mobile=True, service_workers="block")
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.route("**/*", serve)
    page.set_default_timeout(45000)
    page.goto(ORIGIN, wait_until="networkidle")

    def click(selector):
        page.locator(selector).first.evaluate("e => e.click()")

    def action(name):
        click(f'[data-act="{name}"]')

    def build():
        return page.evaluate("JSON.parse(localStorage['apex.build'])")

    def pause():
        if page.locator("#pause").is_hidden():
            page.locator("#hudMenu").tap()
        page.locator("#pause").tap()

    for step in ["pick-frame-1", "next", "next", "fw-" + fw, "next", "next"]:
        click(f'[data-step="{step}"]')
    page.locator("#popup").wait_for(state="hidden")
    action("nav:1")
    action("practice:2")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    # The view stays clear. One button brings the options in.
    assert page.locator('[data-fly-mode="0"]').is_hidden() and page.locator("#pause").is_hidden()
    assert page.locator("#motorSwitch").is_visible()
    page.locator("#hudMenu").tap()
    for index in (0, 2, 1):
        page.locator(f'[data-fly-mode="{index}"]').tap()
        assert page.locator('[data-fly-mode][aria-pressed=true]').get_attribute("data-fly-mode") == str(index)
    page.locator("#motorSwitch").click()
    page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    page.keyboard.down("e")
    page.wait_for_function("!/0\\.0 s$/.test(document.querySelector('#objective').textContent)")
    page.keyboard.up("e")
    pause()
    line = page.locator(".pauseHub .flightLine")
    paused = line.inner_text()
    assert "Level" in paused and "0.0 s" not in paused
    for width, height in [(640, 360), (568, 320), (800, 360)]:
        page.set_viewport_size({"width": width, "height": height})
        # Each tab fits sideways. Resume and every tab stay on screen.
        for tab in ("controls", "camera", "graphics", "sound", "quad", "more", "quick"):
            action("tab:" + tab)
            assert page.locator("#optPane").evaluate("e => e.scrollWidth <= e.clientWidth+1"), (fw, width, tab)
        for target in (".resumeFlight", '[data-act="confirm:1"]', "#optPane"):
            box = page.locator(target).bounding_box()
            assert box["x"] >= 0 and box["x"]+box["width"] <= width+1 and box["y"] >= 0 and box["y"]+box["height"] <= height+1, (width, target)
        if height >= 360:
            box = page.locator('[data-act="tab:more"]').bounding_box()
            rail = page.locator(".optRail").bounding_box()
            assert box["y"]+box["height"] <= rail["y"]+rail["height"]+1 and box["x"]+box["width"] <= width, width
    if fw == "bf":
        action("flightFeedback")
        assert page.locator("#padRumble").is_disabled()
        page.evaluate("""() => {
            window.testPulses = []
            window.apexControllers = {1: {
              id: "Test pad", index: 1, connected: true, mapping: "standard",
              axes: [0,0,0,0], buttons: Array(16).fill(0),
              vibrationActuator: {playEffect: (_,p) => {testPulses.push(p); return "complete"}}
            }}
        }""")
        page.wait_for_function("!document.querySelector('#padRumble').disabled")
        for width, height in [(640, 360), (568, 320), (800, 360)]:
            page.set_viewport_size({"width": width, "height": height})
            assert page.locator("#popup").evaluate("e => e.scrollWidth <= e.clientWidth+1")
        page.locator("#motionIntensity").fill("50")
        page.locator("#padRumble").fill("75")
        page.locator("#testRumble").tap()
        page.wait_for_function("testPulses.length === 1")
        assert abs(page.evaluate("testPulses[0].strongMagnitude") - .60) < 1e-6
        action("close")
        assert line.inner_text() == paused
        action("flightFeedback")
        assert page.locator("#motionIntensity").input_value() == "50"
        assert page.locator("#padRumble").input_value() == "75"
        page.evaluate("window.apexControllers = {}")
        page.wait_for_function("document.querySelector('#padRumble').disabled")
        action("close")
        assert line.inner_text() == paused
    for save in (True, False):
        page.locator('[data-act="pidTune"]').tap()
        if fw == "bf":
            page.locator('[data-bf="simplified_pids_mode"]').first.select_option("OFF")
            row = page.locator(f'[data-bf="{key}"]').first
        else:
            row = page.locator(f'[data-gain="{key}"]').first
        if fw == "inav":
            assert page.locator("#inavMode").input_value() == "1"
            if not save:
                page.locator("#inavMode").select_option("0")
        if not save:
            assert float(row.input_value()) == value
        row.evaluate("""(el, v) => {
            el.value = v
            for (const type of ['input','change']) el.dispatchEvent(new Event(type, {bubbles:true}))
        }""", value if save else (0.062 if fw == "ap" else 68))
        if save:
            click("#bfSave" if fw == "bf" else '[data-step="save"]')
        else:
            action("close")
        assert line.inner_text() == paused
        saved = build()
        assert (saved["bf"] if fw == "bf" else saved["altTune"]["values"])[key] == value
    page.locator('[data-act="pidTune"]').tap()
    click('[data-page="osd"]' if fw == "bf" else '[data-step="OSD"]')
    page.locator('.hudOptions summary').tap()
    for key_hud in ("objective", "plotPanel", "setpointTrace", "acroButton"):
        click(f'[data-hud="{key_hud}"]')
    click("#bfSave" if fw == "bf" else '[data-step="save"]')
    assert line.inner_text() == paused
    assert page.locator("#objective").is_hidden()
    assert page.locator("#acroButton").is_hidden()
    assert page.locator("#levelButton").is_visible()
    assert page.locator("#liveGraph").is_visible()
    assert build()["osd"]["hud"]["setpointTrace"] is False
    action("tab:controls")
    action("controlMode:2")
    action("response:0")
    action("hideSticks:1")
    assert page.locator("#steer").is_hidden()
    action("hideSticks:0")
    assert page.locator("#steer").is_visible()
    action("tab:camera")
    # These apply at once, without leaving the sheet.
    page.locator('#optPane [data-key="tilt"]').fill("41")
    action("view:1")
    assert build()["tilt"] == 41 and build()["view"] == 1
    action("view:0")
    action("flightLens")
    assert page.locator('[data-lens="tilt"]').input_value() == "41"
    delay = page.locator('[data-lens="video"]')
    assert delay.is_disabled()
    default_delay = delay.input_value()
    assert int(default_delay) > 0
    click('[data-delay="manual"]')
    delay.fill("43")
    click("#lensApply")
    assert build()["video"] == 43 and not build()["autoVideo"]
    action("flightLens")
    assert delay.input_value() == "43"
    click('[data-delay="auto"]')
    assert delay.input_value() == default_delay
    click("#lensApply")
    assert build()["autoVideo"]
    assert "Horizon" in line.inner_text() and build()["response"] == 0
    for tab, code in [("camera", "flightLens"), ("controls", "controller"), ("quick", "weather:2"),
                      ("quad", "linkPanel"), ("more", "flightData"), ("sound", "confirm:0"), ("sound", "confirm:1")]:
        action("tab:" + tab)
        action(code)
        action("close")
        assert page.locator('.optTab[aria-current="true"]').get_attribute("data-act") == "tab:" + tab, code
    clock = page.locator("#objective").text_content()
    page.locator(".resumeFlight").tap()
    page.wait_for_function("s => document.querySelector('#objective').textContent !== s", arg=clock)
    pause()
    assert float(line.inner_text().split()[-2]) > float(paused.split()[-2])
    # Resume straight from a detail panel. A new pause starts on Quick.
    action("tab:more")
    action("flightData")
    clock = page.locator("#objective").text_content()
    page.locator(".quickResume").tap()
    page.wait_for_function("s => document.querySelector('#objective').textContent !== s", arg=clock)
    pause()
    assert page.locator('.optTab[aria-current="true"]').get_attribute("data-act") == "tab:quick"
    assert not errors, errors
    print(f"{fw} passed · saved {key}, discarded second draft and resumed in Horizon", flush=True)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            executable_path=os.environ.get("CHROMIUM"),
            args=["--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader",
                  "--ignore-gpu-blocklist", "--disable-dev-shm-usage"],
        )
        for case in [("bf", "p_roll", 51), ("inav", "mc_p_roll", 67), ("ap", "ATC_RAT_RLL_P", 0.061)]:
            if len(sys.argv) < 2 or case[0] in sys.argv[1:]:
                check(browser, *case)
        browser.close()
