import * as T from "three";
import { jet } from "./wash.js";

// Visual entrainment proxy. Use normal thrust in flight and recorded motor
// activity on replay. All distances in m, velocities in m/s. No physics writes.
export function liftFraction(s) {
  const f = s.thrust;
  const active = f && s.tick && s.mass > 0 && Object.hasOwn(s, "thrust");
  const power = active
    ? Math.sqrt(Math.max(0, f[0] + f[1] + f[2] + f[3]) / (s.mass * 9.80665))
    : (s.motor || 0) * 2;
  return T.MathUtils.clamp((s.up?.y ?? 1) * power, 0, 1.35);
}
// Footprint of the jet on a level surface: where it lands, how hard, how wide.
const footprint = {};
export function rotorEffect(out, s, level) {
  const j = jet(s, () => level, footprint);
  const strength = j.hit && Math.abs(j.y - level) < 0.3
    ? T.MathUtils.clamp((j.U - 2) / 9, 0, 1.35)
    : 0;
  return out.set(j.x, j.z, strength, 0.5 * j.size + 0.094 * j.length + 0.25 * j.q);
}

// Air striking water presses a shallow dimple, throws rings outward and
// roughens the skin of the water around it. Ring speeds follow the deep-water
// dispersion relation. No history is kept, so seeks and pauses are exact.
export const washGLSL = `
float valueNoise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)))+vec4(0.,127.1,311.7,438.8))*437.585);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
vec3 rotorRings(vec2 world,vec4 source,vec2 velocity,vec2 wind,float time){
 if(source.z<.002)return vec3(0.);
 vec2 offset=world-source.xy;
 if(dot(offset,offset)>225.)return vec3(0.);
 vec2 trail=velocity*.5-wind*.04;
 float stretch=length(trail);
 trail*=min(1.,4.5/max(stretch,.001));
 float age=clamp(-dot(offset,trail)/(.6+dot(trail,trail)),0.,1.);
 offset+=trail*age*.8;
 float r=length(offset),size=max(.25,source.w),q=r/size;
 vec2 outward=offset/max(.045,r);
 float near_=source.z*exp(-q*.75-age*1.1);
 float wide=min(1.,source.z*1.6)*exp(-q*.42-age*1.3);
 float warp=sin(dot(offset,vec2(5.2,6.6))-time*2.3)+.54*sin(dot(offset,vec2(9.8,-11.1))+time*3.5);
 float a=sin(26.*r-time*16.+warp*.8);
 float b=cos(58.*r-time*24.6+1.9*warp);
 // Fine chop blown outward by the stream across the surface.
 vec2 side=vec2(-outward.y,outward.x);
 vec2 loose=vec2(valueNoise(offset*3.1-outward*time*1.6),valueNoise(offset.yx*3.7+9.-outward.yx*time*1.9))*2.-1.;
 float c=sin(31.*r-time*18.+5.*loose.x)*loose.y*1.6;
 float d=sin(dot(offset,vec2(17.,-13.))+7.*loose.y-time*6.)*loose.x*1.6;
 float dimple=-.16*source.z*q*exp(-q*q*3.);
 vec2 slope=outward*(near_*(.25*a+.13*b)+dimple)+wide*.17*(outward*c+side*d);
 float froth=smoothstep(.55,1.15,source.z)*exp(-q*1.5)*(.1+.4*max(0.,a*.6+c-.15));
 return vec3(slope,froth);
}`;

// Grains, soft billows and ballistic spray occupy a fixed GPU buffer.
// Each particle starts at the rotor footprint, including in chase view.
export function surfacePlume(scene, shared, kind) {
  const seed = new Float32Array(360 * 3);
  for (let i = 0; i < seed.length; i++)
    seed[i] = ((i + 1) * [0.724193, 0.618034, 0.413579][i % 3]) % 1;
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(seed, 3));
  const u = {
    clock: shared.clock ?? { value: 0 },
    breeze: shared.breeze ?? { value: new T.Vector2() },
    source: { value: new T.Vector4() },
    level: { value: 0 },
    velocity: { value: new T.Vector2() },
    spray: { value: 0 },
    push: { value: 0 },
    grain: { value: kind === "sand" ? 1 : kind === "soil" ? 0.6 : kind === "snow" ? 0.35 : 0.15 },
    density: { value: 0 },
    sunlight: { value: 1 },
    dust: {
      value: new T.Color(
        kind === "sand"
          ? 0xe4bc78
          : kind === "snow"
            ? 0xeaf8ff
            : kind === "soil"
              ? 0xdd9861
              : 0x9c8b68,
      ),
    },
  };
  const cloud = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
 uniform vec2 breeze,velocity;uniform float level,clock,spray,density,sunlight,push,grain;
 uniform vec4 source;uniform vec3 dust;
 varying vec3 colorP;varying float opacity,billow;
 void main(){
  float life=mix(.7,2.1,position.y)*mix(1.,.34,spray);
  float k=fract(clock/life+position.z);
  float age=k*life;
  float theta=position.x*6.283185+sin(position.z*32.)*.3;
  vec2 radial=vec2(cos(theta),sin(theta));
  billow=(1.-spray)*step(.7,position.y);
  // The sheet of air leaves the footprint at 1.2 q / r, so r grows with the
  // root of time. Heavy grains lag and stay low, fine dust rides the stream.
  float lag=mix(.78,.34,(1.-billow)*grain)*(.55+.45*position.z);
  float start=source.w*(.25+.45*position.y);
  float r=sqrt(start*start+2.4*push*lag*age);
  // Dust is carried back up where the sheet rolls over at its outer edge.
  float curl=smoothstep(.25,1.,k);
  float rise=mix(.05+.2*position.x*r*(.3+curl),.03+.5*position.x*position.x*k*(1.25-k)*(.5+source.z),(1.-billow)*grain);
  if(spray>.5){
   r=start+push*(.35+.5*position.z)*age;
   rise=4.905*age*(life-age)*(.25+position.x);
  }
  vec2 at=source.xy+radial*r+breeze*age*(.1+.5*k)-velocity*age*.35*(1.-k);
  vec3 site=vec3(at.x,level+.02+rise,at.y);
  vec4 eye=viewMatrix*vec4(site,1.);
  float fade=smoothstep(.0,.08,k)*(1.-smoothstep(.35,1.,k))*smoothstep(.11,.7,-eye.z);
  float extent=mix(mix(5.,3.5,spray)+position.z*5.,260.+620.*k,billow);
  gl_PointSize=clamp(extent*(.5+.5*min(1.4,source.w))/max(.5,-eye.z),1.,mix(14.,230.,billow));
  gl_Position=projectionMatrix*eye;
  // Judge a soft puff by its near side, so slopes do not slice it.
  vec4 front=projectionMatrix*vec4(eye.xy,min(-.2,eye.z+.9*billow),1.);
  gl_Position.z=front.z/front.w*gl_Position.w;
  opacity=fade*density*mix(.85,.27,billow);
  colorP=mix(dust,vec3(.72,.9,.97),spray)*sunlight*(.78+.4*position.y);
 }`,
      fragmentShader: `
 varying vec3 colorP;varying float opacity,billow;
 void main(){
 vec2 q=gl_PointCoord-.5;
 float r=dot(q,q)*4.;
 float shape=max(0.,1.-r);
 float alpha=opacity*shape*mix(1.,shape,billow);
 gl_FragColor=vec4(colorP,alpha);
 #include <colorspace_fragment>
 }`,
    }),
  );
  cloud.name = "Rotor spray and dust";
  cloud.frustumCulled = false;
  cloud.visible = false;
  scene.add(cloud);
  return (s, tier, bed, level) => {
    cloud.visible = false;
    if (!s || !tier.effects || tier.quality === 0 || s.p.y < level - 0.14)
      return;
    const wet = bed < 0;
    if (!wet && kind === "sealed") return;
    const wash = rotorEffect(u.source.value, s, level);
    const h = s.p.y - level;
    const damp =
      kind === "snow" ? 0 : T.MathUtils.clamp(s.director?.rain || 0, 0, 1);
    const gust = T.MathUtils.smoothstep(Math.hypot(s.wind.x, s.wind.z), 3, 14);
    const impact = wet
      ? Math.min(1, Math.max(0, -s.v.y) * 0.17) *
        (1 - T.MathUtils.smoothstep(h, 0.05, 0.52))
      : 0;
    // Air speed at the surface that starts to lift each kind of ground.
    const [hold, soil] = wet
      ? [8, 1]
      : { sand: [4.5, 1.15], soil: [4, 1], snow: [2.6, 0.9] }[kind] ?? [5, 0.27];
    const lift = wash.z > 0 ? T.MathUtils.clamp((footprint.U - hold) / 6, 0, 1.2) : 0;
    const blown = wet
      ? 0
      : gust * 0.38 * (1 - T.MathUtils.smoothstep(h, 1, 4)) * (wash.z > 0 ? 1 : 0);
    const intensity = wet ? lift + impact : (lift + blown) * soil * (1 - damp * 0.99);
    u.push.value = Math.max(footprint.q, wet ? impact * 2.5 : 0);
    if (intensity < 0.012) return;
    u.velocity.value.set(s.v.x, s.v.z);
    u.level.value = level;
    u.sunlight.value =
      s.director?.sun == null
        ? 1
        : 0.19 + 0.81 * T.MathUtils.smoothstep(s.director.sun, -0.15, 0.64);
    u.density.value = Math.min(1, intensity);
    u.spray.value = wet ? 1 : 0;
    g.setDrawRange(0, [0, 92, 220, 360][tier.quality] * (!wet && hold === 5 ? 0.35 : 1));
    cloud.visible = true;
  };
}
