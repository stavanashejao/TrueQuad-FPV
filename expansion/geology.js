import * as T from "three";

// Triplanar strata, weathered patches and packed normal XY + roughness.
// All measurements are world metres so neighbouring cells share one phase.
export function geology(photo, s, profile, low, weather) {
  const desert = [14, 15, 23].includes(s.n);
  const snow = profile.sky === "snow";
  const natural = ["soil", "sand", "grass", "stone"].includes(profile.floor);
  const floor = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
  });
  const mineral = new T.MeshStandardMaterial({ roughness: 0.85 });
  const maps = { cliff: { value: null }, relief: { value: null } };
  const rockFile = desert ? "rock_face_03" : "cliff_side";
  photo(rockFile, (t) => (maps.cliff.value = t));
  if (!low)
    photo(rockFile + "_surface", (t) => {
      t.colorSpace = T.NoColorSpace;
      maps.relief.value = t;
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
        `varying vec3 site,upward;uniform sampler2D cliff,relief;uniform float rainfall;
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
 ${
   solid || natural
     ? `
 vec3 grain=strata(cliff,P,axis);
 wall*=clamp(.26+grain*3.55,vec3(.18),vec3(1.52));
 wall*=.77+min(.41,1.2*fleck);
 ${desert ? "wall*=vec3(1.12,.95,.77)*(.88+.12*sin(site.y*2.8+fleck*3.));" : ""}
 ${snow ? "wall=mix(wall,vec3(.85,.91,.98),smoothstep(.46,.87,N.y+fleck*.54));" : ""}
 ${profile.floor === "grass" ? "wall=mix(wall,vec3(.072,.136,.024),smoothstep(.18,.39,fleck)*smoothstep(.1,.7,N.y));" : ""}
 ${low ? "" : "detail=strata(relief,P,axis);"}`
     : ""
 }
 #ifdef USE_MAP
 vec3 sampleA=texture2D(map,vMapUv).rgb;
 vec3 sampleB=texture2D(map,mat2(.82,-.57,.57,.82)*vMapUv*.37).rgb;
 vec3 floorPhoto=mix(sampleA,sampleB,.22+.27*smoothstep(.05,.28,fleck));
 float lum=dot(floorPhoto,vec3(.3,.59,.11));
 diffuseColor.rgb*=clamp(.32+lum*3.8,.24,1.62);
 ${profile.floor === "sand" ? "diffuseColor.rgb*=.59+.24*smoothstep(.07,.32,fleck); wall=mix(wall,diffuseColor.rgb,.32);" : ""}
 ${profile.floor === "grass" ? "diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.66,.67,.57),floorPhoto*vec3(.95,1.24,.86),.6);" : ""}
 ${["tile", "wood"].includes(profile.floor) ? "vec2 joint=fract(vMapUv*vec2(4.,8.));diffuseColor.rgb*=.62+.38*smoothstep(0.,.04,min(joint.x,joint.y));" : ""}
 ${s.water ? "diffuseColor.rgb=mix(vec3(.23,.18,.09)*(.65+lum),diffuseColor.rgb,smoothstep(-.1,1.3,site.y+fleck));" : ""}
 #endif
 diffuseColor.rgb=mix(diffuseColor.rgb,wall,stoneWeight);
 // Blend materials after removing hard transitions between adjacent pads.
 float wet=rainfall*(.29+.71*smoothstep(.07,.29,fleck)*max(0.,N.y));
 diffuseColor.rgb*=1.-wet*.32;
 `,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            `#include <roughnessmap_fragment>
 roughnessFactor=mix(clamp(detail.z+.17-fleck,.36,.98),.13,wet);`,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
 vec3 delta=vec3(detail.x-.5,detail.y-.5,detail.x-.5);
 normal=normalize(normal+mat3(viewMatrix)*(delta-N*dot(N,delta))*stoneWeight*(.22+detailRange));`,
          );
    };
  }
  return { floor, mineral };
}
