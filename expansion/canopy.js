import * as T from "three";
import { boulder } from "../parks/organic.js";

// Small leaf fans on the surface of each crown. The underlying crown stays
// visible at all distances. No billboard rotates to face the camera.
function sprays(pine) {
  const v = [],
    rgb = [],
    index = [],
    uv = [];
  const blade = (x, y, z, u, r, h, w, shade) => {
    const a = v.length / 3,
      dx = Math.cos(u),
      dz = Math.sin(u);
    v.push(
      x,
      y,
      z,
      x + dx * r * 0.46 - dz * w,
      y + h * 0.37 + w,
      z + dz * r * 0.46 + dx * w,
      x + dx * r,
      y + h,
      z + dz * r,
      x + dx * r * 0.46 + dz * w,
      y + h * 0.37 + w,
      z + dz * r * 0.46 - dx * w,
    );
    for (const k of [0.55, 1, 1.25, 0.84])
      rgb.push(shade * k, shade * k, shade * k);
    if (pine) uv.push(0.5, 0.33, 0.355, 0.525, 0.5, 0.715, 0.655, 0.525);
    else uv.push(0, 0, 0, 1, 1, 1, 1, 0);
    index.push(a, a + 1, a + 2, a, a + 2, a + 3);
  };
  for (let j = 0; j < (pine ? 28 : 42); j++) {
    const f = j / (pine ? 28 : 42),
      u = j * 2.4,
      rad = pine ? 0.08 : Math.sqrt(f * (1 - f)) * 0.74;
    const x = Math.cos(u) * rad,
      y = pine ? f * 0.82 - 0.29 : f - 0.48,
      z = Math.sin(u) * rad;
    const len = pine ? 0.53 * (1 - f) + 0.075 : 0.24 + 0.065 * Math.sin(j * 44);
    const drop = pine ? -0.18 : 0.08 * Math.cos(17 * j);
    blade(x, y, z, u, len, drop, pine ? 0.108 : 0.078, 0.98);
    for (const sign of [-1, 1])
      blade(
        x + len * 0.32 * Math.cos(u),
        y + drop * 0.4,
        z + len * 0.32 * Math.sin(u),
        u + sign * 0.63,
        len * 0.64,
        drop * 0.86,
        0.052,
        1.2,
      );
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function grove(scene, draw, wind, photo) {
  const pools = [];
  for (const kind of ["fir", "leaf"]) {
    const items = draw.filter((o) => o[7] === kind);
    if (!items.length) continue;
    const pine = kind === "fir";
    const mat = new T.MeshLambertMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
    if (pine)
      photo("fir_tree_01_twig_alpha", (t) => {
        t.colorSpace = T.NoColorSpace;
        mat.alphaMap = t;
        mat.alphaTest = 0.24;
        mat.needsUpdate = true;
      });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, wind);
      sh.vertexShader =
        "uniform vec3 airMotion;uniform float detailRange;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 vec3 origin=instanceMatrix[3].xyz;
 float d=length(cameraPosition-origin);
 transformed*=1.-smoothstep(detailRange*.66,detailRange,d);
 transformed.xz+=airMotion.xz*.01*sin(origin.x+airMotion.y+position.y*4.)*(.6+position.y);`,
        );
    };
    const batch = new T.InstancedMesh(
      sprays(pine),
      mat,
      Math.min(items.length, 384),
    );
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.count = 0;
    batch.frustumCulled = false;
    batch.name = "Near branch tips";
    scene.add(batch);
    pools.push({ items, batch });
  }
  const last = new T.Vector3(Infinity, 0, 0),
    m = new T.Matrix4(),
    r = new T.Matrix4(),
    tint = new T.Color();
  let previous = -1;
  return (cam, tier) => {
    const p = cam.position,
      range = [0, 32, 58][tier.vegetation];
    if (previous === range && p.distanceToSquared(last) < 9) return;
    wind.detailRange.value = range;
    previous = range;
    last.copy(p);
    for (const { items, batch } of pools) {
      batch.count = 0;
      batch.visible = !!range;
      if (!range) continue;
      for (const [x, y, z, a, b, c, col] of items) {
        if ((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2 > (range + 5) ** 2)
          continue;
        const i = batch.count++;
        batch.setMatrixAt(
          i,
          m
            .makeScale(a, b, c)
            .premultiply(r.makeRotationY(x * 2.4 + z))
            .setPosition(x, y, z),
        );
        batch.setColorAt(i, tint.setHex(col));
        if (batch.count === batch.instanceMatrix.count) break;
      }
      if (batch.count) {
        batch.instanceMatrix.needsUpdate = true;
        batch.instanceColor.needsUpdate = true;
      }
    }
  };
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
