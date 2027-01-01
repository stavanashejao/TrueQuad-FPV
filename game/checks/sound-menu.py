"""Play all tracks and test muting on the built mobile UI in a fresh profile."""
import os, runpy
from pathlib import Path
from playwright.sync_api import sync_playwright

helper=runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"),args=["--enable-unsafe-swiftshader","--use-angle=swiftshader"])
    p=b.new_page(viewport={"width":844,"height":390},is_mobile=True,has_touch=True,reduced_motion="reduce",service_workers="block")
    p.set_default_timeout(90000)
    p.route("**/*",helper['serve'])
    errors=[]
    p.on("pageerror",lambda m:errors.append(str(m)))
    p.add_init_script("""const Original=window.AudioContext;
      window.AudioContext=class extends Original {constructor(...a){super(...a);window.ac=this; window.an=this.createAnalyser();
      const dc=this.createDynamicsCompressor.bind(this);this.createDynamicsCompressor=()=>{const d=dc();d.connect(an);return d;};}};
      window.peak=()=>{const v=new Float32Array(an.fftSize);an.getFloatTimeDomainData(v);return Math.max(...v.map(Math.abs))}""")
    p.goto(helper['ORIGIN'],wait_until="domcontentloaded")
    def click(q):
        p.locator(q).first.evaluate("e=>e.click()")
    for step in ["pick-frame-1","next","next","fw-bf","next","next"]:
        click(f'[data-step="{step}"]')
    p.locator('#popup').wait_for(state='hidden')
    p.locator("#gear").tap()
    click('[data-act="tab:sound"]')
    for i,name in [(4,'Thrust Vector'),(5,'Blue Hour'),(2,'Slipstream'),(3,'Tideline'),(1,'Summit Light')]:
        click(f'[data-track="{i}"]')
        p.wait_for_function('name=>document.querySelector("#playingNow").textContent=="Playing · "+name',arg=name)
        p.wait_for_timeout(2600)
        p.wait_for_function('ac.state==="running" && peak()>.001')
        print(name,p.evaluate("peak()"),flush=True)
    click('#toggleMix')
    p.wait_for_timeout(520)
    peak=p.evaluate("peak()")
    print('Muted',peak,flush=True)
    assert peak<.0001
    click('#toggleMix')
    p.set_viewport_size({"width":390,"height":844})
    assert p.locator('[data-track="5"]').is_visible()
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert not errors,errors
    print("Portrait layout, mute and all five tracks passed",flush=True)
    b.close()
