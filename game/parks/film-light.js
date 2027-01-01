import * as T from "three";
import { design } from "../expansion/places.js";

// The print curve, shared by the High and Ultra lens and by every built-in
// material that Low and Medium draw straight to the screen. Part linear, part
// ACES in the body, full ACES on the shoulder so that skies and lamps roll off.
T.ShaderChunk.tonemapping_pars_fragment =
  T.ShaderChunk.tonemapping_pars_fragment.replace(
    "vec3 CustomToneMapping( vec3 color ) { return color; }",
    `vec3 CustomToneMapping( vec3 color ) {
	float y = dot( color, vec3( .2126, .7152, .0722 ) );
	float peak = max( color.r, max( color.g, color.b ) );
	float shoulder = mix( .5 * smoothstep( .01, .24, y ), 1., smoothstep( .66, 1.45, peak ) );
	return mix( color, ACESFilmicToneMapping( color ), shoulder );
}`,
  );

// Preserve the park's authored palette. Bias the print slightly toward
// the native soil and facade, keeping whites close to neutral.
export function cameraProfile(id) {
  if (id < 3)
    return [
      new T.Vector4(0.996, 1.023, 1.039, 1.066),
      new T.Vector4(1.059, 1.011, 0.976, 1.043),
      new T.Vector4(0.984, 1.029, 1.052, 1.079),
    ][id];
  const place = design(id - 2);
  const tint = new T.Color(place.c).lerp(new T.Color(place.a), 0.35);
  const l = (tint.r + tint.g + tint.b) / 3;
  const cool = place.sky === "snow" || place.floor === "asphalt";
  return new T.Vector4(
    (cool ? 0.98 : 1.021) + 0.095 * (tint.r - l),
    1.012 + 0.072 * (tint.g - l),
    (cool ? 1.041 : 1.002) + 0.084 * (tint.b - l),
    1.036 + 0.035 * (1 - l),
  );
}

// Radius in render pixels. No temporal accumulation, including after reset.
export function motionStrength(speed, percent) {
  if (!Number.isFinite(speed) || !Number.isFinite(percent)) return 0;
  return (
    2.65 *
    T.MathUtils.clamp(percent * 0.01, 0, 1) *
    T.MathUtils.smoothstep(speed, 60 / 3.6, 132 / 3.6)
  );
}

export const fullScreen =
  "varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}";

// Extract bright radiance before ACES. Four bilinear samples cover the
// 4x4 footprint. Two mip levels spread the halo without a full-size blur.
// Sample shaft visibility along the projected sun ray in this cheap pass.
export function highlights(source, hdr) {
  const target = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    generateMipmaps: true,
    minFilter: T.LinearMipMapLinearFilter,
  });
  const sun = new T.Vector3();
  const material = new T.ShaderMaterial({
    uniforms: {
      photo: { value: source.texture },
      depthMap: { value: source.depthTexture },
      pixel: { value: new T.Vector2() },
      solar: { value: new T.Vector4() },
    },
    vertexShader: fullScreen,
    fragmentShader: `
      uniform sampler2D photo,depthMap;
      uniform vec2 pixel;
      uniform vec4 solar;
      varying vec2 v;
      vec3 extractLight(vec2 p){
        vec3 c=texture2D(photo,p).rgb;
        float m=max(c.r,max(c.g,c.b));
        float excess=max(0.,m-${hdr ? "1.03" : ".765"});
        return min(c*(excess/max(.001,m)),vec3(3.5));
      }
      void main(){
        vec2 a=pixel,b=vec2(a.x,-a.y);
        vec3 energy=extractLight(v-a)+extractLight(v+a)+extractLight(v-b)+extractLight(v+b);
        vec3 glow=energy*.165;
        if(solar.z>0.){
          vec2 ray=solar.xy-v;
          float falloff=1.-smoothstep(.02,.55,length(ray*vec2(solar.w,1.)));
          float openSky=0.;
          float speck=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          for(int i=0;i<8;i++){
            float z=texture2D(depthMap,v+ray*(.02+.095*(float(i)+speck))).r;
            openSky+=smoothstep(.99977,.999985,z);
          }
          glow+=vec3(1.,.79,.51)*(.0455*solar.z*openSky*falloff);
        }
        gl_FragColor=vec4(glow,1.);
      }
    `,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  function update(eye, world, width, height, ultra) {
    target.setSize(Math.ceil(width / 4), Math.ceil(height / 4));
    const u = material.uniforms;
    u.pixel.value.set(1 / width, 1 / height);
    const { solarDirection, solarPower } = world.userData;
    const ray = u.solar.value.set(0, 0, 0, width / height);
    if (!ultra || !solarDirection || !solarPower) return;
    sun.copy(solarDirection).transformDirection(eye.matrixWorldInverse);
    if (sun.z >= 0) return;
    sun.applyMatrix4(eye.projectionMatrix);
    if (Math.max(Math.abs(sun.x), Math.abs(sun.y)) < 1.12)
      ray.set(0.5 + 0.5 * sun.x, 0.5 + 0.5 * sun.y, solarPower, width / height);
  }
  return {
    target,
    material,
    update,
    dispose() {
      material.dispose();
      target.dispose();
    },
  };
}
