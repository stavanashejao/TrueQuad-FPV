import * as T from "three";
import { lightingGLSL } from "./surfaces.js";

// The shared vertex buffer encodes a branching topology, not a finished tree.
// Each instance grows a different 3D skeleton. Rings wrap a tapering trunk,
// woody limbs and compound sprays with a closed cross section.
export function skeleton(tier) {
  const pos = [],
    ring = [],
    uv = [],
    index = [];
  function vertex(branch, twig, t, side, up, u, v) {
    pos.push(branch, twig, t);
    ring.push(side, up);
    uv.push(u, v);
    return pos.length / 3 - 1;
  }
  function tube(branch, twig, sections, sides) {
    let previous;
    for (let [t, r] of sections) {
      let start = pos.length / 3;
      for (let i = 0; i <= sides; i++) {
        const f = i / sides,
          a = f * Math.PI * 2;
        vertex(branch, twig, t, r * Math.cos(a), r * Math.sin(a), f, t);
        if (previous !== undefined && i !== 0) {
          // Do not submit the collapsed half of a conical cap.
          if (r !== 0)
            index.push(previous + i - 1, start + i - 1, start + i);
          if (ring[2 * previous] !== 0) index.push(previous + i - 1, start + i, previous + i);
        }
      }
      previous = start;
    }
  }
  function shoot(branch, twig, sides) {
    if (twig > 0) {
      // A ridged, upswept spray. The central rib and the two needle rows
      // occupy different planes all the way along the twig.
      let previous;
      for (let t of [0, 0.53, 1]) {
        let start = pos.length / 3;
        for (let i = -1; i <= 1; i++) {
          vertex(
            branch,
            twig,
            t,
            i,
            0.39 * Math.abs(i) + 0.77 * t * t,
            (i + 1) / 2,
            t,
          );
          if (previous !== undefined && i !== -1)
            index.push(
              previous + i,
              start + i,
              start + i + 1,
              previous + i,
              start + i + 1,
              previous + i + 1,
            );
        }
        previous = start;
      }
      return;
    }
    const base = vertex(branch, twig, 0, 0, 0, 0.5, 0);
    const tip = vertex(branch, twig, 1, 0, 0, 0.5, 1);
    for (let i = 0; i <= sides; i++) {
      const f = i / sides,
        a = f * Math.PI * 2;
      const k = vertex(branch, twig, 0.46, Math.cos(a), Math.sin(a), f, 0.46);
      if (i) index.push(base, k - 1, k, tip, k, k - 1);
    }
  }
  if (tier === -1) {
    tube(
      -1,
      0,
      [
        [-0.05, 1.1],
        [0.5, 0.5],
      ],
      3,
    );
    for (let j = 0; j < 4; j++)
      tube(
        -2,
        j,
        [
          [0.1 + j * 0.2, 1],
          [0.42 + j * 0.2, 0],
        ],
        4,
      );
  } else if (tier === 0) {
    tube(
      -1,
      0,
      [
        [-0.12, 1.29],
        [0.48, 0.68],
        [1, 0.036],
      ],
      5,
    );
    // The part of the crown furthest in shadow stays present at all distances.
    for (let j = 0; j < 4; j++) {
      const y = 0.095 + j * 0.201;
      tube(
        -2,
        j,
        [
          [y + 0.055, 0],
          [y, 1],
          [y + 0.29, 0],
        ],
        5,
      );
    }
  } else if (tier === 1) {
    for (let j = 0; j < 48; j++) shoot(j, 0, 4);
  } else {
    for (let j = 0; j < 48; j++) {
      tube(
        j,
        -1,
        [
          [0, 1],
          [0.46, 0.58],
          [1, 0.035],
        ],
        4,
      );
      for (let k = 1; k <= 8; k++) shoot(j, k, 4);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("section", new T.Float32BufferAttribute(ring, 2));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

export const botanicalVS = `
attribute vec2 section;
uniform vec2 breeze;
uniform vec4 rotorFlow;
uniform float clock,reach;
varying vec3 world;
varying vec3 tint;
varying vec2 leaflet;
varying float bark;
varying float cavity;
varying float tips;
float hash(float n){vec3 u=fract(vec3(n)*vec3(.1031,.103,.0973));u+=dot(u,u.yzx+33.33);return fract((u.x+u.y)*u.z);}
vec3 polar(float a){return vec3(cos(a),0.,sin(a));}
void main(){
 vec3 root=instanceMatrix[3].xyz;
 float h=instanceMatrix[1].y;
 float key=instanceMatrix[0].x;
 float width=instanceMatrix[2].z;
 float i=position.x,j=position.y,t=position.z;
 float bush=step(h,3.49);
 // Entire shoots collapse to a point outside these exact shader radii.
 // Reject before expensive hashing, turbulence and trig in the swept margin.
 if(i>=0.){
   vec3 delta=cameraPosition-root-vec3(0.,.47*h,0.);
   float limit=reach*(j==0.?1.:.225);
   if(dot(delta,delta)>limit*limit){gl_Position=vec4(2.,2.,2.,1.);return;}
 }
 float k=key+i*13.721;
 float taper=.45+.41*hash(key+8.3);
 float a=key+i*2.39996+(hash(k)-.5)*.98;
 vec3 radial=polar(a),side=vec3(-radial.z,0.,radial.x);
 vec3 up=vec3(0.,1.,0.);
 float range=distance(cameraPosition,root+up*.47*h);
 float branchDetail=1.-smoothstep(reach*.68,reach,range);
 float twigDetail=1.-smoothstep(reach*.152,reach*.225,range);
 float stage=clamp((i+hash(k+51.)*2.-.5)/48.,.01,.992);
 vec3 p;
 float rim=length(section);
 bark=0.;
 if(i<-.5){
  if(i<-1.5){
    float layer=.095+.201*j;
    float radius=width*pow(1.-layer,taper)*(.68+.35*hash(k+j))*(1.-branchDetail*.78);
    vec2 R=section*radius;
    float c=cos(key+j*.931),s=sin(key+j*.931);
    R=mat2(c,s,-s,c)*R;
    float irregular=hash(dot(section,vec2(3.71,7.39))+key+j*18.);
    p=vec3(R.x,t+.097*(irregular-.59)*rim,R.y);
    p.xz*=.86+.33*irregular;
    p.y=mix(p.y,p.y*.86,bush);
  }else{
    bark=1.;
    p=vec3(section.x*(.008+.008*hash(key)),t,section.y*(.008+.008*hash(key)));
  }
 }else{
  float y=.148+.843*stage;
  float scale=pow(1.-stage,taper);
  float span=width*scale*(.79+.48*hash(k+32.));
  float droop=span*(.27+hash(k+13.)*.47-.54*stage);
  if(bush>.5){
    span=width*(.46+.5*hash(k+9.));
    y=.14+.33*stage;droop=-.18-.27*hash(k+17.);
  }
  float u=t;
  float twig=step(.5,j);
  float q=hash(k+j*2.55);
  float signSide=mod(j,2.)*2.-1.;
  float joint=.16+.071*j;
  float subLength=span*(.52+.4*q)*(1.-.65*joint)*twigDetail;
  float br=branchDetail;
  if(j<-.5){bark=1.;br=twigDetail;}
  if(twig>.5){u=joint;br=twigDetail;}
  p=up*(y-droop*u)+radial*(u*span)+side*((hash(k+2.)-.5)*u*span*.22);
  float boughRadius=(.32+.18*hash(k+25.))*span+.012;
  float radius=boughRadius*(.89-.63*twigDetail);
  if(twig>.5){
   vec3 towards=normalize(side*signSide+radial*.9+up*(q-.19));
   p+=towards*t*subLength;
   radius=subLength*(.43+.14*hash(k+j*3.7));
   side=normalize(cross(up,towards));
  }
  if(bark>.5)radius=.0028+.0033*scale;
  p+=radius*(side*section.x+up*section.y*.74);
  // Grow higher orders continuously. Their joints stay attached even in gusts.
  p=mix(vec3(0.,y,0.),p,br);
  p.y+=sin(clock*3.17+k+dot(root.xz,vec2(.143,.081)))*min(length(breeze),10.)*.004*length(p.xz);
 }
 float height=max(0.,p.y);
 float phase=dot(root.xz,vec2(.051,.024))-clock*1.72;
 float gust=.59+.27*sin(phase)+.14*sin(clock*3.12+key);
 p.xz+=(vec2(hash(key+22.),hash(key+7.))-.5)*height*height*.125;
 p.xz+=clamp(breeze,vec2(-12.),vec2(12.))*gust*height*height*(.0045+.019*bush);
 world=root+p*h;
 vec3 offset=world-rotorFlow.xyz;
 offset.xz-=clamp(breeze,vec2(-8.),vec2(8.))*clamp(-offset.y,0.,3.)*.06;
 float spread=.35+.3*max(0.,-offset.y);
 float blast=rotorFlow.w*(1.-smoothstep(0.,3.,-offset.y))*step(offset.y,0.)*(1.-smoothstep(.1,spread,length(offset.xz)));
 world.xz+=offset.xz*inversesqrt(.01+dot(offset.xz,offset.xz))*blast*height*.14;
 tips=i>=0.&&j>.5?1.:0.;
 float tile=floor(hash(k+j*11.+1.)*15.999);
 leaflet=(vec2(mod(tile,4.),floor(tile*.25))+.02+.96*uv)/4.;
 if(tips>.5){
   vec2 twigUV=vec2(.5+.5*section.x,uv.y);
   leaflet=hash(k+j*3.)>.5?vec2(.30,.213)+vec2(.354,.39)*twigUV:vec2(.61,.166)+vec2(.369,.39)*twigUV;
 }
 tint=instanceColor*(.73+.48*height+.27*hash(k+10.));
 cavity=(i<-1.5?.71:.9)+.21*rim;
 gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;

export const botanicalFS =
  lightingGLSL +
  `
uniform sampler2D sprays,wood,twig,mask;
varying vec3 world,tint;
varying vec2 leaflet;
varying float bark,cavity,tips;
void main(){
 vec3 N=normalize(cross(dFdx(world),dFdy(world)));
 vec4 leaf;
 if(tips<.5 && bark<.5) leaf=texture2D(sprays,leaflet,-1.1);
 else leaf=vec4(1.);
 if(tips>.5)leaf=vec4(texture2D(twig,leaflet,-1.75).rgb*vec3(.79,1.,1.09),texture2D(mask,leaflet,-1.65).r);
 vec3 c=pow(leaf.rgb,vec3(.81))*tint*cavity;
 if(bark>.5){
   vec2 coord=vec2(world.x+.713*world.z,world.y*.155);
   c=texture2D(wood,coord*vec2(.91,2.7)).rgb*vec3(.86,.75,.65);
 }else if(leaf.a<(tips>.5?.34:.59))discard;
 float light=dot(sun,N)*.34+.55;
 float ao=mix(.76,1.,.5+.5*N.y);
 vec3 lit=ambientC*(.18+ao)+directC*(.065+.93*light*light)*sunlight(world+vec3(0.,1.3,0.));
 // Backlit tips transmit warmer light at grazing angles.
 float rim=max(0.,dot(normalize(world-cameraPosition),sun));
 float scatter=(1.-bark)*(.35+.65*tips)*rim*rim*(1.-mist);
 lit+=directC*vec3(.52,.46,.16)*scatter;
 if(rain<.001){gl_FragColor=vec4(air(c*lit,world),1.);return;}
 float fiber=clamp(dot(c,vec3(.22,.68,.10)),0.,1.);
 float rough=clamp(mix(.39+.26*fiber,.91-.23*fiber,bark)-rain*(.19+.2*fiber),.12,.98);
 float gloss=pow(max(0.,dot(normalize(cameraPosition-world),reflect(-sun,N))),mix(80.,6.,rough));
 gl_FragColor=vec4(air(c*lit*(1.-.12*rain)+directC*gloss*rain*(1.-rough)*.34,world),1.);
}`;
