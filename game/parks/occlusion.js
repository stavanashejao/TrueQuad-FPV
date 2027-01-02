import * as T from "three";
import { fullScreen } from "./film-light.js";
import { patchGLSL } from "./materials.js";

// Standing water on level ground. The ground materials and the reflection
// pass call this one function so that a mirror never leaves its puddle.
export const puddleGLSL = `
#ifndef PUDDLES
#define PUDDLES
float puddle(vec2 p,float amount){
 if(amount<=.001)return 0.;
 float n=.64*groundPatch(p*.29)+.36*groundPatch(p*.97+7.);
 // A damp floor only darkens. Water stands after real rain.
 float level=.9-.32*amount;
 return smoothstep(level-.035,level+.05,n);
}
#endif
`;

const depthGLSL = `
 uniform sampler2D depthMap;
 uniform vec4 lens;
 float viewDepth(vec2 p){
  float z=textureLod(depthMap,p,0.).r;
  return lens.z*lens.w/(lens.w-z*(lens.w-lens.z));
 }
 vec3 place(vec2 p,float d){return vec3((2.*p-1.)*lens.xy*d,-d);}
 // Use the flatter of two one-sided slopes. Silhouettes keep a clean normal.
 vec3 facing(vec2 p,vec3 P,vec2 e){
  vec3 l=P-place(p-vec2(e.x,0.),viewDepth(p-vec2(e.x,0.)));
  vec3 r=place(p+vec2(e.x,0.),viewDepth(p+vec2(e.x,0.)))-P;
  vec3 b=P-place(p-vec2(0.,e.y),viewDepth(p-vec2(0.,e.y)));
  vec3 t=place(p+vec2(0.,e.y),viewDepth(p+vec2(0.,e.y)))-P;
  return normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(b.z)<abs(t.z)?b:t));
 }
`;
export const packedDepth = `
 float logDepth(float d){return log2(1.+d)/13.3;}
`;

// Half-size screen-space obscurance from the lens depth texture. Four phases
// of a small spiral repeat over 2x2 pixels, and the depth-aware read in the
// lens shader averages exactly those four. No history, nothing to ghost.
function contact(samples) {
  return new T.ShaderMaterial({
    defines: { TAPS: samples },
    uniforms: {
      depthMap: { value: null },
      pixel: { value: new T.Vector2() },
      lens: { value: new T.Vector4() },
    },
    vertexShader: fullScreen,
    fragmentShader: `varying vec2 v;uniform vec2 pixel;${depthGLSL}${packedDepth}
 void main(){
  // Stand on exact texel centres. A half-size pixel centre falls between four
  // depth texels, and on flat ground that half step would read as a ridge.
  vec2 p=(2.*floor(gl_FragCoord.xy)+.5)*pixel;
  float d=viewDepth(p),k=logDepth(d)*255.;
  vec2 stored=vec2(floor(k)/255.,fract(k));
  if(d>190.||d<.16){gl_FragColor=vec4(1.,stored,1.);return;}
  vec3 P=place(p,d),N=facing(p,P,pixel);
  float reach=.55+min(3.1,.034*d);
  float spread=min(.16,reach/(2.*lens.y*d));
  vec2 tile=mod(floor(gl_FragCoord.xy),2.);
  float phase=(tile.x+2.*tile.y+.5)*1.5708/float(TAPS)*4.;
  // Depth is stored in steps that grow with the square of distance, and a
  // texel covers more ground at a grazing angle. Ignore relief below both.
  float grazing=max(.06,dot(N,-normalize(P)));
  float slack=.006+d*d*3.2e-6/lens.z*.04+d*pixel.y*lens.y*1.4/sqrt(grazing);
  float sum=0.;
  for(int i=0;i<TAPS;i++){
   float f=(float(i)+.25+.25*(tile.x+2.*tile.y))/float(TAPS);
   float a=float(i)*2.4+phase;
   vec2 q=p+vec2(cos(a)*lens.y/lens.x,sin(a))*spread*f;
   q=(floor(q/pixel)+.5)*pixel;
   vec3 w=place(q,viewDepth(q))-P;
   float m=length(w);
   float fall=max(0.,1.-m*m/(reach*reach));
   sum+=max(0.,(dot(w,N)-slack)/max(.02,m)-.1)*fall;
  }
  float ao=1.-min(.8,2.3*sum/float(TAPS));
  ao=mix(1.,ao,(1.-smoothstep(110.,190.,d))*smoothstep(.16,.5,d));
  gl_FragColor=vec4(ao,stored,1.);
 }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

// March the reflected ray through the same depth texture. Only flat wet or
// polished ground takes part. A miss keeps the sky already in the material.
function reflection() {
  return new T.ShaderMaterial({
    uniforms: {
      photo: { value: null },
      depthMap: { value: null },
      pixel: { value: new T.Vector2() },
      lens: { value: new T.Vector4() },
      upward: { value: new T.Vector3() },
      toWorld: { value: new T.Matrix4() },
      gloss: { value: new T.Vector2() },
    },
    vertexShader: fullScreen,
    fragmentShader: `varying vec2 v;uniform vec2 pixel,gloss;uniform sampler2D photo;
 uniform vec3 upward;uniform mat4 toWorld;${depthGLSL}${patchGLSL}${puddleGLSL}
 void main(){
  gl_FragColor=vec4(0.);
  vec2 p=(2.*floor(gl_FragCoord.xy)+.5)*pixel;
  float d=viewDepth(p);
  if(d>75.||d<.2)return;
  vec3 P=place(p,d),N=facing(p,P,pixel);
  float level=smoothstep(.955,.992,dot(N,upward));
  if(level<=0.)return;
  vec2 site=(toWorld*vec4(P,1.)).xz;
  float wet=max(puddle(site,gloss.x),max(gloss.y,.14*gloss.x))*level;
  if(wet<.02)return;
  vec3 eye=normalize(P);
  float speck=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  vec3 R=reflect(eye,normalize(upward+.012*(1.6-wet)*(vec3(speck,fract(speck*7.3),fract(speck*3.1))-.5)));
  // Thin lamps and rails need short steps near the ground. A little jitter
  // hides the step pattern without tearing the edge of a reflection.
  float stride=.1+.016*d,t=stride*(.5+.3*speck),found=0.;
  vec2 hit=v;
  for(int i=0;i<22;i++){
   t+=stride;stride*=1.19;
   vec3 q=P+R*t;
   if(q.z>-.05)break;
   vec2 s=.5-.5*q.xy/(q.z*lens.xy);
   if(s.x<=0.||s.y<=0.||s.x>=1.||s.y>=1.)break;
   float gap=-q.z-viewDepth(s);
   if(gap>.015&&gap<stride*1.5+.2){
    // Close in on the crossing. Coarse steps alone leave a ragged edge.
    float a=t-stride/1.19,b=t;
    for(int j=0;j<4;j++){
     float m=.5*(a+b);
     vec3 w=P+R*m;
     vec2 k=.5-.5*w.xy/(w.z*lens.xy);
     if(-w.z-viewDepth(k)>0.){b=m;s=k;}else a=m;
    }
    hit=s;found=1.-smoothstep(18.,40.,b);break;
   }
  }
  if(found<=0.)return;
  vec2 rim=smoothstep(vec2(0.),vec2(.09),min(hit,1.-hit));
  float fresnel=.05+.95*pow(1.-clamp(dot(-eye,upward),0.,1.),4.2);
  vec3 c=textureLod(photo,hit,0.).rgb;
  gl_FragColor=vec4(sqrt(min(c,4.)*.25),min(1.,fresnel*1.25)*found*wet*rim.x*rim.y*(1.-smoothstep(45.,75.,d)));
 }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export function groundContact(source, samples) {
  const shade = contact(samples);
  const options = {
    depthBuffer: false,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  };
  const target = new T.WebGLRenderTarget(1, 1, options);
  let mirror, image;
  const near = new T.Vector4();
  return {
    target,
    material: shade,
    get image() {
      return image;
    },
    get mirror() {
      return mirror;
    },
    update(eye, width, height, depth) {
      const w = Math.ceil(width / 2),
        h = Math.ceil(height / 2);
      target.setSize(w, h);
      const k = Math.tan((eye.fov * Math.PI) / 360) / (eye.zoom || 1);
      near.set(k * eye.aspect, k, eye.near, eye.far);
      const u = shade.uniforms;
      u.depthMap.value = depth;
      u.pixel.value.set(1 / width, 1 / height);
      u.lens.value.copy(near);
    },
    // Allocate the mirror only in parks and weather that can show one.
    wet(eye, width, height, gloss) {
      if (!gloss || gloss.x + gloss.y < 0.02) return null;
      if (!mirror) {
        mirror = reflection();
        image = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
      }
      image.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
      const u = mirror.uniforms;
      u.photo.value = source.texture;
      u.depthMap.value = source.depthTexture;
      u.pixel.value.set(1 / width, 1 / height);
      u.lens.value.copy(near);
      u.toWorld.value.copy(eye.matrixWorld);
      u.upward.value
        .set(0, 1, 0)
        .transformDirection(eye.matrixWorldInverse);
      u.gloss.value.copy(gloss);
      return mirror;
    },
    dispose() {
      shade.dispose();
      target.dispose();
      mirror?.dispose();
      image?.dispose();
    },
  };
}
