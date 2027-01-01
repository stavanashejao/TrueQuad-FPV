import * as T from "three";
import { patchGLSL } from "../parks/materials.js";
import { stitch } from "../parks/organic.js";
import { cragGLSL } from "../parks/crag.js";

const fract = (x) => x - Math.floor(x);
const key = (x, y, z) => fract(Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453);
function noise(x, y, z) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t),
    u = s(x - X),
    v = s(y - Y),
    w = s(z - Z);
  const row = (j, k) =>
    key(X, Y + j, Z + k) * (1 - u) + key(X + 1, Y + j, Z + k) * u;
  return (
    (row(0, 0) * (1 - v) + row(1, 0) * v) * (1 - w) +
    (row(0, 1) * (1 - v) + row(1, 1) * v) * w
  );
}
// Creased octaves make ridgelines and gullies. Later octaves follow earlier
// crests, so slopes break up while the valley floors stay smooth.
export function ridged(x, y, z) {
  let sum = 0,
    amp = 0.5,
    gate = 1,
    f = 1;
  for (let i = 0; i < 5; i++) {
    // The small root rounds each crest, so a summit is a shoulder and not a spike.
    const t = 2 * noise(x * f, y * f, z * f) - 1,
      c = 1.06 - Math.sqrt(t * t + 0.0036);
    const crest = c * (0.45 + 0.55 * c) * gate;
    sum += crest * amp;
    gate = Math.min(1, 0.25 + crest * 1.1);
    amp *= 0.42;
    f *= 2.07;
  }
  return sum;
}
// Carve the range the way water and frost do. Runoff follows the steepest way
// down, cuts valleys and drops its load on the gentler foot. Loose rock then
// slides until no flank is steeper than it can stand.
function carve(h, N, K, across, down, slope, drops, seed) {
  let a = Math.imul(seed + 3, 1664525) + 1013904223;
  const random = () => (a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296;
  const at = (i, j) => j * (N + 1) + (((i % N) + N) % N);
  for (let d = 0; d < drops; d++) {
    let i = Math.floor(random() * N),
      j = 2 + Math.floor(random() * (K - 2)),
      load = 0;
    for (let step = 0; step < 34; step++) {
      const k = at(i, j);
      let best = 0, bi = i, bj = j;
      for (let v = -1; v <= 1; v++)
        for (let u = -1; u <= 1; u++) {
          if ((!u && !v) || j + v < 1 || j + v > K) continue;
          const fall = (h[k] - h[at(i + u, j + v)]) / Math.hypot(u * across, v * down);
          if (fall > best) { best = fall; bi = i + u; bj = j + v; }
        }
      if (!best) { h[k] += load; break; }
      const room = Math.min(0.55, best) * 0.055 * across;
      if (load > room) { const back = (load - room) * 0.4; h[k] += back; load -= back; }
      else {
        const cut = Math.min((room - load) * 0.35, best * across * 0.3);
        h[k] -= cut; load += cut;
        h[at(i - 1, j)] -= cut * 0.35; h[at(i + 1, j)] -= cut * 0.35;
      }
      i = bi; j = bj;
    }
  }
  for (let pass = 0; pass < 14; pass++)
    for (let j = 1; j < K; j++)
      for (let i = 0; i < N; i++) {
        const k = at(i, j);
        for (const [n, run] of [[at(i - 1, j), across], [at(i + 1, j), across], [at(i, j - 1), down], [at(i, j + 1), down]]) {
          const over = h[k] - h[n] - slope * run;
          if (over > 0) { h[k] -= over * 0.22; h[n] += over * 0.22; }
        }
      }
  // Wear down lone spikes that stand above everything around them.
  for (let pass = 0; pass < 10; pass++)
    for (let j = 1; j <= K; j++)
      for (let i = 0; i < N; i++) {
        const k = at(i, j),
          below = h[at(i, Math.max(0, j - 1))],
          above = j < K ? h[at(i, j + 1)] : below,
          proud = h[k] - (h[at(i - 1, j)] + h[at(i + 1, j)] + below + above) / 4 - 0.07 * across;
        if (proud > 0) h[k] -= proud * 0.45;
      }
  for (let j = 0; j <= K; j++) h[j * (N + 1) + N] = h[j * (N + 1)];
}

// A closed visual range beyond the flying area. Sampling noise on a cylinder
// closes the seam. Rock, scree, forest and snow are mixed per pixel by slope
// and height, in world metres, from one photograph.
export function mountains(scene, H, n, kind, quality, photo, apron) {
  const low = quality === 0;
  const N = [256, 320, 512, 512][quality],
    K = [16, 28, 56, 72][quality];
  const v = [],
    idx = [],
    raw = new Float32Array((N + 1) * (K + 1));
  const high = H * (kind === "snow" ? 1.12 : kind === "dunes" ? 0.42 : 0.62);
  const around = kind === "dunes" ? 1.3 : 1.7;
  for (let j = 0; j <= K; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2,
        u = j / K;
      const x = Math.sin(a),
        z = Math.cos(a),
        depth = 1.42 + u * 1.5;
      const px = x * around * depth + n * 3.7,
        pz = z * around * depth - n;
      // Bent sample lines turn straight creases into branching spurs.
      const bx = 0.34 * (noise(px * 1.3 + 9, n, pz * 1.3) - 0.5),
        bz = 0.34 * (noise(px * 1.3, n, pz * 1.3 + 17) - 0.5);
      const body =
        ridged(px + bx, n * 1.31, pz + bz) +
        // Gullies cut the flanks. Crests and valley floors keep their shape.
        (kind === "dunes" ? 0 : 0.1) * u * (ridged(px * 4.3 + bz, n, pz * 4.3 + bx) - 0.55);
      // Foothills first, then the main range. A cliff never starts at the edge.
      const rise = T.MathUtils.smoothstep(u, -0.12, 0.86);
      const y = high * rise * (0.12 + 0.95 * body) - (1 - u) ** 3 * H * 0.14;
      raw[j * (N + 1) + i] = y;
      v.push(H * depth * x, y, H * depth * z);
      const k = j * (N + 1) + i;
      if (i && j) idx.push(k, k - 1, k - N - 2, k, k - N - 2, k - N - 1);
    }
  // Real flanks lie near 35 degrees, steeper only in bare high rock.
  carve(raw, N, K, (H * 2.17 * 6.283) / N, (H * 1.5) / K, { snow: 0.84, dunes: 0.5, hills: 0.68 }[kind], kind === "dunes" ? 0 : N * 26, n);
  raw.forEach((y, k) => (v[k * 3 + 1] = y));
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  geo.setIndex(idx);
  stitch(geo, N, K + 1);
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const warm = n === 23;
  const layers = {
    snow: ["vec3(.19,.2,.22)", "vec3(.13,.14,.14)", 1],
    dunes: warm
      ? ["vec3(.42,.16,.075)", "vec3(.5,.24,.12)", 0]
      : ["vec3(.46,.29,.15)", "vec3(.56,.38,.2)", 0],
    hills: ["vec3(.17,.155,.125)", "vec3(.05,.085,.03)", 0],
  }[kind];
  const crags = { cragMap: { value: null }, cragReady: { value: 0 } };
  const rocky = kind !== "dunes" || warm;
  if (rocky)
    photo(warm ? "marble_cliff_03_crag" : "marble_cliff_01_crag", (t) => {
      t.colorSpace = T.NoColorSpace;
      crags.cragMap.value = t;
      crags.cragReady.value = 1;
    });
  photo(warm || kind === "dunes" ? "rock_face_03" : "cliff_side", (tex) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });
  // The maps share one planar coordinate, unused by the world projection.
  geo.setAttribute(
    "uv",
    new T.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2),
  );
  mat.customProgramCacheKey = () => ["range", kind, warm, low].join();
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, crags);
    sh.vertexShader =
      "varying vec3 crest,slopeN;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ncrest=position;slopeN=normal;",
      )
      // Peaks stand above the thick valley air, so they fade less than the
      // ground does and keep their shape against the sky.
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\n#ifdef USE_FOG\nvFogDepth*=.27;\n#endif",
      );
    sh.fragmentShader =
      "varying vec3 crest,slopeN;uniform float cragReady;\n" +
      patchGLSL +
      cragGLSL +
      sh.fragmentShader.replace(
        "#include <map_fragment>",
        `
 vec3 up=normalize(slopeN);up*=sign(up.y+.001);
 float grain=.5,broad=.5;
 #ifdef USE_MAP
 vec3 w=up*up;w/=dot(w,vec3(1.));
 float size=${(9 / H).toFixed(5)};
 vec3 near=texture2D(map,crest.zy*size).rgb*w.x+texture2D(map,crest.xz*size).rgb*w.y+texture2D(map,crest.xy*size).rgb*w.z;
 vec3 wide=texture2D(map,crest.zy*size*.23).rgb*w.x+texture2D(map,crest.xz*size*.23).rgb*w.y+texture2D(map,crest.xy*size*.23).rgb*w.z;
 grain=clamp(near.r*3.1,.25,1.7);broad=clamp(wide.r*2.9,.3,1.6);
 #endif
 cragSlope=vec3(0.);
 float cracks=.5,gully=.5;
 ${
   rocky
     ? `if(cragReady>.5){
  vec3 cw=up*up;cw/=dot(cw,vec3(1.));
  cracks=cragRelief(crest,cw,${(H * 0.17).toFixed(1)});
  ${low ? "" : `gully=cragRelief(crest.zyx+${(H * 0.1).toFixed(1)},cw.zyx,${(H * 0.61).toFixed(1)});cragSlope.xz=cragSlope.zx*.5;`}
 }`
     : ""
 }
 float patchy=groundPatch(crest.xz*${(24 / H).toFixed(5)}+crest.y*${(9 / H).toFixed(5)});
 vec3 stone=${layers[0]}*mix(1.,grain*broad,.55)*1.35*(.3+1.4*cracks)*(.35+1.3*gully);
 ${kind === "dunes" ? `stone*=.82+.3*groundPatch(vec2(crest.y*${(30 / H).toFixed(4)}+patchy*.8+broad*.4,2.));` : ""}
 vec3 soft=${layers[1]}*(.55+.55*broad)*(.75+.5*patchy);
 float gentle=smoothstep(${kind === "hills" ? ".46,.74" : ".62,.86"},up.y+.16*(patchy-.5)+.12*(broad-.8)+.5*(cracks-.5)+.35*(gully-.5));
 diffuseColor.rgb=mix(stone,soft,gentle);
 ${
   layers[2]
     ? `float line=crest.y/${high.toFixed(1)}+.13*(patchy-.5)+.1*(broad-.8);
 float cover=smoothstep(.1,.34,line)*smoothstep(.62,.84,up.y+.26*(broad-.8)+.2*line+.1*(patchy-.5)+.55*(cracks-.5)+.4*(gully-.5));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92)*(.9+.1*grain),cover);`
     : ""
 }
 cragSlope*=1.-.75*gentle;`,
      ).replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
 {vec3 face=normalize(slopeN);normal=normalize(normal+mat3(viewMatrix)*(cragSlope-face*dot(cragSlope,face))*1.7);}`,
      );
  };
  const range = new T.Mesh(geo, mat);
  range.name = "Mountain range";
  scene.add(range);
  return range;
}
