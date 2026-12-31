"""Capture Ultra reference views on a fixed camera using production scene modules."""
import base64
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1])
crash = sys.argv[2:] == ["crash"]
out.mkdir(exist_ok=True,parents=True)
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    subprocess.run(["node","--input-type=module","-e","""
      import {build} from "vite";
      await build({configFile:false,publicDir:false,build:{outDir:process.argv[1],
        lib:{entry:process.argv[2],name:"views",formats:["iife"],fileName:()=>"views.js"}}});
    """,tmp,"checks/breakup-view.js" if crash else os.getenv("CAPTURE_ENTRY","checks/fixed-ultra.js")],check=True,cwd=root)
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),
        args=["--enable-unsafe-swiftshader","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader"])
    def handle(route):
        url=route.request.url
        if url=="http://localhost/":
            route.fulfill(body="<!doctype html><html><body></body></html>",content_type="text/html")
        elif url.startswith('http://localhost/terrain/'):
            route.fulfill(path=root/"public"/"terrain"/url.split("/")[-1])
        else:
            route.abort()
    def keep(name,data):
        (out/(name+".png")).write_bytes(base64.b64decode(data.split(",")[1]))
        print(name,flush=True)
    errors=[]
    for i in ["0"] if crash else (sys.argv[2:] or ["2","0","1"]):
        page=browser.new_page()
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.on("console",lambda m:print(m.text[:2500],flush=True) if m.type=="error" else None)
        page.on("console",lambda m:errors.append(m.text) if m.type=="error" or "Fallback surface" in m.text else None)
        page.on("console",lambda m:print(m.text,flush=True) if m.text.startswith("pixels ") else None)
        page.route("**/*",handle)
        page.expose_function("keepView",keep)
        page.goto("http://localhost/")
        if os.getenv("WATER_CLIP") and i=="2":
            page.evaluate("globalThis.waterClip=true")
        page.add_script_tag(path=Path(tmp)/"views.js")
        page.evaluate("id=>capturePark(id)",int(i))
        assert not errors,errors
        page.close()
    browser.close()
