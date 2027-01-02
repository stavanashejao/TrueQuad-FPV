import { patchGLSL } from "../parks/materials.js";
import { cragGLSL } from "../parks/crag.js";
import { puddleGLSL } from "../parks/occlusion.js";
import { groundingGLSL } from "../parks/grounding.js";
import * as T from "three";

// Triplanar strata, weathered patches and packed normal XY + roughness.
// All measurements are world metres so neighbouring cells share one phase.
export function geology(photo, s, profile, low, weather, file) {
  const desert = [14, 15, 23].includes(s.n);
  // Glacier Cirque is snow underfoot. The other two high parks keep their own
  // stone and basalt, with drifts caught in the hollows.
  const drift = { 19: 1, 20: 0.34, 24: 0.42 }[s.n] ?? 0;
  const natural = ["soil", "sand", "grass", "stone"].includes(profile.floor);
  const floor = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
  });
  const mineral = new T.MeshStandardMaterial({ roughness: 0.85 });
  const hasFloorNormals = !low && !!file;
  const packed = ["cliff_side", "red_sand", "aerial_grass_rock"].includes(file)
    ? file + "_surface"
    : file + "-n";
  const maps = {
    mapped: { value: 0 },
    micro: { value: null },
    cliff: { value: null },
    relief: { value: null },
    cragMap: { value: null },
    cragReady: { value: 0 },
  };
  const rockFile = desert ? "rock_face_03" : "cliff_side";
  if (hasFloorNormals)
    photo(packed, (t) => {
      t.colorSpace = T.NoColorSpace;
      maps.micro.value = t;
      maps.mapped.value = 1;
    });
  photo(rockFile, (t) => (maps.cliff.value = t));
  if (!low)
    photo(rockFile + "_surface", (t) => {
      t.colorSpace = T.NoColorSpace;
      maps.relief.value = t;
    });
  if (!low)
    photo(desert ? "marble_cliff_03_crag" : "marble_cliff_01_crag", (t) => {
      t.colorSpace = T.NoColorSpace;
      maps.cragMap.value = t;
      maps.cragReady.value = 1;
    });
  for (const mat of [floor, mineral]) {
    const solid = mat === mineral;
    mat.customProgramCacheKey = () => [s.n, solid, low].join(":");
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, maps, weather);
      sh.vertexShader =
        "varying vec3 site,upward;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 ${solid ? "site=(instanceMatrix*vec4(position,1.)).xyz;upward=normalize(mat3(instanceMatrix)*(normal/vec3(dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),dot(instanceMatrix[1].xyz,instanceMatrix[1].xyz),dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz))));" : "site=position;upward=normal;"}`,
        );
      sh.fragmentShader =
        patchGLSL +
        puddleGLSL +
        groundingGLSL +
        cragGLSL +
        `uniform float cragReady,mapped,mirrorDay;varying vec3 site,upward;uniform sampler2D cliff,relief,micro;uniform float rainfall,tide;
 vec3 strata(sampler2D tex,vec3 pos,vec3 w){
 return texture2D(tex,pos.zy).rgb*w.x+texture2D(tex,pos.xz).rgb*w.y+texture2D(tex,pos.xy).rgb*w.z;
 }
 ` +
        sh.fragmentShader
          .replace(
            "#include <map_fragment>",
            `
 vec3 N=normalize(upward);
 vec3 axis=N*N;axis*=axis;axis/=max(.001,dot(axis,vec3(1.)));
 vec3 P=site*.145;
 vec3 gritNormal=vec3(0.);
 float groundGrain=.5;
 float floorRoughness=.84;
 float variation=${low ? ".5" : ".55*groundPatch(site.xz*.23+site.y*.13+" + s.n + ".)+.45*groundPatch(site.xz*.031+" + s.n + ".)"};
 float detailRange=1.-smoothstep(16.,90.,length(site-cameraPosition));
 float fleck=texture2D(cliff,(site.xz+site.y*.28)*.021).g;
 float stoneWeight=${solid ? "1." : natural ? "1.-smoothstep(.34,.96,N.y+.52*(fleck-.18))" : "0."};
 ${
   !low && natural
     ? `vec3 V=normalize(cameraPosition-site);
 P+=(V-N*dot(V,N))*(fleck-.18)*detailRange*stoneWeight*.048;`
     : ""
 }
 vec3 detail=vec3(.5,.5,.8);
 vec3 wall=diffuseColor.rgb;
 float stainsBed=1.6*variation;
 ${
   solid || natural
     ? `
 vec3 grain=strata(cliff,P,axis);
 float rockLight=dot(grain,vec3(.2126,.7152,.0722))*${desert ? "6.2" : "8.6"};
 wall*=clamp(.2+.8*rockLight,.16,1.85)*mix(vec3(1.),grain/max(.02,dot(grain,vec3(.33)))*vec3(${desert ? ".7,1.04,1.72" : ".53,1.22,3.3"}),.5);
 wall*=.62+min(.62,2.6*fleck);
 ${low ? "" : `// Broad weathering: dark varnish under ledges, pale dust on top.
 float stains=groundPatch(vec2(dot(site.xz,vec2(.91,.57))*.8,site.y*.13)+site.xz*.02);
 wall*=1.-.34*smoothstep(.5,.85,stains)*(1.-smoothstep(.2,.7,N.y));
 wall=mix(wall,wall*1.18+.015,smoothstep(.45,.95,N.y));`}
 ${desert ? `// Beds of uneven thickness. A sine wave here looked like corduroy.
 float level=site.y+1.1*fleck+.5*stainsBed;
 wall*=(.72+.46*groundPatch(vec2(level*.31,7.)))*(.86+.26*groundPatch(vec2(level*1.3,3.)));` : ""}
 ${profile.floor === "grass" ? "wall=mix(wall,vec3(.072,.136,.024),smoothstep(.18,.39,fleck)*smoothstep(.1,.7,N.y));" : ""}
 ${low ? "" : `detail=strata(relief,P,axis);
 cragSlope=vec3(0.);
 if(cragReady>.5){
  // Small joints near the lens, whole blocks across the valley.
  float away=smoothstep(28.,110.,length(site-cameraPosition)),blocks=0.;
  vec3 rockAt=site+2.*(fleck-.18);
  if(away<1.)blocks=cragRelief(rockAt,axis,${solid ? "5.3" : "9.1"})*(1.-away);
  cragSlope*=1.-away;
  if(away>0.){vec3 nearSlope=cragSlope;cragSlope=vec3(0.);blocks+=cragRelief(rockAt.zyx+5.,axis.zyx,${solid ? "19." : "43."})*away;cragSlope=nearSlope+cragSlope.zyx*away;}
  wall*=.34+1.32*blocks;
 }`}`
     : ""
 }
 #ifdef USE_MAP
 vec2 fineUv=vMapUv;
 vec3 sampleA=texture2D(map,fineUv).rgb;
 ${
   hasFloorNormals
     ? `vec3 grainTex=mix(vec3(.5,.5,.84),texture2D(micro,fineUv).rgb,mapped);
 floorRoughness=grainTex.z;
 vec2 microN=grainTex.xy-.5;
 gritNormal=vec3(microN.x,0.,-microN.y);`
     : ""
 }
 vec3 sampleB=texture2D(map,mat2(.82,-.57,.57,.82)*vMapUv*.37).rgb;
 vec3 floorPhoto=mix(sampleA,sampleB,${["tile", "wood"].includes(profile.floor) ? "0." : ".16+.24*smoothstep(.05,.28,fleck)"});
 ${
   !low && !["tile", "wood"].includes(profile.floor)
     ? `// A finer turn of the same photograph carries grain up to the lens.
 float closeUp=1.-smoothstep(3.,15.,length(site-cameraPosition));
 if(closeUp>0.){
  vec3 tiny=texture2D(map,mat2(.6,.8,-.8,.6)*vMapUv*4.3).rgb;
  float ratio=dot(tiny,vec3(.3,.59,.11))/max(.02,dot(textureLod(map,vMapUv,7.).rgb,vec3(.3,.59,.11)));
  floorPhoto*=mix(1.,clamp(ratio,.45,1.7),.62*closeUp);
 }`
     : ""
 }
 groundGrain=clamp(dot(sampleA,vec3(.3,.59,.11))*3.,.0,1.);
 ${
   profile.floor === "sand" || desert
     ? `// Wind bedforms split and flatten in patches. Filter out grazing-angle ridges.
 vec2 bed=site.xz;
 float drift=sin(dot(bed,vec2(1.7,.73)))+.62*sin(dot(bed,vec2(-3.4,1.22)));
 float phase=dot(bed,vec2(11.,21.))+fleck*4.+drift+1.4*sampleB.g;
 float ridge=sin(phase)+.42*sin(phase*1.28+drift*1.7);
 ridge*=smoothstep(.05,.34,fleck+.22*sampleB.g)*(1.-smoothstep(.35,2.,fwidth(phase)))*detailRange;
 gritNormal+=vec3(.038,0.,.077)*ridge;
 floorPhoto*=1.+.058*ridge;`
     : ""
 }
 float lum=dot(floorPhoto,vec3(.3,.59,.11));
 diffuseColor.rgb*=${file === "sandy_gravel" ? "clamp(.12+pow(lum*2.67,1.7)*.72,.2,1.7)" : "clamp(.32+lum*3.8,.24,1.62)"};
 ${["soil", "sand"].includes(profile.floor) && !low ? `// Damp, compacted and wind-sorted patches at three scales.
 diffuseColor.rgb*=.74+.52*(.72*variation+.28*groundPatch(site.xz*1.9));` : ""}
 ${profile.floor === "sand" || desert ? "diffuseColor.rgb*=clamp(.54+lum*1.38,.44,1.4);" : ""}
 ${profile.floor === "asphalt" ? "diffuseColor.rgb=clamp(.27+floorPhoto*7.9,.19,1.74)*(.94+.16*fleck);" : ""}
 ${["wood", "tile"].includes(profile.floor) ? "diffuseColor.rgb=clamp(floorPhoto*5.2+vec3(.12),vec3(.13),vec3(1.57));" : ""}
 ${profile.floor === "sand" ? "diffuseColor.rgb*=.37+.25*smoothstep(.07,.32,fleck); wall=mix(wall,diffuseColor.rgb,.32);" : ""}
 ${profile.floor === "grass" ? `diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.5,.52,.42),floorPhoto*vec3(.8,1.32,.8),.72)*(.86+.62*variation);
 // Mown and trodden swaths, drier on the crowns.
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.52,.3)*(.5+lum),.34*smoothstep(.55,.8,variation+.1*(fleck-.18)));` : ""}
 ${["tile", "wood"].includes(profile.floor) ? "vec2 joint=fract(vMapUv*vec2(4.,8.));diffuseColor.rgb*=.62+.38*smoothstep(0.,.04,min(joint.x,joint.y));" : ""}
 ${s.water ? "diffuseColor.rgb=mix(vec3(.23,.18,.09)*(.65+lum),diffuseColor.rgb,smoothstep(-.1,1.3,site.y+fleck));" : ""}
 #endif
 diffuseColor.rgb=mix(diffuseColor.rgb,wall,stoneWeight);
 // Blend materials after removing hard transitions between adjacent pads.
 float flatness=smoothstep(.9,.985,N.y);
 float pool=puddle(site.xz,rainfall)*smoothstep(.975,.997,N.y)*${drift === 1 || profile.floor === "grass" ? ".3" : "1."};
 float wet=max(rainfall*(.3+.3*variation)*max(0.,N.y),pool);
 diffuseColor.rgb*=(.84+.32*variation)*(1.-wet*.45);
 ${solid ? "" : "diffuseColor.rgb*=1.-.6*grounded(site.xz);"}
 ${s.water && !solid ? `// Swash, soaked sand, and a ragged line where the beach dries out.
 if(site.y<1.2&&site.y>-.8){
  float ragged=.5*groundPatch(site.xz*.31+2.)+.3*groundPatch(site.xz*1.3)-.4;
  float run=.13*(.5+.5*sin(tide*.7+site.x*.07+site.z*.05+ragged*3.));
  float soaked=1.-smoothstep(.1,.5,site.y+ragged*.45);
  float film=1.-smoothstep(run-.02,run+.07,site.y+ragged*.14);
  diffuseColor.rgb*=mix(1.,.56,soaked);
  wet=max(wet,.75*soaked);pool=max(pool,film*.85);
 }` : ""}
 float snowfall=0.;
 `,
          )
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
 ${solid ? "" : `diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),diffuseColor.rgb,${profile.floor === "grass" ? ".86)*.9" : ".88)"};`}
 ${
   drift
     ? `// Wind-packed snow in world metres, over whatever ground is below.
 float pack=.5*groundPatch(site.xz*.061+3.)+.32*groundPatch(site.xz*.37+site.y*.2)+.18*fleck*3.;
 snowfall=smoothstep(${(0.98 - drift * 0.86).toFixed(3)},${(1.06 - drift * 0.74).toFixed(3)},pack+.34*(N.y-.72)+${solid ? ".12*(N.y-.5)" : "0."});
 snowfall*=smoothstep(.3,.62,N.y);
 float crust=.5+.5*sin(dot(site.xz,vec2(2.3,5.1))+pack*9.);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.845,.91)*(.94+.05*crust+.04*pack),snowfall);
 pool*=1.-snowfall;wet*=1.-.6*snowfall;`
     : ""
 }`,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
 roughnessFactor=mix(clamp(mix(floorRoughness,detail.z,stoneWeight)+.08-fleck+.19*(groundGrain-.5),.36,.98),${profile.floor === "grass" ? ".66" : ".5"},wet);
 roughnessFactor=mix(mix(roughnessFactor,.72,snowfall),.045,pool);`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
 vec3 delta=vec3(detail.x-.5,detail.y-.5,detail.x-.5);${!low && (solid || natural) ? "delta+=cragSlope*1.1;" : ""}
 delta=mix(gritNormal,delta,stoneWeight);
 delta*=(1.-.95*pool)*(1.-.72*snowfall);
 ${drift ? "delta+=vec3(.05,0.,.11)*cos(dot(site.xz,vec2(2.3,5.1))+pack*9.)*snowfall*detailRange;" : ""}
 normal=normalize(normal+mat3(viewMatrix)*(delta-N*dot(N,delta))*(.26+1.1*detailRange));`,
          )
          .replace(
            "#include <emissivemap_fragment>",
            `#include <emissivemap_fragment>
 ${
   drift && !low
     ? `// Ice crystals catch the sun one facet at a time.
 {
  vec2 facet=floor(site.xz*64.);
  vec3 h=fract(vec3(facet.xyx)*vec3(.1031,.1030,.0973));h+=dot(h,h.yzx+33.33);h=fract((h.xxy+h.yzz)*h.zyx);
  float wink=step(.9965,fract(h.x+dot(normalize(cameraPosition-site),h*3.)));
  totalEmissiveRadiance+=vec3(.9,.95,1.)*wink*snowfall*detailRange*mirrorDay*(1.-smoothstep(4.,22.,length(site-cameraPosition)));
 }`
     : ""
 }`,
          );
    };
  }
  return { floor, mineral };
}
