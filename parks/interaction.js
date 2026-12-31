import * as T from "three";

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
export function rotorEffect(out, s, level) {
  const scale = T.MathUtils.clamp((s.arm || 0.15) / 0.15, 0.45, 2.2);
  const h = Math.max(0, s.p.y - level);
  const pressure =
    liftFraction(s) *
    Math.exp((-h * 1.26) / scale) *
    (1 - T.MathUtils.smoothstep(h, 2 * scale, 4 * scale));
  return out.set(s.p.x, s.p.z, pressure, scale);
}

// A short advected wake is evaluated from instantaneous velocity. No particle
// history is integrated across seeks or pauses. The offset envelope is bounded.
export const washGLSL = `
vec3 rotorRings(vec2 world,vec4 source,vec2 velocity,vec2 wind,float time){
 if(source.z<.002)return vec3(0.);
 vec2 offset=world-source.xy;
 if(dot(offset,offset)>100.)return vec3(0.);
 vec2 trail=velocity*.15-wind*.042;
 float stretch=length(trail);
 trail*=min(1.,1.6/max(stretch,.001));
 float age=clamp(-dot(offset,trail)/(.6+dot(trail,trail)),0.,1.);
 offset+=trail*age*.71;
 float r=length(offset)/max(.4,source.w);
 float taper=source.z*exp(-r*.92-age*.9);
 vec2 phase=offset/max(.4,source.w);
 float warp=sin(dot(phase,vec2(8.2,9.6))-time*2.34)+.54*sin(dot(phase,vec2(12.8,-17.1))+time*3.47);
 float a=sin(21.*r-time*13.+warp*1.06);
 float b=cos(47.*r-time*26.+2.1*warp);
 return vec3(offset/max(.045,length(offset))*taper*(.29*a+.136*b),taper*(.025+.134*max(0.,a+b*.58-.24)));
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
 uniform vec2 breeze,velocity;uniform float level,clock,spray,density,sunlight;
 uniform vec4 source;uniform vec3 dust;
 varying vec3 colorP;varying float opacity,billow;
 void main(){
  float life=mix(.48,1.48,position.y)*mix(1.,.57,spray);
  float k=fract(clock/life+position.z);
  float age=k*life;
  float theta=position.x*6.283185+sin(position.z*32.)*.3;
  vec2 radial=vec2(cos(theta),sin(theta));
  billow=(1.-spray)*step(.68,position.y);
  vec2 drift=breeze*age*(.16+.44*k)-velocity*age*.65;
  float size=source.w;
  vec2 at=source.xy+radial*size*(.14+(.78+position.z*1.64)*sqrt(k)*(.41+source.z))+drift;
  float rise=spray>.5?4.905*age*(life-age):(.08+position.x*.85)*k*(1.35-k)+.11*billow;
  vec3 site=vec3(at.x,level+.03+size*rise*(.38+.83*source.z),at.y);
  vec4 eye=viewMatrix*vec4(site,1.);
  float fade=smoothstep(.0,.10,k)*(1.-smoothstep(.31,1.,k))*smoothstep(.11,.7,-eye.z);
  float extent=mix(2.3+position.z*3.,46.+99.*k,billow);
  gl_PointSize=clamp(extent*size/max(.8,-eye.z),1.,94.);
  gl_Position=projectionMatrix*eye;
  opacity=fade*density*mix(.88,.19,billow);
  colorP=mix(dust,vec3(.65,.89,1.),spray)*sunlight*(.7+.66*position.y);
 }`,
      fragmentShader: `
 varying vec3 colorP;varying float opacity,billow;
 void main(){
 vec2 q=gl_PointCoord-.5;
 float r=dot(q,q)*4.;
 float shape=max(0.,1.-r);
 float alpha=opacity*shape*mix(1.,shape*(.83+.17*sin(q.x*24.+sin(q.y*17.))),billow);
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
    const soil =
      kind === "sand"
        ? 1.15
        : kind === "soil"
          ? 1
          : kind === "snow"
            ? 0.72
            : 0.27;
    const intensity = wet
      ? wash.z + impact
      : (wash.z + gust * 0.38 * (1 - T.MathUtils.smoothstep(h, 1, 4))) *
        soil *
        (1 - damp * 0.99);
    if (intensity < 0.012) return;
    u.velocity.value.set(s.v.x, s.v.z);
    u.level.value = level;
    u.sunlight.value =
      s.director?.sun == null
        ? 1
        : 0.19 + 0.81 * T.MathUtils.smoothstep(s.director.sun, -0.15, 0.64);
    u.density.value = Math.min(1, intensity);
    u.spray.value = wet ? 1 : 0;
    g.setDrawRange(0, [0, 92, 220, 360][tier.quality]);
    cloud.visible = true;
  };
}
