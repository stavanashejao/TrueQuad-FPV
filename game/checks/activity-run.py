"""Local WebGL stress sample. Run after npm run build. Never contacts an updater."""
import json
import os
import runpy
import sys
from pathlib import Path
from time import perf_counter
from playwright.sync_api import sync_playwright

helper = runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
if os.getenv("PARK_DIST"):
    helper["serve"].__globals__["DIST"] = Path(os.environ["PARK_DIST"]).resolve()
out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
launches = [12,9,14]
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=[
        "--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader",
        "--disable-dev-shm-usage"])
    page = browser.new_page(viewport={"width":736,"height":390},
                            has_touch=True,is_mobile=True,service_workers="block")
    page.set_default_timeout(150000)
    page.route("**/*",helper["serve"])
    page.on("pageerror",lambda exc:errors.append(str(exc)))
    def console(m):
        if m.type=="error" or "render failed" in m.text or "3D unavailable" in m.text:
            print(m.text[:2500],flush=True)
            errors.append(m.text)
    page.on("console",console)
    page.add_init_script("""window.ApexUpdates={ready(){},state:'current',status(){return 'current 0 0 0 0'},request(){}}""")
    def click(q):
        page.locator(q).first.evaluate("el=>el.click()")
    def act(key):
        click(f'[data-act="{key}"]')
    def shot(name):
        page.screenshot(path=out/(name+".jpg"),quality=93)
    page.goto(helper["ORIGIN"],wait_until="domcontentloaded")
    for key in ["pick-frame-1","next","next","fw-bf","next","next"]:
        click(f'[data-step="{key}"]')
    page.locator("#popup").wait_for(state="hidden")
    for i in range(3):
        act('loc:'+str(i))
        click('#mode')
        assert page.locator('.fieldCard').count()==10
        assert page.locator('.spotList button').count()==10
        for j in range(20):
            act("brief:"+str(j))
            assert page.locator('.fieldBrief').is_visible()
            assert page.locator('[data-act="mission:'+str(j)+'"]').is_visible()
            assert page.locator('[data-act="rehearse:'+str(j)+'"]').is_visible()
            if j==0:shot('brief-'+str(i))
            act("challenges")

        shot("list-"+str(i))
        for j in range(10):
            act("race:"+str(j))
            assert page.locator('.courseCard circle').count()==11
            assert page.locator('.gateSet button').count()==10
            if j==0: shot('preview-'+str(i))
            act("close")
        act("close")
        print("briefings",i,flush=True)
    for i,j in [(0,2),(1,6),(2,2),(0,10)]:
        act("loc:"+str(i))
        click('#mode')
        act("brief:"+str(j))
        act("rehearse:"+str(j))
        page.locator("#play").wait_for()
        page.locator("#popup").wait_for(state="hidden")
        assert page.locator('#viewport').is_visible()
        shot('ready-'+str(i))
        page.locator("#motorSwitch").click()
        page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
        page.keyboard.down('e')
        page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=2")
        page.keyboard.up('e')
        shot('flight-'+str(i))
        click('#pause')
        assert page.locator('.fieldNote').is_visible()
        if i==0:
            act("moreTools")
            act("film")
            page.locator(".filmBar").wait_for()
            for angle in ["Chase","Orbit","Tripod","FPV"]:
                page.select_option('[aria-label="Shot type"]',label=angle)
                page.eval_on_selector(".scrub input","e=>{e.value=e.max;e.dispatchEvent(new Event('input'))}")
                if angle=="Chase":shot("film")
            click('.scrub button')
            page.wait_for_timeout(500)
            act('close')
            act('close')
            assert not page.locator('#play.inFilm').count()
        act("atlas")
        page.locator('.atlas').wait_for()
        shot('route-'+str(i))
        assert not errors,errors
        print("flight",i,flush=True)
        page.reload(wait_until='domcontentloaded')
        page.locator("#popup").wait_for(state="hidden")
    act("loc:0")
    click("#mode")
    act("race:0")
    act("practiceGate:4")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    assert page.locator("#viewport").is_visible()
    shot("practice-gate")
    page.reload(wait_until="domcontentloaded")
    page.locator("#popup").wait_for(state="hidden")
    act('loc:1')
    click('#mode')
    act('companion')
    act('studio')
    click('#insert')
    assert page.locator('#lineGate option').count()==11
    click('#undo')
    assert page.locator('#lineGate option').count()==10
    page.locator('.lineLab details summary').click()
    page.fill('.lineLab textarea','{}')
    click('#importLine')
    assert page.locator('.lineLab [role=alert]').inner_text()
    click('#lineSave')
    click('#mode')
    act('studio')
    shot('studio')
    click('#lineTest')
    page.locator('#popup').wait_for(state='hidden',timeout=65000)
    page.locator("#motorSwitch").click()
    page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    page.keyboard.down('e')
    page.wait_for_function("document.querySelector('#progress').textContent.includes('My circuit')")
    page.keyboard.up('e')
    shot('testflight')
    assert not errors,errors
    print('Circuit editor, import rejection, undo, save, pace pilot and test run passed',flush=True)
    browser.close()
