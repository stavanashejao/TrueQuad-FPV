"""Render short contextual instructor phrases locally with the Piper LJ Speech voice."""
from piper import PiperVoice
from pathlib import Path
import sys,wave,subprocess,tempfile
voice=PiperVoice.load(sys.argv[1])
dest=Path("public/audio/instructor")
dest.mkdir(exist_ok=True,parents=True)
lines={
"damage":"Inspect the props and motors for damage. Repair the affected parts before repeating this test.",
"clip":"Output is limited. Try a smaller stick movement and check your power limits before changing gains.",
"rise":"The response is slow. Check motor lag and filtering, then compare rise time after one manual change.",
"peak":"The gyro went past the commanded speed. Compare the first peak with settling time. Try one small change and check for vibration.",
"settle":"Watch what happens when you release the stick. Compare the gyro with the actual rotation to separate noise from motion.",
"steady":"Compare the set point with the gyro. Try a second stick amplitude before deciding whether to change the tune.",
"p":"Proportional gain reacts to the current rate error. Compare how quickly the gyro follows the stick and how far it overshoots.",
"i":"Integral gain corrects a persistent error. Check for drift and for lingering correction after release.",
"d":"Derivative gain damps changes in motion. Watch bounce back and check that noise does not drive the motors harder.",
"ff":"Feed forward responds to a change in stick position. Compare the start of the turn with the stop."
}
with tempfile.TemporaryDirectory() as tmp:
 for name,text in lines.items():
    wav=tmp+"/line.wav"
    with wave.open(wav,'wb') as out: voice.synthesize_wav(text,out)
    subprocess.run(["ffmpeg","-loglevel","error","-y","-i",wav,"-c:a","libvorbis","-q:a","3",str(dest/(name+".ogg"))],check=True)
