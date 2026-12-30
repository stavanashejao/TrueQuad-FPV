import * as T from "three";
import { assembly, partModel, stackModel } from "./models.js";
import { release } from "../menu-quad.js";
import { frames } from "../physics.js";

// One world unit = 100 mm. Use one orthographic window for the whole
// catalogue. The hub diagonal is the wheelbase, not the outer tip span.
export const windowMM = 710;
export function shopScale(f) {
  return f.span / (100 * Math.sqrt(8) * (f.duct ? 0.99 : 1.08));
}

// One context per shop visit, even if every part is changed. A stationary
// preview only draws on a change, pointer movement or resize.
export function turntable() {
  if (!globalThis.WebGL2RenderingContext) return null;
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Rotate quad by dragging or using arrow keys. Pinch to zoom.",
  );
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return null;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
  scene.add(new T.HemisphereLight(0xe6f3ff, 0x7986a5, 1.9));
  for (const [rgb, intensity, x, y, z] of [
    [0xffefdf, 3.2, -4, 5, 3],
    [0xb3e5ff, 5.1, 3, 3, -3],
    [0xffbc87, 1.7, 4, -3, 1],
  ]) {
    const lamp = new T.DirectionalLight(rgb, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  let object,
    lastKey,
    ruler,
    fitZoom = 1,
    zoom = 1,
    benchZoom = 1,
    expanded = false,
    commonScale = false,
    component = false;
  const orientation = new T.Quaternion(),
    spin = new T.Quaternion();
  const pointers = new Map();
  function paint() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!object || !w || !h) return;
    const scale = Math.min(
      window.devicePixelRatio || 1,
      2,
      1500 / Math.max(w, h),
    );
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (canvas.width !== width || canvas.height !== height)
      renderer.setSize(width, height, false);
    // The initial oblique view fits wider than it is tall. Allow room for
    // the component and the ruler in compact landscape viewports.
    const pixelsPerMM =
      (Math.min(w, h * (commonScale || component ? 1 : 1.19)) * zoom) /
      windowMM;
    const x = w / (200 * pixelsPerMM),
      y = h / (200 * pixelsPerMM);
    Object.assign(camera, { left: -x, right: x, top: y, bottom: -y });
    camera.position.z = 12;
    const length = zoom > 6 ? 10 : zoom > 3 ? 25 : zoom > 1.3 ? 50 : 100;
    ruler.hidden = component;
    ruler.style.width = length * pixelsPerMM + "px";
    ruler.textContent = length + " mm";
    canvas.dataset.mm = String(1 / pixelsPerMM);
    canvas.dataset.zoom = zoom.toFixed(2);
    camera.updateProjectionMatrix();
    object.quaternion.copy(orientation);
    renderer.render(scene, camera);
  }
  function reset() {
    orientation.setFromEuler(new T.Euler(0.675, -0.53, -0.035, "ZXY"));
    commonScale = false;
    zoom = fitZoom;
    paint();
  }
  reset();
  function turn(dx, dy) {
    spin.setFromEuler(new T.Euler(dy, dx, 0, "YXZ"));
    orientation.premultiply(spin).normalize();
    paint();
  }
  function magnify(ratio) {
    commonScale = false;
    zoom = T.MathUtils.clamp(zoom * ratio, 0.7, Math.max(12, fitZoom * 3));
    paint();
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  canvas.onpointermove = (e) => {
    const before = pointers.get(e.pointerId);
    if (!before) return;
    pointers.set(e.pointerId, e);
    if (pointers.size === 1) {
      const gain =
        (Math.PI * 2) /
        Math.max(90, Math.min(canvas.clientWidth, canvas.clientHeight));
      turn(
        (e.clientX - before.clientX) * gain,
        (e.clientY - before.clientY) * gain,
      );
    } else {
      const other = [...pointers.values()].find(
        (p) => p.pointerId !== e.pointerId,
      );
      const dist = (p) =>
        Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY);
      magnify(dist(e) / Math.max(1, dist(before)));
    }
  };
  canvas.onlostpointercapture =
    canvas.onpointercancel =
    canvas.onpointerup =
      (e) => pointers.delete(e.pointerId);
  canvas.onwheel = (e) => {
    e.preventDefault();
    magnify(Math.exp(-e.deltaY * 0.0015));
  };
  canvas.ondblclick = reset;
  canvas.onkeydown = (e) => {
    const d = 0.22;
    const move = {
      ArrowUp: [0, -d],
      ArrowDown: [0, d],
      ArrowLeft: [-d, 0],
      ArrowRight: [d, 0],
    }[e.key];
    if (move) turn(...move);
    else if (e.key === "Home") reset();
    else if (e.key === "+" || e.key === "-")
      magnify(e.key === "+" ? 1.15 : 1 / 1.15);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  let animation;
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  canvas.addEventListener("webglcontextrestored", paint);
  return {
    mount(el, hw, wear, mode, installed, inspect = null) {
      cancelAnimationFrame(animation);
      const key = JSON.stringify([
        Object.values(hw.p).map((x) => x.id),
        wear,
        [...installed],
        inspect?.id,
        hw.build.shift,
      ]);
      canvas.dataset.installed = [...installed].join(" ");
      canvas.dataset.part = inspect?.id ?? "";
      const wasComponent = component;
      component = !!inspect;
      if (key !== lastKey) {
        if (object) release(object);
        const f = { ...frames[hw.base], ...hw.frame };
        const next = inspect
          ? inspect.k === "stack"
            ? stackModel(inspect.index, hw.base, hw.p)
            : partModel(inspect)
          : assembly(hw, installed, wear);
        object = new T.Group();
        object.add(next);
        object.userData.lights = next.userData.lights;
        const bounds = new T.Box3().setFromObject(next, true);
        next.position.sub(bounds.getCenter(new T.Vector3()));
        object.scale.setScalar(0.01);
        const radius = bounds.getBoundingSphere(new T.Sphere()).radius;
        const beforeFit = fitZoom;
        fitZoom =
          (0.95 * windowMM) /
          (component
            ? radius * 1.95
            : f.span +
              (installed.has("prop") || f.duct
                ? f.diam * 25.4 + 6
                : hw.base === 3
                  ? 11
                  : 30));
        if (
          component ||
          wasComponent ||
          canvas.dataset.frame !== hw.p.frame.id
        ) {
          if (component || wasComponent) commonScale = false;
          benchZoom = zoom = commonScale ? 1 : fitZoom;
        } else if (!commonScale) zoom *= fitZoom / beforeFit;
        scene.add(object);
        canvas.dataset.frame = hw.p.frame.id;
        lastKey = key;
      }
      ruler = el.querySelector(".modelRuler");
      el.classList.add("interactive");
      el.querySelector(".modelSlot").replaceChildren(canvas);
      const toggle = el.querySelector(".expandModel");
      function resize() {
        el.classList.toggle("inspect", expanded);
        toggle.textContent = expanded ? "Done" : "Inspect";
        toggle.setAttribute("aria-expanded", String(expanded));
        paint();
      }
      toggle.onclick = () => {
        if (expanded) zoom = commonScale ? 1 : benchZoom;
        else {
          benchZoom = zoom;
          zoom = fitZoom;
        }
        expanded = !expanded;
        resize();
      };
      el.querySelector(".resetModel").onclick = () => {
        reset();
        syncScale();
      };
      const scaleButton = el.querySelector(".scaleModel");
      const syncScale = () => {
        scaleButton.setAttribute("aria-pressed", String(commonScale));
        scaleButton.textContent = commonScale ? "Fit" : "Scale";
      };
      scaleButton.hidden = component;
      syncScale();
      scaleButton.onclick = () => {
        commonScale = !commonScale;
        zoom = commonScale ? 1 : fitZoom;
        syncScale();
        paint();
      };
      object.userData.lights?.(mode, 0);
      if (
        mode &&
        object.userData.lights &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        let previous = -Infinity;
        function animate(now) {
          if (!canvas.isConnected) return;
          if (now - previous >= 40) {
            previous = now;
            object.userData.lights(mode, now / 1000);
            renderer.render(scene, camera);
          }
          animation = requestAnimationFrame(animate);
        }
        animation = requestAnimationFrame(animate);
      }
      resize();
    },
    dispose() {
      cancelAnimationFrame(animation);
      observer.disconnect();
      pointers.clear();
      if (object) release(object);
      object = null;
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
