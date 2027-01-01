import { diagnoseFault } from "./diagnostics.js";
// Deliberately accelerated game stress laws. No physical protection limits.
// Advance once per committed electrical step, never inside solver iterations.
const unit = x=>Math.max(0,Math.min(1,x));
function dose(previous, ratio, dt) {
  const excess = ratio - 1;
  return excess > 0 ? previous + dt*excess*excess : previous*Math.exp(-dt*.8);
}
export function stop(s, part, reason, corner=0, smoke=true, damage=true) {
  if(s.faultEvent) return;
  const event={part, corner, reason, smoke, kind:"fault", t:s.t,
    loss: damage ? 1 : 0, what:(smoke?"Magic smoke · ":"")+reason};
  // Snapshot the trip readings before damage and thermal updates change them.
  event.diagnosis = diagnoseFault(s, event);
  s.incidents.unshift(event);
  s.incidents.length=Math.min(s.incidents.length,12);
  s.faultEvent=event;
  s.powered=false;
  if(!damage || !s.o.damageOn || !s.ledger) return;
  const a=s.ledger[part];
  if(part==="prop") {
    s.propWear.fill(1); s.damage.fill(1); a.fill(1);
  } else if(part==="motor"){
    s.motorDamage[corner]=a[corner]=1;
  } else a.fill(1);
}
export function exposure(s, d, h, idle) {
  if(!(h>0) || s.faultEvent) return;
  const b=s.hw?.build;
  const rain=unit(s.weather?.indoor ? 0 : s.director?.rain ?? 0);
  // Local wetness lingers after a shower. Independent of board coating.
  s.groundWet=unit((s.groundWet??0)+(rain-(s.groundWet??0))*-Math.expm1(-h/(rain?4:95)));
  const ice=d.ambient<0 ? rain : 0;
  d.film += (rain-ice-d.film)*-Math.expm1(-h*(rain ? 2.5 : .45));
  d.ice += (ice-d.ice)*-Math.expm1(-h*(ice ? .7 : d.ambient>0 ? .25 : .016));
  // Approximate board surface temperature, with a thermal lag after a cold soak.
  d.surface += (d.ambient-d.surface)*-Math.expm1(-h/32);
  const condensed = unit(((s.airState?.dew ?? -100)-d.surface)/5);
  const wetIn = (rain*(.043+.012*unit((s.air?.length()??0)/20)) + .026*condensed)*(b?.ingress ?? 1);
  const dry = (1-rain)*(.012+unit((d.ambient-5)/45)*.022);
  d.wet=unit(d.wet+h*(wetIn*(1-d.wet)-dry*d.wet));
  d.moisture=Math.max(0,d.moisture+h*(d.wet>.68 ? 1 : -.35));
  if(!b) return;
  const p=s.hw.p;
  d.railWatts=b.accessories+(d.directVideo?0:d.videoWatts*d.videoScale);
  for(const key of ["fc","esc","pack","vtx","rx"]) if(s.ledger[key]?.[0]>=1)
    return stop(s,key,"Repair "+key.toUpperCase()+" before flight",0,false,false);
  if(b.over) return stop(s,b.over,b.over.toUpperCase()+" overvoltage");
  if(b.under) return stop(s,b.under,b.under.toUpperCase()+" below starting voltage",0,false,false);
  if(d.moisture>3) return stop(s,"fc","Wet flight controller");
  // Only regulated video draws from the virtual FC accessory budget.
  d.auxDose=dose(d.auxDose,d.railWatts/b.rail,h);
  if(d.auxDose>.08) return stop(s,"fc","Regulator overload");
  if(s.o.heatOn && d.vtx>110) return stop(s,"vtx","Video transmitter overheated");
  if(!idle && !b.controlOK && s.o.radioFree!==1)
    return stop(s,"fc",b.shared?"GPS and receiver share a port":"Receiver and radio mismatch",0,false,false);
  if(!idle && s.obstruction && s.outputs.some(v=>v>.01))
    return stop(s,"prop",s.obstruction,0,false);
  if(!s.o.heatOn) return;
  d.leadDose=dose(d.leadDose,s.amps/b.leadLimit,h);
  if(d.leadDose>.12) return stop(s,"pack","Power connector failure");
  // A hard pull sags the pack and heats it. Heat and repeated overload wear
  // the cells, raising resistance for good. Fire needs long abuse while hot.
  const overload=s.amps/(b.packLimit*(s.o.capacity/100));
  const cook=Math.max(0,d.pack-60)/25;
  const strain=Math.max(0,overload-1);
  if(s.o.damageOn && s.ledger && (cook||strain))
    s.onLoss?.("pack",0,h*(.0016*cook*cook+.0008*Math.min(4,strain*strain)));
  d.packDose=d.pack>88 ? d.packDose+h*((d.pack-88)/20)**2 : Math.max(0,d.packDose-h*.02);
  if(d.pack>130 || d.packDose>6) return stop(s,"pack","Pack overheated");
  if(!idle){
    for(let i=0;i<4;i++){
      const motor=p.motor, nominal=4.2*motor.cells;
      const load=Math.abs(d.torque[i])*motor.kv*(Math.PI/30);
      // Ideal torque constant in SI is 60/(2*pi*KV). Include acceleration.
      const overdrive=s.outputs[s.rotors?.channel[i] ?? i]*s.volts/nominal;
      // Motors tolerate their one-minute current. Above it the winding cooks
      // in proportion to the extra I². Overvoltage is far less forgiving.
      const excess=(load/s.loss.amps)**2-1;
      d.motorDose[i]=overdrive>1.02 ? dose(d.motorDose[i],overdrive,h) :
        Math.max(0,d.motorDose[i]+h*(excess>0 ? .03*Math.min(excess,6) : -.05));
      if(d.temp[i]>142 || d.motorDose[i]>.55)
        return stop(s,"motor",["FL","FR","RR","RL"][i]+" motor burnout",i);
      d.bridgeDose[i]=dose(d.bridgeDose[i],d.rotorPower[i]/(s.volts*p.esc.current),h);
      if(d.esc>128 || d.bridgeDose[i]>.3) return stop(s,"esc","ESC overload",i);
    }
  }
}
