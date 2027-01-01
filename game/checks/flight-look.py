"""Offline WebGL captures. Usage: python3 checks/flight-look.py OUT [0,1,2,...] [tier] [samples]."""

import base64, io, json, os, shutil, subprocess, sys, tempfile, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)
ids = list(map(int, sys.argv[2].split(","))) if len(sys.argv) > 2 else list(range(39))
tier = int(sys.argv[3]) if len(sys.argv) > 3 else 3
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 3
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            """
    import {build} from 'vite';
    await build({configFile:false,logLevel:'error',publicDir:false,build:{outDir:process.argv[1],
      lib:{entry:"checks/flight-look.js",name:"look",formats:["iife"],fileName:()=>"look.js"}}})
    """,
            folder,
        ],
        check=True,
    )
    for source in ["public/terrain", "map-packs"]:
        shutil.copytree(source, Path(folder) / Path(source).name)
    (Path(folder) / "index.html").write_text(
        '<meta charset=utf-8><link rel="icon" href="data:,"><script src="look.js"></script>'
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=folder))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
        args=[
            "--enable-unsafe-swiftshader",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--disable-dev-shm-usage",
            "--enable-precise-memory-info",
        ],
    )
    with (dest / "results.jsonl").open("w") as log:
        for i in ids:
            page = browser.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on(
                "console",
                lambda m: (
                    errors.append(m.text[:3000])
                    if m.type == "error" or "Fallback surface" in m.text
                    else None
                ),
            )
            page.goto(f"http://127.0.0.1:{server.server_port}")
            try:
                result = page.evaluate(
                    "args=>sample(...args)",
                    [
                        i,
                        tier,
                        samples,
                        bool(os.getenv("FALLBACK")),
                        bool(os.getenv("CHECK_LENS")),
                        int(os.getenv("BLOOM", "1")),
                        json.loads(os.getenv("SHOT", "{}")),
                    ],
                )
            except Exception:
                print(errors, flush=True)
                raise
            if errors:
                raise RuntimeError((i, errors))
            data = base64.b64decode(result.pop("image").split(",")[1])
            stats = ImageStat.Stat(Image.open(io.BytesIO(data)).convert("L"))
            result.update(
                mean=round(stats.mean[0], 2), contrast=round(stats.stddev[0], 2)
            )
            if result["contrast"] < 3:
                raise RuntimeError(("blank frame", i))
            (dest / f"{i:02}.png").write_bytes(data)
            print(json.dumps(result), file=log, flush=True)
            print(i, result["name"], result["frames"], flush=True)
            page.close()
    browser.close()
    server.shutdown()
