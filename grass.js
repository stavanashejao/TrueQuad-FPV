import * as T from "three";
import { rng } from "./world.js";
import { lightingGLSL } from "./surfaces.js";

// Root each clump in a persistent world cell. Only refresh the local buffer
// when crossing cells. The outer few meters shrink below the soil first.
export function grass(group, id, ground, quality, uniforms, plantCover) {
  const r = rng(3890);
  const pos = [],
    index = [];
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4,
      h = 0.57 + r() * 0.6,
      w = 0.035 + 0.042 * r(),
      s = Math.sin(a),
      c = Math.cos(a),
      bend = 0.19 + r() * 0.91;
    const k = pos.length / 3;
    for (let t of [0, 0.55]) {
      const x = (0.16 + t * t * bend) * c,
        z = (0.16 + t * t * bend) * s;
      for (let side of [-1, 1])
        pos.push(x - side * s * w, t * h, z + side * c * w);
    }
    pos.push((bend + 0.16) * c, h, (bend + 0.16) * s);
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3, k + 2, k + 3, k + 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  const range = [12, 22, 32][quality];
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, range: { value: range } },
    side: T.DoubleSide,
    vertexShader: `
 uniform float clock,range;
 uniform vec2 breeze;
 varying vec3 world,albedo;
 void main(){
  vec3 root=instanceMatrix[3].xyz;
  float grow=1.-smoothstep(.69*range,range,distance(root,cameraPosition));
  float t=position.y;
  float gust=sin(dot(root.xz,vec2(.84,.35))-clock*3.71);
  vec3 lean=clamp(vec3(breeze.x,0.,breeze.y),vec3(-10.),vec3(10.))*t*t*(.038+.021*gust);
  world=root+grow*(mat3(instanceMatrix)*position+lean*instanceMatrix[1].y);
  albedo=instanceColor*(.47+.66*t);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
    fragmentShader:
      lightingGLSL +
      `
 varying vec3 world,albedo;
 void main(){gl_FragColor=vec4(air(albedo*(ambientC+.56*sunlight(world+vec3(0.,1.,0.))*directC),world),1.);}
 `,
  });
  const mesh = new T.InstancedMesh(g, mat, [1700, 5200, 9600][quality]);
  const tmp = new T.Object3D(),
    color = new T.Color(),
    previous = new T.Vector3(1e4, 0, 0);
  mesh.setColorAt(0, new T.Color());
  mesh.count = 0;
  mesh.frustumCulled = false;
  group.add(mesh);
  return (p) => {
    if (p.distanceToSquared(previous) < 4) return;
    previous.copy(p);
    mesh.count = 0;
    const extent = range + 2,
      step = 0.79;
    for (
      let i = Math.floor((p.x - extent) / step);
      i < (p.x + extent) / step;
      i++
    )
      for (
        let k = Math.floor((p.z - extent) / step);
        k < (p.z + extent) / step;
        k++
      ) {
        const rand = rng(Math.imul(i, 73244475) ^ Math.imul(k, 192809789));
        const x = (i + rand()) * step,
          z = (k + rand()) * step;
        if ((x - p.x) ** 2 + (z - p.z) ** 2 > extent * extent) continue;
        const y = ground(x, z);
        if (
          y < 1.4 ||
          y > 560 ||
          Math.abs(y - p.y) > extent ||
          Math.abs(ground(x + 1, z) - y) > 1.24 ||
          Math.abs(ground(x, z + 1) - y) > 1.24
        )
          continue;
        if (rand() > plantCover(x, z)) continue;
        const golden = id === 1 || rand() < 0.17;
        const h =
          (0.092 + rand() * 0.34) *
          (0.82 + 0.32 * Math.sin(x * 0.55 + z * 0.36));
        tmp.position.set(x, y - 0.048, z);
        tmp.rotation.y = rand() * 6.283;
        tmp.scale.setScalar(h);
        tmp.updateMatrix();
        const i0 = mesh.count++;
        mesh.setMatrixAt(i0, tmp.matrix);
        mesh.setColorAt(
          i0,
          color
            .setHex(golden ? 0xc39554 : 0x95a955)
            .multiplyScalar(0.63 + 0.85 * rand()),
        );
      }
    for (let attr of [mesh.instanceMatrix, mesh.instanceColor])
      if (attr && mesh.count) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, mesh.count * attr.itemSize);
        attr.needsUpdate = true;
      }
  };
}
