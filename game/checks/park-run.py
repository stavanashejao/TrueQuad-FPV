"""Offline repeatable browser check. Use CHROMIUM and an output directory argument."""
import runpy, time, sys, os, json
from pathlib import Path
from playwright.sync_api import sync_playwright
helper=runpy.run_path(str(Path(__file__).with_name('pause-flight.py')))
if os.getenv('PARK_DIST'):
    helper['serve'].__globals__['DIST']=Path(os.environ['PARK_DIST']).resolve()
out=Path(sys.argv[1])
out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':736,'height':390},has_touch=True,is_mobile=True,service_workers='block')
    page.set_default_timeout(180000)
    page.route('**/*',helper['serve'])
    page.on("pageerror",lambda e:print(str(e),flush=True))
    page.on('console', lambda m:print(m.text[:235],flush=True) if m.type=='error' else None)
    page.add_init_script("""window.ApexUpdates={ready(){},state:'current',status(){return 'current 0 0 0 0'},request(){}}""")
    def click(q): page.locator(q).first.evaluate('el=>el.click()')
    def shot(name): page.screenshot(path=out/(name+'.jpg'),quality=92)
    for i in range(3):
        start=time.perf_counter()
        page.goto(helper['ORIGIN'],wait_until='domcontentloaded')
        if not i:
            for s in ['pick-frame-1','next','next','fw-bf','next','next']:
                click(f'[data-step="{s}"]')
        page.locator('#popup').wait_for(state='hidden')
        click(f'[data-act="loc:{i}"]')
        click('#mode')
        click('[data-act="task:0"]')
        if len(sys.argv)>2:
            click('[data-act="trip"]')
            click(f'[data-act="departure:{sys.argv[2].split(",")[i]}"]')
            click('[data-act="close"]')
        launch=time.perf_counter()
        click('#fly')
        page.locator('#play').wait_for()
        page.locator('#popup').wait_for(state='hidden')
        ready=time.perf_counter()
        shot(f'pad-{i}')
        page.locator("#motorSwitch").click()
        page.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
        page.keyboard.down('e')
        page.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>=3")
        page.keyboard.up('e')
        page.keyboard.down('w')
        data=page.evaluate("""async () => {
          const times=[];
          for(let i=0;i<23;i++) times.push(await new Promise(requestAnimationFrame))
          const ms=times.slice(1).map((t,j)=>t-times[j]).sort((a,b)=>a-b)
          return {median:ms[11],p95:ms[20],worst:ms[21],jsHeap:performance.memory?.usedJSHeapSize}
        }""")
        page.keyboard.up('w')
        shot(f'air-{i}')
        assert page.locator('#viewport').is_visible()
        click('#pause')
        print(json.dumps(dict(park=i,setup=launch-start,flight=ready-launch,**data)),flush=True)
        if len(sys.argv)>2:
            click('[data-act="atlas"]')
            page.locator('.atlas').wait_for()
            shot(f'map-{i}')
    browser.close()
