"""Build and run the scripted flight harness in an isolated temporary directory."""

import tempfile, subprocess, json, os, threading, shutil
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            """import {build} from 'vite';await build({logLevel:'error',publicDir:false,build:{outDir:process.argv[1],rollupOptions:{input:'checks/compact-flight.html'}}})""",
            folder,
        ],
        check=True,
    )
    shutil.copytree("map-packs", Path(folder) / "map-packs")
    shutil.copytree("public/terrain", Path(folder) / "terrain")
    os.chdir(folder)
    server = ThreadingHTTPServer(("127.0.0.1", 0), Local)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=[
            "--enable-unsafe-swiftshader",
            "--disable-dev-shm-usage",
            "--use-gl=angle",
            "--use-angle=swiftshader",
        ],
    )
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "console", lambda m: errors.append(m.text[:1500]) if m.type == "error" else None
    )
    page.goto(
        "http://127.0.0.1:" + str(server.server_port) + "/checks/compact-flight.html"
    )
    page.wait_for_function("!!window.fly")
    bad = []
    for i in range(36):
        r = page.evaluate("i=>fly(i)", i)
        print(json.dumps(r), flush=True)
        if (
            r["hits"]
            or r["climb"] < 1
            or r["maxYaw"] < 0.5
            or r["geometries"]
            or not r["calls"]
        ):
            bad.append(r["park"])
    browser.close()
    assert not bad, bad
    assert not errors, errors[:3]
