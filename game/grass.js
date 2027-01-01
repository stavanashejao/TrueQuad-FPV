import * as T from "three";
import { rng } from "./world.js";
import { lightingGLSL } from "./surfaces.js";

// Root each clump in a persistent world cell. Only refresh the local buffer
// when crossing cells. The outer few meters shrink below the soil first.
export function grass(group, id, ground, quality, uniforms, plantCover) {
  const r = rng(3890);
  const pos = [],
    index = [];
  // Sixteen thin blades from a wider foot read as turf, not as single spikes.
  for (let j = 0; j < 16; j++) {
    const a = j * 2.4,
      h = 0.57 + r() * 0.6,
      w = 0.017 + 0.02 * r(),
      foot = 0.12 + 1.15 * Math.sqrt(r()),
      s = Math.sin(a),
      c = Math.cos(a),
      bend = 0.12 + r() * 0.62;
    const k = pos.length / 3;
    for (let t of [0, 0.55]) {
      const x = (foot + t * t * bend) * c,
        z = (foot + t * t * bend) * s;
      for (let side of [-1, 1])
        pos.push(x - side * s * w, t * h, z + side * c * w);
    }
    pos.push((bend + foot) * c, h, (bend + foot) * s);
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
uniform vec4 rotorFlow;
 uniform sampler2D gravel,aerial;uniform float extent;uniform int biome;
 varying vec3 world,albedo;
 void main(){
  vec3 root=instanceMatrix[3].xyz;
  float grow=1.-smoothstep(.69*range,range,distance(root,cameraPosition));
  if(instanceMatrix[3].w==0. || grow==0.){ gl_Position=vec4(2.,2.,2.,1.);return; }
  float t=position.y;
  float gust=sin(dot(root.xz,vec2(.84,.35))-clock*3.71);
  vec3 lean=clamp(vec3(breeze.x,0.,breeze.y),vec3(-10.),vec3(10.))*t*t*(.038+.021*gust);
  world=root+grow*(mat3(instanceMatrix)*position+lean*instanceMatrix[1].y);
  vec3 offset=world-rotorFlow.xyz;
 offset.xz-=clamp(breeze,vec2(-8.),vec2(8.))*clamp(-offset.y,0.,3.)*.06;
 float spread=.35+.3*max(0.,-offset.y);
 float blast=rotorFlow.w*(1.-smoothstep(0.,3.,-offset.y))*step(offset.y,0.)*(1.-smoothstep(.1,spread,length(offset.xz)));
 world.xz+=offset.xz*inversesqrt(.01+dot(offset.xz,offset.xz))*blast*t*t*.19;
  // Blades take the colour of the ground they grow from, so the meadow has no
  // visible edge where the clumps stop. Tips are lighter and a little drier.
  vec3 soil=textureLod(gravel,root.xz/18.,3.).rgb*(biome==1?vec3(1.42,1.42,1.37):vec3(.65,.87,.85));
  if(extent>0.)soil=mix(soil,pow(textureLod(aerial,vec2(root.x/extent+.5,.5-root.z/extent),1.).rgb,vec3(.84)),.42);
  float light=dot(instanceColor,vec3(.3,.59,.11));
  vec3 own=instanceColor/max(.02,light)*dot(soil,vec3(.3,.59,.11));
  albedo=mix(soil,own,.42)*(.55+1.05*t)*(.62+1.05*light);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,
    fragmentShader:
      lightingGLSL +
      `
 varying vec3 world,albedo;
 void main(){gl_FragColor=vec4(air(albedo*(ambientC+.56*sunlight(world+vec3(0.,1.,0.))*directC),world),1.);}
 `,
  });
  // Persistent slots for an odd square of world tiles. Steady movement
  // only samples the entering strip, never the entire disc. Tile collisions
  // are impossible inside a window whose diameter equals the modulo.
  // High and Ultra plant closer together. The tile keeps its size in metres.
  const side = [8, 11, 14][quality],
    step = 6.32 / side,
    span = step * side,
    radius = Math.ceil(range / span),
    width = 2 * radius + 1,
    slots = width * width,
    size = side * side;
  const mesh = new T.InstancedMesh(g, mat, slots * size);
  const tmp = new T.Object3D(),
    color = new T.Color();
  mesh.setColorAt(0, color);
  mesh.count = 0;
  const cacheMatrices = new Float32Array(slots * size * 16);
  const cacheColors = new Float32Array(slots * size * 3);
  const counts = new Uint8Array(slots);
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.boundingSphere = new T.Sphere(new T.Vector3(), range);
  group.add(mesh);
  const ids = new Float64Array(slots).fill(NaN);
  const mod = (i) => ((i % width) + width) % width;
  function tile(tx, tz) {
    const slot = mod(tx) * width + mod(tz),
      key = tx * 100000 + tz;
    ids[slot] = key;
    const start = slot * size;
    let count = start;
    for (let i = tx * side; i < (tx + 1) * side; i++)
      for (let k = tz * side; k < (tz + 1) * side; k++) {
        const rand = rng(Math.imul(i, 73244475) ^ Math.imul(k, 192809789));
        const x = (i + rand()) * step,
          z = (k + rand()) * step;
        const y = ground(x, z);
        if (
          y < 1.4 ||
          y > 560 ||
          Math.abs(ground(x + 1, z) - y) > 1.24 ||
          Math.abs(ground(x, z + 1) - y) > 1.24 ||
          rand() > plantCover(x, z)
        )
          continue;
        const golden = id === 1 || rand() < 0.17;
        const h =
          (0.092 + rand() * 0.34) *
          (0.82 + 0.32 * Math.sin(x * 0.55 + z * 0.36));
        tmp.position.set(x, y - 0.048, z);
        tmp.rotation.y = rand() * 6.283;
        tmp.scale.setScalar(h);
        tmp.updateMatrix();
        tmp.matrix.toArray(cacheMatrices, 16 * count);
        color
          .setHex(golden ? 0xc39554 : 0x95a955)
          .multiplyScalar(0.63 + 0.85 * rand())
          .toArray(cacheColors, 3 * count++);
      }
    counts[slot] = count - start;
  }
  // Fill from the centre out. While descending toward the visibility
  // boundary, spread the cold cache across frames. A normal crossing
  // samples only a thin strip outside the visible radius.
  const offsets = [];
  for (let i = -radius; i <= radius; i++)
    for (let j = -radius; j <= radius; j++) {
      const distance =
        Math.hypot(Math.max(0, Math.abs(i) - 1), Math.max(0, Math.abs(j) - 1)) *
        span;
      if (distance <= range) offsets.push({ i, j, distance });
    }
  offsets.sort((a, b) => a.distance - b.distance);
  let lastX,
    lastZ,
    complete = false;
  const view = new T.Frustum(),
    projection = new T.Matrix4(),
    rootBound = new T.Sphere(),
    lastEye = new T.Vector3(),
    lastView = new T.Quaternion();
  let fov, aspect;
  const update = (p, level = quality, cam) => {
    const drawRadius = [12, 22, 32][level];
    if (mat.uniforms.range.value !== drawRadius) {
      mat.uniforms.range.value = drawRadius;
      complete = false;
    }
    const x = Math.floor(p.x / span),
      z = Math.floor(p.z / span);
    const height = Math.abs(p.y - ground(p.x, p.z));
    mesh.visible = height < drawRadius * 1.8;
    const changed =
      cam &&
      (lastEye.distanceToSquared(p) > 1 ||
        Math.abs(cam.quaternion.dot(lastView)) < 0.999 ||
        cam.fov !== fov ||
        cam.aspect !== aspect);
    if (
      height > range * 3 ||
      (x === lastX && z === lastZ && complete && !changed)
    )
      return;
    if (cam) {
      view.setFromProjectionMatrix(
        projection.multiplyMatrices(
          cam.projectionMatrix,
          cam.matrixWorldInverse,
        ),
      );
      lastView.copy(cam.quaternion);
      lastEye.copy(p);
      fov = cam.fov;
      aspect = cam.aspect;
    }
    lastX = x;
    lastZ = z;
    complete = true;
    let remaining = mesh.visible ? 24 : 10;
    let count = 0;
    for (const off of offsets) {
      if (off.distance > drawRadius) break;
      const tx = x + off.i,
        tz = z + off.j;
      const slot = mod(tx) * width + mod(tz);
      if (ids[slot] !== tx * 100000 + tz) {
        if (remaining <= 0) {
          complete = false;
          continue;
        }
        remaining--;
        tile(tx, tz);
      }
      const n = counts[slot];
      if (!n) continue;
      const start=slot*size;
      // The shader shrinks a blade to zero at drawRadius. Skip its 48
      // triangles in that case and outside the swept eye frustum, preserving
      // the one metre and 5.2 degree reuse margins between buffer updates.
      rootBound.radius=2.6+.092*(drawRadius+1);
      for(let i=start;i<start+n;i++){
        const k=i*16,c=rootBound.center;
        c.set(cacheMatrices[k+12],cacheMatrices[k+13],cacheMatrices[k+14]);
        if(c.distanceToSquared(p)>(drawRadius+1)**2||
            (cam&&!view.intersectsSphere(rootBound))) continue;
        const matrices=mesh.instanceMatrix.array,colors=mesh.instanceColor.array;
        for(let j=0;j<16;j++)matrices[count*16+j]=cacheMatrices[k+j];
        for(let j=0;j<3;j++)colors[count*3+j]=cacheColors[i*3+j];
        count++;
      }
    }
    mesh.count = count;
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, Math.max(1, count) * attr.itemSize);
      attr.needsUpdate = true;
    }
  };
  update.dispose = () => {
    group.remove(mesh);
    mesh.dispose();
    g.dispose();
    mat.dispose();
  };
  return update;
}
