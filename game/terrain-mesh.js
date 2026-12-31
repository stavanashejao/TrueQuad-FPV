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
export function terrainDetail(root, n, distantMaterial = null, scene = null) {
  const material = root.material;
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
    // A narrow diagonal view can intersect every horizontal strip while
    // covering very little land. Cache bounds for small two-dimensional
    // blocks. Include all vertices, including the shared perimeter.
    const blocks = [];
    const vertex = new T.Vector3(),
      positions = g.attributes.position;
    for (let z = 0; z < h; z += 12)
      for (let x = 0; x < w; x += 12) {
        const endX = Math.min(x + 12, w),
          endZ = Math.min(z + 12, h);
        const bounds = new T.Box3();
        for (let j = z; j <= endZ; j++)
          for (let k = x; k <= endX; k++) {
            vertex.fromBufferAttribute(positions, first + j * (n + 1) + k);
            bounds.expandByPoint(vertex);
          }
        blocks.push({ bounds, x, z, endX, endZ, visible: false });
      }
    const far = distanceGeometry(g, n);
    // The wave surface hides triangles entirely below the trough.
    // Keep the root visible because its children cover the other cells.
    if (mesh !== root && box.max.y < -0.68 && mesh.material.isShaderMaterial)
      mesh.visible = false;
    mesh.geometry = far;
    return { mesh, first, w, h, far, shore, blocks, fine: null };
  });
  // The distant tiles already share their material and vertex attributes.
  // Emit their unchanged triangles in one draw, refreshing the index list only
  // on membership changes. Keep the original meshes for shadow and mirror eyes.
  let horizon;
  if (scene && distantMaterial) {
    const g = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(root.geometry.attributes))
      g.setAttribute(key, attr);
    const count = levels.reduce((sum, tile) => sum + tile.far.index.count, 0);
    g.setIndex(
      new T.BufferAttribute(new Uint32Array(count), 1).setUsage(
        T.DynamicDrawUsage,
      ),
    );
    g.setDrawRange(0, 0);
    horizon = new T.Mesh(g, distantMaterial);
    horizon.name = "Distant terrain";
    horizon.frustumCulled = false;
    horizon.visible = false;
    horizon.renderOrder = 3.995;
    scene.add(horizon);
  }
  // A separate index for the reflected eye keeps streaming buffers and
  // the sun depth pass independent. Upload only when membership changes.
  let reflection;
  function combineReflection(mirror) {
    if (!reflection) {
      const g = new T.BufferGeometry();
      for (const [key, attr] of Object.entries(root.geometry.attributes))
        g.setAttribute(key, attr);
      const count = levels.reduce((sum,t)=>sum+t.far.index.count,0);
      g.setIndex(new T.BufferAttribute(new Uint32Array(count),1).setUsage(T.DynamicDrawUsage));
      g.setDrawRange(0,0);
      reflection=new T.Mesh(g,mirror);
      reflection.name="Reflected terrain";
      reflection.frustumCulled=false;
      reflection.renderOrder=2;
      scene.add(reflection);
    }
    reflection.material=mirror;
    const g=reflection.geometry;
    let dirty=false;
    for(const tile of levels){
      const selected=tile.mesh.visible && view.intersectsBox(tile.far.boundingBox);
      if(selected!==tile.reflected)dirty=true;
      tile.reflected=selected;
      tile.mesh.layers.mask=0;
    }
    if(dirty){
      ordered.length=0;
      for(const t of levels)if(t.reflected)ordered.push(t);
      ordered.sort((a,b)=>a.mesh.renderOrder-b.mesh.renderOrder);
      let count=0;
      for(const t of ordered){
        g.index.array.set(t.far.index.array,count);
        count+=t.far.index.count;
      }
      g.setDrawRange(0,count);
      if(count){
        g.index.clearUpdateRanges();
        g.index.addUpdateRange(0,count);
        g.index.needsUpdate=true;
      }
    }
    reflection.visible=g.drawRange.count>0;
  }
  const ordered = [];
  function combine() {
    let dirty = false;
    for (const t of levels) {
      const selected =
        t.inView &&
        t.mesh.visible &&
        !t.fine &&
        t.mesh.material === distantMaterial;
      if (selected) t.mesh.layers.mask = 0;
      if (!!t.combined !== selected) dirty = true;
      t.combined = selected;
    }
    if (!dirty) return;
    const g = horizon.geometry,
      index = g.index;
    let count = 0;
    // Match the order of the independent opaque meshes at shared depth.
    ordered.length = 0;
    for (const t of levels) if (t.combined) ordered.push(t);
    ordered.sort((a, b) => a.mesh.renderOrder - b.mesh.renderOrder);
    for (const t of ordered) {
      index.array.set(t.far.index.array, count);
      count += t.far.index.count;
    }
    g.setDrawRange(0, count);
    horizon.visible = count > 0;
    if (count) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
    }
  }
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
    tile.fine = mesh.geometry = g;
    g.setDrawRange(0, Infinity);
    tile.valid = false;
  }
  function selectBlocks(tile) {
    const g = tile.fine;
    let changed = !tile.valid;
    for (const block of tile.blocks) {
      const visible = view.intersectsBox(block.bounds);
      if (block.visible !== visible) changed = true;
      block.visible = visible;
    }
    if (changed) {
      const dst = g.index.array;
      let i = 0;
      for (const { visible, x, z, endX, endZ } of tile.blocks) {
        if (!visible) continue;
        for (let row = z; row < endZ; row++) {
          let a = tile.first + row * (n + 1) + x;
          for (let col = x; col < endX; col++, a++) {
            const b = a + n + 1;
            dst[i++] = a;
            dst[i++] = b;
            dst[i++] = a + 1;
            dst[i++] = b;
            dst[i++] = b + 1;
            dst[i++] = a + 1;
          }
        }
      }
      g.setDrawRange(0, i);
      if (i) {
        g.index.clearUpdateRanges();
        g.index.addUpdateRange(0, i);
        g.index.needsUpdate = true;
      }
      tile.valid = true;
    }
    if (!g.drawRange.count) {
      tile.mesh.layers.mask = 0;
      tile.inView = false;
    }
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
        tile.inView = view.intersectsBox(far.boundingBox);
        mesh.layers.mask = tile.inView ? 1 : 0;
        tile.dist = distance(far.boundingBox);
        if (distantMaterial)
          mesh.material =
            tile.dist > (362 + (680 * quality) / 3) ** 2
              ? distantMaterial
              : material;
        // Prioritize occluders before distant ridges in the opaque pass.
        mesh.renderOrder = 2 + Math.min(1.99, tile.dist / 1e7);
        if (fine && tile.dist > (range + 70) ** 2) {
          pool.push(fine);
          tile.fine = null;
          mesh.geometry = far;
        } else if (mesh.visible && !fine && tile.dist < range ** 2)
          pending.push(tile);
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
      for (const tile of levels)
        if (tile.fine && tile.inView) selectBlocks(tile);
      if (horizon) combine();
      return wet;
    },
    coarse(on, mirror = null, eye = null) {
      if (horizon)
        horizon.visible = !on && horizon.geometry.drawRange.count > 0;
      if (on && eye)
        view.setFromProjectionMatrix(
          projection.multiplyMatrices(
            eye.projectionMatrix,
            eye.matrixWorldInverse,
          ),
        );
      if(on && eye && mirror && scene) return combineReflection(mirror);
      if(reflection) reflection.visible=false;
      for (const tile of levels) {
        if (on && mirror) {
          tile.savedMaterial = tile.mesh.material;
          tile.mesh.material = mirror;
        } else if (!on && tile.savedMaterial) {
          tile.mesh.material = tile.savedMaterial;
          tile.savedMaterial = null;
        }
        tile.mesh.layers.mask = (
          on
            ? !eye || view.intersectsBox(tile.far.boundingBox)
            : tile.inView && !tile.combined
        )
          ? 1
          : 0;
        if (tile.fine) tile.mesh.geometry = on ? tile.far : tile.fine;
      }
    },
    allocated: () => allocated,
    dispose() {
      if (reflection) {
        scene.remove(reflection);
        reflection.geometry.dispose();
      }
      if (horizon) {
        scene.remove(horizon);
        horizon.geometry.dispose();
      }
      for (const tile of levels) {
        tile.mesh.geometry = tile.far;
        tile.fine?.dispose();
      }
      for (const g of pool) g.dispose();
      pool.length = 0;
    },
  };
}
