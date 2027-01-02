import { suits } from "./parts.js";
import { envelope } from "../envelope.js";
import { altitudeLoad } from "../altitude.js";
import { airframe } from "../airframe.js";
import { initial } from "../settings.js";
import { Power } from "../systems.js";
import { interference } from "./construction.js";

// Same steady prop, voltage and motor laws as Flight. A full command in
// still air at a fresh state of charge. No heating, pilot commands or trim.
export function staticBench(hw, rho=1.225, T=288.15) {
  const o = {...initial,...hw.settings,heatOn:false}, a=airframe(o,hw);
  altitudeLoad(a,rho,T);
  const blocked=interference(a,hw);
  const zeros=()=>new Float64Array(4);
  const s={...a,o,hw,rho,energy:1,volts:hw.p.pack.cells*4.2,powered:true,
    rps:zeros(),outputs:zeros().fill(1),motorDamage:zeros(),damage:zeros(),
    ledger:{esc:zeros(),pack:zeros()}};
  const drive=new Power(s,15);
  if(!blocked) drive.solve(s,1/480,a.maxSpin/s.volts,"bench");
  drive.update(s,0);
  const thrust=drive.nextSpeed.reduce((v,n)=>v+a.ct*rho*n*n*a.d**4,0);
  const weight=a.mass*9.80665;
  return {blocked,weight,thrust,ratio:thrust/weight,amps:s.amps,volts:s.volts,
    area:Math.PI*a.d*a.d, drag:a.dragArea, rpm:drive.nextSpeed[0]*60};
}
// Minutes of hovering on 80 % of a fresh pack, and hover throttle.
export function endurance(hw, rho=1.225) {
  const o = {...initial,...hw.settings,heatOn:false}, a=airframe(o,hw);
  altitudeLoad(a,rho,288.15);
  const zeros=()=>new Float64Array(4);
  const spin=Math.sqrt(a.mass*9.80665/(4*a.ct*rho*a.d**4));
  if(!(spin<a.maxSpin) || interference(a,hw)) return null;
  const s={...a,o,hw,rho,energy:.6,volts:hw.p.pack.cells*3.85,powered:true,hoverSpin:spin,
    rps:zeros().fill(spin),outputs:zeros(),motorDamage:zeros(),damage:zeros(),
    ledger:{esc:zeros(),pack:zeros()}};
  const drive=new Power(s,15);
  drive.solve(s,1/480,a.maxSpin/(hw.p.pack.cells*4.2),"hover");
  drive.update(s,0);
  return {minutes:hw.p.pack.capacity*.001*.8*60/s.amps, amps:s.amps};
}
export function findings(hw, result=staticBench(hw)){
  const {build:b,p}=hw, issues=[];
  if(result.blocked) issues.push(result.blocked);
  if(b.over) issues.push(b.over.toUpperCase()+" overvoltage");
  if(b.under) issues.push(b.under.toUpperCase()+" below starting voltage");
  if(!b.controlOK) issues.push(b.shared?"Port conflict · GPS and RX":"Radio and receiver mismatch");
  if(!b.videoOK) issues.push("No FPV image · Check camera, VTX and power");
  if(b.gpsOff && p.gps.g) issues.push("No GPS data");
  if(p.pack.cells>p.motor.cells) issues.push("Motor voltage exceeds its virtual class");
  if(b.regulator>b.rail) issues.push("Accessory rail overloaded · Reduce accessories or change FC");
  if(result.amps>b.leadLimit) issues.push("Connector overload at full command");
  if(result.amps>b.packLimit) issues.push("Pack overload at full command");
  if(!result.blocked && result.ratio<1) issues.push("Insufficient static lift");
  if(b.mismatch && !b.unseated) issues.push("Hub adapter fitted");
  if(b.adapter) issues.push("Board adapter fitted");
  return issues;
}
// Fitted parts made for another class of quad, and faults they cause together.
// Matched kits return nothing.
export function mismatches(hw){
  const ids=Object.fromEntries(Object.entries(hw.p).map(([k,x])=>[k,x.id]));
  const parts=Object.values(hw.p).filter(x=>!suits(x,ids));
  // Full throttle can ask more than the pack gives even on a matched kit.
  return {parts, faults:findings(hw).filter(x=>!x.startsWith("Pack overload"))};
}
export function report(hw){
  const r=staticBench(hw), list=findings(hw,r), preset=envelope(hw.frame,hw);
  return '<section class="fitReport '+(list.length?'check':'')+'"><h3>Virtual bench · '+(list.length?'Check fit':'Static estimate')+
    '</h3><div><b>'+r.ratio.toFixed(2)+'×</b> thrust / weight · '+r.thrust.toFixed(2)+' N lift · '+r.weight.toFixed(2)+' N weight</div>'+
    '<div>'+r.volts.toFixed(1)+' V loaded · '+r.amps.toFixed(1)+' A · '+(r.weight/r.area).toFixed(0)+' N/m² disc load</div>'+
    '<div>Auto FPV '+preset.fov+'° · Optional climb limit '+preset.climb+' m</div>'+
    '<div>Wind drag at 12 m/s · '+Math.round(100*.5*1.225*r.drag*144/r.weight)+'% of weight</div>'+
    '<div>FC accessories · '+hw.build.regulator.toFixed(2)+' W / '+hw.build.rail.toFixed(2)+' W</div>'+
    '<details><summary>Materials</summary><div>Frame · '+hw.materials.frame+
    (hw.materials.guard?'<br>Guards · '+hw.materials.guard.name:'')+
    '<br>Props · '+hw.materials.prop+'<br>Motors · '+hw.materials.motor+
    '<br>Camera · '+hw.materials.camera+'<br>Boards · '+hw.materials.board+
    '<br>Battery · '+hw.p.pack.chemistry+'</div></details>'+
    (list.length?'<ul>'+list.map(t=>'<li>'+t+'</li>').join("")+'</ul>':'')+
    '<small>Fresh pack · still air · full command before faults. This test cannot establish real flight safety.</small></section>';
}
