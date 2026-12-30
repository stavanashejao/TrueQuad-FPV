// Browser-side entry for checks/render-shop.py, separate from the game.
import * as T from "three";
import { catalog, stacks } from "./parts.js";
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
stacks.forEach((name, i) =>
  list.push({ k: "stack", id: "stack-" + i, index: i, name }),
);
window.shopItems = list;
window.renderCard = (i) => {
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
  const bounds = new T.Box3().setFromObject(obj, true),
    center = bounds.getCenter(new T.Vector3()),
    size = bounds.getSize(new T.Vector3());
  obj.position.sub(center);
  const h = Math.max(size.x / 1.4, size.y) * 0.556;
  Object.assign(camera, { left: -h * 1.4, right: h * 1.4, top: h, bottom: -h });
  camera.position.z = 1200;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL("image/png");
  release(obj);
  return url;
};
