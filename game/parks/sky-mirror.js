import * as T from "three";

// Reflected sky for physically based materials. One blurred tap of the
// panorama that already colours the dome, or a two-colour gradient when the
// photo is absent. Glass, paint, water and wet ground share these uniforms,
// so a passing shower changes the reflection together with the sky.
export function skyMirror() {
  return {
    mirrorPhoto: { value: null },
    mirrorLow: { value: new T.Color(0x93ceef) },
    mirrorHigh: { value: new T.Color(0x1766bb) },
    mirrorFloor: { value: new T.Color(0x555048) },
    // photo weight, daylight, cloud cover, panorama offset
    mirrorState: { value: new T.Vector4(0, 1, 0, 0) },
  };
}

export const mirrorGLSL = `
#ifndef SKY_MIRROR
#define SKY_MIRROR
uniform sampler2D mirrorPhoto;
uniform vec3 mirrorLow,mirrorHigh,mirrorFloor;
uniform vec4 mirrorState;
vec3 skyReflection(vec3 d,float rough){
 vec3 c=mix(mirrorLow,mirrorHigh,sqrt(clamp(d.y*1.4,0.,1.)));
 // Brick, soil and bark blur the sky into its gradient. Only smoother
 // surfaces pay for the photograph.
 float clear=mirrorState.x*(1.-smoothstep(.4,.56,rough));
 if(clear>0.&&d.y>-.085){
  vec2 st=vec2(atan(d.z,d.x)*.159155+mirrorState.w,.5+asin(clamp(d.y,-1.,1.))*.31831);
  vec3 photo=textureLod(mirrorPhoto,st,2.+7.*sqrt(rough)).rgb;
  photo*=mix(vec3(.05,.085,.19),vec3(1.16),mirrorState.y);
  c=mix(c,mix(photo,mirrorLow*(.5+photo.g),mirrorState.z*.74),.8*clear*smoothstep(-.085,.23,d.y));
 }
 return mix(mirrorFloor,c,smoothstep(-.12-.3*rough,.06+.3*rough,d.y));
}
#endif
`;

// Feed the reflection into the split-sum specular term of a built-in PBR
// material, including its clear coat. Diffuse light stays with the hemisphere.
export function reflectSky(shader, uniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader =
    mirrorGLSL +
    shader.fragmentShader.replace(
      "#include <lights_fragment_maps>",
      `#include <lights_fragment_maps>
 #ifdef RE_IndirectSpecular
 radiance+=skyReflection(inverseTransformDirection(reflect(-geometryViewDir,geometryNormal),viewMatrix),material.roughness);
 #ifdef USE_CLEARCOAT
 clearcoatRadiance+=skyReflection(inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix),material.clearcoatRoughness);
 #endif
 #endif`,
    );
}
