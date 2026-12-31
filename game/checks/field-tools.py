"""Render-sample export, event pins, pause film and context restoration on local production files."""
import json
import os
from pathlib import Path
import runpy
import sys

from playwright.sync_api import sync_playwright

helper=runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=[
        "--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader",
        "--disable-dev-shm-usage"])
    page=browser.new_page(viewport={"width":736,"height":390},has_touch=True,is_mobile=True,service_workers="block")
    page.route("**/*",helper["serve"])
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text) if m.type=="error" or "3D render failed" in m.text else None)
    page.set_default_timeout(180000)
    page.add_init_script("""window.ApexUpdates={ready(){},status(){return 'current 0 0 0 0'},request(){}};
        window.ApexPhotos={saveTelemetry(text){window.lastExport=JSON.parse(text)}}""")
    def click(q):
        page.locator(q).first.evaluate("el=>el.click()")
    def act(s):
        click(f'[data-act="{s}"]')
    def shot(name):
        page.screenshot(path=out/(name+".jpg"),quality=92)
    page.goto(helper["ORIGIN"],wait_until="domcontentloaded")
    for s in ["pick-frame-1","next","next","fw-bf","next","next"]:
        click(f'[data-step="{s}"]')
    page.locator("#popup").wait_for(state="hidden")
    page.evaluate("""()=>{
      localStorage["apex.build"]=JSON.stringify({...JSON.parse(localStorage["apex.build"]),quality:0,meter:1});
      localStorage["apex.weather"]=JSON.stringify({mode:"fixed",hour:14,start:"breeze",seed:411})
    }""")
    page.reload(wait_until="domcontentloaded")
    act("loc:0")
    click("#mode")
    click('[data-filtergroup="Racing"]')
    assert 0<page.locator(".fieldCard:not([hidden])").count()<10
    click('[data-filtergroup="All"]')
    assert page.locator(".fieldCard:not([hidden])").count()==10
    act("task:0")
    act("trip")
    act("departure:4")
    act("close")
    click("#fly")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    page.locator("#motorSwitch").click()
    page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    page.keyboard.down("e")
    page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=4")
    page.keyboard.up("e")
    shot("event")
    click("#pause")
    act("flightDisplay")
    act("exportFrames")
    data=page.evaluate("lastExport")
    assert data["format"]=="truequad-render-sample" and data["park"]=="alpine"
    assert len(data["frameMs"])>=3 and len(data["frameMs"])==len(data["submitMs"])
    assert len(data["frameMs"])==len(data["gpuMs"])==len(data["renderScale"])
    gpu=[value for value in data["gpuMs"] if value is not None]
    assert len(gpu)==data["summary"]["gpuSamples"] and all(value>0 for value in gpu)
    assert all(0<value<=1 for value in data["renderScale"])
    print("GPU samples",len(gpu),"of",len(data["frameMs"]),"draw intervals",flush=True)
    (out/"sample.json").write_text(json.dumps(data))
    print("Frame log exported",len(data["frameMs"]),flush=True)
    act("close")
    act("moreTools")
    act("film")
    click(".filmBar .panelHead button:not([data-act])")
    assert page.evaluate('lastExport.format==="truequad-flight-film" && lastExport.frames.length>6')
    shot("film")
    click(".filmOptions summary")
    click(".filmOptions button")
    page.select_option('[aria-label="Shot type"]',label="Orbit")
    page.eval_on_selector(".scrub input","e=>{e.value=e.max;e.dispatchEvent(new Event('input'))}")
    click(".filmOptions button")
    page.select_option('[aria-label="Shot type"]',label="Keyframes")
    click(".filmBar .panelHead button:not([data-act])")
    data=page.evaluate("lastExport")
    assert len(data["camera"])==2
    page.locator(".filmOptions input").set_input_files(dict(name="park.json",mimeType="application/json",buffer=json.dumps(data).encode()))
    page.wait_for_function("document.querySelector('.filmOptions output').textContent.startsWith('Imported')")
    shot("director")
    act("close")
    act("close")
    act("atlas")
    act("savePin")
    assert page.locator('[data-act="viewPin:0"]').count()==1
    shot("bookmarks")
    act("dropPin:0")
    assert page.locator('[data-act="viewPin:0"]').count()==0
    assert page.locator('[data-act^="showEvent"]').count()==4
    act("showEvent")
    page.locator("#popup").wait_for(state="hidden")
    print("Film, route filters, bookmarks and sighting pin passed",flush=True)
    page.evaluate("""()=>{
      window.lose=document.getElementById('viewport').getContext("webgl2").getExtension("WEBGL_lose_context")
      lose.loseContext()
    }""")
    page.locator("#backup").wait_for()
    page.locator(".pauseHub").wait_for()
    page.wait_for_timeout(500)
    page.evaluate("lose.restoreContext()")
    page.locator("#viewport").wait_for()
    act("close")
    shot("restored")
    assert page.locator("#backup").is_hidden()
    assert not errors,errors
    print("Simulated WebGL loss, pause, restore and resume passed",flush=True)
    browser.close()
