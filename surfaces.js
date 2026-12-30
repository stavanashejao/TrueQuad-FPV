import learnedDetail from "./intelligence/detail.json" with { type: "json" };
// Texture colors here are display-referred, including the aerial mosaics.
// Keep the sky, reflected lighting, terrain and water in that same space.
export const lightingGLSL = `
uniform vec3 sun, fogC, directC, ambientC;
uniform float mist, clock, rain, dynamicSky;
uniform vec3 skyTint;
uniform float vibrance, fastShadow,lowLight;
// Display-space vibrance with restrained highlights. Good separation at
// speed without a full-screen offscreen filter or recoloring the HUD.
vec3 finishColor(vec3 c){
 // Raise shadow detail in the camera response without lifting black or the HUD.
 if(lowLight>0.)c=mix(c,sqrt(max(c,vec3(0.))),.59*lowLight);
 float y=dot(c,vec3(.2126,.7152,.0722));
 float range=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
 float amount=vibrance*(1.-.6*smoothstep(.25,.85,range))*(1.-.44*lowLight);
 vec3 vivid=c+(c-vec3(y))*(.54*amount);
 vivid+=(vivid-.37)*(.105*amount)+.021*amount;
 return clamp(vivid,0.,1.);
}
uniform vec2 breeze;
uniform highp sampler2DShadow shadeMap;
uniform mat4 shadowVP;
uniform float texel;
float sunlight(vec3 world){
 if(texel<=0.)return 1.;
 vec3 q=(shadowVP*vec4(world,1.)).xyz*.5+.5;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>.498)return 1.;
 // Hardware comparison filtering blends neighboring visibility values,
 // avoiding steps from nearest-depth samples on a low pass.
 float visibility=0.;
 float bias=.00036+texel*.41;
 if(fastShadow>.5){
  float sampleDepth=texture(shadeMap,vec3(q.xy,q.z-bias));
  return mix(sampleDepth,1.,smoothstep(.45,.495,edge));
 }
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec2 offset=vec2(float(i),float(j));
  visibility+=texture(shadeMap,vec3(q.xy+texel*mat2(.8,.37,-.37,.8)*offset,q.z-bias));
 }
 return mix(visibility/9.,1.,smoothstep(.45,.495,edge));
}
vec3 air(vec3 color,vec3 pos){
 vec3 delta=pos-cameraPosition;
 float d=length(delta);
 float glow=pow(max(dot(normalize(delta),sun),0.),6.);
 float low=exp(-max(0.,pos.y+abs(cameraPosition.y))*.002);
 float thickness=.00023+.00018*low+.00015*glow+mist*(.0013+.0028*low);
 vec3 tint=mix(fogC,vec3(1.,.846,.645),.46*glow*(1.-mist)*mix(1.,directC.r,dynamicSky));
 return finishColor(mix(color,tint,1.-exp(-d*thickness)));
}`;
export const skySource = `
uniform sampler2D sky;
uniform float offset;
vec3 panorama(vec3 dir){
 vec2 uv=vec2(atan(dir.z,dir.x)/6.283185+offset,.5+asin(clamp(dir.y,-1.,1.))/3.141593);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 dx.x-=round(dx.x);dy.x-=round(dy.x);
 vec3 col=textureGrad(sky,uv,dx,dy).rgb;
 col+=vec3(1.,.74,.42)*(.09*pow(max(dot(sun,dir),0.),55.)+.09*pow(max(dot(sun,dir),0.),2100.));
 return mix(col*skyTint,fogC,clamp(.8*mist+.49*exp(-max(0.,dir.y)*12.),0.,1.));
}`;
export const groundVS = `
varying vec3 pos,n;
varying float shade;
attribute float shadow;
void main(){
#ifdef INSTANCED_ROCK
 pos=(instanceMatrix*vec4(position,1.)).xyz;
 n=normalize(transpose(inverse(mat3(instanceMatrix)))*normal);
 shade=1.;
#elif defined(STACK)
 pos=position;n=normal;shade=1.;
#else
 pos=position;n=normal;shade=shadow;
#endif
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
export const groundFS =
  lightingGLSL +
  `
varying vec3 pos,n;
varying float shade;
uniform sampler2D gravel,rock,sand,aerial,horizon,leafFloor;
uniform float extent;
uniform int biome;

vec3 crag(vec3 p,vec3 w){
 return texture2D(rock,p.zy).rgb*w.x+texture2D(rock,p.xy).rgb*w.z+texture2D(rock,p.xz).rgb*w.y;
}
// Screen derivatives recover a local surface gradient even at projection seams.
vec3 bumped(vec3 normal,vec3 p,float height){
 vec3 a=dFdx(p), b=dFdy(p);
 vec3 r1=cross(b,normal),r2=cross(normal,a);
 float det=dot(a,r1);
 vec3 grad=sign(det)*(r1*dFdx(height)+r2*dFdy(height));
 return normalize(normal*max(abs(det),1e-9)-grad);
}
void main(){
 if(pos.y<-.05)discard;
 float d=length(pos-cameraPosition);
 vec3 N=normalize(n);
 vec3 w=pow(abs(N),vec3(5.));
 w/=dot(w,vec3(1.));
 vec2 uv=pos.xz;
 float patchiness=texture2D(gravel,uv/91.).r-.45;
 vec3 fine=crag(pos*.247,w);
 // Reconstruct limited high-frequency luminance from adjacent mip levels.
 if(fastShadow<.5){
   vec3 p=pos*.247;
   vec3 low=texture2D(rock,p.yz,1.5).rgb*w.x+texture2D(rock,p.xy,1.5).rgb*w.z+texture2D(rock,p.xz,1.5).rgb*w.y;
   float band=dot(fine-low,vec3(.299,.587,.114));
   vec3 coefficients=vec3(${learnedDetail.join(",")});
   float gain=dot(coefficients,vec3(band,clamp(band,-.035,.035),clamp(band,-.09,.09)));
   fine=clamp(fine+clamp(gain,-.05,.05)*(1.-smoothstep(5.,40.,d)),0.,1.);
 }
 float grit=fine.g-.41;
 float bend=.45*sin(pos.x*.086)+.55*sin(pos.z*.055)+.24*patchiness+2.4*sin(pos.x*.021+pos.z*.003)+1.3*sin(pos.z*.038);
 vec3 macro=crag(pos*.00303,w);
 vec3 stratum=pos+vec3(0.,bend,0.)+3.1*(macro-.5);
 // Irregular rock bands wrap all three axes. Vary the coordinate field
 // continuously to avoid hard transitions or a checkerboard of repeats.
 float relief=(macro.r-.43)*1.14;
 stratum.y+=relief*1.65;
 vec3 largeRock=crag(stratum*vec3(.008,.011,.008),w);
 vec3 stone=crag(stratum*vec3(.037,.053,.037),w)*.43+fine*.26+largeRock*.31;
 stone*=.68+.59*largeRock.g;
 stone*=clamp(1.+relief*.76,.61,1.34);
 vec3 field=texture2D(gravel,uv/18.).rgb*.63+texture2D(gravel,mat2(.7,.71,-.71,.7)*uv*.178).rgb*.37;
 float nearDetail=1.-smoothstep(6.,41.,d);
 vec3 woodFloor=texture2D(leafFloor,uv*.48+vec2(bend,patchiness)*.053).rgb;
 field=mix(field,woodFloor*(biome==1?vec3(1.):vec3(1.,1.08,.84)),.69*nearDetail);
 vec3 beach=texture2D(sand,uv/8.3).rgb;
 float steepness=N.y+patchiness*.16+grit*.23;
 float stripe=sin(stratum.y*.72)+.44*sin(stratum.y*3.1);
 float meadow=smoothstep(.64,.92,steepness);
 float shore=1.-smoothstep(.1,biome==2?6.:2.1,pos.y+patchiness*2.);
 if(biome==1){
  stone*=vec3(1.06,.87,.78)*(.99+.075*stripe);
  field*=vec3(1.42,1.42,1.37);
  beach*=vec3(1.03,.82,.63);
 }else{
  stone*=vec3(.92,.96,1.)*(.99+.036*stripe);
  field*=vec3(.65,.87,.85)*(.91+patchiness*.8);
  beach*=vec3(.85,.86,.88);
 }
#if defined(INSTANCED_ROCK) || defined(STACK)
 meadow=0.;shore=0.;
#endif
 vec3 albedo=mix(stone,field,meadow);
 albedo=mix(albedo,beach,shore);
 float detail=grit*.48 + (field.g-.4)*.25*meadow+nearDetail*(woodFloor.g-.3)*.33*meadow;
#ifndef STONE_ONLY
 if(extent>0.){
  vec2 xy=uv/extent;
  vec3 photo=texture2D(aerial,vec2(xy.x+.5,.5-xy.y)).rgb;
  float coverage=(1.-smoothstep(.39,.495,max(abs(xy.x),abs(xy.y))));
  vec3 distancePhoto=texture2D(horizon,vec2(xy.x*.5+.5,.5-xy.y*.5)).rgb;
  photo=mix(distancePhoto,photo,coverage);
  coverage=1.-smoothstep(.83,.998,max(abs(xy.x),abs(xy.y)));
  float face=smoothstep(.22,.81,N.y);
  float influence=coverage*(.14+.78*face)*mix(.56,1.,smoothstep(0.,105.,d));
  photo=pow(photo,vec3(.84))*vec3(.89,.93,.95);
  if(biome==1)photo*=vec3(.99,.9,.83);
  if(biome==2)photo*=vec3(1.,.95,.84);
  photo*=1.+.47*(field.g-.32)*(1.-smoothstep(150.,540.,d))+.33*grit;
  albedo=mix(albedo,photo,influence*(1.-.73*shore));
 }
 if(biome==0){
  float line=extent>0.?1420.:294.;
  float snow=smoothstep(line,line+118.,pos.y+patchiness*166.+grit*158.+(N.y-.55)*212.);
  albedo=mix(albedo,vec3(.84,.867,.92)+grit*.18,snow*(extent>0.?.53:1.));
 }
#endif
 N=bumped(N,pos,detail*.086);
 float lit=min(mix(shade,1.,dynamicSky),mix(1.,sunlight(pos+N*1.15),.68));
 float cliff=1.-smoothstep(.09,.47,N.y);
 float direct=mix(max(dot(N,sun),0.),.27+.38*largeRock.r,.51*cliff)*lit;
 vec3 light=ambientC*(.74+.26*max(N.y,0.))+directC*(direct+.07);
 // Warm slopes, cool skylight and a rain-dependent specular lobe.
 light*=mix(vec3(1.),mix(vec3(.86,.99,1.10),vec3(1.095,1.024,.925),direct),vibrance);
 vec3 eye=normalize(cameraPosition-pos);
 float wetGlint=pow(max(0.,dot(reflect(-sun,N),eye)),16.)*rain*lit;
 float shadow=mix(.84,1.,lit);
 float wet=mix(.61,1.,smoothstep(.2,1.52,pos.y+grit));
 gl_FragColor=vec4(air(albedo*light*shadow*wet*(1.-rain*.19)*(1.+detail*.55)+directC*wetGlint*.25,pos),1.);
}`;
export const oceanFS =
  lightingGLSL +
  skySource +
  `
uniform vec3 base;
uniform sampler2D mirrorMap,seaFloor,noiseMap;
uniform mat4 mirrorVP;
uniform float reflecting,surf,gridSize;
uniform vec4 wash;
uniform vec2 speedXZ;
varying vec3 pos;
float bed(vec2 uv){
 // Match the two triangles in world.ground, including their shared diagonal.
 vec2 coord=uv/6.;
 if(gridSize!=505.)coord-=sign(uv)*max(abs(uv)-1152.,vec2(0.))/12.;
 vec2 grid=clamp(coord+(gridSize-1.)*.5,vec2(1.),vec2(gridSize-2.));
 vec2 f=fract(grid),i=(floor(grid)+.5)/gridSize;
 float s=1./gridSize;
 float a=texture2D(seaFloor,i).r,b=texture2D(seaFloor,i+vec2(s,0.)).r;
 float c=texture2D(seaFloor,i+vec2(0.,s)).r,d=texture2D(seaFloor,i+vec2(s)).r;
 return f.x+f.y<=1.?a+(b-a)*f.x+(c-a)*f.y:d+(c-d)*(1.-f.x)+(b-d)*(1.-f.y);
}
void main(){
 vec3 ray=normalize(pos-cameraPosition);
 float d=length(cameraPosition-pos);
 vec2 x=pos.xz;
 float depth=max(0.,-bed(x));
 float wind=clamp(length(breeze)*.136,0.,1.);
 vec2 u=normalize(vec2(.48,.11)+breeze);
 vec2 q=mat2(u.x,-u.y,u.y,u.x)*x;
 vec2 s=q-vec2(.53,.11)*clock*(.32+wind);
 vec2 large=texture2D(noiseMap,s*vec2(.024,.046)).rg-.5;
 vec2 small=texture2D(noiseMap,(q.yx+clock*.19)*vec2(.106,.19)).gr-.5;
 vec2 ripples=large+small*.52+.95*(texture2D(noiseMap,s*vec2(.0043,.0074)+large*.0018).gb-.5);
 ripples=mat2(u.x,u.y,-u.y,u.x)*ripples;
 float chop=(.043+.105*wind+.074*surf+.055*rain)*mix(1.,.52,smoothstep(15.,540.,d));
 vec2 slope=ripples*chop;
 vec2 away=x-wash.xy+speedXZ*.042;
 float radius=length(away);
 float agitation=wash.z*exp(-radius*1.14);
 slope+=normalize(away+.0001)*agitation*(sin(radius*28.-clock*19.)*.19+small.r*.27);
 float foamNoise=texture2D(noiseMap,x*.010-clock*.004).b;
 float swell=sin(depth*5.4+clock*1.85+large.x*3.+foamNoise);
 float shore=1.-smoothstep(.04,.56+surf*1.26,depth+foamNoise*.27+surf*large.r*.29);
 slope+=shore*swell*.05;
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 vec3 reflected=reflect(ray,normal);
 vec3 env=panorama(reflected);
 vec4 p=mirrorVP*vec4(pos,1.);
 vec2 uv=p.xy*.5/max(.001,p.w)+.5;
 // Fade toward the panorama outside a cached reflection instead of
 // stretching edge pixels during a fast roll.
 vec2 edge=abs(uv-.5);
 float coverage=(1.-smoothstep(.415,.495,max(edge.x,edge.y)))*step(.01,p.w);
 if(reflecting>.5)env=mix(env,texture2D(mirrorMap,clamp(uv+slope*.39,.002,.998)).rgb,coverage);
 float glint=max(dot(reflected,sun),0.);
 float fresnel=pow(clamp(1.-dot(normal,-ray),0.,1.),4.);
 float light=sunlight(pos);
 vec3 shallow=mix(base,base.r>base.g*.89?vec3(.53,.47,.31):vec3(.18,.72,.67),.65);
 vec3 bedColor=mix(shallow,base,1.-exp(-depth*.35));
 vec3 sea=bedColor*skyTint*(.68+.32*light)*(1.+large.x*.16);
 vec3 reflectedSky=env*(.92+.12*large.r);
 vec3 color=mix(sea,reflectedSky,.11+.82*fresnel);
 color+=light*directC*(.17*pow(glint,47.)+1.92*pow(glint,1240.))*(1.-mist);
 float foam=smoothstep(.39,.95,foamNoise+.31*swell+.19*shore)*shore*(1.-smoothstep(120.,710.,d));
 color=mix(color,skyTint*vec3(.87,.925,.92)*(.7+.28*light),min(1.,foam*(.31+surf*.71)+agitation*.24));
 gl_FragColor=vec4(air(color,pos),1.);
}`;
