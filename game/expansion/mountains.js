import * as T from "three";
import { patchGLSL } from "../parks/materials.js";
import { stitch } from "../parks/organic.js";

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
    amp = 0.55,
    gate = 1,
    f = 1;
  for (let i = 0; i < 5; i++) {
    const c = 1 - Math.abs(2 * noise(x * f, y * f, z * f) - 1);
    const crest = c * c * gate;
    sum += crest * amp;
    gate = Math.min(1, crest * 1.9);
    amp *= 0.43;
    f *= 2.07;
  }
  return sum;
}

// A closed visual range beyond the flying area. Sampling noise on a cylinder
// closes the seam. Rock, scree, forest and snow are mixed per pixel by slope
// and height, in world metres, from one photograph.
export function mountains(scene, H, n, kind, quality, photo, apron) {
  const low = quality === 0;
  const N = [256, 320, 512, 512][quality],
    K = [16, 24, 40, 40][quality];
  const v = [],
    idx = [];
  const high = H * (kind === "snow" ? 1.12 : kind === "dunes" ? 0.42 : 0.62);
  const around = kind === "dunes" ? 1.3 : 1.7;
  for (let j = 0; j <= K; j++)
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2,
        u = j / K;
      const x = Math.sin(a),
        z = Math.cos(a),
        depth = 1.42 + u * 1.5;
      const body = ridged(
        x * around * depth + n * 3.7,
        n * 1.31,
        z * around * depth - n,
      );
      // Foothills first, then the main range. A cliff never starts at the edge.
      const rise = T.MathUtils.smoothstep(u, -0.12, 0.86);
      const y = high * rise * (0.12 + 0.95 * body) - (1 - u) ** 3 * H * 0.14;
      v.push(H * depth * x, y, H * depth * z);
      const k = j * (N + 1) + i;
      if (i && j) idx.push(k, k - 1, k - N - 2, k, k - N - 2, k - N - 1);
    }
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
    sh.vertexShader =
      "varying vec3 crest,slopeN;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ncrest=position;slopeN=normal;",
      );
    sh.fragmentShader =
      "varying vec3 crest,slopeN;\n" +
      patchGLSL +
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
 float patchy=groundPatch(crest.xz*${(24 / H).toFixed(5)}+crest.y*${(9 / H).toFixed(5)});
 vec3 stone=${layers[0]}*grain*broad*1.25;
 ${kind === "dunes" ? `stone*=.82+.3*smoothstep(-.3,.6,sin(crest.y*${(95 / H).toFixed(4)}+patchy*2.4+broad));` : ""}
 vec3 soft=${layers[1]}*(.55+.55*broad)*(.75+.5*patchy);
 float gentle=smoothstep(${kind === "hills" ? ".46,.74" : ".62,.86"},up.y+.16*(patchy-.5)+.12*(broad-.8));
 diffuseColor.rgb=mix(stone,soft,gentle);
 ${
   layers[2]
     ? `float line=crest.y/${high.toFixed(1)}+.13*(patchy-.5)+.1*(broad-.8);
 float cover=smoothstep(.1,.34,line)*smoothstep(.62,.84,up.y+.26*(broad-.8)+.2*line+.1*(patchy-.5));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92)*(.9+.1*grain),cover);`
     : ""
 }`,
      );
  };
  const range = new T.Mesh(geo, mat);
  range.name = "Mountain range";
  scene.add(range);
  return range;
}
