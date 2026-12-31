import { Box3, DynamicDrawUsage, Frustum, Matrix4, Vector3 } from "three";

// Preserve the exact PlaneGeometry winding and every vertex. Cull blocks
// using a translated slab enclosing all possible shader displacement.
export function waterVisibility(geometry, side) {
  const pos = geometry.attributes.position;
  const index = geometry.index;
  const source = index.array.slice();
  const blocks = [];
  const stride = 8;
  for (let y = 0; y < side; y += stride)
    for (let x = 0; x < side; x += stride) {
      const end = Math.min(side, y + stride),
        width = Math.min(side - x, stride);
      const a = y * (side + 1) + x,
        b = end * (side + 1) + x + width;
      const bounds = new Box3(
        new Vector3(pos.getX(a), -0.66, pos.getZ(a)),
        new Vector3(pos.getX(b), 0.66, pos.getZ(b)),
      );
      blocks.push({ x, y, end, width, bounds, keep: true });
    }
  index.setUsage(DynamicDrawUsage);
  const frustum = new Frustum(),
    projection = new Matrix4(),
    shift = new Matrix4();
  return function update(cam, origin) {
    shift.makeTranslation(origin.x, 0, origin.y);
    frustum.setFromProjectionMatrix(
      projection
        .multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
        .multiply(shift),
    );
    let dirty = false;
    for (const b of blocks) {
      const show = frustum.intersectsBox(b.bounds);
      if (b.keep !== show) dirty = true;
      b.keep = show;
    }
    if (!dirty) return;
    let count = 0;
    for (const b of blocks)
      if (b.keep) {
        for (let j = b.y; j < b.end; j++) {
          const start = 6 * (j * side + b.x);
          for (let k = start; k < start + 6 * b.width; k++)
            index.array[count++] = source[k];
        }
      }
    geometry.setDrawRange(0, count);
    if (count) {
      index.clearUpdateRanges();
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
    }
  };
}
