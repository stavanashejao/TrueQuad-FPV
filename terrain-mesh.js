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
export function terrainDetail(root, n) {
  const levels = [root, ...root.children].map((mesh) => ({
    mesh,
    fine: mesh.geometry,
    far: distanceGeometry(mesh.geometry, n),
  }));
  const projection = new T.Matrix4(),
    view = new T.Frustum(),
    near = new T.Vector3();
  return {
    update(cam, quality) {
      projection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      view.setFromProjectionMatrix(projection);
      let wet = false;
      const threshold = [295, 470, 720][quality];
      for (const { mesh, fine, far } of levels) {
        const box = fine.boundingBox;
        const dist = box
          .clampPoint(cam.position, near)
          .distanceToSquared(cam.position);
        mesh.geometry =
          dist > (threshold + (mesh.geometry === fine ? 70 : 0)) ** 2
            ? far
            : fine;
        if (!wet && box.min.y <= 0 && view.intersectsBox(box)) wet = true;
      }
      return wet;
    },
    dispose() {
      for (const { mesh, fine, far } of levels) {
        mesh.geometry = fine;
        far.dispose();
      }
    },
  };
}
