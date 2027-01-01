"""Touch-layout checks against a locally built web game. No update service."""
import os
import runpy
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

helper=runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=[
        "--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader",
        "--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":800,"height":360},
                          has_touch=True,is_mobile=True,service_workers="block")
    page.route("**/*",helper["serve"])
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.set_default_timeout(90000)
    page.add_init_script("""window.ApexUpdates={ready(){},state:'current',status(){return 'current 0 0 0 0'},request(){}}""")
    def click(q):
        page.locator(q).first.evaluate("el=>el.click()")
    def act(k):
        click(f'[data-act="{k}"]')
    def saved():
        return page.evaluate("JSON.parse(localStorage['apex.build'])")
    def capture(name):
        assert page.locator("#popup").evaluate("el=>el.scrollWidth<=el.clientWidth+1"),name
        page.screenshot(path=out/(name+".png"))
    page.goto(helper["ORIGIN"],wait_until="domcontentloaded")
    for key in ["pick-frame-4","next","next","fw-bf","next","next"]:
        click(f'[data-step="{key}"]')
    page.locator("#popup").wait_for(state="hidden")
    # Fixture for the optional O4 racing modes.
    page.evaluate("""()=>{
      for(const key of ['apex.garage','apex.build']){
        const data=JSON.parse(localStorage[key])
        data.parts.vtx='vtx-2'
        data.parts.camera='camera-3'
        data.parts.power='power-auto'
        if(key==='apex.build') Object.assign(data,{autoVideo:true,autoFov:true,quality:0})
        localStorage[key]=JSON.stringify(data)
      }
    }""")
    page.reload(wait_until="domcontentloaded")
    page.locator("#popup").wait_for(state="hidden")
    click("#fly")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    page.locator("#motorSwitch").click()
    page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    page.keyboard.down("e")
    page.wait_for_function("!/0\\.0 s$/.test(document.querySelector('#objective').textContent)")
    page.keyboard.up("e")
    click("#pause")
    act("tab:camera")
    act("flightLens")
    assert page.locator('[data-lens-mode="auto"]').get_attribute("aria-pressed")=="true"
    assert page.locator('[data-lens="fov"]').input_value()=="99"
    click('[data-goggles="1"]')
    assert page.locator('[data-lens="video"]').input_value()=="24"
    assert page.locator('[data-lens-mode="auto"]').evaluate("e=>getComputedStyle(e).backgroundColor==='rgb(255, 139, 72)'")
    capture("camera-landscape")
    click('[data-fov="45"]')
    click("#lensApply")
    assert saved()["autoFov"] is False and saved()["fov"]==45 and saved()["djiGoggles"]==1
    act("flightLens")
    click('[data-lens-mode="auto"]')
    page.set_viewport_size({"width":360,"height":780})
    capture("camera-portrait")
    click("#lensApply")
    assert saved()["fov"]==99 and saved()["autoFov"] is True
    act("tab:quad")
    act("weather:2")
    assert page.locator(".wxColumn tbody tr").count()==6
    assert "150 m above launch" in page.locator("#wxLoad").inner_text()
    page.locator(".wxColumn").evaluate('e=>e.scrollIntoView({block:"center"})')
    capture("wind-portrait")
    page.set_viewport_size({"width":800,"height":360})
    page.locator(".wxColumn").evaluate('e=>e.scrollIntoView({block:"center"})')
    capture("wind-landscape")
    click("#wxApply")
    assert not errors, errors
    print("Touch viewport checks passed · 3-inch frame · 99° auto / 45° manual / 99° auto · DJI O4 N3 24 ms · 150 m relative limit · 6 wind levels")
    browser.close()
