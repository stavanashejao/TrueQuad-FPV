// What each part is made of. Patterns are drawn in the shader from the object
// position, so they stay sharp up close and need no texture download.
import * as T from "three";
export const carbonTone = 0x2a2d32, darkTone = 0x22252a;
const weave = (unit) => /* glsl */ `
  // 2 x 2 twill. Tows run across and along the plate and catch the light in turn.
  vec3 wn=abs(normalize(cross(dFdx(weavePoint),dFdy(weavePoint))));
  vec3 wp=weavePoint/${unit.toFixed(5)};
  vec2 wu=wn.y>max(wn.x,wn.z)?wp.xz:wn.x>wn.z?wp.zy*vec2(1.,4.):wp.xy*vec2(1.,4.);
  float flat_=step(max(wn.x,wn.z),wn.y);
  vec2 wc=floor(wu), wf=fract(wu)-.5;
  float fade=1.-smoothstep(.22,.8,max(fwidth(wu.x),fwidth(wu.y)));
  float over=step(mod(wc.x+wc.y,4.),1.5);
  float round_=1.-3.1*(over>.5?wf.x*wf.x:wf.y*wf.y);
  float fibre=.5+.5*sin((over>.5?wf.x:wf.y)*44.);
  float tow=mix(.74,(over>.5?1.06:.5)*round_*(.9+.2*fibre),fade*flat_);
  // Cut edges show the pressed layers.
  tow=mix(mix(.62,.5+.34*step(.5,fract(wp.y*2.6)),1.-smoothstep(.2,.7,fwidth(wp.y*2.6))),tow,flat_);
`;
// role: carbon, metal, anodised, plastic, wrap, rubber, blade, board, print
export function surface(color, role, unit = 2.1) {
  const look = {
    carbon: { metalness: 0.12, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.22 },
    metal: { metalness: 0.96, roughness: 0.27 },
    anodised: { metalness: 0.82, roughness: 0.34, clearcoat: 0.18, clearcoatRoughness: 0.3 },
    plastic: { metalness: 0, roughness: 0.5, clearcoat: 0.12, clearcoatRoughness: 0.4 },
    wrap: { metalness: 0, roughness: 0.4, clearcoat: 0.75, clearcoatRoughness: 0.24 },
    rubber: { metalness: 0, roughness: 0.82 },
    blade: { metalness: 0, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.12,
      transparent: true, opacity: 0.84, forceSinglePass: true },
    board: { metalness: 0.05, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.2 },
  }[role];
  const m = new T.MeshPhysicalMaterial({ color, side: role === "blade" ? T.FrontSide : T.DoubleSide, ...look });
  m.userData.role = role;
  if (role !== "carbon") return m;
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = "varying vec3 weavePoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", "#include <begin_vertex>\n weavePoint=position;");
    shader.fragmentShader = "varying vec3 weavePoint;\n" + shader.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + weave(unit) + "  diffuseColor.rgb*=tow*1.35;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor*=mix(1.22,.72,tow);");
  };
  m.customProgramCacheKey = () => "carbon" + unit;
  return m;
}
