import * as T from "three";

// Air pushed down by the rotors, as one field that grass, leaves, litter,
// dust and water all read. Visual only. Nothing here writes to the physics.
//
// Momentum theory gives the fully contracted wake, U0 = 2 sqrt(T / (2 rho A)).
// Further down it behaves as a free round jet: with q = sqrt(T / rho) the
// centre speed is 7 q / s and the half width grows by 0.094 s. Where it meets
// the ground it turns into a wall jet that slows as 1.2 q / r (Poreh, Witze).
const rho = 1.225,
  decay = 7,
  spread = 0.094,
  wall = 1.2,
  reach = 32,
  trails = 6;

export function thrustOf(s) {
  const f = s.thrust;
  const live = f && s.tick && s.mass > 0 && Object.hasOwn(s, "thrust");
  if (live) return Math.max(0, f[0] + f[1] + f[2] + f[3]);
  // Recordings hold motor activity only. Hover is near half of full speed.
  const mass = s.mass > 0 ? s.mass : 0.65 * ((s.arm || 0.15) / 0.15) ** 2.4;
  return mass * 9.80665 * ((s.motor || 0) * 2) ** 2;
}

// Follow the jet from the rotors to the first surface it meets. Air already
// on its way keeps falling while the aircraft moves on, and the wind carries
// it, so at speed the footprint trails well behind.
export function jet(s, surface, out = {}) {
  const thrust = thrustOf(s),
    arm = s.arm || 0.15,
    d = s.d > 0.01 && s.d < 2 ? s.d : arm * 0.85;
  let q = Math.sqrt(thrust / rho);
  const U0 = thrust ? 2 * Math.sqrt(thrust / (2 * rho * Math.PI * d * d)) : 0;
  const up = s.up,
    ax = -(up?.x ?? 0),
    ay = -(up?.y ?? 1),
    az = -(up?.z ?? 0);
  const cx = (s.wind?.x ?? 0) - (s.v?.x ?? 0),
    cz = (s.wind?.z ?? 0) - (s.v?.z ?? 0),
    cross = Math.hypot(cx, cz);
  const start = U0 ? (decay * q) / U0 : 0,
    age = (l) => (l < start ? l / U0 : start / U0 + (l * l - start * start) / (2 * decay * q));
  out.q = q;
  out.U0 = U0;
  out.size = arm + d / 2;
  out.x = s.p.x;
  out.y = s.p.y;
  out.z = s.p.z;
  out.hit = false;
  out.U = 0;
  out.length = 0;
  if (!(U0 > 0.5)) {
    out.q = 0;
    return out;
  }
  // A roof, deck or launch pad straight below stops the jet before the land.
  const below = Object.hasOwn(s, "clearance") && Number.isFinite(s.clearance) ? s.p.y - s.clearance : -Infinity,
    land = (x, z) => {
      const y = surface(x, z);
      return below > y + 0.4 && Math.hypot(x - s.p.x, z - s.p.z) < 3 ? below : y;
    };
  // No useful speed is left beyond this distance.
  const far = Math.min(reach, (decay * q) / 0.8);
  let l = 0,
    gap = s.p.y - land(s.p.x, s.p.z),
    x = s.p.x,
    y = s.p.y,
    z = s.p.z;
  for (let i = 0; i < 24 && l < far; i++) {
    const next = Math.min(far, l + Math.max(0.12, Math.min(2.5, gap * 0.7))),
      t = age(next),
      nx = s.p.x + ax * next + cx * t,
      ny = s.p.y + ay * next,
      nz = s.p.z + az * next + cz * t,
      g = ny - land(nx, nz);
    if (g <= 0) {
      const f = gap > 0 ? gap / (gap - g) : 0;
      x += (nx - x) * f;
      z += (nz - z) * f;
      y = land(x, z);
      l += (next - l) * f;
      out.hit = true;
      break;
    }
    x = nx;
    y = ny;
    z = nz;
    l = next;
    gap = g;
  }
  // A crossing stream draws the jet out and thins it.
  const thin = 1 / (1 + (0.3 * cross * age(l)) / (0.3 + 0.2 * l));
  q *= Math.sqrt(thin);
  out.q = q;
  out.x = x;
  out.y = y;
  out.z = z;
  out.length = l;
  out.U = Math.min(U0, (decay * q) / Math.max(0.02, l));
  return out;
}

// Uniforms are shared by reference with every material that feels the air.
export function rotorWash(surface) {
  const uniforms = {
    washFrom: { value: new T.Vector4() },
    washTo: { value: new T.Vector4() },
    washReach: { value: 0 },
    washPass: { value: new T.Vector4() },
    washPassWay: { value: new T.Vector3(1, 0, 0) },
    washShape: { value: new T.Vector4(0, 0.2, 0, 0) },
    washTrail: { value: Array.from({ length: trails }, () => new T.Vector4()) },
  };
  const state = jet({ p: new T.Vector3() }, () => 0),
    past = [];
  let last = null,
    saved = -1;
  const wash = {
    uniforms,
    state,
    dt: 0,
    // A car, train or rider drags air along. The nearest one counts.
    passing(actors, eye) {
      const pass = uniforms.washPass.value,
        way = uniforms.washPassWay.value;
      pass.w = 0;
      let best = 55 * 55;
      for (const a of actors ?? []) {
        const speed = Math.hypot(a.velocity.x, a.velocity.z);
        if (speed < 3) continue;
        const d = a.position.distanceToSquared(eye);
        if (d > best) continue;
        best = d;
        const box = a.body?.[0];
        pass.set(a.position.x, a.position.y, a.position.z, Math.min(14, 0.55 * speed));
        way.set(a.velocity.x / speed, box ? 0.35 * Math.min(box[3], box[5]) + 0.5 : 1, a.velocity.z / speed);
      }
    },
    update(s, t) {
      const from = uniforms.washFrom.value,
        to = uniforms.washTo.value,
        shape = uniforms.washShape.value;
      // A seek, restart or long pause starts from still air.
      if (last === null || t < last || t - last > 0.6 || !s) {
        past.length = 0;
        saved = -1;
        wash.dt = 0;
      } else wash.dt = t - last;
      last = t;
      if (!s) {
        state.q = state.U = state.U0 = 0;
        state.hit = false;
        from.set(0, 0, 0, 0);
        to.set(0, 0, 0, 0);
      } else {
        jet(s, surface, state);
        from.set(s.p.x, s.p.y, s.p.z, state.q);
        to.set(state.x, state.y, state.z, state.U);
      }
      shape.set(state.U0, state.size, state.hit ? 1 : 0, t % 1000);
      if (s && state.q > 0 && (saved < 0 || t - saved > 0.13)) {
        saved = t;
        past.push({ x: state.x, y: s.p.y, z: state.z, u: state.hit ? state.U : 0, t });
        if (past.length > trails) past.shift();
      }
      // Stems and branches ring down in about a second after the air has gone.
      uniforms.washTrail.value.forEach((v, i) => {
        const e = past[i];
        if (e) v.set(e.x, e.y, e.z, e.u * Math.exp((e.t - t) / 0.75));
        else v.set(0, 0, 0, 0);
      });
      // Nothing outside this circle needs the sums in the shader.
      let reach2 = 0;
      if (s && state.q > 0.01)
        reach2 = (Math.hypot(state.x - from.x, state.z - from.z) + Math.max(2, 1.2 * state.q / 0.3)) ** 2;
      if (s) for (const v of uniforms.washTrail.value)
        if (v.w > 0.2) reach2 = Math.max(reach2, (Math.hypot(v.x - from.x, v.z - from.z) + 4) ** 2);
      uniforms.washReach.value = Math.min(1600, reach2);
    },
    // The same field on the processor, for loose leaves on the ground.
    at(x, y, z, out) {
      out.set(0, 0, 0);
      if (!state.hit || state.q < 0.01) return out;
      const dx = x - state.x,
        dz = z - state.z,
        r = Math.hypot(dx, dz),
        core = 0.5 * state.size + spread * state.length,
        h = Math.max(0, Math.abs(y - state.y) - 0.35 * r) / (0.25 + 0.2 * r);
      const u = Math.min(state.U, (wall * state.q) / Math.max(0.05, r)) *
        T.MathUtils.smoothstep(r, 0, core) * Math.exp(-h * h);
      return u < 0.3 ? out : out.set((dx / Math.max(r, 0.01)) * u, 0, (dz / Math.max(r, 0.01)) * u);
    },
  };
  return wash;
}

// washAir: air velocity in m/s. washBend: a steady push from 0 to 1 that
// follows drag over stiffness, plus the quick shake of leaves in the stream.
export const washAirGLSL = `
uniform float washReach;uniform vec4 washPass;uniform vec3 washPassWay;
uniform vec4 washFrom,washTo,washShape,washTrail[${trails}];
// wide: half width over which a branch shares the push of the stream, in m.
vec3 washStream(vec3 at,float wide){
 if(washFrom.w<.01)return vec3(0.);
 vec3 rel=at-washFrom.xyz;
 if(dot(rel,rel)>1400.)return vec3(0.);
 vec3 axis=washTo.xyz-washFrom.xyz;
 float len=max(length(axis),.02);axis/=len;
 float s=dot(rel,axis);
 vec3 v=vec3(0.);
 if(s>0.&&s<len+.4){
  vec3 off=rel-axis*s;
  float half_=max(wide,.5*washShape.y+${spread}*s);
  v=axis*min(washShape.x,${decay}.*washFrom.w/max(s,.05))*exp(-.69*dot(off,off)/(half_*half_));
 }
 if(washShape.z>.5){
  vec3 d=at-washTo.xyz;
  float r=length(d.xz),core=.5*washShape.y+${spread}*len;
  float h=max(0.,abs(d.y)-.35*r)/(.25+.2*r);
  float u=min(washTo.w,${wall}*washFrom.w/max(r,.05))*smoothstep(0.,core,r)*exp(-h*h);
  v=mix(v,vec3(d.x,0.,d.z)/max(r,.01)*u,exp(-h*h));
 }
 return v;
}
vec3 washAir(vec3 at){return washStream(at,0.);}
float washStir(vec3 at){
 float u=0.;
 for(int i=0;i<${trails};i++){
  vec4 e=washTrail[i];
  if(e.w<.2)continue;
  vec2 d=at.xz-e.xz;
  u=max(u,e.w*exp(-dot(d,d)*.28)*(1.-smoothstep(0.,1.5,at.y-e.y)));
 }
 return u;
}
// Push of a passing vehicle: a short bow wave aside, then a long wake behind.
vec3 passBend(vec3 at,float seed,float stiff){
 if(washPass.w<.1)return vec3(0.);
 vec3 rel=at-washPass.xyz;
 float behind=-dot(rel.xz,washPassWay.xz);
 if(behind<-4.||behind>26.||rel.y>5.||rel.y<-4.)return vec3(0.);
 float across=dot(rel.xz,vec2(-washPassWay.z,washPassWay.x)),half_=washPassWay.y+.09*max(0.,behind);
 float u=washPass.w*exp(-across*across/(half_*half_*3.2))*exp(-max(0.,behind)/10.)*smoothstep(-4.,-.5,behind);
 if(u<.2)return vec3(0.);
 vec2 aside=vec2(-washPassWay.z,washPassWay.x)*sign(across)*(1.-smoothstep(-1.,3.,behind));
 vec2 push=mix(aside,washPassWay.xz,smoothstep(-1.5,2.5,behind));
 float t=washShape.w,shake=u/(u+stiff)*.34;
 return vec3(push.x,0.,push.y)*u*u/(u*u+stiff*stiff)+vec3(sin(t*13.+seed*7.),.4*sin(t*17.+seed*11.),cos(t*15.+seed*5.))*shake;
}
vec3 rotorBend(vec3 at,float seed,float stiff,float wide);
vec3 washBend(vec3 at,float seed,float stiff,float wide){
 return rotorBend(at,seed,stiff,wide)+passBend(at,seed,stiff);
}
vec3 rotorBend(vec3 at,float seed,float stiff,float wide){
 vec2 gap=at.xz-washFrom.xz;if(dot(gap,gap)>=washReach)return vec3(0.);
 vec3 v=washStream(at,wide);
 float u=length(v),w=max(u,washStir(at));
 if(w<.25)return vec3(0.);
 float shake=w/(w+stiff),t=washShape.w;
 return v*u/(u*u+stiff*stiff)+vec3(sin(t*17.+seed*7.),.45*sin(t*21.+seed*11.),cos(t*19.+seed*5.))*shake*.36;
}
vec3 washLocal(mat4 m,vec3 d){
 return vec3(dot(m[0].xyz,d)/dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,d)/dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,d)/dot(m[2].xyz,m[2].xyz));
}
`;
