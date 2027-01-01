import { grass } from "./grass.js";
import * as T from "three";
import { rng } from "./world.js";
import { skeleton, botanicalVS, botanicalFS } from "./botany.js";

// A sheet of branch fragments, never entire trees. Each sector of each crown
// gets its own random texture, taper, angle, height, lean and shade.
function sprays() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d"),
    r = rng(887);
  function twig(x, y, len, a, level, green) {
    const dx = Math.cos(a),
      dy = Math.sin(a);
    ctx.lineWidth = level === 0 ? 1.6 : level === 1 ? 2.3 : 4;
    ctx.strokeStyle =
      level > 1
        ? "#776350"
        : "hsl(" +
          (green + 10 * r()) +
          ", " +
          (18 + 18 * r()) +
          "%, " +
          (25 + 30 * r()) +
          "%)";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * dx, y + len * dy);
    ctx.stroke();
    if (!level) return;
    for (let k = 0; k < (level === 1 ? 12 : 17); k++) {
      let f = k / (level === 1 ? 12 : 17);
      twig(
        x + dx * len * f,
        y + dy * len * f,
        len * (0.18 + r() * 0.45) * (1 - f * 0.71),
        a + (k % 2 === 0 ? 1 : -1) * (0.47 + 0.94 * r()),
        level - 1,
        green,
      );
    }
  }
  for (let j = 0; j < 16; j++) {
    ctx.save();
    ctx.translate(256 * (j % 4), 256 * (j >> 2));
    ctx.beginPath();
    ctx.rect(3, 3, 250, 250);
    ctx.clip();
    let green = 82 + r() * 27;
    for (let k = 0; k < 5; k++)
      twig(0, 65 + k * 29, 110 + r() * 138, (r() - 0.45) * 0.75, 2, green);
    ctx.restore();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.flipY = false;
  return tex;
}
export function vegetation(
  scene,
  id,
  land,
  course,
  photo,
  extent,
  quality,
  uniforms,
) {
  const { ground } = land,
    random = rng(2673 + id),
    items = [],
    shrubs = [],
    stones = [];
  let pixels;
  if (photo?.image) {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    ctx.drawImage(photo.image, 0, 0, 512, 512);
    pixels = ctx.getImageData(0, 0, 512, 512).data;
  }
  // Enforce a small exclusion zone between trunks. Do this before
  // creating the buffers so all graphics tiers get identical collisions.
  const trunks = new Map();
  function clearTrunk(x, z) {
    const a = Math.floor(x / 3),
      b = Math.floor(z / 3);
    for (let i = a - 1; i <= a + 1; i++)
      for (let j = b - 1; j <= b + 1; j++) {
        const q = trunks.get(i * 1024 + j);
        if (q && (q[0] - x) ** 2 + (q[1] - z) ** 2 < 9) return false;
      }
    if (trunks.has(a * 1024 + b)) return false;
    trunks.set(a * 1024 + b, [x, z]);
    return true;
  }
  // Broken rock collects where a cliff meets gentler ground. These stones are
  // ordinary stones, so the quad collides with them like all the others. Their
  // own random stream leaves every existing tree and stone in place.
  function talus() {
    const roll = rng(9127 + id);
    const reach = [5, 11],
      around = Array.from({ length: 8 }, (_, i) => [Math.cos(i * 0.785), Math.sin(i * 0.785)]);
    const keep = [...clear, ...course.launches, ...course.gaps, ...(course.markers ?? []).map((p) => ({ p }))];
    for (let i = 0, added = 0; i < 26000 && added < 1900; i++) {
      const x = (roll() - 0.5) * 2200,
        z = (roll() - 0.5) * 2200,
        y = ground(x, z),
        size = roll(),
        chance = roll();
      if (y < 0.5 || y > 620) continue;
      if (Math.hypot(ground(x + 2, z) - y, ground(x, z + 2) - y) / 2 > 0.85) continue;
      let wall = 0;
      for (const [a, b] of around)
        for (const r of reach) wall = Math.max(wall, (ground(x + a * r, z + b * r) - y) / r);
      if (wall < 1.15 || chance > (wall - 0.9) * 1.4) continue;
      if (keep.some((s) => Math.abs(s.p.x - x) < 16 && Math.abs(s.p.z - z) < 16)) continue;
      // Many small pieces, few large blocks.
      const r = 0.22 + 1.9 * size ** 4;
      stones.push([x, y, z, r]);
      added++;
      for (let k = 0; k < 3; k++) {
        const a = roll() * 6.283,
          d = r * (1.1 + roll() * 2.4),
          sx = x + d * Math.cos(a),
          sz = z + d * Math.sin(a);
        stones.push([sx, ground(sx, sz), sz, r * (0.16 + 0.3 * roll())]);
      }
    }
  }
  const clear = [
    ...course.sites,
    ...course.launches.slice(0, 4),
    ...course.gaps.slice(0, 3),
  ];
  for (let i = 0; i < (land.real && id !== 1 ? 103000 : 66000); i++) {
    const x = (random() - 0.5) * 2230,
      z = (random() - 0.5) * 2230,
      y = ground(x, z);
    if (y < 0.32 || y > 720 || (!land.real && Math.abs(z - 109) < 8)) continue;
    if (clear.some((s) => Math.abs(s.p.x - x) < 16 && Math.abs(s.p.z - z) < 16))
      continue;
    let slope = Math.hypot(ground(x - 2, z) - y, ground(x, z + 2) - y) / 2;
    if (i < 5800 || (y < 4 && i < 23800)) {
      if (slope < 2.4)
        stones.push([x, y, z, 0.14 + random() ** 2 * (id === 2 ? 3.3 : 1.9)]);
      continue;
    }
    if (slope > 1.55) continue;
    let dense =
      0.51 +
      0.32 * Math.cos(x * 0.037 + z * 0.027) +
      0.27 * Math.sin(z * 0.06) +
      0.18 * Math.sin(x * 0.13 + z * 0.13);
    if (pixels) {
      let j =
        4 *
        (Math.floor((z / extent + 0.5) * 512) * 512 +
          Math.floor((x / extent + 0.5) * 512));
      let r = pixels[j],
        g = pixels[j + 1],
        b = pixels[j + 2];
      dense =
        g > r * 0.98 && g > b * 0.89 && g < 145 && g > 15
          ? g < 97
            ? 0.98
            : 0.39
          : 0.012;
      if (id === 1)
        dense = g > r * 0.87 && g > b * 1.16 && g < 139 ? 0.45 : 0.14;
    }
    if (random() > dense) continue;
    if (id === 1 || y < 3 || random() < 0.29) {
      shrubs.push([
        x,
        y - 0.11,
        z,
        0.33 + random() ** 1.45 * (id === 1 ? 1.17 : 2.48),
      ]);
    } else if (y < 380 && slope < 1.23) {
      const h =
        (4.5 + random() * random() * 18 + random() * 6) *
        (id === 2 ? 1.32 : 1) *
        (1 - Math.min(0.56, y * 0.0014));
      if (clearTrunk(x, z)) items.push([x, y - 0.43, z, h]);
    }
  }
  talus();
  if (!land.real) {
    const edge = rng(573 + id);
    // Frame the outer landmarks without filling the flight line or pads.
    for (const d of course.destinations) {
      if (
        ![
          "falls",
          "forest",
          "ridge",
          "village",
          "camp",
          "lake",
          "cave",
          "arch",
          "mill",
        ].includes(d.style)
      )
        continue;
      for (let j = 0; j < 90; j++) {
        const angle = edge() * Math.PI * 2,
          r = 58 + edge() * 35;
        const x = d.x + Math.cos(angle) * r,
          z = d.z + Math.sin(angle) * r;
        if (
          Math.abs(x - d.x) < 32 ||
          Math.abs(z - d.z) < 20 ||
          (d.style === "falls" && z < d.z)
        )
          continue;
        const y = ground(x, z);
        if (y < 0.6 || y > 375 || Math.abs(ground(x + 2, z) - y) > 1.9)
          continue;
        if (id === 1 || edge() < 0.4)
          shrubs.push([x, y - 0.06, z, 0.37 + edge() * 1.42]);
        else if (clearTrunk(x, z))
          items.push([x, y - 0.3, z, 3.6 + edge() * 9.1]);
      }
    }
    const outer = rng(2256 + id);
    for (let j = 0; j < 1700; j++) {
      const a = (outer() * 2 - 1) * ground.half,
        b = (outer() * 2 - 1) * ground.half;
      if (Math.max(Math.abs(a), Math.abs(b)) < 1165) continue;
      for (let k = 0; k < 11; k++) {
        const x = a + outer() * 86 - 43,
          z = b + outer() * 86 - 43,
          y = ground(x, z);
        if (y < 1 || y > 455 || Math.abs(ground(x + 2, z) - y) > 2.5) continue;
        if (
          course.destinations.some(
            (p) => Math.abs(p.x - x) < 105 && Math.abs(p.z - z) < 105,
          )
        )
          continue;
        if (id === 1 || outer() < 0.28)
          shrubs.push([x, y - 0.11, z, 0.42 + outer() * 1.3]);
        else if (clearTrunk(x, z))
          items.push([x, y - 0.43, z, 4 + outer() ** 2 * 17]);
      }
    }
  }
  const group = new T.Group();
  scene.add(group);
  const fine = new T.Group();
  group.add(fine);
  let mat;
  function cover(x, z) {
    if (mat && (x - mat.x) ** 2 + (z - mat.z) ** 2 < 1.35 ** 2) return 0;
    if (id === 1) return 0.075;
    if (!pixels) return 0.75;
    const j =
      4 *
      (Math.floor((z / extent + 0.5) * 512) * 512 +
        Math.floor((x / extent + 0.5) * 512));
    return pixels[j + 1] > pixels[j] * 0.98 &&
      pixels[j + 1] > pixels[j + 2] * 1.02
      ? 0.92
      : 0.075;
  }
  let groundPlants = grass(fine, id, ground, quality, uniforms, cover);
  const distant = skeleton(-1);
  const ranges = [91, 156, 207],
    visibility = [465, 811, 1240];
  let reach = ranges[quality];
  const local = {
    ...uniforms,
    sprays: { value: sprays() },
    reach: { value: reach },
  };
  const leaf = new T.ShaderMaterial({
    uniforms: local,
    side: T.DoubleSide,
    vertexShader: botanicalVS,
    fragmentShader: botanicalFS,
  });
  leaf.allowOverride = false;
  const levels = [0, 1, 2].map(skeleton);
  const chunks = new Map();
  const col = new T.Color(),
    m = new T.Matrix4();
  for (let entry of items.concat(shrubs)) {
    let [x, y, z] = entry;
    let key = Math.floor(x / 144) * 100 + Math.floor(z / 144);
    if (!chunks.has(key)) chunks.set(key, { bounds: new T.Box3(), list: [] });
    let bin = chunks.get(key);
    bin.bounds.expandByPoint(new T.Vector3(x, y, z));
    bin.list.push(entry);
  }
  // One compact draw per topology instead of one draw per 144 m cell.
  // Never depend on the main eye when filling the mirror and sun buffers.
  const bins = [];
  const population=items.length+shrubs.length;
  for (const { bounds, list } of chunks.values()) {
    const matrices = new Float32Array(16*list.length);
    const colors = new Float32Array(3*list.length);
    list.forEach(([x, y, z, h], i) => {
      const small = h < 3.5;
      const width = small ? 0.47 + random() * 0.52 : 0.165 + random() * 0.123;
      const seed = 1 + random() * 235;
      m.makeScale(seed, h, width);
      list[i].width = width;
      m.setPosition(x, y, z);
      m.toArray(matrices,16*i);
      const lum = 0.49 + random() * 0.38;
      col.setRGB(
          lum * (id === 1 ? 1.63 : 0.81 + random() * 0.31),
          lum * (id === 1 ? 0.97 : 0.9 + random() * 0.13),
          lum * (id === 1 ? 0.76 : 0.86 + random() * 0.23),
      ).toArray(colors,3*i);
    });
    const sphere=bounds.getBoundingSphere(new T.Sphere());
    // Enclose the same swept spheres used by the per-tree test. The
    // camera-dependent angular margin is added once per bin below.
    let envelope=0;
    for(const [x,y,z,h] of list){
      const d=Math.hypot(x-sphere.center.x,y+.47*h-sphere.center.y,z-sphere.center.z);
      envelope=Math.max(envelope,1.09*d+(h<3.5?1.95:1.1)*h+4.2);
    }
    bins.push({sphere,envelope, matrices,colors, bounds:bounds.expandByScalar(32), list, near: false, resident:false });
  }
  const sunLeaf = new T.ShaderMaterial({
    uniforms:local, vertexShader:botanicalVS, side:T.DoubleSide, colorWrite:false,
    fragmentShader:`
      uniform sampler2D sprays;
      varying vec2 leaflet;
      varying float bark;
      void main() {
        if(bark<.5 && texture2D(sprays,leaflet,-1.1).a<.59)discard;
        gl_FragColor=vec4(1.);
      }`
  });
  sunLeaf.allowOverride=false;
  // Allocate only the active neighbourhood. Capacity grows geometrically and
  // is reused after fast turns, teleports, graphics changes and loops.
  function pool(geometry,name) {
    let mesh;
    function grow(n) {
      if(mesh && mesh.instanceMatrix.count>=n)return;
      const capacity=Math.min(population,Math.max(256,2**Math.ceil(Math.log2(n))));
      const next=new T.InstancedMesh(geometry,leaf,capacity);
      next.setColorAt(0,col);
      next.instanceMatrix.setUsage(T.DynamicDrawUsage);
      next.instanceColor.setUsage(T.DynamicDrawUsage);
      next.name=name;
      next.frustumCulled=false;
      next.matrixAutoUpdate=false;
      next.count=0;
      next.visible=false;
      if(mesh){ group.remove(mesh); mesh.dispose(); }
      mesh=next;
      group.add(mesh);
    }
    return {get mesh(){return mesh;},grow};
  }
  const crowns=[pool(distant,"Distant forest"),pool(levels[0],"Near forest")];
  const secondary=pool(distant,"Forest silhouettes");
  const reflected=pool(distant,"Reflected forest");
  const mirrorClip=new T.Frustum(), mirrorBounds=new T.Sphere();
  const append=(dst,bin,i)=>{
    const a=dst.instanceMatrix.array,b=dst.instanceColor.array,k=dst.count++;
    for(let j=0;j<16;j++)a[16*k+j]=bin.matrices[16*i+j];
    for(let j=0;j<3;j++)b[3*k+j]=bin.colors[3*i+j];
  };
  const flush=(dst)=>{
    dst.visible=dst.count>0;
    if(!dst.visible)return;
    for(const attr of [dst.instanceMatrix,dst.instanceColor]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,dst.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  };
  let secondaryDirty=true,residents=0;
  const detail = levels.slice(1).map((geometry, j) => {
    const batch = new T.InstancedMesh(geometry, leaf, j ? 320 : 2800);
    batch.frustumCulled = false;
    batch.boundingSphere = new T.Sphere(new T.Vector3(), reach);
    batch.count = 0;
    batch.setColorAt(0, col);
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.instanceColor.setUsage(T.DynamicDrawUsage);
    fine.add(batch);
    return batch;
  });
  // Narrow the two expensive, high-detail instance lists to what the
  // camera can see. Include wind, crown spread and four metres of travel.
  const clip = new T.Matrix4(),
    frustum = new T.Frustum();
  const boundsSphere = new T.Sphere(),
    lastView = new T.Quaternion();
  const last = new T.Vector3(1e4, 1e4, 1e4);
  let lastFov, lastAspect;
  let cutoff = visibility[quality];
  return {
    items,
    stones,
    group,
    fine,
    secondary(on,depth=false,eye=null) {
      // The depth atlas must keep off-camera casters. Use a distinct
      // instance buffer for the reflected eye, never touch the depth list.
      const mirror=on&&!depth&&eye;
      if(reflected.mesh)reflected.mesh.visible=false;
      if(mirror){
        mirrorClip.setFromProjectionMatrix(clip.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse));
        reflected.grow(residents);
        const dst=reflected.mesh;
        dst.count=0;
        for(const bin of bins){
          if(!bin.resident)continue;
          mirrorBounds.center.copy(bin.sphere.center);
          mirrorBounds.radius=bin.envelope;
          if(!mirrorClip.intersectsSphere(mirrorBounds))continue;
          for(let i=0;i<bin.list.length;i++){
            const e=bin.list[i],h=e[3];
            mirrorBounds.center.set(e[0],e[1]+.47*h,e[2]);
            mirrorBounds.radius=(h<3.5?1.95:1.1)*h+4.2;
            if(mirrorClip.intersectsSphere(mirrorBounds))append(dst,bin,i);
          }
        }
        flush(dst);
      }
      for(const {mesh} of crowns)if(mesh)mesh.visible=!on&&mesh.count>0;
      if(on&&!mirror&&secondaryDirty){
        secondary.grow(residents);
        const dst=secondary.mesh;
        dst.count=0;
        for(const bin of bins)if(bin.resident){
          dst.instanceMatrix.array.set(bin.matrices,16*dst.count);
          dst.instanceColor.array.set(bin.colors,3*dst.count);
          dst.count+=bin.list.length;
        }
        flush(dst);
        secondaryDirty=false;
      }
      if(secondary.mesh){
        secondary.mesh.material=depth?sunLeaf:leaf;
        secondary.mesh.visible=on&&!mirror&&secondary.mesh.count>0;
      }
    },
    clearLaunch(site) {
      mat = site;
    },
    setQuality(next) {
      // Keep trunk placement and collision data identical. Only resize
      // camera-local grass and change the reach of the existing meshes.
      quality = next;
      groundPlants.dispose();
      groundPlants = grass(fine, id, ground, next, uniforms, cover);
      cutoff = visibility[next];
      reach = local.reach.value = ranges[next];
      for (const batch of detail) batch.boundingSphere.radius = reach;
      lastFov = undefined;
    },
    update(camera, level = quality) {
      if (reach !== ranges[level]) {
        cutoff = visibility[level];
        reach = local.reach.value = ranges[level];
        for (const batch of detail) batch.boundingSphere.radius = reach;
        lastFov = undefined;
      }
      const p = camera.position;
      groundPlants(p, level, camera);
      const moved = last.distanceToSquared(p) >= 4;
      // The extra angular margin covers two degrees of rotation between
      // selections. Keep the selection current even for a stationary orbit.
      if (
        !moved &&
        lastFov === camera.fov &&
        lastAspect === camera.aspect &&
        Math.abs(lastView.dot(camera.quaternion)) >
          Math.cos((2 * Math.PI) / 360)
      )
        return;
      lastView.copy(camera.quaternion);
      lastFov = camera.fov;
      lastAspect = camera.aspect;
      frustum.setFromProjectionMatrix(
        clip.multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
      last.copy(p);
      for (const batch of detail) batch.count = 0;
      let farCount=0,nearCount=0;
      for(const bin of bins){
        const d=bin.bounds.distanceToPoint(p);
        const visible=d<cutoff;
        if(bin.resident!==visible)secondaryDirty=true;
        bin.resident=visible;
        bin.near=d<reach;
        bin.hasDetail=d<=reach+6;
        if(visible){
          if(bin.near)nearCount+=bin.list.length;
          else farCount+=bin.list.length;
        }
      }
      residents=nearCount+farCount;
      crowns[0].grow(farCount);
      crowns[1].grow(nearCount);
      for(const {mesh} of crowns)mesh.count=0;
      for(const bin of bins){
        if(!bin.resident)continue;
        bin.sphere.radius=bin.envelope+.09*bin.sphere.center.distanceTo(p);
        if(!frustum.intersectsSphere(bin.sphere))continue;
        const base=crowns[+bin.near].mesh;
        const list=bin.list;
        // Conservative per-tree swept volume covers wind, sway and the
        // two metre / two degree window before the next compaction.
        for(let i=0;i<list.length;i++){
          const e=list[i],h=e[3], c=boundsSphere.center;
          c.set(e[0],e[1]+.47*h,e[2]);
          const dist=c.distanceToSquared(p);
          boundsSphere.radius=(h<3.5?1.95:1.1)*h+2.2+.036*Math.sqrt(dist);
          if(!frustum.intersectsSphere(boundsSphere))continue;
          append(base,bin,i);
          if(!bin.hasDetail||dist>(reach+2.1)**2)continue;
          for(let j=0;j<2;j++){
            if(j&&dist>(reach*.225+2.1)**2)break;
            const dst=detail[j];
            if(dst.count<dst.instanceMatrix.count)append(dst,bin,i);
          }
        }
      }
      for(const {mesh} of crowns)flush(mesh);
      for(const dst of detail)flush(dst);
    },
    dispose() {
      for(const batch of [...crowns,secondary,reflected])batch.mesh?.dispose();
      sunLeaf.dispose();
      distant.dispose();
      for (const g of levels) g.dispose();
      leaf.dispose();
      local.sprays.value.dispose();
    },
  };
}
