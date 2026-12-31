// Local game coordinates only. X east, -Z north, Y up.
import { plan } from "./return-profile.js";
import { scan } from "./return-map.js";
import { Receiver, skyMask, policy, family } from "./navigation.js";
const clamp = (x, max) => Math.max(-max, Math.min(max, x));
const arrows = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];
export class HomeFlight {
  constructor(sim, ground, mask = skyMask(ground), hot = false, boxes=[], trees=[]) {
    this.rx = new Receiver(mask, hot);
    this.zero = null;
    this.sim = sim;
    this.ground = ground;
    this.boxes = boxes;
    this.trees = trees;
    this.peak = 0;
    this.phase = "";
    this.next = 0;
    this.fix = null;
    this.command = {};
    this.sample();
  }
  get installed() {
    return !!this.sim.hw?.p.gps.g;
  }
  get dual() {
    return this.sim.hw?.p.gps.hz === 10;
  }
  get ready() {
    const s = this.sim,
      p = policy(s.o);
    return (
      !!this.fix &&
      this.rx.sats >= p.min &&
      (s.o.altTune?.family !== "ap" || this.rx.hdop <= p.hdop / 100)
    );
  }
  get blocked() {
    return this.installed && policy(this.sim.o).require && !this.ready;
  }
  sample() {
    const { p, origin, v, t, ext, powertrain } = this.sim;
    this.peak=Math.max(this.peak,p.y-origin.y);
    const now = t + powertrain.idleTime;
    this.rx.sample(this.sim, now);
    this.sim.satCount = this.rx.sats;
    this.sim.hdop = this.rx.hdop;
    this.sim.vdop = this.rx.vdop;
    this.sim.pdop = this.rx.pdop;
    const ap = ext?.f === "ap",
      fix = ap ? ext.nav.fix : null;
    if (!this.rx.locked || (ap && !fix)) {
      this.fix = null;
      this.next = now;
      this.sim.homeFix = null;
      return;
    }
    if (now + 1e-9 < this.next && this.fix) return;
    const hz = Math.min(this.sim.hw.p.gps.hz, ext?.c.gps_update_rate_hz ?? Infinity);
    // Preserve fractional ticks, including at rates that do not divide 480.
    const period = 1 / hz;
    this.next = (this.fix && now - this.next < period ? this.next : now) + period;
    const pos = fix ?? {
      east: p.x - origin.x,
      north: origin.z - p.z,
      height: p.y - origin.y,
      ve: v.x,
      vn: -v.z,
      up: v.y,
    };
    // Slowly varying correlated position error. Relative position cancels
    // common offset at the mat. Multipath is only a proxy.
    const sigma = (this.dual ? 0.45 : 0.65) * Math.min(5, this.rx.hdop);
    const reflection=(this.sim.reflection??0)*sigma*(this.dual?.6:1.2);
    const biasX = reflection*(this.sim.reflectX??0)*Math.sin(now*.37)+sigma * Math.sin(now * 0.13),
      biasZ = reflection*(this.sim.reflectZ??0)*Math.cos(now*.37)+sigma * Math.cos(now * 0.17);
    const biasY = (this.dual ? 0.45 : 0.65) * Math.min(5, this.rx.vdop) *
      Math.sin(now * 0.11);
    this.zero ??= [biasX, biasZ, biasY];
    const east = pos.east + biasX - this.zero[0],
      north = pos.north + biasZ - this.zero[1];
    this.fix = {
      ...pos,
      height: pos.height + biasY - this.zero[2],
      east,
      north,
      distance: Math.hypot(east, north),
      speed: Math.hypot(pos.ve, pos.vn),
    };
    this.sim.homeFix = this.fix;
  }
  label() {
    const f = this.fix;
    if (this.sim.ledger?.gps?.[0]>=1) return "GPS damaged · Repair in Shop";
    if (this.sim.hw?.build.gpsOff && this.installed) return "GPS port unavailable";
    if (!this.installed) return "Fit GPS in Shop → Control";
    if (!f)
      return this.sim.weather.indoor
        ? "GPS · Indoors"
        : "SAT " + this.rx.sats + " · No fix";
    if (!this.ready) return "SAT " + this.rx.sats + " · Weak fix";
    const angle = Math.atan2(-f.east, -f.north) + this.sim.heading.y;
    const arrow =
      f.distance < 1
        ? "●"
        : arrows[(Math.round((angle * 4) / Math.PI) + 16) % 8];
    return (
      (this.phase || "SAT " + this.rx.sats) +
      "  " +
      arrow +
      " " +
      Math.round(f.distance) +
      " m" +
      (this.dual ? " · " + f.speed.toFixed(1) + " m/s" : "")
    );
  }
  start() {
    this.sample();
    if (!this.ready || this.sim.crashStopped || !this.sim.powered) return false;
    const { origin, p } = this.sim;
    this.route=plan(family(this.sim.o),policy(this.sim.o).return,
      p.y-origin.y,this.peak,this.fix.distance);
    const map=scan(p,origin,this.ground,this.boxes,this.trees);
    const top=Math.max(origin.y+this.route.height,map.top);
    this.reason="";
    if(this.sim.heightLimit!=null&&top>this.sim.heightLimit-.5){
      this.reason="Return path above climb limit · Take control";
      return false;
    }
    if(map.blocked||top>(this.ground.ceiling??980)-10||top>=map.ceiling-.5){
      this.reason="Return path blocked · Take control";
      return false;
    }
    this.map=map;
    this.top=top;
    this.arrival=null;
    this.anchorX=this.fix.east;
    this.anchorZ=-this.fix.north;
    this.phase = "Climb";
    this.nextCommand = 0;
    this.ix = this.iz = 0;
    this.until =
      this.sim.t +
      60 +
      this.fix.distance / Math.min(3,this.route.speed*.5) +
      2 * (top - Math.min(origin.y, p.y)) / Math.min(1,this.route.up,this.route.down,this.route.land) +
      this.route.wait;
    return true;
  }
  stop() {
    this.phase = "";
    const q = this.sim.receiver;
    q.samples.length = 0;
    q.last = {};
  }
  // Use Level inputs through the existing flight model. No pose edits or
  // forced motor speeds. The inner loop remains the pilot's chosen tune.
  update() {
    this.sample();
    const { t, p, origin, v, heading, crashStopped, powered } = this.sim;
    if (!this.phase) return;
    if (
      !this.ready ||
      crashStopped ||
      !powered ||
      (t > this.until && this.phase !== "Home")
    ) {
      this.stop();
      return;
    }
    if (t < this.nextCommand) return;
    this.nextCommand = t + 0.04;
    const { east,north,distance,speed }=this.fix, r=this.route;
    const y=p.y-origin.y;
    const final=origin.y+r.final;
    const waiting=this.phase==="Climb" && p.y<this.top-.6;
    const climbing=waiting && (r.first || p.y<this.map.top-.6);
    if(!waiting) {
      if(this.phase==="Climb") this.phase="Return";
    } else if(!climbing) this.phase="Return";
    if(this.phase==="Return" && distance<1.6 && speed<1.2) {
      this.arrival??=t;
      if(t-this.arrival>=r.wait) this.phase="Descend";
    }
    if(this.phase==="Descend" && distance<1.6 && Math.abs(p.y-final)<.45 && Math.abs(v.y)<.8)
      this.phase="Home";
    if((this.phase==="Home" || this.phase==="Descend") && distance>4){
      this.phase="Return"; this.arrival=null;
    }
    const high=this.phase==="Climb" || this.phase==="Return";
    let target=high?this.top:final;
    // The origin already includes the contact radius. Ask for a gentle
    // crossing of that plane so the ordinary ground contact ends the flight.
    if (!high && !r.final && distance < 1.6 && p.y < final + .5) target -= .12;
    if(!climbing && high && r.descent>0 && distance<r.descent) {
      const path=final+(this.top-final)*(distance/r.descent);
      target=Math.max(path, this.map.remaining(distance),final+1.5);
    }
    const blend=Math.max(0,Math.min(1,(y-r.low)/Math.max(.01,r.high-r.low)));
    const down=r.land+(r.down-r.land)*blend;
    const dx=climbing?this.anchorX-east:-east;
    const dz=climbing?this.anchorZ+north:north;
    const speedCap=Math.min(r.speed, Math.sqrt(4*Math.hypot(dx,dz)));
    const gain=Math.min(.64,speedCap/Math.max(.01,Math.hypot(dx,dz)));
    if(Math.hypot(dx,dz)<4){
      this.ix=clamp(this.ix+dx*.002,.16);
      this.iz=clamp(this.iz+dz*.002,.16);
    } else this.ix=this.iz=0;
    const x=dx*gain*.157-v.x*.117+this.ix;
    const z=dz*gain*.157-v.z*.117+this.iz;
    const c=Math.cos(heading.y),s=Math.sin(heading.y);
    const look=r.yaw===3 ? Math.atan2(v.x,-v.z) :
      Math.atan2(-east,-north)+(r.yaw===-1?Math.PI:0);
    const error=look+heading.y;
    const turn=r.yaw===0 || r.yaw===2 || distance<3 || (r.yaw===3&&speed<1)
      ? 0 : clamp(Math.atan2(Math.sin(error),Math.cos(error))*.29,.42);
    const dh=target-p.y;
    const vertical=Math.max(-down,Math.min(r.up,dh*.95));
    this.command={
      pitch:clamp(-s*x-c*z,.65),
      roll:clamp(c*x-s*z,.65),
      yaw:turn,
      lift:clamp(vertical/7,.98),
    };
  }
  step(input, info) {
    const sim = this.sim;
    if (this.installed || this.phase) this.update();
    const manual = sim.o.assist;
    if (this.phase) sim.o.assist = true;
    try {
      sim.step(
        this.phase ? this.command : input,
        sim.water ? info.floor : Math.max(info.floor, 0),
        info.ceiling,
        info.wall,
        info.wx,
        info.wz,
      );
    } finally {
      sim.o.assist = manual;
    }
  }
}
