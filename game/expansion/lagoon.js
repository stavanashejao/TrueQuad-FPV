import { rotorEffect, washGLSL } from "../parks/interaction.js";
import * as T from "three";
import { WaterField } from "../parks/water.js";

// A dense moving patch follows the eye. The outer ring covers the full park.
// Sample the collision height grid directly, including its triangle diagonal.
export function lagoon(scene, s, ground, sky, solar, resting = 0) {
  const field = new WaterField(s.biome, ground),
    H = s.half,
    N = ground.N;
  const bed = new T.DataTexture(
    ground.heights,
    N + 1,
    N + 1,
    T.RedFormat,
    T.FloatType,
  );
  bed.needsUpdate = true;
  const geometry = new T.PlaneGeometry(2, 2, 88, 88).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      r = Math.max(Math.abs(x), Math.abs(z));
    const f = 11 + 105 * r * r + H * 2.35 * r ** 10;
    p.setXYZ(i, x * f, 0, z * f);
  }
  const u = {
    origin: { value: new T.Vector2() },
    clock: { value: 0 },
    modes: { value: field.pack(0) },
    sky: { value: sky },
    solar: { value: solar },
    bedMap: { value: bed },
    rain: { value: 0 },
    vapour: { value: 0 },
    wash: { value: new T.Vector4() },
    velocity: { value: new T.Vector2() },
    sunPower: { value: 1 },
    energy: { value: 0 },
    wind: { value: new T.Vector2() },
    image: { value: null },
    viewProj: { value: new T.Matrix4() },
    strength: { value: 0 },
  };
  const sample = `uniform sampler2D bedMap;
 float floorAt(vec2 at){
 vec2 g=clamp((at/${(2 * H).toFixed(2)}+.5)*${N}.,vec2(0.),vec2(${N}.-.001));
 ivec2 i=ivec2(g);vec2 f=fract(g);
 float a=texelFetch(bedMap,i,0).r,b=texelFetch(bedMap,i+ivec2(1,0),0).r,c=texelFetch(bedMap,i+ivec2(0,1),0).r,d=texelFetch(bedMap,i+ivec2(1),0).r;
 return f.x+f.y<=1.?a+dot(f,vec2(b-a,c-a)):d+dot(1.-f,vec2(c-d,b-d));
 }`;
  const mat = new T.ShaderMaterial({
    uniforms: u,
    side: T.DoubleSide,
    transparent: true,
    vertexShader:
      sample +
      `uniform vec2 origin;uniform vec4 modes[10];uniform float energy;varying vec3 pt;varying vec2 slope;
 void main(){
 vec2 x=position.xz+origin;float radius=length(position.xz);
 float h=max(0.,-floorAt(x)),y=0.;slope=vec2(0.);
 for(int j=2;j<10;j++){
 vec4 m=modes[j];float phase=dot(x,m.xy)+m.z;
 float a=m.w*(1.-smoothstep(12.+20./length(m.xy),21.+39./length(m.xy),radius));
 y+=a*sin(phase);slope+=m.xy*a*cos(phase);
 }
 float limit=min(1.,.39*h/max(.001,.5*energy));slope*=limit;
 pt=vec3(x.x,clamp(y*limit,-.65,.65),x.y);
 gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
 }`,
    fragmentShader:
      sample +
      `varying vec3 pt;varying vec2 slope;uniform float strength,clock,energy;
 uniform vec2 wind,velocity;uniform vec4 wash;uniform float rain,sunPower,vapour;
 ${washGLSL}
 vec2 rainfall(vec2 x){
 vec2 cell=floor(x);
 vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
 seed+=dot(seed,seed.yzx+19.19);
 seed=fract((seed.xxy+seed.yzz)*seed.zyx);
 float life=fract(seed.z+clock*1.75);
 vec2 delta=fract(x)-.5-(seed.xy-.5)*.21;
 float r=length(delta),wave=r-.36*life;
 return delta/max(.002,r)*cos(wave*128.)*exp(-wave*wave*440.)*(1.-life)*(1.-smoothstep(.28,.39,r));
 }
 uniform vec3 solar,sky;uniform mat4 viewProj;uniform sampler2D image;
 void main(){
 vec3 view=normalize(cameraPosition-pt);
 float depth=max(.0,pt.y-floorAt(pt.xz));
 float distanceToEye=length(cameraPosition-pt);
 float gust=min(1.,length(wind)*.1);
 vec2 dir=wind/max(.25,length(wind));
 // Bounded offsets avoid a jump on a wind change late in a flight.
 vec2 p=pt.xz-dir*(.24*sin(clock*.72)+.14*sin(clock*1.36));
 float macro=sin(dot(pt.xz,vec2(.64,.53))-.91*clock);
 vec2 cap=vec2(cos(p.x*2.7+p.y*1.3+clock+macro),sin(p.y*4.-clock*2.+p.x+macro*.45));
 vec2 fine=vec2(sin(7.1*p.x+4.3*p.y-clock*4.2+cap.y),cos(11.7*p.y+3.2*p.x-clock*2.1+cap.x));
 vec2 grad=slope+(cap+.47*fine*(1.-smoothstep(8.,38.,distanceToEye)))*(.012+.061*gust+.03*energy)*(1.-smoothstep(30.,130.,distanceToEye));
 vec3 ring=rotorRings(pt.xz,wash,velocity,wind,clock);
 grad+=ring.xy;
 if(rain>.004&&distanceToEye<19.)grad+=.22*rain*rainfall(pt.xz*1.9)*(1.-smoothstep(7.,19.,distanceToEye));
 vec3 normal=normalize(vec3(-grad.x,1.,-grad.y));
 vec3 r=reflect(-view,normal);
 vec3 reflected=mix(sky,vec3(.055,.22,.51)*sky.b,smoothstep(.03,.8,r.y));
 if(strength>.0){
 vec4 q=viewProj*vec4(pt.x,0.,pt.z,1.);
 vec2 uv=q.xy/max(.0001,q.w)*.5+.5;
 uv+=grad*.073;
 float valid=smoothstep(.0,.064,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 reflected=mix(reflected,texture2D(image,uv).rgb,valid*strength*step(.001,q.w));
 }
 float f=(.035+.92*pow(1.-clamp(dot(view,normal),0.,1.),5.))*(.25+.75*smoothstep(.02,.45,depth));
 vec3 base=mix(vec3(.01,.37,.32),vec3(.003,.055,.108),1.-exp(-depth*.42))*(.12+sky.b);
 float edge=.32+.12*macro+.11*cap.y+energy;
 // Ripple marks in the sand break up the waterline.
 float skim=depth+.05*cap.y+.035*fine.x+.05*macro;
 float surf=(1.-smoothstep(.02,edge+.13,skim))*(.66+.34*sin(clock*.7+skim*14.+macro*1.6));
 float foam=clamp(surf*(.58+.23*cap.x+.12*fine.y+.1*macro)+ring.z+smoothstep(.24,.47,length(grad))*gust*.34,0.,1.);
 base*=1.+.12*macro*exp(-depth*.46);
 base=mix(base,vec3(.025,.51,.42)*(.15+sky.b),.52*exp(-depth*.23));
 vec3 c=mix(base,reflected,f)+sunPower*pow(max(0.,dot(r,solar)),260.)*vec3(1.,.83,.53);
 c=mix(c,vec3(.81,.92,.96)*sky.b,foam);
 c=mix(c,sky,smoothstep(${(H * 0.8).toFixed(1)},${(2 * H).toFixed(1)},length(cameraPosition-pt))*.86);
 if(vapour>.01&&cameraPosition.y>0.){
  // The same morning mist that lies on the land. Water is where it forms.
  float up=cameraPosition.y/4.4,column=up<.02?1.:(1.-exp(-up))/up;
  c=mix(c,sky*1.05+.015,vapour*(1.-exp(-distanceToEye*.021*column)));
 }
 if(cameraPosition.y<0.)c=mix(base*.68,vec3(.0,.15,.18),.63);
 gl_FragColor=vec4(c,clamp(.33+f+depth*.24+foam,0.,1.)*mix(1.,max(smoothstep(0.,.26,skim),foam*smoothstep(-.03,.05,skim)),step(0.,cameraPosition.y)));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const mesh = new T.Mesh(geometry, mat);
  mesh.name = "Wind sea";
  mesh.frustumCulled = false;
  scene.add(mesh);
  const cam = new T.PerspectiveCamera(),
    planes = [new T.Plane(new T.Vector3(0, 1, 0), 0.04)];
  const view = new T.Frustum(),
    vp = new T.Matrix4();
  const shore = new T.Box3();
  const step = (2 * H) / N;
  for (let j = 0; j <= N; j++)
    for (let i = 0; i <= N; i++) {
      if (ground.heights[j * (N + 1) + i] <= 0)
        shore.expandByPoint(new T.Vector3(i * step - H, 0, j * step - H));
    }
  shore.expandByVector(new T.Vector3(step, 1, step));
  let target,
    last = -1;
  return {
    update(renderer, eye, t, refresh, state, tier) {
      const x = state.wind?.x || 0,
        z = state.wind?.z || 0;
      const sea = state.water ?? field;
      if (sea === field) field.setWind(x, z);
      u.clock.value = t;
      u.wind.value.set(x, z);
      const d = state.director;
      u.vapour.value = tier.effects ? 0.8 * (d ? (d.morning ?? 0) : resting) : 0;
      u.rain.value = tier.effects && tier.quality > 0 ? (d?.rain ?? 0) : 0;
      u.sunPower.value = d
        ? T.MathUtils.smoothstep(d.sun, -0.09, 0.32) * (1 - 0.82 * (d.rain ?? 0))
        : T.MathUtils.smoothstep(sky.b, 0.08, 0.37);
      u.velocity.value.set(state.v?.x ?? 0, state.v?.z ?? 0);
      const location = state.p,
        bedY = ground(location.x, location.z);
      if (tier.effects && bedY < 0 && location.y < 6)
        rotorEffect(
          u.wash.value,
          state,
          sea.height(location.x, location.z, t, bedY),
        );
      else u.wash.value.set(0, 0, 0, 1);
      u.energy.value = sea.hs;
      u.modes.value = sea.pack(t);
      u.origin.value.set(eye.position.x, eye.position.z);
      u.strength.value = 0;
      if (!tier.water || !renderer?.isWebGLRenderer || eye.position.y < 0)
        return;
      // Skip the second scene pass while the shoreline is outside the view.
      eye.updateMatrixWorld(true);
      vp.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      if (
        shore.isEmpty() ||
        !view.setFromProjectionMatrix(vp).intersectsBox(shore)
      )
        return;
      const w = tier.water === 2 ? 448 : 256;
      if (!target) {
        target = new T.WebGLRenderTarget(w, (w * 9) / 16);
        u.image.value = target.texture;
      }
      if (target.width !== w) {
        target.setSize(w, (w * 9) / 16);
        last = -1;
      }
      if (
        refresh &&
        (t < last || t - last > (tier.water === 2 ? 0.075 : 0.16))
      ) {
        cam.copy(eye);
        cam.position.y *= -1;
        cam.quaternion.x *= -1;
        cam.quaternion.z *= -1;
        cam.updateMatrixWorld(true);
        u.viewProj.value.multiplyMatrices(
          cam.projectionMatrix,
          cam.matrixWorldInverse,
        );
        const old = renderer.getRenderTarget(),
          clip = renderer.clippingPlanes;
        mesh.visible = false;
        try {
          renderer.clippingPlanes = planes;
          renderer.setRenderTarget(target);
          renderer.render(scene, cam);
          last = t;
        } finally {
          renderer.setRenderTarget(old);
          renderer.clippingPlanes = clip;
          mesh.visible = true;
        }
      }
      if (last >= 0 && t >= last)
        u.strength.value = Math.max(0, 1 - Math.max(0, t - last - 0.22) * 3);
    },
    dispose() {
      bed.dispose();
      target?.dispose();
    },
  };
}
