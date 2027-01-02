import { leafLight } from "../parks/materials.js";
import { mixture, tuftGLSL, tuftGeometry } from "../parks/flora.js";
import { washAirGLSL } from "../parks/wash.js";
import * as T from "three";
import { boulder } from "../parks/organic.js";

const chance = (x, z, k) => {
  const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};
// Turn the layout's trunks and crown blocks into planted species. Collision
// stays with the trunk boxes, so the flight model sees the same trees.
// The soft part of each planted tree, in the form the collision map reads.
export function crowns(plants) {
  return plants
    .filter((p) => p.h > 3 && !["bush", "heath", "hedge", "petals"].includes(p.kind))
    .map((p) => {
      const pointed = p.kind === "fir",
        tree = [p.x, p.y, p.z, p.h];
      return Object.assign(tree, {
        kind: p.kind,
        width: (pointed ? 0.24 : 0.36) * (p.w / p.h),
        base: pointed ? 0.12 : p.kind === "pine" ? 0.48 : 0.27,
        round: !pointed,
        soft: true,
      });
    });
}
export function planting(draw, s, profile, ground) {
  const { n, half: H } = s,
    plants = [],
    rest = [];
  const kinds =
    n === 25 ? ["cherry", "cherry", "cherry", "beech"]
    : n === 22 ? ["ash", "beech", "ash", "oak"]
    : n === 17 ? ["pine", "fir", "pine", "fir"]
    : n === 19 ? ["fir"]
    : ["oak", "beech", "ash", "oak", "beech"];
  const green = (x, z, k) => {
    const v = 0.78 + 0.34 * chance(x, z, k), w = chance(x, z, k + 1);
    const c = (r) => Math.min(255, Math.round(255 * v * r)) ;
    return n === 25 && k < 9 ? (c(1) << 16) | (c(1) << 8) | c(1) : (c(0.86 + 0.26 * w) << 16) | (c(1) << 8) | c(0.86);
  };
  const trees = [];
  for (let i = 0; i < draw.length; i++) {
    const [x, y, z, a, b, c, , kind] = draw[i];
    const crown = draw[i + 1]?.[7];
    if (kind === "trunk" && (crown === "leaf" || crown === "fir")) {
      const L = b / 0.79;
      let j = i + 1;
      while (
        j < draw.length && draw[j][7] === crown && j < i + 4 &&
        Math.hypot(draw[j][0] - x, draw[j][2] - z) < L
      )
        j++;
      const list = crown === "fir" && n !== 17 ? ["fir"] : kinds,
        type = list[Math.floor(chance(x, z, 1) * list.length)],
        wide = type === "fir" || type === "pine" ? 0.95 : 1.05;
      plants.push({
        kind: type, x, y: y - b / 2, z, h: L * (0.98 + 0.16 * chance(x, z, 2)),
        w: L * wide * (0.9 + 0.25 * chance(x, z, 3)), turn: chance(x, z, 4) * 6.283, color: green(x, z, 5),
      });
      trees.push([x, z, L]);
      i = j - 1;
    } else if (kind === "leaf" || kind === "fir")
      plants.push({ kind: n === 25 ? "petals" : "hedge", x, y, z, h: b, w: a, d: c, turn: 0, color: green(x, z, 5) });
    else rest.push(draw[i]);
  }
  // Undergrowth between and around the trees. It is soft, like the bushes in
  // the large parks, and stays out of every launch area, gate and flight line.
  if (!s.room && ["grass", "soil", "sand", "stone"].includes(profile.floor)) {
    const dry = profile.floor !== "grass",
      count = { grass: 1500, soil: 520, sand: 260, stone: 200 }[profile.floor],
      lines = [];
    for (const race of s.races ?? [])
      race.gates.forEach((g, i) => {
        const p = race.gates[i ? i - 1 : race.gates.length - 1];
        lines.push([p.x ?? p[0], p.z ?? p[2], g.x ?? g[0], g.z ?? g[2]]);
      });
    for (let i = 0; i < count; i++) {
      const t = trees.length && i % 3 ? trees[Math.floor(chance(i, 3, 6) * trees.length)] : null,
        q = t ? 1.5 + chance(i, 5, 7) * 7 : 0,
        a = chance(i, 7, 8) * 6.283;
      const x = t ? t[0] + q * Math.cos(a) : (chance(i, 11, 9) * 2 - 1) * H,
        z = t ? t[1] + q * Math.sin(a) : (chance(i, 13, 10) * 2 - 1) * H;
      if (Math.max(Math.abs(x), Math.abs(z)) > H) continue;
      const y = ground(x, z);
      if (y < 0.45 || Math.abs(ground(x + 1, z) - y) > 0.8) continue;
      if (s.districts.some((d) => Math.abs(x - d.x) < s.offset + s.width * 1.4 && Math.abs(z - d.z) < s.approach * 1.2)) continue;
      if (
        lines.some(([ax, az, bx, bz]) => {
          const dx = bx - ax, dz = bz - az,
            f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
          return Math.hypot(x - ax - f * dx, z - az - f * dz) < 4;
        })
      )
        continue;
      const h = 0.5 + 1.25 * chance(x, z, 11) ** 2;
      plants.push({
        kind: dry || chance(x, z, 12) < 0.25 ? "heath" : "bush",
        x, y, z, h, w: h * (1 + 0.5 * chance(x, z, 13)), turn: a, color: green(x, z, 14),
      });
    }
  }
  return { plants, rest };
}
export function crown(pine, far = false) {
  if (!pine) {
    const g = boulder(0.502, far ? 0 : 1),
      p = g.attributes.position,
      uv = [];
    for (let i = 0; i < p.count; i++)
      uv.push(p.getX(i) + p.getZ(i) * 0.51, p.getY(i) - p.getZ(i) * 0.71);
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return g;
  }
  const g = new T.ConeGeometry(0.43, 1, far ? 7 : 11, far ? 2 : 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const scale =
      0.91 +
      0.14 * Math.cos(23 * p.getY(i)) +
      0.123 * Math.sin(8 * p.getX(i) + 14 * p.getZ(i));
    p.setXYZ(i, p.getX(i) * scale, p.getY(i), p.getZ(i) * scale);
  }
  g.computeVertexNormals();
  return g;
}

// One small field anchored to world cells. Rebuild transforms only on a
// cell crossing. The boundary of the patch is outside the vertex fade.
export function meadow(scene, ground, seed, climate, launches = [], look = "meadow", plantPhoto = null) {
  // Full turf on grass, scattered tussocks on bare ground.
  const open = { desert: 0.3, cold: 0.3 }[look] ?? 1;
  const geo = tuftGeometry();
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, alphaTest: 0.36 });
  mat.visible = false;
  plantPhoto?.((t) => {
    mat.map = t;
    mat.visible = true;
    mat.needsUpdate = true;
  });
  const range = { value: 0 };
  mat.onBeforeCompile = (sh) => {
    leafLight(sh);
    Object.assign(sh.uniforms, climate, { radiusGrass: range, mixture: { value: mixture(look) } });
    sh.vertexShader =
      "uniform float clock,radiusGrass;attribute float nearby;uniform vec2 breeze;varying float tip,straw;\n" + washAirGLSL +
      tuftGLSL +
      sh.vertexShader
      .replace("#include <uv_vertex>", "#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv=tuftUV(uv,tuftKind(instanceMatrix[3].xyz).x);\n#endif\ntip=uv.y;float kindCell=tuftKind(instanceMatrix[3].xyz).x;straw=abs(kindCell-9.)>1.5&&kindCell>6.5&&kindCell<11.5&&kindCell!=8.?.62:1.;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 vec3 origin=instanceMatrix[3].xyz,kindHere=tuftKind(origin);
 float top=position.y*position.y;
 transformed*=kindHere.zyz;
 float wave=.48+.23*sin(clock*2.5+origin.x*.91+origin.z*.68)+.13*sin(clock*3.62-origin.z*2.);
 vec2 swing=wave*breeze/max(6.,length(breeze));
 transformed.xz+=swing*top*.55;
 transformed.y*=1.-min(.53,.37*length(swing)*top);
 vec3 tipAt=(instanceMatrix*vec4(transformed,1.)).xyz;
 float bladeTall=instanceMatrix[1].y*kindHere.y;
 vec3 push=washBend(tipAt,origin.x*3.1+origin.z,5.,0.)*top*length(instanceMatrix[1].xyz)*kindHere.y;
 push.y-=min(.6*position.y*bladeTall,length(push.xz)*.55);
 transformed+=washLocal(instanceMatrix,push);
 float reachGrass=mix(radiusGrass,radiusGrass*.45,nearby);
 transformed*=1.-smoothstep(reachGrass*.62,reachGrass,distance(cameraPosition,origin));`,
      );
    sh.fragmentShader =
      "varying float tip,straw;\n" +
      sh.fragmentShader
        .replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;")
        .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb*=(1.55+.75*tip)*straw;");
  };
  const field = new T.InstancedMesh(geo, mat, 11000);
  field.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Extra tufts fill the turf close to the eye, where gaps would show.
  const nearby = new T.InstancedBufferAttribute(new Float32Array(11000), 1);
  nearby.setUsage(T.DynamicDrawUsage);
  geo.setAttribute("nearby", nearby);
  field.name = "Wind grass";
  field.frustumCulled = false;
  field.visible = false;
  scene.add(field);
  const m = new T.Matrix4(),
    spin = new T.Matrix4(),
    tint = new T.Color();
  let lastX, lastZ, lastR;
  return (cam, tier) => {
    const p = cam.position,
      r =
        [0, 14, 20][tier.vegetation] +
        (tier.quality === 3 && tier.vegetation === 2 ? 6 : 0),
      each = Math.ceil((r > 20 ? 13 : r > 14 ? 9 : 7) * open),
      fill = Math.ceil((r > 20 ? 30 : r > 14 ? 15 : 7) * open);
    field.visible = r > 0 && p.y - ground(p.x, p.z) < r * 1.2;
    if (!field.visible) return;
    const x = Math.floor(p.x / 2),
      z = Math.floor(p.z / 2);
    if (lastR === r && x === lastX && z === lastZ) return;
    lastR = r;
    lastX = x;
    lastZ = z;
    range.value = r;
    field.count = 0;
    for (let j = z - r / 2; j <= z + r / 2; j++) {
      for (let i = x - r / 2; i <= x + r / 2; i++) {
        const gap = (i * 2 + 1 - p.x) ** 2 + (j * 2 + 1 - p.z) ** 2;
        if (gap > (r + 2) ** 2) continue;
        const here = gap < (r * 0.5 + 2.5) ** 2 ? each + fill : each;
        let a = (Math.imul(i, 37159) ^ Math.imul(j, 97193) ^ seed) >>> 0;
        const rand = () =>
          (a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296;
        tufts: for (let k = 0; k < here; k++) {
          const px = i * 2 + rand() * 2,
            pz = j * 2 + rand() * 2;
          const y = ground(px, pz),
            h = 0.15 + rand() ** 2 * 0.2;
          if (y < 0.45 || Math.abs(ground(px + 0.25, pz) - y) > 0.2 || field.count >= field.instanceMatrix.count) continue;
          for (const { p } of launches)
            if (Math.max(Math.abs(px - p.x), Math.abs(pz - p.z)) < 2)
              continue tufts;
          spin.makeRotationY(rand() * 6.283);
          m.makeScale(h * 1.7, h, h * 1.7).premultiply(spin).setPosition(px, y - 0.012, pz);
          nearby.array[field.count] = k < each ? 0 : 1;
          field.setMatrixAt(field.count, m);
          field.setColorAt(
            field.count++,
            tint
              .setHex(rand() < 0.24 ? 0xfff0c0 : 0xdcf0c8)
              .multiplyScalar(0.8 + rand() * 0.45),
          );
        }
      }
    }
    nearby.needsUpdate = true;
    field.instanceMatrix.needsUpdate = true;
    if (field.count) field.instanceColor.needsUpdate = true;
  };
}
