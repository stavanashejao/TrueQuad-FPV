"""Capture the local production game in an isolated, disposable browser profile."""
import os, runpy, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat, ImageChops

base = Path(__file__).resolve().parents[1]
helpers = runpy.run_path(str(base/'checks/pause-flight.py'))
views = base/'docs/views'
parks = ['alpine-valley','red-canyon','pacific-coast']
tour = ['alpine-valley.jpg','workshop.png','stack.png','tuning.png','hud-options.png',
        'launch.png','alpine-flight.jpg','canyon-flight.jpg','coast-flight.jpg','repairs.png']

def capture(browser, dest):
    page = browser.new_page(viewport=dict(width=1024,height=540),has_touch=True,is_mobile=True,service_workers='block')
    page.route('**/*',helpers['serve'])
    page.set_default_timeout(120000)
    errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)))
    page.add_init_script("""window.ApexUpdates={ready(){},state:'current',status(){return this.state+' 0 0 0 0'},request(){}}""")
    def go():
        page.goto(helpers['ORIGIN'],wait_until='networkidle',timeout=120000)
    def click(selector):
        page.locator(selector).first.evaluate("e=>e.click()")
    def steps(*names):
        for name in names:
            click(f'[data-step="{name}"]')
    def shot(name, selector):
        page.locator(selector).first.wait_for(state="visible")
        page.evaluate("document.fonts.ready.then(()=>true)")
        page.wait_for_timeout(450)
        page.screenshot(path=dest/name,animations='disabled',**({'quality':92} if name.endswith('.jpg') else {}))
        with Image.open(dest/name) as image:
            if ImageStat.Stat(image.convert('L')).stddev[0]<14: raise ValueError(name)
        print(name,flush=True)
    go()
    steps('pick-frame-1','group-Stack','stack-2','inspect')
    shot('stack.png','.modelSlot canvas')
    steps('group-Control','category-gps','pick-gps-2','next','next','fw-bf','next','next')
    page.locator('#popup').wait_for(state='hidden')
    for i,park in enumerate(parks):
        click(f'[data-act="loc:{i}"]')
        click('#mode')
        click(f'[data-act="task:{i}"]')
        shot(park+'.jpg','#fly')
    click('[data-act="loc:0"]')
    click('#mode')
    click('[data-act="task:0"]')
    page.evaluate("ApexUpdates.state='ready';document.dispatchEvent(new Event('visibilitychange'))")
    shot('update-ready.png','#menuUpdates')
    go()
    click('[data-act="nav:4"]')
    shot('workshop.png','#shop .modelSlot canvas')
    go()
    click('[data-act="nav:5"]')
    shot('tuning.png','#bfSave')
    click('[data-page=osd]')
    click('.hudOptions summary')
    shot('hud-options.png','.hudGrid')
    click('#editOSD')
    shot('drag-osd.png','.osdCanvas')
    page.evaluate("""() => {let a=JSON.parse(localStorage['apex.garage'])
        for(const k of ['fc','prop','motor']) a.wear[a.parts[k]]=[.5,0,0,0]
        localStorage['apex.garage']=JSON.stringify(a)}""")
    go()
    click('.wearAlert')
    shot('repairs.png','[data-step^="repair-prop"]')
    for k in ['fc','prop','motor']: click('[data-step^="repair-'+k+'"]')
    # Software WebGL can take several seconds per frame on CI.
    page.set_default_timeout(240000)
    for i,name in enumerate(tour[6:9]):
        print("Flying", parks[i], flush=True)
        go()
        click(f'[data-act="loc:{i}"]')
        click('#mode')
        click('[data-act="task:0"]')
        click('#fly')
        page.locator('#play').wait_for()
        page.locator('#popup').wait_for(state='hidden')
        if not i: shot('launch.png','#play')
        page.locator("#motorSwitch").click()
        page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
        page.keyboard.down('e')
        page.wait_for_function("parseFloat(document.querySelector('#stats strong')?.textContent)>=4")
        page.keyboard.down('w')
        page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=3")
        page.keyboard.up('w')
        # Keep climbing during capture so slower renderers cannot drop back to the mat.
        shot(name,'#play')
        page.keyboard.up('e')
        if not i:
            click('#pause')
            shot('flight-pause.jpg','.pauseHub')
            page.set_viewport_size(dict(width=390,height=844))
            shot('flight-pause-portrait.jpg','.pauseHub')
            page.set_viewport_size(dict(width=1024,height=540))
    if errors: raise RuntimeError(errors)
    page.close()

def assemble(dest):
    frames=[Image.open(dest/name).convert('RGB') for name in tour]
    if any(f.size!=(1024,540) for f in frames): raise ValueError("Inconsistent scene sizes")
    if any(not ImageChops.difference(f,g).getbbox() for i,f in enumerate(frames) for g in frames[:i]):
        raise ValueError("Repeated capture")
    gif=dest/'tour.gif'
    frames[0].save(gif,save_all=True,append_images=frames[1:],duration=2400,loop=0,disposal=2,optimize=False)
    if Image.open(gif).n_frames!=10 or gif.stat().st_size>9_000_000: raise ValueError("Invalid tour")
    for file in dest.iterdir(): file.replace(views/file.name)

if __name__=='__main__':
    with tempfile.TemporaryDirectory(dir=views) as tmp, sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM'),args=['--enable-unsafe-swiftshader'])
        capture(browser,Path(tmp))
        browser.close()
        assemble(Path(tmp))
