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
    cases=sys.argv[2:] or ["0:0","1:1","2:2","0:3"]
    for case in cases:
        park,tier,*custom=map(int,case.split(":"))
        departure=custom[0] if custom else launches[park]
        label=f"park{park}-tier{tier}"+(f"-start{departure}" if custom else "")
        page.evaluate("""v=>{
           const o=JSON.parse(localStorage['apex.build'])
           localStorage['apex.build']=JSON.stringify({...o,quality:v,meter:1,refresh:v===0?3:0})
           localStorage['apex.weather']=JSON.stringify({mode:v===3?'fixed':'off',start:'shower',hour:16})
        }""",tier)
        page.reload(wait_until="domcontentloaded")
        page.locator("#popup").wait_for(state="hidden")
        act("loc:"+str(park))
        click("#mode")
        act("task:0")
        act("trip")
        act("departure:"+str(departure))
        act("close")
        before=perf_counter()
        click("#fly")
        page.locator("#play").wait_for()
        page.locator("#popup").wait_for(state="hidden")
        cold=perf_counter()-before
        shot(label+"-ready")
        page.locator("#motorSwitch").click()
        page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
        page.keyboard.down("e")
        page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=4")
        page.keyboard.up("e")
        page.keyboard.down("w")
        page.evaluate("""async n=>{for(let i=0;i<n;i++)await new Promise(requestAnimationFrame)}""",int(os.environ.get("SAMPLES",18)))
        page.keyboard.up("w")
        shot(label+"-air")
        assert page.locator("#viewport").is_visible()
        click("#pause")
        act("flightDisplay")
        sample=page.locator("#renderReport").get_attribute("data-frames")
        assert page.locator(f'[data-act="quality:{tier}"]').first.evaluate("el=>el.classList.contains('live')")
        print(json.dumps(dict(park=park,tier=tier,departure=departure,cold=cold,**json.loads(sample))),flush=True)
        shot(label+"-timing")
        if tier==3:
            for key in ["shadows:1","foliage:1","reflections:2","effects:0","quality:0","refresh:3"]:
                act(key)
                assert page.locator(f'[data-act="{key}"]').first.evaluate("el=>el.classList.contains('live')")
        assert not errors,errors
    browser.close()
