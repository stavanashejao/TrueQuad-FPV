import { reflectAssembly } from "./optics.js";
// Browser-side entry for checks/render-shop.py, separate from the game.
import * as T from "three";
import { catalog, stackKits } from "./parts.js";
import { partModel, stackModel } from "./models.js";
import { release } from "../menu-quad.js";
const renderer = new T.WebGLRenderer({
  alpha: true,
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setSize(322, 230, false);
const scene = new T.Scene(),
  camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 2500);
scene.add(new T.HemisphereLight(0xffffff, 0x94b1df, 2.1));
for (const [color, level, x, y, z] of [
  [0xfff1db, 2.85, -2, 5, 3],
  [0xd0f0ff, 4, 3, 2, -4],
  [0x9dbaff, 1.6, -4, 1, -4],
]) {
  const light = new T.DirectionalLight(color, level);
  light.position.set(x, y, z);
  scene.add(light);
}
const list = Object.values(catalog)
  .flat()
  .filter((p) => !p.id.endsWith("-off"));
stackKits.forEach(({name}, i) =>
  list.push({ k: "stack", id: "stack-" + i, index: i, name }),
);
window.shopItems = list;
// Keep the previous programs alive through the next render. This avoids
// recompiling identical shaders for each card on software WebGL.
let previous;
window.renderCard = (i, angle, scale = 1) => {
  if (renderer.domElement.width !== 322 * scale)
    renderer.setSize(322 * scale, 230 * scale, false);
  const p = list[i],
    obj = p.k === "stack" ? stackModel(p.index) : partModel(p);
  scene.add(obj);
  const frame = ["frame", "shape"].includes(p.k);
  obj.rotation.set(
    frame
      ? 0.86
      : p.k === "radio"
        ? 1.19
        : p.k === "camera"
          ? 0.37
          : p.k === "prop"
            ? 1.04
            : 0.66,
    p.k === "shape"
      ? 0
      : p.k === "radio"
        ? -0.19
        : p.k === "prop"
          ? -0.63
          : -0.49,
    0,
    "ZXY",
  );
  if (angle != null) obj.rotation.set(0.2, angle, 0, "ZXY");
  const bounds = new T.Box3().setFromObject(obj, true),
    center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  obj.position.sub(center);
  const h =
    p.k === "motor"
      ? 20
      : angle == null
        ? Math.max(size.x / 1.4, size.y) * 0.556
        : 14.5;
  scene.background = angle == null ? null : new T.Color(0x101e30);
  Object.assign(camera, { left: -h * 1.4, right: h * 1.4, top: h, bottom: -h });
  camera.position.z = 1200;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  scene.remove(obj);
  if (previous) release(previous);
  previous = obj;
  return url;
};

// Render the same lens with a controlled change in the surroundings. The
// reflector is only present during probe capture, never in the final frame.

window.probeTest = (i, panelColor) => {
  scene.background = null;
  const head = partModel(list[i]);
  const group = new T.Group();
  group.add(head);
  group.scale.setScalar(0.01);
  scene.add(group);
  const panel = new T.Mesh(
    new T.BoxGeometry(0.3, 0.3, 0.02),
    new T.MeshBasicMaterial({ color: panelColor }),
  );
  panel.position.set(0.04, 0, 0.5);
  scene.add(panel);
  reflectAssembly(renderer, scene, group);
  release(panel);
  const lens = group.getObjectByName("Front element");
  const scale = 0.088;
  Object.assign(camera, {
    left: -scale * 1.4,
    right: scale * 1.4,
    top: scale,
    bottom: -scale,
  });
  camera.updateProjectionMatrix();
  camera.position.z = 12;
  renderer.setSize(322, 230, false);
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  const pixels = new Uint8Array(4);
  gl.readPixels(161, 115, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  if (!lens.visible) throw new Error("Lens hidden after reflection capture");
  release(group);
  return Array.from(pixels);
};
