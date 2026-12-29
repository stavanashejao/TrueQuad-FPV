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
