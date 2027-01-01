import * as T from "three";
import { leafLight } from "./materials.js";
import { lightingGLSL } from "../surfaces.js";
import { washAirGLSL } from "./wash.js";

// Trees, bushes and ground plants made from photographed plants. One 4x4 sheet
// holds leafy branches, boughs, bushes, grasses, flowers and bark, so a whole
// tree is one draw. Cells are numbered from the top left.
export const cell = {
  broad: 0, feather: 1, beech: 2, blossom: 3,
  fir: 4, pine: 5, bush: 6, heath: 7,
  lawn: 8, tuft: 9, seed: 10, dry: 11,
  fern: 12, flower: 13, bark: 14, gazania: 15,
};
const fraction = (x) => x - Math.floor(x);
function generator(seed) {
  let a = Math.imul(seed + 11, 1664525) + 1013904223;
  return () => (a = (Math.imul(a, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Each species is grown once in a unit box: height 1, foot at the origin.
// Near, middle and far shapes come from the same seed and keep one outline.
const species = {
  oak: { crown: [0.33, 0.29, 0.69], lobes: 11, leaf: 0, size: 0.25, trunk: 0.032, limbs: 7, fork: 0.3 },
  ash: { crown: [0.3, 0.27, 0.71], lobes: 10, leaf: 1, size: 0.27, trunk: 0.024, limbs: 6, fork: 0.36 },
  beech: { crown: [0.235, 0.36, 0.62], lobes: 11, leaf: 2, size: 0.22, trunk: 0.022, limbs: 7, fork: 0.24 },
  cherry: { crown: [0.37, 0.25, 0.71], lobes: 11, leaf: 3, size: 0.25, trunk: 0.03, limbs: 7, fork: 0.3 },
  fir: { conifer: true, leaf: 4, trunk: 0.016, whorls: 18, base: 0.07, reach: 0.25, droop: 0.34 },
  pine: { conifer: true, leaf: 5, trunk: 0.021, whorls: 11, base: 0.4, reach: 0.27, droop: -0.2 },
  // Low plants stand as crossed photographs with a few leaning side pieces.
  bush: { low: true, leaf: 6 },
  heath: { low: true, leaf: 7 },
  // A leafy mass in a unit cube, for hedges, climbers and clipped shapes.
  hedge: { crown: [0.43, 0.43, 0], lobes: 8, leaf: 0, size: 0.44, trunk: 0 },
  petals: { crown: [0.43, 0.43, 0], lobes: 8, leaf: 3, size: 0.44, trunk: 0 },
};
export const speciesNames = Object.keys(species);

export function plantGeometry(name, level) {
  const s = species[name],
    r = generator(name.length * 977 + name.charCodeAt(0));
  const pos = [], nor = [], uv = [], rgb = [], index = [];
  const point = (p, n, u, v, c, shade) => {
    pos.push(p.x, p.y, p.z);
    nor.push(n.x, n.y, n.z);
    uv.push(((c % 4) + 0.008 + 0.984 * u) / 4, 1 - ((c >> 2) + 1 - (0.008 + 0.984 * v)) / 4);
    rgb.push(shade, shade, shade);
    return pos.length / 3 - 1;
  };
  const up = new T.Vector3(0, 1, 0);
  // Tapered bark tube between two points.
  const tube = (a, b, ra, rb, sides, conifer) => {
    const d = b.clone().sub(a),
      axis = d.clone().normalize(),
      side = new T.Vector3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new T.Vector3(1, 0, 0) : up).normalize(),
      other = new T.Vector3().crossVectors(axis, side);
    const rings = Math.max(1, Math.round(d.length() / 0.16));
    let previous;
    for (let j = 0; j <= rings; j++) {
      const t = j / rings,
        first = pos.length / 3;
      for (let i = 0; i <= sides; i++) {
        const q = (i / sides) * Math.PI * 2,
          n = side.clone().multiplyScalar(Math.cos(q)).addScaledVector(other, Math.sin(q));
        const p = a.clone().addScaledVector(d, t).addScaledVector(n, ra + (rb - ra) * t);
        const k = point(p, n, (conifer ? 0.03 : 0.53) + 0.44 * Math.abs((2 * i) / sides - 1), j % 2 ? 0.97 : 0.03, cell.bark, 0.8 + 0.2 * t);
        if (j && i) index.push(previous + i - 1, previous + i, k, previous + i - 1, k, k - 1);
      }
      previous = first;
    }
  };
  // One photographed piece. The outward normal shades it as part of the crown.
  const card = (centre, face, size, n, shade, c, turn = r() * 6.283) => {
    const u = new T.Vector3().crossVectors(face, Math.abs(face.y) > 0.92 ? new T.Vector3(1, 0, 0) : up).normalize(),
      v = new T.Vector3().crossVectors(u, face).normalize();
    const a = u.clone().multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn)).multiplyScalar(size * 0.5),
      b = u.clone().multiplyScalar(-Math.sin(turn)).addScaledVector(v, Math.cos(turn)).multiplyScalar(size * 0.5);
    const k = pos.length / 3;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]])
      point(centre.clone().addScaledVector(a, x).addScaledVector(b, y), n, (x + 1) / 2, (y + 1) / 2, c, shade);
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  if (s.low) {
    const pieces = [7, 4, 2][level];
    for (let j = 0; j < pieces; j++) {
      const a = j * (pieces > 4 ? 0.9 : Math.PI / pieces) + 0.2,
        lean = j < 2 ? 0 : 0.35,
        h = j < 2 ? 1 : 0.72,
        w = (j < 2 ? 1.1 : 0.85) * 0.5;
      const x = new T.Vector3(Math.cos(a), 0, Math.sin(a)),
        out = new T.Vector3(-x.z, 0, x.x);
      const foot = out.clone().multiplyScalar(j < 2 ? 0 : 0.1),
        k = pos.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const p = foot.clone().addScaledVector(x, (2 * u - 1) * w).addScaledVector(out, v * lean);
        p.y = v * h - 0.03;
        point(p, new T.Vector3((2 * u - 1) * 0.5 * x.x, 0.75, (2 * u - 1) * 0.5 * x.z).normalize(), u, v, s.leaf, 0.62 + 0.5 * v);
      }
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  } else if (s.conifer) {
    tube(new T.Vector3(0, -0.02, 0), new T.Vector3(0.006, 0.97, 0), s.trunk, 0.002, [7, 4, 3][level], true);
    const whorls = [s.whorls, Math.ceil(s.whorls * 0.55), 7][level],
      around = [6, 4, 4][level];
    for (let j = 0; j < whorls; j++) {
      const f = j / (whorls - 1),
        y = s.base + (0.955 - s.base) * f ** 0.9;
      // Firs taper to a spire. Pines carry a broad open head.
      const long = s.droop > 0
        ? s.reach * (1 - f) ** 0.82 + 0.03
        : s.reach * Math.sqrt(Math.max(0.05, 1 - (1.55 * f - 0.5) ** 2));
      for (let i = 0; i < around; i++) {
        const a = j * 2.4 + (i / around) * 6.283 + (r() - 0.5) * 0.6,
          q = long * (0.78 + 0.4 * r());
        const out = new T.Vector3(Math.cos(a), 0, Math.sin(a)),
          side = new T.Vector3(-out.z, 0, out.x);
        const tip = out.clone().multiplyScalar(q);
        tip.y = -q * (s.droop * (1 - 0.75 * f) + (r() - 0.5) * 0.24);
        const wide = q * [0.62, 1.05, 1.3][level] + 0.012,
          y0 = y + (r() - 0.5) * 0.02;
        // Two boughs folded like a roof, visible from above and from the side.
        for (const sign of level === 2 ? [0] : [-1, 1]) {
          const k = pos.length / 3,
            // Far away, alternate flat and upright boughs so no side is bare.
            fold = sign ? side.clone().multiplyScalar(sign) : (i + j) % 2 ? side.clone().add(up) : side.clone().sub(up);
          const n = out.clone().multiplyScalar(0.55).addScaledVector(side, sign * 0.35).add(up).normalize();
          for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const across = sign ? v - 0.3 : v - 0.5;
            const p = tip.clone().multiplyScalar(u * 1.12).addScaledVector(fold, across * wide * 0.8);
            p.y += y0 - (sign ? Math.abs(across) * wide * 0.85 : 0) + 0.25 * long * u * (1 - u);
            p.y = Math.max(p.y, -0.025);
            point(p, n, u, sign < 0 ? 1 - v : v, s.leaf, (0.55 + 0.55 * u) * (0.86 + 0.22 * f));
          }
          index.push(k, k + 1, k + 2, k, k + 2, k + 3);
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      const a = i * 1.57;
      card(new T.Vector3(0, 0.955, 0), new T.Vector3(Math.cos(a), 0, Math.sin(a)), 0.085, up, 1, s.leaf, 1.57);
    }
  } else {
    const [rx, ry, cy] = s.crown,
      lobes = [];
    for (let j = 0; j < s.lobes; j++) {
      // Spread lobes over the crown, fewer underneath.
      const y = 1 - (1.72 * (j + 0.5)) / s.lobes,
        q = Math.sqrt(Math.max(0, 1 - y * y)),
        a = j * 2.4 + r() * 0.7,
        k = 0.56 + 0.22 * r();
      lobes.push(new T.Vector3(q * Math.cos(a) * rx * k, cy + y * ry * k, q * Math.sin(a) * rx * k));
    }
    if (s.trunk) {
      const knee = new T.Vector3((r() - 0.5) * 0.05, s.fork, (r() - 0.5) * 0.05),
        top = new T.Vector3((r() - 0.5) * 0.08, cy + ry * 0.45, (r() - 0.5) * 0.08),
        n = [8, 5, 3][level];
      // The root flare keeps the trunk from looking like a post.
      tube(new T.Vector3(0, -0.03, 0), new T.Vector3(0, 0.035, 0), s.trunk * 1.75, s.trunk * 1.08, n);
      tube(new T.Vector3(0, 0.035, 0), knee, s.trunk * 1.08, s.trunk * 0.74, n);
      tube(knee, top, s.trunk * 0.74, s.trunk * 0.16, n);
      if (level < 2)
        for (let j = 0; j < [s.limbs, 3][level]; j++) {
          const from = knee.clone().lerp(top, r() * 0.45);
          tube(from, lobes[(j * 2 + 1) % lobes.length], s.trunk * 0.42, s.trunk * 0.08, level ? 3 : 5);
        }
    }
    const each = [13, 4, 2][level],
      grow = [0.82, 1.3, 1.6][level];
    lobes.forEach((lobe, j) => {
      if (level === 2 && j % 3 === 1 && lobes.length > 8) return;
      for (let i = 0; i < each; i++) {
        const z = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - z * z);
        const d = new T.Vector3(q * Math.cos(a), z * 0.85 + 0.12, q * Math.sin(a));
        const p = lobe.clone();
        if (each > 1) p.add(new T.Vector3(d.x * rx * 0.4, d.y * ry * 0.38, d.z * rx * 0.4));
        const n = new T.Vector3(p.x / rx, (p.y - cy) / ry, p.z / rx),
          depth = Math.min(1, n.length());
        n.normalize().addScaledVector(d, 0.45).add(new T.Vector3(0, 0.3, 0)).normalize();
        // Half face outward and half stand edge-on, so no side looks flat.
        const face = i % 2 ? d.clone().cross(n).add(new T.Vector3(0.01, 0.2, 0)).normalize() : n.clone().addScaledVector(d, 0.5).normalize();
        card(p, face, s.size * grow * (0.8 + 0.4 * r()), n, (0.56 + 0.4 * depth) * (0.84 + 0.28 * ((p.y - cy) / ry * 0.5 + 0.5)) * 1.1, s.leaf);
      }
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  return g;
}

// A tuft of three crossed photographs. The cell is chosen per plant in the
// shader, so a whole meadow with mixed species is a single draw.
export function tuftGeometry() {
  const pos = [], nor = [], uv = [], index = [];
  for (let j = 0; j < 3; j++) {
    const a = j * 1.0472 + 0.3, x = Math.cos(a), z = Math.sin(a), k = pos.length / 3;
    for (const v of [0, 0.5, 1])
      for (const u of [0, 1]) {
        const out = 0.16 * v * v * (j - 1);
        pos.push((u - 0.5) * 1.2 * x - z * out, v, (u - 0.5) * 1.2 * z + x * out);
        nor.push((u - 0.5) * 0.5 * x, 1, (u - 0.5) * 0.5 * z);
        uv.push(u, v);
      }
    for (const i of [0, 2]) index.push(k + i, k + i + 1, k + i + 3, k + i, k + i + 3, k + i + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new T.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
// Eight slots of cell, height factor, width factor. Repeats set how common a plant is.
const mixes = {
  meadow: [["lawn", 1.5, 0.95], ["lawn", 1.3, 0.9], ["tuft", 1.35, 1.05], ["lawn", 1.6, 1], ["tuft", 1.2, 1], ["seed", 1.7, 0.95], ["flower", 0.95, 0.8], ["lawn", 1.45, 0.9]],
  alpine: [["lawn", 1.4, 0.95], ["tuft", 1.3, 1], ["lawn", 1.5, 1], ["seed", 1.6, 0.9], ["tuft", 1.4, 1.1], ["fern", 2, 2.1], ["flower", 0.95, 0.8], ["lawn", 1.3, 0.9]],
  desert: [["dry", 1.7, 1.25], ["dry", 1.4, 1.1], ["heath", 2.2, 2.1], ["dry", 1.6, 1.2], ["gazania", 1, 1], ["dry", 1.3, 1], ["heath", 1.6, 1.6], ["dry", 1.8, 1.3]],
  forest: [["fern", 2, 2.2], ["lawn", 1.3, 0.95], ["tuft", 1.4, 1.1], ["fern", 1.6, 1.7], ["lawn", 1.5, 1], ["seed", 1.5, 0.9], ["lawn", 1.2, 0.9], ["tuft", 1.1, 1]],
  cold: [["dry", 1.3, 1], ["tuft", 1.1, 0.9], ["dry", 1.5, 1.1], ["lawn", 1, 0.8], ["dry", 1.2, 1], ["tuft", 1.2, 1], ["heath", 1.6, 1.6], ["dry", 1.1, 0.9]],
};
export const mixture = (name) => mixes[name].map(([c, h, w]) => new T.Vector3(cell[c], h, w));
export const tuftGLSL = `
uniform vec3 mixture[8];
vec3 tuftKind(vec3 root){float k=fract(sin(dot(root.xz,vec2(12.989,78.233)))*43758.5453);return mixture[int(k*7.999)];}
vec2 tuftUV(vec2 p,float cell){return vec2(mod(cell,4.)+.01+.98*p.x,3.-floor(cell*.25)+.01+.98*p.y)*.25;}
`;

const spheres = { near: [14, 26, 56], middle: [55, 105, 230] };
// Draws any number of plants with three shapes by distance. Entries hold
// x, foot, z, height, width, turn, colour and species.
export function stand(scene, plants, material, options = {}) {
  const groups = new Map(),
    group = new T.Group(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    at = new T.Vector3(),
    size = new T.Vector3(),
    tint = new T.Color();
  group.name = "Plants";
  for (const p of plants) {
    if (!groups.has(p.kind)) groups.set(p.kind, []);
    groups.get(p.kind).push(p);
  }
  const sets = [];
  for (const [kind, list] of groups) {
    // Group by 130 m squares, so whole squares can be skipped.
    const square = (p) => Math.floor(p.x / 130) * 4096 + Math.floor(p.z / 130);
    list.sort((a, b) => square(a) - square(b));
    const n = list.length,
      bins = [],
      matrices = new Float32Array(n * 16),
      colors = new Float32Array(n * 3),
      bounds = new Float32Array(n * 4);
    list.forEach((p, i) => {
      m.compose(at.set(p.x, p.y, p.z), q.setFromAxisAngle(up, p.turn), size.set(p.w, p.h, p.d ?? p.w)).toArray(matrices, i * 16);
      tint.setHex(p.color ?? 0xffffff).toArray(colors, i * 3);
      const middle = p.h * (kind === "hedge" || kind === "petals" ? 0 : 0.5);
      bounds.set([p.x, p.y + middle, p.z, 0.62 * Math.max(p.h, p.w, p.d ?? 0) + 0.5], i * 4);
      const id = square(p);
      if (bins.at(-1)?.id !== id) bins.push({ id, start: i, box: new T.Box3(), sphere: new T.Sphere() });
      const bin = bins.at(-1);
      bin.end = i + 1;
      bin.box.expandByPoint(at.set(p.x, p.y - 1, p.z)).expandByPoint(at.set(p.x, p.y + p.h, p.z));
    });
    for (const bin of bins) {
      bin.box.getBoundingSphere(bin.sphere);
      bin.radius = bin.sphere.radius + 12;
    }
    const meshes = [0, 1, 2].map((level) => {
      const mesh = new T.InstancedMesh(plantGeometry(kind, level), material, n);
      mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
      mesh.count = 0;
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.castShadow = !!options.shadow;
      mesh.receiveShadow = !!options.receive;
      // Smaller parks draw plants first, so the ground behind them is skipped.
      if (options.shadow) mesh.renderOrder = -1;
      mesh.name = ["Near ", "Middle ", "Far "][level] + kind;
      group.add(mesh);
      return mesh;
    });
    sets.push({ kind, n, matrices, colors, bounds, bins, meshes });
  }
  scene.add(group);
  const last = new T.Vector3(Infinity, 0, 0),
    turn = new T.Quaternion(),
    clip = new T.Frustum(),
    vp = new T.Matrix4(),
    ball = new T.Sphere();
  let lastLevel = -1, lastFov = 0, lastAspect = 0;
  let camera, limit;
  const api = {
    group,
    update(cam, level, cutoff = Infinity) {
      const p = cam.position;
      camera = cam;
      limit = cutoff;
      if (
        level === lastLevel && cam.fov === lastFov && cam.aspect === lastAspect &&
        p.distanceToSquared(last) < 4 && Math.abs(turn.dot(cam.quaternion)) > 0.9995
      )
        return;
      last.copy(p);
      turn.copy(cam.quaternion);
      lastLevel = level;
      lastFov = cam.fov;
      lastAspect = cam.aspect;
      clip.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const near = spheres.near[level], middle = spheres.middle[level];
      for (const s of sets) {
        for (const mesh of s.meshes) mesh.count = 0;
        const b = s.bounds;
        // Nearest squares first. Hidden leaves then fail the depth test.
        for (const bin of s.bins) bin.away = bin.sphere.center.distanceTo(p);
        s.bins.sort((a, b) => a.away - b.away);
        for (const bin of s.bins) {
         const away = bin.away;
         if (away > cutoff + bin.radius) continue;
         bin.sphere.radius = bin.radius + 0.06 * away + (options.shadow && away < 60 + bin.radius ? 30 : 0);
         if (!clip.intersectsSphere(bin.sphere)) continue;
         for (let i = bin.start; i < bin.end; i++) {
          const k = i * 4,
            d = Math.hypot(b[k] - p.x, b[k + 1] - p.y, b[k + 2] - p.z),
            r = b[k + 3];
          // Size on screen decides, so a small bush drops out before a tree.
          if (d > cutoff || d > (r < 2.2 ? 75 : 190) * r) continue;
          ball.center.set(b[k], b[k + 1], b[k + 2]);
          // Shadows need nearby plants behind the camera as well.
          ball.radius = r + 3 + 0.06 * d + (options.shadow && d < 60 ? 30 : 0);
          if (!clip.intersectsSphere(ball)) continue;
          const scaled = d / (0.5 + Math.min(1.5, r * 0.11));
          const mesh = s.meshes[scaled < near ? 0 : scaled < middle ? 1 : 2],
            j = mesh.count++,
            M = mesh.instanceMatrix.array,
            C = mesh.instanceColor.array;
          for (let t = 0; t < 16; t++) M[j * 16 + t] = s.matrices[i * 16 + t];
          for (let t = 0; t < 3; t++) C[j * 3 + t] = s.colors[i * 3 + t];
         }
        }
        for (const mesh of s.meshes) {
          mesh.visible = mesh.count > 0;
          if (!mesh.visible) continue;
          for (const a of [mesh.instanceMatrix, mesh.instanceColor]) {
            a.clearUpdateRanges();
            a.addUpdateRange(0, mesh.count * a.itemSize);
            a.needsUpdate = true;
          }
        }
      }
    },
    // The sun pass needs every plant on the map once, in its lightest shape.
    depth(on, cutout) {
      for (const s of sets)
        s.meshes.forEach((mesh, level) => {
          mesh.material = on ? cutout : material;
          if (!on) return;
          mesh.count = level === 2 ? s.n : 0;
          mesh.visible = level === 2;
          if (level < 2) return;
          mesh.instanceMatrix.array.set(s.matrices);
          mesh.instanceMatrix.clearUpdateRanges();
          mesh.instanceMatrix.needsUpdate = true;
        });
      if (on || !camera) return;
      const level = lastLevel;
      lastLevel = -1;
      api.update(camera, level, limit);
    },
    dispose() {
      scene.remove(group);
      for (const s of sets)
        for (const mesh of s.meshes) {
          mesh.geometry.dispose();
          mesh.dispose();
        }
    },
  };
  return api;
}

// Standard parks: three.js lights, fog, shadows and the park's own wind.
export function leafMaterial(wind, chill = 0, smooth = false) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaTest: 0.42, alphaToCoverage: smooth });
  mat.visible = false;
  mat.customProgramCacheKey = () => "flora" + chill;
  mat.onBeforeCompile = (sh) => {
    leafLight(sh);
    Object.assign(sh.uniforms, wind);
    sh.vertexShader =
      "uniform vec3 airMotion;varying vec3 skyward;varying float barkness;\n" + washAirGLSL +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 skyward=normal;barkness=step(.5,uv.x)*step(uv.x,.75)*step(uv.y,.25);
 float flex=position.y*position.y;
 float phase=airMotion.y+instanceMatrix[3].x*.31+instanceMatrix[3].z*.17;
 transformed.xz+=airMotion.xz*flex*(.0035+.0022*sin(phase))+(1.-barkness)*.0035*length(airMotion.xz)*vec2(sin(phase*2.3+position.x*23.),cos(phase*2.1+position.z*19.))*flex;
 vec3 leafAt=(instanceMatrix*vec4(transformed,1.)).xyz;
 transformed+=washLocal(instanceMatrix,washBend(leafAt,leafAt.x*1.7+leafAt.y*2.3+leafAt.z,7.,.65)*(1.-barkness)*min(.4,.03+.4*abs(position.y)*instanceMatrix[1].y));`,
      );
    sh.fragmentShader =
      "varying vec3 skyward;varying float barkness;\n" +
      sh.fragmentShader
        // Both faces of a leaf share the light of the crown they belong to.
        .replace("#include <normal_fragment_begin>", "vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;")
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 #ifdef USE_MAP
 if(vMapUv.y>.75){vec3 card=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));if(abs(dot(card,normalize(vViewPosition)))<.24)discard;}
 #endif
 diffuseColor.rgb*=mix(1.25,.95,barkness);
 ${chill ? `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92),${chill.toFixed(2)}*smoothstep(.25,.8,skyward.y)*(1.-barkness));` : ""}`,
        );
  };
  return mat;
}

// Large parks: the same plants under the landscape's own sun, haze and shadow.
const wildVS = `
uniform vec2 breeze;uniform float clock;
${washAirGLSL}
attribute vec3 color;
varying vec3 world,tint,N;varying vec2 sheet;
void main(){
 vec3 root=instanceMatrix[3].xyz;
 sheet=uv;
 tint=color*instanceColor;
 N=normalize(mat3(instanceMatrix)*normal);
 float tall=instanceMatrix[1].y;
 vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
 float flex=position.y*position.y*tall;
 float phase=dot(root.xz,vec2(.051,.024))-clock*1.72;
 float gust=.59+.27*sin(phase)+.14*sin(clock*3.12+root.x);
 p.xz+=clamp(breeze,vec2(-12.),vec2(12.))*gust*flex*.0055;
 p+=vec3(sin(clock*3.1+p.x*2.3),.5*sin(clock*2.7+p.z*2.1),cos(clock*2.9+p.z*2.6))*min(length(breeze),10.)*.0011*flex;
 // Leafy twigs give way, wood does not.
 float wood=step(.5,uv.x)*step(uv.x,.75)*step(uv.y,.25);
 p+=washBend(p,p.x*1.7+p.y*2.3+p.z,7.,.65)*(1.-wood)*min(.4,.03+.4*max(0.,position.y)*tall);
 world=p;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
export function wildMaterial(uniforms, smooth = false) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, soften: { value: smooth ? 1 : 0 } },
    alphaToCoverage: smooth,
    side: T.DoubleSide,
    vertexShader: wildVS,
    fragmentShader:
      lightingGLSL +
      `
uniform sampler2D plantSheet;uniform float soften;
varying vec3 world,tint,N;varying vec2 sheet;
void main(){
 vec4 leaf=texture2D(plantSheet,sheet,-.5);
 float edge=clamp((leaf.a-.42)/max(fwidth(leaf.a),.001)+.5,0.,1.);
 if(edge<=(soften>.5?0.:.49))discard;
 // A card seen along its own plane would smear. Let it fade instead.
 if(sheet.y>.75){vec3 flat_=normalize(cross(dFdx(world),dFdy(world)));if(abs(dot(flat_,normalize(world-cameraPosition)))<.24)discard;}
 vec3 n=normalize(N);
 float bark=step(.5,sheet.x)*step(sheet.x,.75)*step(sheet.y,.25);
 vec3 c=leaf.rgb*tint;
 float wrap=clamp((dot(n,sun)+.45)/1.45,0.,1.);
 vec3 light=ambientC*(.68+.3*n.y)+directC*(.08+.95*wrap)*sunlight(world+sun*1.6);
 float rim=max(0.,dot(normalize(world-cameraPosition),sun));
 light+=directC*vec3(.5,.46,.14)*(1.-bark)*rim*rim*(1.-mist)*.7;
 gl_FragColor=vec4(air(c*light*(1.-.15*rain),world),soften>.5?edge:1.);
}`,
  });
  // Depth only. It must not read the shadow map that it is writing.
  const cutout = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    colorWrite: false,
    vertexShader: wildVS,
    fragmentShader: `uniform sampler2D plantSheet;varying vec2 sheet;void main(){if(texture2D(plantSheet,sheet).a<.42)discard;gl_FragColor=vec4(1.);}`,
  });
  mat.allowOverride = cutout.allowOverride = false;
  return { mat, cutout };
}
