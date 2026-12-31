"""Short offline RAF smoke sample, including WebGL status. Never a device FPS claim."""
from pathlib import Path
import os,runpy,json
from playwright.sync_api import sync_playwright
helper=runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=["--enable-unsafe-swiftshader","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader"])
    page=browser.new_page(viewport={"width":480,"height":270},is_mobile=True,has_touch=True,service_workers="block")
    page.set_default_timeout(150000)
    page.route("**/*",helper["serve"])
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def click(q): page.locator(q).first.evaluate("el=>el.click()")
    for index, park in enumerate(map(int,os.getenv("PARKS","0,1,2").split(","))):
        page.goto(helper["ORIGIN"],wait_until="domcontentloaded")
        if not index:
            for key in ["pick-frame-1","next","next","fw-bf","next","next"]:
                click(f'[data-step="{key}"]')
            page.locator("#popup").wait_for(state="hidden")
            page.evaluate("""()=>{localStorage['apex.build']=JSON.stringify({...JSON.parse(localStorage['apex.build']),quality:3,refresh:2,meter:1})}""")
            page.reload(wait_until="domcontentloaded")
        page.locator("#popup").wait_for(state="hidden")
        click(f'[data-act="loc:{park}"]')
        click("#mode")
        click('[data-act="task:0"]')
        click("#fly")
        page.locator("#play").wait_for()
        page.locator("#popup").wait_for(state="hidden")
        page.locator("#motorSwitch").click()
        page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
        page.keyboard.down("e")
        page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=1")
        page.keyboard.up("e")
        page.keyboard.down("w")
        sample=page.evaluate("""async()=>{
          const stamps=[];
          for(let i=0;i<13;i++) stamps.push(await new Promise(requestAnimationFrame));
          return {gapsMs:stamps.slice(1).map((v,i)=>+(v-stamps[i]).toFixed(2)),heap:performance.memory?.usedJSHeapSize}
        }""")
        page.keyboard.up("w")
        assert page.locator("#viewport").is_visible()
        assert not errors,errors
        print(json.dumps(dict(park=park,**sample)),flush=True)
        click("#pause")
    browser.close()
