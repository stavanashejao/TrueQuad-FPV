// Fixed object-space wear for the workbench and menu. The save contains
// severity per component, not an impact location or terrain sample. The
// material patterns and fracture sites are illustrative and reproducible.
import * as T from "three";
const tau = Math.PI * 2;
const char = 0x100e0e,
  ash = 0x585450,
  bronze = 0xb0642e,
  foil = 0xbfc9c7;
const dirt = [0x44261a, 0x774225, 0x9a6538, 0x523321, 0xbf945d];
const fire = ["fc", "esc", "vtx"];
const hashGLSL = /*glsl*/ `
varying vec3 surfacePoint;
uniform vec4 abrasion;
uniform vec3 hotSpot;
float dirtHash(vec2 p) {
  vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  h+=dot(h,h.yzx+33.33);
  return fract((h.x+h.y)*h.z);
}
float grit(vec2 p) {
  vec2 f=fract(p), k=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(dirtHash(k),dirtHash(k+vec2(1,0)),f.x),
    mix(dirtHash(k+vec2(0,1)),dirtHash(k+vec2(1)),f.x),f.y);
}
`;
const patina = /*glsl*/ `
  #include <metalnessmap_fragment>
  // Oblique planes carry marks continuously over adjoining materials.
  vec3 q=surfacePoint/abrasion.y;
  vec2 t=q.xz+q.y*vec2(.34,.91)+abrasion.z;
  float fine=grit(t*8.);
  float soil=.54*grit(t*.51)+.27*grit(t*2.4)+.19*fine;
  float loss=abrasion.x;
  float crust=smoothstep(.71-loss*.24,.76-loss*.24,soil);
  float fleck=smoothstep(.78,.85,fine);
  vec3 ochre=mix(vec3(.053,.021,.009),vec3(.325,.155,.055),fine);
  float dust=clamp((.12+.22*loss)*fine+crust+fleck*.66,0.,1.);
  vec2 across=vec2(t.x*.79+t.y*.62,t.x*.62-t.y*.79);
  float polish=smoothstep(.86,.94,grit(across*vec2(.63,19.0)+fine*.45));
  float scratch=polish*(.6+.36*loss);
  float heat=abrasion.w*(1.-smoothstep(.35,1.32,
     length((surfacePoint.xz-hotSpot.xz)/hotSpot.y)+.68*(soil-.5)));
  // A hot metal fringe, matte soot and a charred core.
  vec3 base=mix(diffuseColor.rgb,ochre,dust);
  base=mix(base,vec3(.39,.32,.22),scratch);
  base=mix(base,vec3(.35,.095,.016),smoothstep(.04,.57,heat)*.87);
  diffuseColor.rgb=mix(base,vec3(.003,.002,.002)+fine*fine*.018,smoothstep(.29,.68,heat));
  roughnessFactor=mix(roughnessFactor,.95,max(heat,dust));
  metalnessFactor*=1.-max(heat,dust);
`;
function surface(obj, amount, scale, seed, hot) {
  const abrasion = new T.Vector4(
    Math.sqrt(amount),
    scale,
    seed,
    hot ? Math.min(1, amount * 6) : 0,
  );
  const hotSpot = hot ? new T.Vector3(...hot) : new T.Vector3(0, 1, 0);
  for (const mesh of obj.children) {
    if (!mesh.isMesh || mesh.name === "Front element") continue;
    const m = mesh.material;
    const before = m.onBeforeCompile, kind = m.customProgramCacheKey();
    m.onBeforeCompile = (shader) => {
      before.call(m, shader);
      shader.uniforms.abrasion = { value: abrasion };
      shader.uniforms.hotSpot = { value: hotSpot };
      shader.vertexShader =
        "varying vec3 surfacePoint;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n surfacePoint=position;",
        );
      shader.fragmentShader =
        hashGLSL +
        shader.fragmentShader.replace(
          "#include <metalnessmap_fragment>",
          patina,
        );
    };
    m.customProgramCacheKey = () => "workshop-weathering" + kind;
  }
}
function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
// All extra splinters, scratches and debris share a vertex-coloured mesh.
function fragments(obj) {
  const xyz = [],
    rgb = [];
  function triangle(a, b, c, col) {
    xyz.push(...a, ...b, ...c);
    const color = new T.Color(col);
    for (let i = 0; i < 3; i++) rgb.push(color.r, color.g, color.b);
  }
  function streak(a, b, width, color, front = false) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const axis = front ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0);
    const d = end
      .clone()
      .sub(start)
      .cross(axis)
      .normalize()
      .multiplyScalar(width);
    const left = start.clone().add(d).toArray();
    const mid = end.clone().sub(d.clone().multiplyScalar(0.38)).toArray();
    triangle(left, start.sub(d).toArray(), mid, color);
    triangle(left, mid, end.add(d).toArray(), color);
  }
  function lump(x, y, z, r, c, rand, depth = 0.55) {
    const tip = [x, y + r * depth, z];
    let last;
    for (let j = 0; j <= 7; j++) {
      const a = (j * tau) / 7,
        dr = j === 0 || j === 7 ? r : r * (0.57 + 0.57 * rand());
      const next = [x + dr * Math.sin(a), y, z + dr * 0.73 * Math.cos(a)];
      if (last) triangle(last, tip, next, c);
      last = next;
    }
  }
  function add() {
    if (!xyz.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    g.computeVertexNormals();
    const m = new T.Mesh(
      g,
      new T.MeshStandardMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        roughness: 0.87,
      }),
    );
    m.name = "Impact debris";
    obj.add(m);
  }
  return { triangle, streak, lump, add };
}
export function weather(obj, p, amount, corner = 0) {
  if (!(amount > 0)) return obj;
  const a = Math.min(1, amount),
    severity = Math.sqrt(a);
  const k = p.k,
    seed =
      [...p.id].reduce((n, c) => n * 31 + c.charCodeAt(0), corner + 23) >>> 0;
  const rand = generator(seed),
    mud = () => dirt[Math.floor(rand() * dirt.length)];
  const { triangle, lump, streak, add } = fragments(obj);
  const bounds = new T.Box3().setFromObject(obj, true);
  const size = bounds.getSize(new T.Vector3());
  const scale = Math.max(1.45, Math.min(size.x, size.z) * 0.118);
  const spots = {
    fc: [-4, 3.1 + severity * 12, -3],
    esc: [8, 3 + severity * 14, 7],
    vtx: [1, 3 + severity * 11, -1],
  };
  if(k==="motor"&&a>=1)spots.motor=[0,size.x*.58,0];
  surface(obj, a, scale, seed % 79, spots[k]);
  obj.userData.wear = a;
  if (fire.includes(k)) {
    const [cx, r, cz] = spots[k];
    // Raycast once on rebuild so deposits sit on actual chips and cooling fins.
    const probe = new T.Raycaster();
    const down = new T.Vector3(0, -1, 0);
    const hit = (x, z) => {
      probe.set(new T.Vector3(x, 35, z), down);
      return probe.intersectObjects(obj.children, false)[0]?.point.y;
    };
    for (let j = 0; j < 20 + severity * 44; j++) {
      const d = r * Math.sqrt(rand()),
        t = rand() * tau;
      const x = cx + d * Math.cos(t),
        z = cz + d * Math.sin(t),
        y = hit(x, z);
      if (y == null) continue;
      lump(
        x,
        y + 0.025,
        z,
        (0.17 + 0.92 * rand()) * severity,
        j % 9 === 0 ? bronze : j % 5 === 0 ? ash : char,
        rand,
      );
    }
    if (a > 0.12) {
      const y = hit(cx, cz) ?? 3;
      for (let i = 0; i < 7; i++) {
        const x = cx + (i - 3) * 0.6,
          h = 1 + rand() * 2.6;
        streak(
          [x, y + 0.12, cz],
          [x + rand() - 0.5, y + h, cz - 1 - rand()],
          0.21,
          i % 2 ? ash : bronze,
        );
      }
      triangle(
        [cx - 2, y, cz - 1],
        [cx + 2, y, cz - 2],
        [cx + 1, y + 3 * severity, cz + 2],
        char,
      );
    }
  } else if (k === "pack") {
    const w = size.x / 2,
      top = bounds.max.y + 0.04;
    // Match the actual body width, excluding the balance connector.
    const width =
      (p.cells === 1 ? 16 : p.cells === 2 ? 24 : 36) *
      (p.capacity / 1300) ** 0.34;
    const length = (p.cells === 1 ? 74 : 77) * (p.capacity / 1300) ** 0.34;
    const x = width * 0.17,
      z = length * 0.126;
    const radius = Math.min(w * 0.64, width * 0.49) * severity;
    if (a > 0.065) {
      const center = [x, top + 0.08, z];
      const seam = Array.from({ length: 17 }, (_, i) => {
        const t = (i * tau) / 17;
        const r = radius * (i % 2 ? 0.55 : 0.9);
        return [
          x + r * 0.73 * Math.cos(t),
          top + 0.09,
          z + r * Math.sin(t) * 1.36,
        ];
      });
      for (const [i, P] of seam.entries()) {
        const Q = seam[(i + 1) % seam.length];
        triangle(center, P, Q, [foil, ash, 0x8a979b, 0xcdd5d4][i % 4]);
        const flap = [
          P[0] + (P[0] - x) * 0.46,
          top + radius * (0.1 + rand() * 0.56),
          P[2] + (P[2] - z) * 0.5,
        ];
        triangle(P, Q, flap, i % 3 === 0 ? foil : char);
      }
      // Rip in the side wrap, visible with an underslung battery.
      for (const side of [-1, 1]) {
        const sx = side * (width * 0.5 + 0.86);
        for (let i = 0; i < 6; i++) {
          const zz = (i - 3) * length * 0.067,
            h = top * (0.19 + rand() * 0.66) * severity;
          triangle(
            [sx, -h, zz],
            [sx, h, zz + length * 0.08],
            [sx + side * width * 0.05, 0, zz + length * 0.12],
            i % 2 ? foil : ash,
          );
        }
      }
    }
    for (let i = 0; i < 26 + severity * 38; i++) {
      const u = rand() - 0.5,
        v = rand() - 0.5;
      const xx = u * width * 0.92,
        zz = v * length * 0.65;
      if (i % 5 === 0)
        streak(
          [xx, top, zz],
          [xx - width * 0.18, top + 0.06, zz + length * 0.049],
          width * 0.009,
          foil,
        );
      else
        lump(
          xx,
          top,
          zz,
          width * (0.009 + 0.066 * rand()) * severity,
          mud(),
          rand,
        );
    }
  } else if (k === "camera") {
    const lens = obj.getObjectByName("Front element");
    lens.geometry.computeBoundingBox();
    const r = lens.geometry.boundingBox.max.x;
    const d = lens.geometry.boundingBox.max.z;
    const R = (r * r + d * d) / (2 * d);
    const at = (x, y) => [
      x,
      y,
      lens.position.z +
        d -
        R +
        Math.sqrt(Math.max(0, R * R - x * x - y * y)) +
        0.055,
    ];
    lens.material.roughness = 0.14 + a * 0.57;
    for (let i = 0; i < 3 + severity * 5; i++) {
      const theta = i * 2.39,
        len = r * (0.29 + 0.6 * rand()) * Math.min(1, severity * 1.7);
      let start = at(r * 0.16, -r * 0.11);
      for (let j = 1; j <= 6; j++) {
        const dir = theta + 0.21 * (rand() - 0.5);
        const end = at(
          0.16 * r + (Math.cos(dir) * len * j) / 6,
          -0.11 * r + (Math.sin(dir) * len * j) / 6,
        );
        streak(start, end, r * 0.013, j % 2 ? foil : 0xf9f7e9, true);
        if (j === 3)
          streak(
            start,
            at(end[0] + r * 0.14, end[1] - r * 0.19),
            r * 0.009,
            ash,
            true,
          );
        start = end;
      }
    }
  } else if (k === "motor") {
    const r = size.x * 0.48,
      y = p.statorHeight + 3;
    for (let i = 0; i < 23; i++) {
      const t = rand() * tau;
      lump(
        r * 0.93 * Math.cos(t),
        y,
        r * 0.93 * Math.sin(t),
        r * (0.031 + 0.135 * rand()) * severity,
        mud(),
        rand,
      );
    }
    if (a > 0.16)
      for (let i = 0; i < 4; i++)
        streak(
          [0, y + 1, 0],
          [r * (0.2 + rand()), y + rand() * r * 0.44, -r * 0.4],
          r * 0.026,
          bronze,
        );
  } else if (k === "frame") {
    const r = p.span * 0.03;
    const near = p.span * 0.205;
    for (let i = 0; i < 12; i++) {
      const x = near + (rand() - 0.5) * 2 * r;
      const y = [5, 3, 6, 1.7, 2.4, 5, 8][p.base] * 0.52;
      if (i < 5)
        streak(
          [x, y, near],
          [x + r * 0.69, y + r * 0.33, near + r],
          r * 0.069,
          i % 2 ? foil : ash,
        );
      else lump(x, y, near + r * 0.26, r * 0.44 * severity, mud(), rand);
    }
  }
  add();
  return obj;
}

// Flight meshes batch unrelated parts by colour. One extra vertex attribute
// lets the chase view show live changes without rebuilding any geometry.
// 1 frame, 2–6 boards/pack/lens, 7–10 motors, 11–14 guards, 15–18 props.
export function flightWear() {
  const levels = new Float32Array(27);
  const motion = Array.from({length:levels.length},()=>new T.Matrix4());
  const pivot = new T.Vector3(), point = new T.Vector3(), inverse = new T.Quaternion();
  const axis = new T.Vector3(), rotation = new T.Quaternion();
  function update(s,drone) {
    levels[1] = s.frameDamage || 0;
    for (const [i, k] of ["fc", "esc", "vtx", "pack", "camera"].entries())
      levels[i + 2] = s.ledger?.[k]?.[0] ?? s.o?.wear?.[k]?.[0] ?? 0;
    for (let i = 0; i < 4; i++) {
      levels[19+i]=s.armDamage?.[i] ?? levels[1];
      levels[7 + i] = s.motorDamage?.[i] || 0;
      levels[11 + i] = s.guardDamage?.[i] || 0;
      levels[15 + i] = s.damage?.[i] || 0;
    }
    levels[23]=s.ledger?.gps?.[0]??0;
    levels[24]=s.ledger?.buzzer?.[0]??0;
    levels[25]=s.ledger?.rx?.[0]??0;
    levels[26]=levels[1];
    if(!s.detached)return;
    inverse.copy(drone.quaternion).invert();
    for(let i=1;i<levels.length;i++)if(s.detached[i])levels[i]=-1;
    for(const a of s.fragments){
      if(!a.slot)continue;
      // T(current) R(world axis expressed in mesh space) T(-initial)
      // maps each original finish around the same moving pivot.
      pivot.copy(a.origin).sub(drone.position).applyQuaternion(inverse).divideScalar(drone.scale.x);
      point.copy(a.p).sub(drone.position).applyQuaternion(inverse).divideScalar(drone.scale.x);
      axis.copy(a.axis).applyQuaternion(inverse);
      rotation.setFromAxisAngle(axis,a.angle);
      point.sub(pivot.applyQuaternion(rotation));
      motion[a.slot].makeRotationFromQuaternion(rotation).setPosition(point);
    }
  }
  function tag(geometry, slot) {
    const values = new Float32Array(geometry.attributes.position.count);
    if (slot) values.fill(slot);
    geometry.setAttribute("wearSlot", new T.BufferAttribute(values, 1));
  }
  function apply(material) {
    const before = material.onBeforeCompile, kind = material.customProgramCacheKey();
    material.onBeforeCompile = (shader) => {
      before.call(material, shader);
      shader.uniforms.wearLevels = { value: levels };
      shader.uniforms.debris = {value:motion};
      shader.vertexShader =
        "attribute float wearSlot; uniform mat4 debris[27]; uniform float wearLevels[27]; varying vec3 wearPoint; varying vec2 partWear;\n" +
        shader.vertexShader.replace(
          "#include <beginnormal_vertex>",
          "#include <beginnormal_vertex>\n if(wearLevels[int(wearSlot)]<0.)objectNormal=mat3(debris[int(wearSlot)])*objectNormal;",
        ).replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n wearPoint=position; partWear=vec2(wearLevels[int(wearSlot)],wearSlot); if(partWear.x<0.)transformed=(debris[int(wearSlot)]*vec4(position,1.)).xyz;",
        );
      shader.fragmentShader =
        "varying vec3 wearPoint; varying vec2 partWear;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          float severity=abs(partWear.x);
          if(severity>0.){
            vec3 d=fract(floor(wearPoint*52.)*.1031);
            d+=dot(d,d.yzx+33.33);
            float grain=fract((d.x+d.y)*d.z);
            float board=step(1.5,partWear.y)*(1.-step(4.5,partWear.y));
            vec3 stain=mix(vec3(.16,.069,.018)*(.22+grain), vec3(.009,.006,.005),board);
            // Fractures do not coat every surface in the same dirt.
            float dirt=smoothstep(.17,.72,grain);
            float wear=sqrt(severity)*(.18+.6*dirt);
            diffuseColor.rgb=mix(diffuseColor.rgb,stain,wear);
          }`,
        );
    };
    material.customProgramCacheKey = () => "flight-impact-v3" + kind;
  }
  return { update, tag, apply, levels, motion };
}
