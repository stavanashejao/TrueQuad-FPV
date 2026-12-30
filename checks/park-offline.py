"""Install the production service worker on loopback, disconnect, reload and fly."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

dist=Path(__file__).resolve().parents[1]/"dist"
with ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Handler,directory=str(dist))) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=[
        "--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader","--disable-dev-shm-usage"])
    ctx=browser.new_context(viewport={"width":736,"height":390},is_mobile=True,has_touch=True)
    page=ctx.new_page()
    page.set_default_timeout(150000)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.on("console",lambda m:errors.append(m.text) if m.type=="error" or "Fallback surface" in m.text or "render failed" in m.text else None)
    page.goto("http://127.0.0.1:"+str(server.server_port)+"/",wait_until="domcontentloaded")
    page.wait_for_function("!!navigator.serviceWorker.controller")
    print("Installed",page.evaluate("async()=>{const c=await caches.open('apexgame-assets-v2');return (await c.keys()).length}"),"offline content hashes",flush=True)
    def click(q):
        page.locator(q).first.evaluate("e=>e.click()")
    for step in ["pick-frame-1","next","next","fw-bf","next","next"]:
        click(f'[data-step="{step}"]')
    page.locator("#popup").wait_for(state="hidden")
    page.evaluate("""()=>{
      localStorage["apex.weather"]=JSON.stringify({mode:"fixed",start:"breeze",hour:22});
      localStorage["apex.build"]=JSON.stringify({...JSON.parse(localStorage["apex.build"]),quality:0});
    }""")
    ctx.set_offline(True)
    page.reload(wait_until="domcontentloaded")
    assert not page.evaluate("navigator.onLine")
    page.locator("#popup").wait_for(state="hidden")
    click('[data-act="loc:2"]')
    click("#mode")
    click('[data-act="task:0"]')
    click('[data-act="trip"]')
    click('[data-act="departure:12"]')
    click('[data-act="close"]')
    click("#fly")
    page.locator("#play").wait_for()
    page.locator("#popup").wait_for(state="hidden")
    page.keyboard.down("e")
    page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>3")
    page.keyboard.up("e")
    assert page.locator("#viewport").is_visible()
    assert not errors, errors
    print("Offline web reload, saved build and Pacific Coast takeoff passed",flush=True)
    browser.close()
    server.shutdown()
