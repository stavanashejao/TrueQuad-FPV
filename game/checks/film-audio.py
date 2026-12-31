"""Export a short game-only WebM in local Chromium. No microphone or network."""
import os, runpy, sys, subprocess, array, math
from pathlib import Path
from playwright.sync_api import sync_playwright

helper=runpy.run_path(str(Path(__file__).with_name("pause-flight.py")))
output = Path(sys.argv[1])
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"),args=[
        "--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader",
        "--disable-dev-shm-usage"])
    p=b.new_page(viewport={"width":640,"height":360},has_touch=True,is_mobile=True,service_workers="block")
    p.route("**/*",helper["serve"])
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.set_default_timeout(180000)
    p.add_init_script("""window.ApexUpdates={ready(){},status(){return 'current 0 0 0 0'},request(){}};
      localStorage["apex.mix"]=JSON.stringify({music:0,world:0,air:0,effects:0,motors:85});""")
    def click(q):
        p.locator(q).first.evaluate("el=>el.click()")
    def act(s):
        click(f'[data-act="{s}"]')
    p.goto(helper["ORIGIN"],wait_until="domcontentloaded")
    for s in ["pick-frame-1","next","next","fw-bf","next","next"]:
        click(f'[data-step="{s}"]')
    p.locator("#popup").wait_for(state="hidden")
    p.evaluate("""()=>{localStorage["apex.build"]=JSON.stringify({...JSON.parse(localStorage["apex.build"]),quality:0,sound:true})}""")
    p.reload(wait_until="domcontentloaded")
    p.locator("#fly").tap()
    p.locator("#play").wait_for()
    p.locator("#popup").wait_for(state="hidden")
    p.locator("#motorSwitch").click()
    p.wait_for_function('document.querySelector("#motorSwitch").textContent === "Disarm"')
    p.keyboard.down("e")
    p.wait_for_function("parseFloat(document.querySelector('#stats div:nth-child(2) strong')?.textContent)>4")
    p.keyboard.up("e")
    click("#pause")
    act("moreTools")
    act("film")
    click(".filmOptions summary")
    p.select_option('[aria-label="Playback rate"]',value=".5")
    print("Flight film ready",flush=True)
    with p.expect_download(timeout=150000) as dl:
        p.get_by_text("Record WebM",exact=True).tap()
    dl.value.save_as(output)
    assert not errors,errors
    assert p.locator('[aria-label="Play film"]').is_visible()
    b.close()
codecs=subprocess.check_output(["ffprobe","-v","error","-show_entries","stream=codec_name","-of","csv=p=0",output]).decode()
assert 'opus' in codecs and 'vp8' in codecs,codecs
pcm=array.array('h',subprocess.check_output(['ffmpeg','-v','error','-i',output,'-vn','-f','s16le','-']))
peak=max(abs(x) for x in pcm)/32768
rms=math.sqrt(sum(x*x for x in pcm)/len(pcm))/32768
print("Recorded VP8 video and Opus game audio, isolated motors, peak",peak,"RMS",rms,flush=True)
assert 1 > peak > rms > .0001
