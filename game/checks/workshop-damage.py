"""Exercise simulated impact wear, repair previews and a single repair on the local production game."""
import os
import runpy
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

helpers = runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))


def check(browser, out):
    page = browser.new_page(viewport={"width": 936, "height": 444}, is_mobile=True,
                            has_touch=True, service_workers="block")
    page.route("**/*", helpers["serve"])
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" or
            "preview unavailable" in m.text or "photo unavailable" in m.text else None)
    page.add_init_script("""window.ApexUpdates={ready(){},state:'current',
        status(){return this.state+' 0 0 0 0'},request(){}}""")
    page.set_default_timeout(180000)
    page.goto(helpers["ORIGIN"], wait_until="networkidle")

    def click(selector):
        page.locator(selector).first.evaluate("el => el.click()")

    def snap(name):
        page.wait_for_timeout(350)
        page.screenshot(path=out / (name + ".jpg"), quality=95)
        assert not errors, errors
        print(name, flush=True)

    click('[data-step="pick-frame-0"]')
    click('[data-step="group-Powertrain"]')
    click('[data-step="category-prop"]')
    switch_props = """() => [1,0].map(i => {
        document.querySelector('[data-step="pick-prop-0-'+i+'"]').click()
        return document.querySelector('.modelSlot canvas').dataset.fitting || null
    })"""
    assert page.evaluate(switch_props) == ["prop", "prop"]
    page.emulate_media(reduced_motion="reduce")
    assert page.evaluate(switch_props) == [None, None]
    page.emulate_media(reduced_motion="no-preference")
    print("Rapid prop swaps and reduced motion passed", flush=True)
    for step in ["next", "next", "fw-bf", "next", "next"]:
        click(f'[data-step="{step}"]')
    page.locator("#popup").wait_for(state="hidden")
    snap("freshmenu")
    # A synthetic fixture in an isolated profile. Never touch real saves.
    page.evaluate("""() => {const a=JSON.parse(localStorage['apex.garage'])
        for(const k of ['fc','esc','vtx','camera','pack','motor','prop','frame'])
           a.wear[a.parts[k]]=k==='prop'?[.51,.16,.06,0]:k==='motor'?[.48,0,0,0]:[.48,.48,.48,.48]
        localStorage['apex.garage']=JSON.stringify(a)}""")
    page.reload(wait_until="networkidle")
    snap("crashmenu")
    click(".wearAlert")
    page.wait_for_function("""() => document.querySelectorAll(
      '.repairCard img[src^="data:image/png"]').length === 8""")
    snap("repairsquad")
    for kind in ["pack", "prop", "esc", "vtx", "fc", "camera", "motor", "frame"]:
        click(f'[data-step^="view-{kind}-"]')
        assert page.locator(".modelSlot canvas").get_attribute("data-part").startswith(kind + "-")
        snap("damage-" + kind)
    click('[data-step^="repair-pack-"]')
    assert page.locator(".repairCard").count() == 7
    assert page.evaluate("""() => {const a=JSON.parse(localStorage['apex.garage'])
        return !a.wear[a.parts.pack] && !!a.wear[a.parts.esc]}""")
    snap("repairedpack")
    click('[data-step="next"]')
    page.locator("#popup").wait_for(state="hidden")
    click("#fly")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    snap("launch")
    page.close()


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    dest = Path(os.environ.get("WORKSHOP_SHOTS", tmp))
    dest.mkdir(exist_ok=True, parents=True)
    chrome = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),
                                args=["--enable-unsafe-swiftshader"])
    check(chrome, dest)
    chrome.close()
