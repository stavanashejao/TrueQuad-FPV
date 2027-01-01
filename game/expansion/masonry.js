import { patchGLSL } from "../parks/materials.js";
import { mirrorGLSL } from "../parks/sky-mirror.js";
import { puddleGLSL } from "../parks/occlusion.js";

// Measured linear mean and luminance of each CC0 albedo. Dividing by the mean
// leaves only the photographed variation, so the authored colour stays honest.
const albedo = {
  concrete_wall_004: [0.181, 0.171, 0.126, 0.21],
  concrete_floor_02: [0.193, 0.161, 0.109, 0.21],
  brick_wall_005: [0.253, 0.164, 0.106, 0.58],
  weathered_brown_planks: [0.12, 0.073, 0.044, 0.36],
};

// Walls, containers, painted steel, timber and glazing for box-shaped props.
// kind: "facade" has bays of windows, "cargo" has pressed steel ribs.
export function masonry(material, { skin, kind, low, fine, uniforms }) {
  const [r, g, b, scale] = albedo[skin];
  const wood = skin === "weathered_brown_planks",
    brick = skin === "brick_wall_005";
  material.customProgramCacheKey = () => ["masonry", skin, kind, low, fine].join();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader =
      "varying vec3 localP,axis;varying vec4 face;flat varying float mark;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 // The unit bevel scales with its box. Pull it back to a few centimetres, so
 // a tower has a crisp arris instead of a metre-wide rounded corner.
 if(all(greaterThan(abs(position),vec3(.467)))){
  vec3 rim=step(vec3(.4999),abs(position));
  transformed=sign(position)*(.5-(1.-rim)*min(vec3(.032),${kind === "facade" ? ".05" : ".028"}/dims));
 }
 localP=(instanceMatrix*vec4(transformed,1.)).xyz;
 axis=abs(normal);
 vec3 metres=transformed*dims;
 face=vec4(axis.x>.6?metres.z:metres.x,axis.y>.6?metres.z:metres.y,axis.x>.6?dims.z:dims.x,axis.y>.6?dims.z:dims.y);
 mark=fract(sin(dot(instanceMatrix[3].xz,vec2(12.989,78.233)))*437.58);`,
      );
    shader.fragmentShader =
      `uniform sampler2D surfaceNormal;uniform float rainfall,dusk,finish;
 varying vec3 localP,axis;varying vec4 face;flat varying float mark;
 ${patchGLSL}${mirrorGLSL}${puddleGLSL}
` +
      shader.fragmentShader
        .replace("#include <map_fragment>", "")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 float top=step(.65,axis.y),upright=1.-top;
 float planar=step(.99,max(axis.x,max(axis.y,axis.z)));
 vec2 uvFace=axis.y>.65?localP.xz:axis.x>.65?localP.zy:localP.xy;
 float reach=length(localP-cameraPosition);
 float nearWall=1.-smoothstep(10.,60.,reach);
 vec3 relief=vec3(0.);
 vec3 across=axis.x>.65?vec3(0.,0.,1.):vec3(1.,0.,0.);
 float coarse=.8,glass=0.,wet=0.;
 vec3 lamp=vec3(0.);
 vec3 tone=vec3(1.);
 float macro=.5,run=.5;
 #ifdef USE_MAP
 vec2 faceUv=uvFace*${scale.toFixed(2)};
 tone=texture2D(map,faceUv).rgb/vec3(${[r, g, b].map((x) => x.toFixed(3))});
 ${low ? "" : `vec3 surface=texture2D(surfaceNormal,faceUv).rgb;
 vec2 groove=surface.rg-.5;
 relief=axis.y>.65?vec3(groove.x,0.,groove.y):axis.x>.65?vec3(0.,groove.y,groove.x):vec3(groove,0.);
 coarse=surface.b;`}
 #endif
 ${low ? "" : `macro=${fine ? ".62*groundPatch(uvFace*.29+mark*31.)+.38*groundPatch(uvFace*1.37)" : ".12+.76*groundPatch(uvFace*.41+mark*31.)"};
 run=groundPatch(vec2(uvFace.x*3.3+mark*17.,uvFace.y*.21));`}
 float luma=dot(tone,vec3(.2126,.7152,.0722));
 vec3 raw=diffuseColor.rgb;
 float hi=max(raw.r,max(raw.g,raw.b));
 float chroma=(hi-min(raw.r,min(raw.g,raw.b)))/max(.02,hi);
 // Saturated and near-black instance colours are paint on steel. Pale and
 // neutral colours are mineral. No extra attribute or draw is needed.
 // Brown boards and decks are earth colours, not enamel.
 float earth=step(raw.g,raw.r)*step(raw.b,raw.g)*smoothstep(.26,.34,raw.g/max(.01,raw.r))*(1.-smoothstep(.4,.55,raw.r));
 float paint=${kind === "cargo" ? "1." : wood || kind === "facade" ? "0." : "smoothstep(.52,.7,chroma)*(1.-earth)*finish"};
 // On a thin bevel the two face axes blend, so never let this go negative.
 float foot=max(0.,face.y+.5*face.w);
 vec3 mineral=mix(vec3(dot(raw,vec3(.2126,.7152,.0722))),raw,${brick ? ".74" : ".86"});
 mineral*=mix(vec3(1.),clamp(tone/max(.05,luma),.4,1.9),${wood ? ".55" : ".4"})*mix(1.,clamp(luma,.25,1.9),${wood ? ".95" : ".8"});
 // Indoors, pale and coloured boards are painted. Only brown timber is bare.
 float painted=(1.-finish)*(1.-earth);
 mineral=mix(mineral,raw*mix(1.,clamp(luma,.6,1.25),.3),painted);
 mineral*=mix(.8+.36*macro,.95+.08*macro,painted);
 mineral*=1.-upright*(1.-.8*painted)*(.26*smoothstep(.56,.86,run)+.3*exp(-foot*1.7));
 mineral*=1.+.12*(1.-planar);
 vec3 coat=raw*(.66+.2*macro)*mix(1.,clamp(luma,.5,1.4),.14);
 ${low ? "" : `float rust=smoothstep(.69,.93,.56*run+.34*macro+.26*exp(-foot*1.3)+.12*(1.-planar)+.1*(luma-1.));
 coat=mix(coat,vec3(.17,.068,.03)*(.6+.5*luma),rust*.82);`}
 diffuseColor.rgb=mix(mineral,coat,paint);
 coarse=mix(clamp(coarse+.06,.3,.97),${low ? ".5" : ".36+.16*macro+.4*rust"},paint);
 relief*=mix(1.,${kind === "cargo" ? ".05" : ".2"},paint)*(1.-.6*painted);
 coarse=mix(coarse,.55,.7*painted);
 ${
   kind === "cargo"
     ? `{
 // Pressed side panels inside a flat rail, lock rods and hinges on the doors.
 vec2 half2=.5*face.zw;
 float rail=min(half2.x-abs(face.x),half2.y-abs(face.y));
 float panel=smoothstep(.1,.15,rail);
 float doors=step(.65,axis.z);
 float rib=face.x/.3,blur=fwidth(rib);
 float fade=(1.-smoothstep(.22,.6,blur))*panel*(1.-doors);
 float wave=sin(6.2832*rib);
 float flank=cos(6.2832*rib)*(1.-smoothstep(.72,.95,abs(wave)));
 relief+=across*flank*.95*fade;
 diffuseColor.rgb*=1.-fade*(.26*smoothstep(.1,.8,wave)+.1*abs(flank));
 float u=abs(face.x)/face.z;
 float w=.5*fwidth(u)+.004;
 float rods=max(1.-smoothstep(.006,.006+w,abs(u-.14)),1.-smoothstep(.006,.006+w,abs(u-.34)))*doors*panel;
 float seam=(1.-smoothstep(.003,.003+w,u))*doors;
 diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.55*seam),vec3(.34,.35,.35),rods*.8);
 float casting=(1.-step(.16,half2.x-abs(face.x)))*(1.-step(.16,half2.y-abs(face.y)));
 diffuseColor.rgb*=1.-.45*casting;
 diffuseColor.rgb*=.72+.28*smoothstep(0.,.05,abs(rail-.11));
 }`
     : ""
 }
 ${
   kind === "facade"
     ? `if(top<.5&&planar>.5){
 // Whole bays on every face, measured from the corner. Some blocks carry
 // ribbon glazing and some have punched openings.
 float ribbon=step(.66,mark);
 vec2 bays=max(vec2(1.),floor(face.zw/vec2(mix(2.5,3.1,mark),3.2)+.5013));
 vec2 bay=face.zw/bays;
 vec2 cell=(face.xy/face.zw+.5)*bays,id=floor(cell);
 vec2 m=(fract(cell)-.5)*bay-vec2(0.,.05*bay.y);
 vec2 hw=bay*mix(vec2(.31,.3),vec2(.485,.33),ribbon);
 vec2 px=max(vec2(.004),.75*fwidth(face.xy));
 float soft=smoothstep(.16,.42,max(px.x/bay.x,px.y/bay.y));
 vec2 q=1.-smoothstep(-px,px,abs(m)-hw);
 vec2 inner=1.-smoothstep(-px,px,abs(m)-hw+.07);
 float open=mix(q.x*q.y,4.*hw.x*hw.y/(bay.x*bay.y),soft);
 glass=mix(inner.x*inner.y*smoothstep(.022,.026+px.x,abs(m.x)),open*.86,soft);
 float h=fract(sin(dot(id+mark*9.,vec2(17.6,33.71)))*132.795);
 float h2=fract(h*71.3),h3=fract(h*313.7);
 // Slab line, sill and the shade of the reveal around each opening.
 float slab=1.-smoothstep(.05,.05+px.y,abs(abs(m.y+.05*bay.y)-.5*bay.y));
 diffuseColor.rgb*=1.-.3*slab*(1.-soft);
 float sill=q.x*(1.-smoothstep(.05,.05+px.y,abs(m.y+hw.y+.05)))*(1.-soft);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.41,.38)*(.7+.4*macro),sill*.8);
 diffuseColor.rgb*=1.-.35*q.x*(1.-open)*smoothstep(.6,0.,-hw.y-m.y)*step(m.y,-hw.y)*run*(1.-soft);
 vec3 sash=mix(vec3(.46,.45,.42),vec3(.045,.05,.055),step(.45,fract(mark*7.)));
 diffuseColor.rgb=mix(diffuseColor.rgb,sash,open*(1.-glass));
 if(glass>.002){
 vec3 sight=normalize(localP-cameraPosition);
 vec3 s=axis.x>.65?sight.zyx:sight;
 float into=max(.05,abs(s.z));
 vec3 inside=vec3(.028,.033,.038)+.05*mirrorHigh;
 ${
   low
     ? ""
     : `// A box of room behind the pane. One ray to the nearest of five planes.
 if(reach<85.){
  vec2 rh=vec2(.5,.47)*bay;
  vec2 dir=sign(s.xy)*max(abs(s.xy),vec2(.002));
  vec2 side=(sign(dir)*rh-m)/dir;
  float back=3.8/into,far=min(back,min(side.x,side.y));
  vec3 at=vec3(m+dir*far,into*far);
  vec3 plaster=mix(vec3(.64,.57,.47),vec3(.5,.55,.58),h2);
  vec3 room=side.y<min(side.x,back)?(dir.y>0.?vec3(.72):vec3(.24,.19,.15)):side.x<back?plaster*.86:plaster;
  // Furniture as a dark band along the far wall, daylight falling off inward.
  if(back<=min(side.x,side.y))room*=1.-.62*step(at.y,-rh.y*.18)*step(.38,fract(at.x*.53+h*5.));
  float day=exp(-at.z*.55)*mirrorState.y;
  float lit=step(.58,h)*dusk;
  vec3 deep=room*(mirrorLow*day*.3+.012)+room*vec3(1.5,1.02,.56)*lit*(.55+.45*smoothstep(-rh.y,rh.y,at.y));
  float cloth=step(.52,h2)*step(hw.x*(.42+.4*h3),abs(m.x));
  float blind=step(.7,h3)*step(hw.y*(1.-1.5*h2),m.y);
  vec3 fabric=mix(vec3(.6,.55,.46),vec3(.5,.52,.5),h)*(.72+.28*sin(m.x*58.));
  vec3 slats=vec3(.55)*(.62+.38*smoothstep(.2,.5,abs(fract(m.y*17.)-.5)));
  vec3 cover=mix(fabric,slats,blind)*(mirrorLow*mirrorState.y*.3+.01+vec3(.8,.5,.25)*lit);
  deep=mix(deep,cover,max(cloth,blind));
  inside=mix(deep,inside+vec3(1.1,.72,.38)*lit*.8,smoothstep(40.,85.,reach));
 }else `
 }inside+=vec3(1.1,.72,.38)*step(.58,h)*dusk*.8;
 vec3 pane=normalize(vec3(h-.5,h3-.5,0.)*.035+vec3(0.,0.,1.));
 pane=axis.x>.65?pane.zyx:pane;
 vec3 n=pane*vec3(axis.x>.65?-sign(sight.x):1.,1.,axis.x>.65?1.:-sign(sight.z));
 float fres=mix(mix(.1,.24,ribbon),1.,pow(1.-abs(s.z),4.6));
 lamp=mix(inside,skyReflection(reflect(sight,n),.02),fres)*glass;
 // The head and jamb of the reveal shade the top edge of the pane.
 lamp*=1.-.5*(1.-soft)*smoothstep(.22,0.,hw.y-m.y)*(1.-dusk);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.006),glass);
 }
 relief*=1.-glass;coarse=mix(coarse,.1,glass);
 }`
     : ""
 }
 wet=rainfall*mix(.34+.4*run,.6+.4*macro,top);
 float pool=top*puddle(localP.xz,rainfall);
 wet=max(wet*.55,pool)*(1.-glass);
 diffuseColor.rgb*=1.-wet*mix(.42,.2,paint);
 relief*=1.-.94*pool;`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
 roughnessFactor=mix(mix(coarse,coarse*.72,wet),.045,pool);`,
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
 metalnessFactor=0.;`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
 normal=normalize(normal+mat3(viewMatrix)*relief*mix(.16,1.05,nearWall));`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
 totalEmissiveRadiance+=lamp;`,
        );
  };
}
