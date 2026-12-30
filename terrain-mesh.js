import * as T from "three";

// Partition only the triangle indices. All patches read the exact same
// vertices, normals and sunlight attributes, including along shared edges.
export function terrainPatches(source, n, material) {
  const stride = 72;
  let root;
  const point = new T.Vector3();
  for (let row = 0; row < n; row += stride) {
    for (let col = 0; col < n; col += stride) {
      let height = Math.min(stride, n - row),
        width = Math.min(stride, n - col);
      let idx = new Uint32Array(6 * height * width);
      const g = new T.BufferGeometry(),
        box = new T.Box3();
      for (let [key, attr] of Object.entries(source.attributes))
        g.setAttribute(key, attr);
      for (let j = 0; j <= height; j++) {
        if (j < height) {
          const start = ((row + j) * n + col) * 6;
          idx.set(
            source.index.array.subarray(start, start + 6 * width),
            6 * j * width,
          );
        }
        for (let i = 0; i <= width; i++) {
          point.fromBufferAttribute(
            source.attributes.position,
            (row + j) * (n + 1) + col + i,
          );
          box.expandByPoint(point);
        }
      }
      g.setIndex(new T.BufferAttribute(idx, 1));
      g.boundingBox = box;
      g.boundingSphere = box.getBoundingSphere(new T.Sphere());
      const patch = new T.Mesh(g, material);
      if (root) root.add(patch);
      else root = patch;
    }
  }
  return root;
}

// Keep every perimeter edge shared by adjacent patches, even when only one
// of them changes resolution. The interior fans reuse the fine vertex store.
export function distanceGeometry(fine, n, step = 6) {
  const coarse = new T.BufferGeometry();
  for (const [key, value] of Object.entries(fine.attributes))
    coarse.setAttribute(key, value);
  coarse.boundingBox = fine.boundingBox;
  coarse.boundingSphere = fine.boundingSphere;
  const first = fine.index.array[0];
  const left = first % (n + 1),
    top = Math.floor(first / (n + 1));
  const w = Math.min(n - left, 72),
    h = Math.min(n - top, 72);
  const at = (x, z) => first + x + z * (n + 1);
  const index = [];
  for (let y = 0; y < h; y += step)
    for (let x = 0; x < w; x += step) {
      const xmax = Math.min(x + step, w),
        ymax = Math.min(y + step, h);
      const mx = (x + xmax) >> 1,
        my = (y + ymax) >> 1;
      const middle = at(mx, my);
      function edge(u, v, a, b, count) {
        let prev = at(u, v);
        for (let i = 1; i <= count; i++) {
          const next = at(u + ((a - u) * i) / count, v + ((b - v) * i) / count);
          if (middle !== prev && middle !== next)
            index.push(middle, prev, next);
          prev = next;
        }
      }
      edge(x, y, x, ymax, x === 0 ? ymax - y : 1);
      edge(x, ymax, xmax, ymax, ymax === h ? xmax - x : 1);
      edge(xmax, ymax, xmax, y, xmax === w ? ymax - y : 1);
      edge(xmax, y, x, y, y === 0 ? xmax - x : 1);
    }
  coarse.setIndex(new T.BufferAttribute(new Uint32Array(index), 1));
  return coarse;
}
// Only retain GPU index buffers for the current neighbourhood. Elevations
// and normals stay authoritative on both sides of streaming boundaries.
export function terrainDetail(root, n, distantMaterial=null) {
  const material=root.material;
  const levels = [root, ...root.children].map((mesh) => {
    const g = mesh.geometry,
      box = g.boundingBox;
    const first = g.index.array[0],
      left = first % (n + 1),
      top = Math.floor(first / (n + 1));
    const w = Math.min(72, n - left),
      h = Math.min(72, n - top);
    const shore = [];
    if (box.min.y <= 0.68) {
      const pos = g.attributes.position;
      for (let z = 0; z < h; z += 12)
        for (let x = 0; x < w; x += 12) {
          let wet = false;
          const mx = Math.min(x + 12, w),
            mz = Math.min(z + 12, h);
          for (let v = z; v <= mz && !wet; v++)
            for (let u = x; u <= mx; u++) {
              if (pos.getY(first + v * (n + 1) + u) <= 0.68) {
                wet = true;
                break;
              }
            }
          if (!wet) continue;
          const i = first + z * (n + 1) + x,
            j = first + mz * (n + 1) + mx;
          shore.push(
            new T.Box3(
              new T.Vector3(pos.getX(i), -0.68, pos.getZ(i)),
              new T.Vector3(pos.getX(j), 0.68, pos.getZ(j)),
            ),
          );
        }
    }
    const far = distanceGeometry(g, n);
    // The wave surface hides triangles entirely below the trough.
    // Keep the root visible because its children cover the other cells.
    if (mesh!==root && box.max.y < -.68 && mesh.material.isShaderMaterial)
      mesh.visible=false;
    mesh.geometry = far;
    return { mesh, first, w, h, far, shore, fine: null };
  });
  const projection = new T.Matrix4(),
    view = new T.Frustum(),
    near = new T.Vector3();
  const pool = [],
    pending = [];
  let allocated = 0;
  function assign(tile) {
    const { far, first, w, h, mesh } = tile;
    let g = pool.pop();
    if (!g) {
      if (allocated >= 36) return;
      allocated++;
      g = new T.BufferGeometry();
      for (const [key, attribute] of Object.entries(far.attributes))
        g.setAttribute(key, attribute);
      g.setIndex(
        new T.BufferAttribute(new Uint32Array(72 * 72 * 6), 1).setUsage(
          T.DynamicDrawUsage,
        ),
      );
    }
    g.boundingBox = far.boundingBox;
    g.boundingSphere = far.boundingSphere;
    const dst = g.index.array;
    let i = 0;
    for (let z = 0; z < h; z++)
      for (let x = 0; x < w; x++) {
        const a = first + z * (n + 1) + x,
          b = a + n + 1;
        dst[i++] = a;
        dst[i++] = b;
        dst[i++] = a + 1;
        dst[i++] = b;
        dst[i++] = b + 1;
        dst[i++] = a + 1;
      }
    g.index.clearUpdateRanges();
    g.index.addUpdateRange(0, i);
    g.index.needsUpdate = true;
    g.setDrawRange(0, i);
    tile.fine = mesh.geometry = g;
  }
  const distance = (box) => box.clampPoint(eye, near).distanceToSquared(eye);
  let eye;
  const order = (a, b) => a.dist - b.dist;
  return {
    update(cam, quality, water = 1) {
      eye = cam.position;
      projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      view.setFromProjectionMatrix(projection);
      const range = [225, 375, 540, 720][quality];
      const shoreLimit = water === 2 ? 590 ** 2 : 340 ** 2;
      let wet = false;
      pending.length = 0;
      for (const tile of levels) {
        const { mesh, far, fine, shore } = tile;
        // Unlike .visible, a layer mask excludes only this patch, never its
        // children. The mirror and sun restore their full independent view.
        tile.inView=view.intersectsBox(far.boundingBox);
        mesh.layers.mask=tile.inView?1:0;
        tile.dist = distance(far.boundingBox);
        if(distantMaterial) mesh.material=tile.dist>(362+680*quality/3)**2 ? distantMaterial : material;
        // Prioritize occluders before distant ridges in the opaque pass.
        mesh.renderOrder=2+Math.min(1.99,tile.dist/1e7);
        if (fine && tile.dist > (range + 70) ** 2) {
          pool.push(fine);
          tile.fine = null;
          mesh.geometry = far;
        } else if (mesh.visible && !fine && tile.dist < range ** 2) pending.push(tile);
        if (!wet && water && tile.dist <= shoreLimit)
          for (const rect of shore) {
            if (distance(rect) <= shoreLimit && view.intersectsBox(rect)) {
              wet = true;
              break;
            }
          }
      }
      pending.sort(order);
      for (
        let i = 0;
        i < pending.length && (i < 2 || pending[i].dist < 75 ** 2);
        i++
      )
        assign(pending[i]);
      return wet;
    },
    coarse(on,mirror=null) {
      for (const tile of levels) {
        if(on && mirror){
          tile.savedMaterial=tile.mesh.material;
          tile.mesh.material=mirror;
        }else if(!on && tile.savedMaterial){
          tile.mesh.material=tile.savedMaterial;
          tile.savedMaterial=null;
        }
        tile.mesh.layers.mask=on||tile.inView?1:0;
        if (tile.fine) tile.mesh.geometry = on ? tile.far : tile.fine;
      }
    },
    allocated: () => allocated,
    dispose() {
      for (const tile of levels) {
        tile.mesh.geometry = tile.far;
        tile.fine?.dispose();
      }
      for (const g of pool) g.dispose();
      pool.length = 0;
    },
  };
}
