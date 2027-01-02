import { patchGLSL, radianceGLSL } from "./parks/materials.js";
import { cragGLSL } from "./parks/crag.js";
import {washGLSL} from "./parks/interaction.js";
import {groundingGLSL} from "./parks/grounding.js";
import learnedDetail from "./intelligence/detail.json" with { type: "json" };
// Texture colors here are display-referred, including the aerial mosaics.
// Keep the sky, reflected lighting, terrain and water in that same space.
export const lightingGLSL = `
uniform vec3 sun, fogC, directC, ambientC;
uniform float mist, clock, rain, dynamicSky, detailLevel;
uniform vec3 skyTint;
uniform float nightSky;
uniform vec2 cloudTravel;
uniform float cloudShade,wetness,valleyMist;
// Broken cumulus: soft-edged patches of shade that cross the land at the
// speed of the wind. The sun between them stays at full strength.
float cloudShadow(vec3 at){
 if(cloudShade<=0.)return 1.;
 vec2 p=at.xz+sun.xz*(540.-at.y)/max(.2,sun.y)-cloudTravel;
 vec2 a=p*.0052;
 a+=.35*vec2(sin(a.y*2.7+1.),sin(a.x*2.3));
 float n=sin(a.x+sin(a.y*1.6))*.5+sin(a.y*2.3-a.x)*.27+sin(a.x*4.1+a.y*3.3)*.12+sin(a.y*7.9-a.x*5.7)*.05;
 return 1.-cloudShade*smoothstep(.12,.42,n);
}
// Two broad wind-advected bands shared by sky and land. No additional
// textures or per-frame cloud meshes. Same clock as the weather director.
float cloudLayer(vec2 p){
 vec2 a=(p-cloudTravel)*.005;
 float density=sin(a.x+sin(a.y*1.6))*.28+sin(a.y*2.3-a.x)*.14+sin(a.x*3.4+a.y*2.1)*.09;
 return smoothstep(.32,.85,.32+density+.52*rain+.23*mist);
}
uniform float vibrance, fastShadow,lowLight,linearTarget;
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
 vivid=clamp(vivid,0.,linearTarget>.5?1.65:1.);
 // Only the main offscreen lens pass expects linear light. The mirror
 // texture and the canvas receive display-referred terrain and foliage.
 if(linearTarget>.5)return mix(vivid/12.92,pow((vivid+.055)/1.055,vec3(2.4)),step(vec3(.04045),vivid));
 return vivid;
}
uniform vec2 breeze;
uniform highp sampler2DShadow shadeMap;
uniform mat4 shadowVP;
uniform float texel;
float visibilityAt(vec3 world,bool simple){
 if(texel<=0.)return 1.;
 vec3 q=(shadowVP*vec4(world,1.)).xyz*.5+.5;
 float edge=max(abs(q.x-.5),abs(q.y-.5));
 if(edge>.498)return 1.;
 // Hardware comparison filtering blends neighboring visibility values,
 // avoiding steps from nearest-depth samples on a low pass.
 float visibility=0.;
 float bias=.00036+texel*.41;
 if(simple){
  float sampleDepth=texture(shadeMap,vec3(q.xy,q.z-bias));
  return mix(sampleDepth,1.,smoothstep(.45,.495,edge));
 }
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec2 offset=vec2(float(i),float(j));
  visibility+=texture(shadeMap,vec3(q.xy+texel*mat2(.8,.37,-.37,.8)*offset,q.z-bias));
 }
 return mix(visibility/9.,1.,smoothstep(.45,.495,edge));
}
float sunlight(vec3 world){return visibilityAt(world,fastShadow>.5)*cloudShadow(world);}
vec3 air(vec3 color,vec3 pos){
 vec3 delta=pos-cameraPosition;
 float d=length(delta);
 float glow=pow(max(dot(normalize(delta),sun),0.),6.);
 float low=exp(-max(0.,pos.y+abs(cameraPosition.y))*.002);
 // Integrate a low fog layer along the eye ray. A second lobe
 // accounts for forward scattering around the solar direction.
 float bank=exp(-abs(pos.y-74.)*.009)*(.64+.28*sin(pos.x*.008+pos.z*.004-clock*.055));
 float haze=(.1+.9*mist)*bank*(1.-exp(-d*.0015));
 // Morning mist settles in hollows and over water. Its density halves every
 // few metres of height, integrated exactly along the line of sight.
 if(valleyMist>.01){
  float h=9.+2.5*sin(pos.x*.011+clock*.03)+2.*sin(pos.z*.014-clock*.021);
  float up=max(-1.,cameraPosition.y)/h,down=max(-1.,pos.y)/h,dh=down-up;
  float column=abs(dh)<.02?exp(-up):(exp(-up)-exp(-down))/dh;
  haze+=valleyMist*1.9*(1.-exp(-d*.0052*max(0.,column)*(.8+.2*sin(pos.x*.031+pos.z*.023-clock*.05))));
 }
 float thickness=.00023+.00018*low+.00015*glow+mist*(.0013+.0028*low);
 vec3 tint=mix(fogC,vec3(1.,.846,.645),.46*glow*(1.-mist)*mix(1.,directC.r,dynamicSky));
 float shafts=0.;
 if(detailLevel>1.5 && texel>0. && glow>.3 && d<170.){
   vec3 span=delta*min(1.,68./max(.1,d));
   shafts=(visibilityAt(cameraPosition+span*.23,true)+visibilityAt(cameraPosition+span*.56,true)+visibilityAt(cameraPosition+span*.88,true))*.033;
 }
 tint+=directC*(.09*glow+.21*haze);
 return finishColor(mix(color,tint,1.-exp(-d*thickness-.68*haze))+directC*shafts*glow*(1.-exp(-d*.034)));
}`;
export const skySource = radianceGLSL + `
uniform sampler2D sky;
uniform float offset,aurora,skyMotion;
vec3 panorama(vec3 dir){
 vec2 uv=vec2(atan(dir.z,dir.x)/6.283185+offset,.5+asin(clamp(dir.y,-1.,1.))/3.141593);
 vec2 dx=dFdx(uv),dy=dFdy(uv);
 dx.x-=round(dx.x);dy.x-=round(dy.x);
 vec3 col=textureGrad(sky,uv,dx,dy).rgb;
 if(useRadiance>.5 && nightSky<.98) {
   vec3 radiance=skyEnergy(uv,dx,dy);
   float sunlit=max(0.,dot(dir,sun));
   float gold=(1.-smoothstep(.19,.62,sun.y))*(1.-mist);
   col=mix(col,sqrt(radiance/(.65+radiance)),.22*(1.-nightSky));
   col+=vec3(.22,.106,.028)*gold*pow(sunlit,9.)*(1.-rain);
 }
 if(dynamicSky>.5){
  float cloud=cloudLayer(cameraPosition.xz+dir.xz*540./max(.09,dir.y));
  float rim=pow(max(dot(dir,sun),0.),12.);
  col=mix(col,vec3(.84,.85,.89)+vec3(.21,.12,.04)*rim-.28*rain,cloud*(.35+.58*rain));
 }
 if(nightSky>0.){
    float cloud=dynamicSky>.5?cloudLayer(cameraPosition.xz+dir.xz*540./max(.09,dir.y)):0.;
    vec2 st=uv*vec2(860.,430.);
    vec2 cell=floor(st);
    vec3 key=fract(cell.xyx*vec3(.1031,.103,.0973));
    key+=dot(key,key.yzx+33.33);
    float star=step(.985,fract((key.x+key.y)*key.z));
    star*=1.-smoothstep(.08,.39,length(fract(st)-.5));
    vec3 moon=normalize(vec3(-sun.x,.53,-sun.z));
    float disc=smoothstep(.99984,.99993,dot(moon,dir));
    float dark=nightSky*(1.-cloud)*(1.-rain);
    if(dynamicSky>.5)col=mix(col,vec3(.065,.11,.25),nightSky);
    col+=(star*1.1+disc*1.8)*dark;
    // View-direction curtains have no panorama seam. Quiet mode freezes
    // the folds and omits meteors. Keep them behind the weather layer.
    float waveTime=clock*skyMotion;
    if(aurora>0. && dir.y>0.){
      float a=dir.x*4.1+dir.z*2.7;
      float fold=.43+.091*sin(a*2.+.1*waveTime)+.037*sin(a*5.1-.17*waveTime);
      float h=dir.y-fold;
      float band=smoothstep(-.06,.01,h)*exp(-max(h,0.)*7.5);
      float rays=.69+.19*sin(79.*a+4.*sin(a*5.+waveTime*.2))+.12*sin(a*157.);
      col+=mix(vec3(.065,.87,.52),vec3(.58,.13,.96),smoothstep(.025,.28,h))*band*rays*aurora*dark;
    }
    float age=mod(waveTime+13.,47.);
    if(skyMotion>0.&&age<1.&&dir.y>.1){
      vec3 path=normalize(vec3(-.65+age,.82-.4*age,-1.));
      vec3 side=normalize(cross(path,vec3(1.,-.4,0.)));
      float off=abs(dot(dir,side));
      float along=dot(dir,cross(side,path));
      float streak=(1.-smoothstep(.0006,.0035,off))*smoothstep(-.13,0.,along)*(1.-smoothstep(0.,.007,along));
      col+=vec3(1.,.91,.78)*streak*sin(age*3.14159)*dark*step(.95,dot(dir,path));
    }
 }
 col+=vec3(1.,.74,.42)*(.09*pow(max(dot(sun,dir),0.),55.)+.09*pow(max(dot(sun,dir),0.),2100.));
 float arc=pow(1.-max(0.,dir.y),5.);
 float glow=pow(max(0.,dot(dir,sun)),5.);
 vec3 horizon=mix(fogC,vec3(1.,.55,.28),glow*.64*(1.-smoothstep(.09,.55,sun.y))*directC.r);
 return mix(col*skyTint,horizon,clamp(.8*mist+.54*arc,0.,1.));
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
#define CRAG_NEAR (biome==1?23.:17.)
#define CRAG_CLOSE (biome==1?4.9:3.7)
#define CRAG_WIDE (biome==1?71.:53.)
varying vec3 pos,n;
varying float shade;
uniform sampler2D gravel,rock,sand,aerial,horizon,leafFloor;
uniform sampler2D rockSurface,soilSurface,ambientMap;
 ${patchGLSL}
 ${groundingGLSL}
 ${cragGLSL}
uniform float extent,diameter;
uniform vec3 skyLight;
uniform int biome;

// Flat launch pads and plazas have exactly one nonzero projection.
vec3 crag(vec3 p,vec3 w){
 if(w.y==1.)return texture2D(rock,p.xz).rgb;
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
 // The ocean surface completely covers everything below the trough.
 // The reflected eye is underwater and must clip the lakebed.
 #ifdef BELOW_WATER_VIEW
 if(pos.y<-.68)discard;
 #endif

 float d=length(pos-cameraPosition);
 vec3 N=normalize(n);
 vec3 w=N*N; w=w*w*abs(N);
 w/=dot(w,vec3(1.));
 vec2 uv=pos.xz;
 float patchiness=texture2D(gravel,uv/91.).r-.45;
 if(detailLevel>.5)patchiness+=.21*(groundPatch(uv*.035+pos.y*.018)-.5);
 // Coarse filtered normal and colour samples beyond the near material
 // zone. Explicit mip levels keep texture derivatives stable across LODs.
 float transition=mix(360.,1040.,detailLevel/3.);
 float coarseBlend=smoothstep(transition*.73,transition,d);
 vec3 distant=vec3(0.);
 if(extent==0.&&coarseBlend>0.){
    vec3 stoneFar=textureLod(rock,vec2(pos.x+.36*pos.z,pos.y+.38*pos.z)*.008,3.).rgb;
    cragSlope=vec3(0.);
    float cliffFar=cragRelief(pos,w,biome==1?173.:139.);
    vec3 cliffFarSlope=cragSlope;
    stoneFar*=.42+1.2*cliffFar;
    float noise=patchiness*.19;
    vec3 grassFar=textureLod(gravel,uv/38.,4.).rgb;
    if(biome==1){grassFar*=vec3(1.42,1.42,1.37);stoneFar*=vec3(1.06,.87,.78);}
    else grassFar*=vec3(.65,.87,.85)*(.91+patchiness*.8);
    vec3 colour=stoneFar;
    #if !defined(STONE_ONLY)
    colour=mix(colour,grassFar,smoothstep(.64,.92,N.y+noise));
    colour=mix(colour,textureLod(sand,uv/8.3,6.).rgb,1.-smoothstep(.1,biome==2?6.:2.1,pos.y+noise*10.));
    if(biome==0)colour=mix(colour,vec3(.84,.867,.92),smoothstep(294.,412.,pos.y+patchiness*166.+(N.y-.55)*212.));
    #endif
    vec2 slopes=textureLod(rockSurface,uv/18.,5.).rg-.5;
    vec3 farNormal=normalize(N+.25*vec3(slopes.x,0.,slopes.y)+1.3*(cliffFarSlope-N*dot(cliffFarSlope,N))*(1.-smoothstep(.7,.95,N.y)));
    float light=visibilityAt(pos+1.15*farNormal,true)*max(0.,dot(farNormal,sun));
    if(dynamicSky>.5)light*=1.-.24*cloudLayer(pos.xz+sun.xz*(540.-pos.y)/max(.09,sun.y));
    colour*=skyLight*.16+ambientC*(.94+.26*max(N.y,0.))+directC*(light+.07);
    distant=colour*(1.-.15*rain);
    if(coarseBlend>=1.){
      gl_FragColor=vec4(air(distant,pos),1.);
      return;
    }
 }
 #ifndef DISTANT_ONLY
 // Single tap parallax offset for near rock. Fade with distance and
 // grazing angle. Relief changes shading, never the surveyed flight mesh.
 vec3 surfacePos=pos;
 if(detailLevel>1.5&&d<50.&&N.y<.88){
   vec3 viewer=normalize(cameraPosition-pos);
   // Height from the dominant projection of the packed surface map.
   vec2 reliefUV=w.x>w.z?pos.zy:pos.xy;
   float cavity=texture2D(rockSurface,reliefUV*.247).b-.58;
   surfacePos+=cavity*(viewer-N*dot(viewer,N))*(.21*(1.-smoothstep(16.,50.,d))*(1.-smoothstep(.6,.88,N.y)));
 }
 vec3 fine=crag(surfacePos*.247,w);
 // Packed tangent normal XY and perceptual roughness. Tri-planar normal
 // perturbations use the same projections as the cliff colour textures.
 vec3 slopeXY=vec3(0.),slopeZY=vec3(0.);
 if(w.y!=1.){
  slopeXY=texture2D(rockSurface,surfacePos.xy*.247).rgb;
  slopeZY=texture2D(rockSurface,surfacePos.zy*.247).rgb;
 }
 vec3 slopeXZ=texture2D(rockSurface,surfacePos.xz*.247).rgb;
 vec3 soil=texture2D(soilSurface,pos.xz/18.).rgb;
 vec3 rr=vec3(slopeZY.b,slopeXZ.b,slopeXY.b);
 vec3 slope=vec3(0.,slopeZY.yx-.5)*w.x+vec3(slopeXZ.x-.5,0.,slopeXZ.y-.5)*w.y+vec3(slopeXY.xy-.5,0.)*w.z;
 if(detailLevel<.5)slope*=.44;
 // Reconstruct limited high-frequency luminance from adjacent mip levels.
 if(fastShadow<.5&&d<43.){
   vec3 p=surfacePos*.247;
   vec3 low=texture2D(rock,p.xz,1.5).rgb*w.y;
   if(w.y!=1.)low+=texture2D(rock,p.zy,1.5).rgb*w.x+texture2D(rock,p.xy,1.5).rgb*w.z;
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
 // Real cracks, blocks and ledges at two sizes instead of a stretched photo.
 cragSlope=vec3(0.);
 vec3 cragAt=pos+vec3(0.,bend*.5,0.)+2.2*(macro-.5);
 float blocks=cragRelief(cragAt,w,CRAG_NEAR),ledges;
 vec3 blockSlope=cragSlope;
 cragSlope=vec3(0.);
 // Low and Medium keep one joint size. High and Ultra add the large ledges.
 ledges=.5+.5*(macro.g-.43);
 if(detailLevel>1.5)ledges=cragRelief(cragAt.zyx*vec3(1.,1.,-1.)+17.,w.zyx,CRAG_WIDE);
 blockSlope=blockSlope*.9+cragSlope.zyx*vec3(-1.,1.,1.)*.8;
 // Large cracks are soft at arm's length. There a finer scan takes over, and
 // gentle ground keeps only a trace of the cliff joints.
 float closeRock=1.-smoothstep(9.,46.,d);
 float joints=(1.-.62*closeRock)*mix(1.,.34,smoothstep(.55,.86,N.y));
 blocks=mix(.5,blocks,joints);ledges=mix(.5,ledges,joints);blockSlope*=joints;
 if(closeRock>0.&&detailLevel>.5){
  cragSlope=vec3(0.);
  float chips=cragRelief(cragAt.zyx+7.,w.zyx,CRAG_CLOSE);
  blocks*=mix(1.,.42+1.16*chips,closeRock);
  blockSlope+=cragSlope.zyx*closeRock*.8;
 }
 float cracks=smoothstep(.06,.42,blocks)*smoothstep(.04,.4,ledges);
 vec3 largeRock=vec3(ledges*.8);
 vec3 stone=macro*.5+fine*.5;
 stone*=(.3+1.4*blocks)*(.45+1.1*ledges);
 stone*=clamp(1.+relief*.76,.61,1.34);
 #ifdef STONE_ONLY
 float nearDetail=0.,meadow=0.,shore=0.;
 vec3 beach=vec3(0.),woodFloor=vec3(0.),field=vec3(0.);
 if(biome!=1 && pos.y<310. && N.y>.22){
  field=texture2D(gravel,uv/18.).rgb*.63+texture2D(gravel,mat2(.7,.71,-.71,.7)*uv*.178).rgb*.37;
  if(d<41.)field=mix(field,texture2D(leafFloor,uv*.48+vec2(bend,patchiness)*.053).rgb*vec3(1.,1.08,.84),.69*(1.-smoothstep(6.,41.,d)));
 }
 #else
 vec3 field=texture2D(gravel,uv/18.).rgb*.63+texture2D(gravel,mat2(.7,.71,-.71,.7)*uv*.178).rgb*.37;
 float nearDetail=1.-smoothstep(6.,41.,d);
 vec3 woodFloor=texture2D(leafFloor,uv*.48+vec2(bend,patchiness)*.053).rgb;
 field=mix(field,woodFloor*(biome==1?vec3(1.):vec3(1.,1.08,.84)),.69*nearDetail);
 vec3 beach=texture2D(sand,uv/8.3).rgb;
 float steepness=N.y+patchiness*.16+grit*.23;

 float meadow=smoothstep(.64,.92,steepness);
 float shore=1.-smoothstep(.1,biome==2?6.:2.1,pos.y+patchiness*2.);
 #endif
 if(biome!=1){
  // Bare soil shows through in worn patches, drier grass on the open crowns.
  // The masks are not periodic, so the photograph never reads as tiles.
  float worn=.55*groundPatch(uv*.13+3.)+.3*groundPatch(uv*.57)+.15*groundPatch(uv*2.3);
  float dry=.6*groundPatch(uv*.021+11.)+.4*groundPatch(uv*.083);
  float grainy=dot(field,vec3(.3,.59,.11));
  field=mix(field,field*vec3(1.42,1.14,.86),smoothstep(.42,.78,dry)*.75);
  field=mix(field,vec3(.47,.39,.3)*(.35+1.5*grainy),smoothstep(.57,.72,worn+.5*(grainy-.3))*(1.-smoothstep(220.,420.,d))*.8);
 }
 float stripe=sin(stratum.y*.72)+.44*sin(stratum.y*3.1);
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
 float nearMap=1.-smoothstep(18.,155.,d);
 vec3 gradient=mix(slope,vec3(soil.x-.5,0.,soil.y-.5),meadow);
 N=normalize(N+(gradient-N*dot(gradient,N))*mix(.38,1.18,nearMap));
 // Cliff relief holds to the far material zone, where its mips fade it out.
 float bare=1.-max(meadow,shore);
 N=normalize(N+(blockSlope-N*dot(blockSlope,N))*1.25*bare);
 // Derivatives are shared by 2x2 pixels, so a strong bump shows as speckle.
 N=bumped(N,pos,detail*.024);
 float rough=clamp(mix(dot(rr,w),soil.b,meadow),.22,.94);
 // Small material cavities keep relief in indirect light.
 float pore=nearMap*clamp(.34-dot(albedo,vec3(.21,.72,.07)),0.,.34);
 // Wind-sculpted sand relief fades before the grooves become subpixel.
 if((biome==1||shore>.02)&&d<27.){
 float mask=(biome==1?meadow:shore*(biome==2?1.:.2))*(1.-smoothstep(5.,26.,d));
 float phase=dot(pos.xz,vec2(14.,24.))+bend*2.+patchiness*4.+.45*sin(pos.x*3.8+pos.z);
 float ridge=sin(phase)*mask;
 N=normalize(N+vec3(.052,0.,.081)*ridge);
 albedo*=1.+ridge*.044;
 }

 float pooling=smoothstep(.22,.8,.5+patchiness*2.8+soil.r-.5+grit)*smoothstep(.25,.99,N.y);
 float moisture=wetness*(.34+.66*pooling);
 // Standing water settles in the lowest part of level ground.
 float puddled=0.;
 #if !defined(STONE_ONLY)
 float level0=normalize(n).y;
 if(wetness>.02&&d<160.&&level0>.94&&pos.y>.4){
  float basin=.64*groundPatch(uv*.29)+.36*groundPatch(uv*.97+7.);
  float level=.9-.3*wetness;
  puddled=smoothstep(level-.02,level+.045,basin+.03*grit)*smoothstep(.97,.997,level0)*(biome==1?.5:.8);
  N=normalize(mix(N,vec3(0.,1.,0.),puddled*.96));
  moisture=max(moisture,puddled);
 }
 #endif
 rough=mix(rough,.15,moisture);
 float moss=(1.-meadow)*smoothstep(.22,.72,N.y)*smoothstep(mix(.42,.3,closeRock),mix(.66,.84,closeRock),field.g+patchiness+.09*rain);
 if(biome!=1 && pos.y<310.)albedo=mix(albedo,vec3(.19,.32,.135),moss*.74);
 float ao=(1.-pore*.31)*mix(1.,.5+.5*cracks,bare);
 #if !defined(STONE_ONLY)
 ao-=.34*texture2D(ambientMap,uv/diameter+.5).r;
 ao*=1.-.62*grounded(pos.xz);
 #endif
 float lit=min(mix(shade,1.,dynamicSky),mix(1.,sunlight(pos+N*1.15),.68));
 float cliff=1.-smoothstep(.09,.47,N.y);
 float direct=mix(max(dot(N,sun),0.),.27+.38*largeRock.r,.26*cliff)*lit;
 vec3 light=skyLight*.16+ambientC*(.94+.26*max(N.y,0.))+directC*(direct+.07);
 // Warm slopes, cool skylight and a rain-dependent specular lobe.
 light*=mix(vec3(1.),mix(vec3(.86,.99,1.10),vec3(1.095,1.024,.925),direct),vibrance);
 vec3 eye=normalize(cameraPosition-pos);
 float wetGlint=pow(max(0.,dot(reflect(-sun,N),eye)),mix(104.,4.,rough*rough))*(.18+moisture*.82)*lit;
 float grazing=pow(1.-clamp(dot(N,eye),0.,1.),4.);
 float shadow=mix(.93,1.,lit);
 float wet=mix(.61,1.,smoothstep(.2,1.52,pos.y+grit));
 #if !defined(STONE_ONLY)
 // The swash runs up the beach and drains. Sand just above it stays dark and
 // shiny, and dries out over a ragged band higher up.
 if(pos.y<1.9&&pos.y>-.6&&level0>.55){
  float reach=(biome==2?.34:.09),ragged=.5*groundPatch(uv*.31+2.)+.3*groundPatch(uv*1.3)-.4;
  float run=reach*(.5+.5*sin(clock*.62+uv.x*.07+uv.y*.05+ragged*3.));
  float soaked=1.-smoothstep(reach*.9,reach*2.6+.28,pos.y+ragged*.5);
  float film=1.-smoothstep(run-.02,run+.1,pos.y+ragged*.16);
  wet=min(wet,mix(1.,.62,soaked));
  moisture=max(moisture,max(soaked*.5,film*.95));
  puddled=max(puddled,film*.6);
  N=normalize(mix(N,normalize(n),max(soaked*.4,film*.85)));
 }
 #endif
 vec3 c=albedo*light*shadow*wet*ao*(1.-.25*moisture)*(1.+detail*.55)+directC*wetGlint*(.44-.35*rough);
 c=mix(c,skyTint*vec3(.44,.6,.76),moisture*grazing*.56);
 c=mix(c,skyTint*mix(vec3(.58,.66,.74),vec3(.2,.31,.47),clamp(-normalize(pos-cameraPosition).y*1.6,0.,1.))*(.75-.25*rain),puddled*(.1+.8*grazing));
 if(extent==0.)c=mix(c,distant,coarseBlend);
 gl_FragColor=vec4(air(c,pos),1.);
 #else
 gl_FragColor=vec4(air(distant,pos),1.);
 #endif
}`;
const bedGLSL = `float bed(vec2 uv){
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
`;
// The camera grid is dense only inside the near field. Band-limit the
// distant geometry, retaining capillary detail in the pixel normals.
export const swellVertex = `
uniform vec2 origin;
uniform vec4 waves[10];
uniform sampler2D seaFloor, shoalTable;
uniform float gridSize, surf, waveHeight;
varying vec3 pos;
varying vec4 surface;
${bedGLSL}
void main(){
 vec2 x=position.xz+origin;
 float radius=max(abs(position.x),abs(position.z));
 if(radius>340.){pos=vec3(x.x,0.,x.y);surface=vec4(0.);gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);return;}
 float bedY=bed(x), h=max(0.,-bedY);
 float coast=surf*smoothstep(1150.,1500.,max(abs(x.x),abs(x.y)));
 vec4 shelf=vec4(0.,0.,1.,1.);
 if(coast>0.){
   float f=127.*sqrt(min(1.,h/25.));
   int i=min(126,int(f));
   shelf=mix(texelFetch(shoalTable,ivec2(i,0),0),texelFetch(shoalTable,ivec2(i+1,0),0),f-float(i));
 }
 float y=0.;
 vec2 slope=vec2(0.);
 float energy=sqrt(waveHeight*waveHeight+.44*coast*coast);
 for(int j=0;j<10;j++){
   vec4 mode=waves[j];
   float amp=mode.w;
   float phase=dot(x,mode.xy)+mode.z;
   if(j==0){amp*=shelf.z*coast;phase+=shelf.x;}
   if(j==1){amp*=shelf.w*coast;phase+=shelf.y;}
   float size=1./length(mode.xy);
   amp*=1.-smoothstep(12.+size*20.,21.+size*39.,radius);
   y+=amp*sin(phase);
   slope+=amp*cos(phase)*mode.xy;
 }
 float limit=min(1.,.39*h/max(.001,.5*energy));
 float gain=max(limit,.24*(1.-smoothstep(0.,.14,bedY)));
 float crest=y/max(.001,energy);
 float breaker=(1.-smoothstep(.7,2.3,h/max(.001,energy)))*smoothstep(0.,.15,energy);
 pos=vec3(x.x,clamp(y*gain,-.65,.65),x.y);
 surface=vec4(slope*gain,breaker,crest);
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;

export const oceanFS =
  lightingGLSL +
  skySource +
  `
uniform vec3 base;
uniform sampler2D mirrorMap,seaFloor,noiseMap,sand;
uniform mat4 mirrorVP;
uniform float reflecting,surf,gridSize;
uniform vec4 wash,ferry,speedboat;
${washGLSL}
// Wake centre and forward direction come from the moving deck schedule.
// A hull contact band and a pair of divergent crests share the foam map.
vec2 hullWater(vec2 x,vec4 vessel,float halfBeam,float halfLength,float noise){
 vec2 dp=x-vessel.xy;
 if(dot(vessel.zw,vessel.zw)<.5||dot(dp,dp)>22500.)return vec2(0.);
 float along=dot(dp,vessel.zw),lateral=abs(dot(dp,vec2(-vessel.w,vessel.z)));
 float aft=halfLength-along;
 float hull=1.-smoothstep(.92,1.42,max(abs(along)/halfLength,lateral/halfBeam));
 float tail=smoothstep(-1.,halfLength,aft)*(1.-smoothstep(halfLength*2.,halfLength*2.+64.,aft));
 float r=lateral-halfBeam-.23*max(0.,aft-halfLength);
 float crest=1.-smoothstep(.1,1.+.04*max(0.,aft),abs(r+noise*1.3));
 float trail=1.-smoothstep(0.,halfBeam+.14*abs(aft),lateral);
 return vec2(hull,tail*(.62*crest+.41*trail)*(.77+noise));
}
uniform vec2 speedXZ;
varying vec3 pos;
${bedGLSL}
uniform vec2 seaWind;
uniform vec3 extinction;
varying vec4 surface;
// Expanding, decaying capillary rings. Stable tiled impact positions.
vec2 drops(vec2 x){
 vec2 cell=floor(x);
 vec3 seed=textureLod(noiseMap,(cell+.5)/256.,0.).rgb;
 float age=fract(seed.z+clock*1.47);
 vec2 delta=fract(x)-.5-(seed.xy-.5)*.32;
 float r=length(delta);
 float wave=r-.31*age;
 return delta/max(r,.001)*cos(132.*wave)*exp(-wave*wave*650.)*(1.-age);
}
void main(){
 vec3 ray=normalize(pos-cameraPosition);
 float d=length(cameraPosition-pos);
 vec2 x=pos.xz;
 float depth=max(0.,pos.y-bed(x));
 float wind=clamp(length(seaWind)*.105,0.,1.);
 vec2 u=wind>.0001?normalize(seaWind):vec2(1.,0.);
 // Advect in world space. Changing heading cannot spin the texture
 // around the origin. Fast and slow ripples have independent phases.
 // Two overlapping advections reset only at zero weight. This bounds
 // historical displacement when a gust shifts direction during a long flight.
 vec2 age=fract(vec2(clock*.19)+vec2(0.,.5))-.5;
 float blend=smoothstep(.0,.5,abs(age.x));
 vec2 drift=u*(1.25+2.3*wind);
 vec2 large=mix(texture2D(noiseMap,(x-drift*age.x)*.0054).rg,
                texture2D(noiseMap,(x-drift*age.y)*.0054).rg,blend)-.5;
 vec2 small=texture2D(noiseMap,(x+vec2(.14,-.09)*clock)*.026).gr-.5;
 vec2 capillary=texture2D(noiseMap,(x+vec2(.19,.074)*clock+large*.016)*.084).gb-.5;
 vec2 ripples=large+small*.65+capillary*.29;
 ripples+=u*dot(u,ripples)*.42;
 float chop=(.012+.128*wind+.03*surf+.035*rain)*mix(1.,.39,smoothstep(8.,220.,d));
 vec2 slope=ripples*chop-surface.xy;
 if(rain>.005&&detailLevel>.5&&d<24.)slope+=.19*rain*drops(x*1.65)*(1.-smoothstep(8.,24.,d));
 vec3 rings=rotorRings(x,wash,speedXZ,seaWind,clock);
 float agitation=rings.z*2.3;
 slope+=rings.xy;
 float foamNoise=texture2D(noiseMap,x*.010-clock*.004).b;
 vec2 trail=vec2(0.);
 if(surf>.5 && d<520.)trail=(hullWater(x,ferry,6.5,19.5,small.r)+hullWater(x,speedboat,1.3,3.5,small.r))*(1.-smoothstep(360.,520.,d));
 slope+=trail.y*small*.22;
 // The breaker is tied to crest phase, with a wider aerated swash
 // across shallow ground and a narrow wet edge over exposed sand.
 // Small bars and ripples in the sand break up the waterline, which would
 // otherwise follow the straight edges of the survey grid.
 float skim=depth+.16*small.x+.1*capillary.y+.1*large.x;
 float shore=(1.-smoothstep(.03,.21+.36*surf,skim))*(.62+.38*sin(clock*.62+skim*(surf>.5?9.:16.)+large.x*9.));
 float breaking=surface.z*smoothstep(-.07,.42,surface.w+large.x*.24);
 float whitecaps=smoothstep(.56,.92,wind)*smoothstep(.38,.75,surface.w)*smoothstep(.04,.16,length(slope));
 float froth=clamp(.31*shore+breaking*.87+whitecaps*.69,0.,1.);
 slope+=froth*(small+large)*.18;
 vec3 normal=normalize(vec3(slope.x,1.,slope.y));
 vec3 reflected=reflect(ray,normal);
 vec3 env=panorama(reflected);
 vec4 p=mirrorVP*vec4(pos,1.);
 vec2 uv=p.xy*.5/max(.001,p.w)+.5;
 vec2 sampleUV=uv+slope*.32;
 float coverage=(1.-smoothstep(.415,.495,max(abs(sampleUV.x-.5),abs(sampleUV.y-.5))))*step(.01,p.w);
 if(reflecting>.5)env=mix(env,texture2D(mirrorMap,clamp(sampleUV,.002,.998)).rgb,coverage);
 float glint=max(dot(reflected,sun),0.);
 float fresnel=.02037+.97963*pow(clamp(1.-dot(normal,-ray),0.,1.),5.);
 // A film a few centimetres deep shows the sand, not a mirror.
 fresnel*=.3+.7*smoothstep(.02,.5,skim);
 float light=sunlight(pos);
 // Water IOR 1.333. Estimate the refracted bottom intercept against a
 // local horizontal bed. Two-way Beer-Lambert RGB transmittance.
 vec3 transmitted=refract(ray,normal,.75019);
 float travel=depth/max(.36,-transmitted.y);
 vec2 bottom=x+transmitted.xz*min(6.,travel);
 vec3 trans=exp(-extinction*(travel+depth/max(.52,sun.y)));
 vec3 substrate=texture2D(sand,bottom/8.3).rgb;
 vec3 shallows=mix(base,vec3(.18,.78,.71),.65);
 if(extinction.b>extinction.r)shallows=vec3(.53,.44,.24);
 float shafts=1.+.15*light*smoothstep(.04,.8,depth)*sin(large.x*9.+small.y*3.)*exp(-depth*.58);
 vec3 body=mix(base,shallows,exp(-depth*.29));
 vec3 sea=mix(body,substrate*shafts,trans*.86)*skyTint*(.62+.38*light);
 vec3 color=mix(sea,env,fresnel);
 color+=light*directC*(.17*pow(glint,47.)+1.92*pow(glint,1240.))*(1.-mist);
 float lace=smoothstep(.21,.83,foamNoise+.22*small.y+.27*large.x);
 float foam=(froth*(.18+lace*.94)+shore*lace*.24)*(1.-smoothstep(120.,710.,d));
 color*=1.-.36*trail.x;
 color=mix(color,skyTint*vec3(.92,.976,1.)*(.71+.27*light),min(1.,foam+agitation*.24+trail.y));
 float cover=max(smoothstep(.0,.3,skim),min(1.,foam*1.3)*smoothstep(-.03,.04,skim));
 gl_FragColor=vec4(air(color,pos),mix(1.,cover,1.-smoothstep(.5,.9,depth)));
}`;
