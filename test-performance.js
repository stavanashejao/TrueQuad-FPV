import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { rig } from "./checks/flight-study.js";
import { craft, rotorPose } from "./craft.js";
import { impactDamage } from "./damage.js";
import { outputMW, videoSupply } from "./video-supply.js";
import { bufferDelay } from "./flight-camera.js";

test("Receiver buffering preserves forward motion during fades and recovery", () => {
  for (const hz of [60,120,480]) {
    let delay=0;
    for (const target of [38,0,29,0]) {
      for (let i=0;i<hz;i++) {
        const next=bufferDelay(delay,target,1/hz);
        const advance=1000/hz-(next-delay);
        assert.ok(advance>0.69*1000/hz && advance<1.21*1000/hz);
        delay=next;
      }
      assert.equal(delay,target);
    }
  }
});
test("Hardware limits, pit override and temporary 1S video loss", () => {
  const p={vtx:{id:"vtx-6"}};
  assert.equal(outputMW(p,{mw:800}),200);
  assert.equal(outputMW(p,{mw:1}),1);
  assert.equal(outputMW({vtx:{powers:[25,200,500]}},{mw:350}),200);
  const s={hw:{p},volts:2.79,f:{cells:1}},d={};
  videoSupply(s,d,.01);
  assert.ok(d.videoHold>0);
  s.volts=3.6;
  videoSupply(s,d,.1);
  assert.ok(d.videoHold>0);
  videoSupply(s,d,.3);
  assert.equal(d.videoHold,0);
});
test("Severe impact releases components once and tags original meshes", () => {
  const s=rig({frame:"frame-0"});
  s.v.set(-35,0,0);
  const normal=new Vector3(1,0,0);
  impactDamage(s,normal,s.v,s.w);
  const mesh=craft({...s.f,liveWear:true});
  rotorPose(mesh,s);
  for(const kind of ["camera","pack","esc","fc","vtx","arm","motor"]) {
    const pieces=s.fragments.filter(x=>x.kind===kind);
    assert.ok(pieces.length,kind);
    for(const part of pieces) assert.equal(mesh.userData.impacts.levels[part.slot],-1);
  }
  const count=s.fragments.length;
  impactDamage(s,normal,s.v,s.w);
  assert.equal(s.fragments.length,count);
});
