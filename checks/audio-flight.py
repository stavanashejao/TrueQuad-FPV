"""Run against npm run dev. Render a synthetic flight through the game's Web Audio nodes."""
import base64, math, os, sys, wave
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM'))
    page=browser.new_page()
    page.goto(os.environ.get('VITE_ORIGIN','http://127.0.0.1:5173/') ,wait_until="networkidle")
    report=page.evaluate('''async()=>{
 const {FlightVoices,gain,glide,noiseBuffer,cue,flightSound}=await import('/acoustics.js');
 const {factory,Flight}=await import('/physics.js');
 const {worlds}=await import('/world.js');
 const {mixDefaults,tracks}=await import('/sound.js');
 const {stems,Impacts}=await import('/soundfield.js');
 const {Vector3}=await import((await (await fetch('/physics.js')).text()).match(/"([^"]*three.js[^"]*)"/)[1]);
 const seconds=23,rate=48000,c=new OfflineAudioContext(2,rate*seconds,rate);
 const limiter=c.createDynamicsCompressor();
 limiter.threshold.value=-9;limiter.knee.value=6;limiter.ratio.value=12;limiter.attack.value=.002;limiter.release.value=.16;
 limiter.connect(c.destination);
 const master=gain(c,limiter,.85**1.55),bus={};
 for(const k of ["music","motors","world","effects","air"])bus[k]=gain(c,master,(mixDefaults[k]/100)**1.55);
 const score=gain(c,bus.music,.88);
 const layers=[gain(c,bus.world),gain(c,bus.world)];
 const noise=noiseBuffer(c), decoder=new OfflineAudioContext(2,1,32000);
 const bank={},durations={};
 for (const n of [...stems,...tracks.map(x=>x.file),'lake','grove','mesa','breaker']){
   const r=await fetch('/audio/'+n+'.ogg');
   if(!r.ok)throw Error(n);
   const b=await decoder.decodeAudioData(await r.arrayBuffer());
   durations[n]=b.duration;
   if(stems.includes(n)||['vector','lake','grove'].includes(n))bank[n]=b;
 }
 const impacts=new Impacts(c,bus.effects,bank);
 for(const [name,output] of [['vector',score],['grove',layers[0]],['lake',layers[1]]]){
  const src=c.createBufferSource();src.buffer=bank[name];src.loop=true;src.connect(output);src.start(0,name==='vector'?21:0)
 }
 const s=new Flight({...factory(),frame:1},new Vector3(0,3,0),worlds[0]);
 const get=(t)=>flightSound(s,{floor:-2,active:t>=2&&t<14,chase:t>10,id:0,venue:0});
 const voices=new FlightVoices(c,bus,noise,get(0));voices.attach(bank);
 let peak=0,lo=Infinity,hi=0;
 for(let i=0;i<60*22;i++){
   let t=i/60;
   if(t>2&&t<14)for(let j=0;j<8;j++){
     s.step({lift:t>3&&t<4?.94:t>8&&t<9?-.68:0,pitch:t>4&&t<7?.84:t>7&&t<8?-.49:0,roll:t>11&&t<13?.52:0,yaw:t>5&&t<9?.26:0});
   }
   if(t>=14)s.wind.set(0,0,0);
   const m=get(t);voices.set(m,t);
   glide(score.gain,t<2?.78:t<14?.52-.26*m.energy:.22,t,.3);
   glide(layers[0].gain,m.bed*.7,t,.34);glide(layers[1].gain,m.water*.31,t,.19);
   peak=Math.max(peak,m.motor);
   if(t>2.5){lo=Math.min(lo,m.rotors[0].shaft);hi=Math.max(hi,m.rotors[0].shaft)}
 }
 for(const [time,k] of [[.42,'socket'],[1,'power'],[2,'start'],[5.1,'gate'],[7,'brush'],[8.7,'gap'],[10,'camera'],[11,'shutter'],[12,'branch'],[13.5,'impact'],[14.1,'fuse'],[16.9,'splash'],[19.2,'metal'],[20.4,'repair'],[21,'win']]){
   if(impacts.trigger(k,.78,time))cue(c,bus.effects,noise,k,.78,time);
 }
 glide(master.gain,0,22,.14);
 const rendered=await c.startRendering();
 const pcm=new Int16Array(rendered.length*2),stats=[];
 for(let ch=0;ch<2;ch++){
   const a=rendered.getChannelData(ch);
   let maximum=0,square=0;
   a.forEach((v,i)=>{pcm[2*i+ch]=Math.min(32767,Math.max(-32767,v*32767));maximum=Math.max(maximum,Math.abs(v));square+=v*v});
   stats.push([maximum,Math.sqrt(square/a.length)]);
 }
 window.bytes=new Uint8Array(pcm.buffer);
 return {stats,peak,lo,hi,durations,bytes:bytes.length};
}''')
    print(report,flush=True)
    for peak,rms in report["stats"]:
        assert math.isfinite(peak) and 0.01 < rms < peak < 1
    assert report["hi"]-report["lo"] > 15
    assert len(report['durations'])==16 and min(report['durations'].values()) > .5
    if len(sys.argv)>1:
        with wave.open(sys.argv[1],'wb') as w:
            w.setparams((2,2,48000,0,"NONE",""))
            for i in range(0,report["bytes"],120000):
                w.writeframes(base64.b64decode(page.evaluate("i=>btoa(Array.from(bytes.subarray(i,i+120000),x=>String.fromCharCode(x)).join(''))",i)))
    browser.close()
