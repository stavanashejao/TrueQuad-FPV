import * as T from "three";
import { craft } from "./craft.js";

// A slow display turntable, isolated from the flight model and its clocks.
// Keep the blade pass frequency below half the target menu frame rate so
// the rotors do not look stationary or spin backwards on mobile.
export function displayPose(quad, time, orbit, spin, motion, boost = 0) {
  const sway = motion ? 1 : 0;
  quad.position.y = -0.035 + sway * 0.07 * Math.sin(2.1 * time);
  quad.rotation.set(
    0.49 + sway * 0.035 * Math.sin(1.35 * time),
    -0.43 + orbit + sway * 0.12 * Math.sin(0.76 * time),
    -0.12 + sway * 0.044 * Math.sin(1.71 * time),
    "ZXY",
  );
  quad.userData.rotors.forEach((rotor, i) => {
    // Opposite corners turn together. Preserve a different starting phase
    // for each hub, including in the reduced-motion still.
    rotor.rotation.y =
      i * 0.8 +
      (i === 0 || i === 3 ? -1 : 1) *
        spin *
        (rotor.userData.bent || rotor.userData.loss ? 0 : 1);
    const worn = rotor.userData.bent || rotor.userData.loss;
    rotor.material.opacity = motion && !worn ? 0.09 + 0.1 * boost : 0;
    for (const blade of rotor.children) {
      blade.material.opacity = motion ? 0.89 - boost * 0.23 : 1;
      blade.children.forEach((trail, j) => {
        trail.visible = motion && !worn;
        trail.material.opacity = (0.25 + 0.14 * boost) / (j + 1);
      });
    }
  });
}

export function displayCraft(frame, o) {
  const quad = craft({ ...frame, blades: o.blades, wear: o.wear });
  quad.userData.rotors.forEach((rotor, i) => {
    const scale = Math.min(frame.duct ? 1.01 : 1.18, o.diameter / o.span);
    rotor.scale.set(scale, 1, scale);
    for (const [index, blade] of rotor.children.entries()) {
      const missing = Math.min(
        1,
        Math.max(0, rotor.userData.loss * rotor.children.length - index),
      );
      blade.visible = missing < 1;
      if (missing) {
        blade.scale.setScalar(0.74 * (1 - missing));
        blade.rotation.x = 0.29;
      }
      blade.material.dispose();
      blade.material = new T.MeshStandardMaterial({
        color: missing ? 0xb75b1d : (frame.accent ?? 0xff5b14),
        metalness: 0.28,
        roughness: 0.26,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        forceSinglePass: true,
      });
      for (let j = 1; j <= (o.quality === 0 ? 1 : 3); j++) {
        const trail = new T.Mesh(blade.geometry, rotor.material.clone());
        trail.rotation.y = (i === 0 || i === 3 ? 1 : -1) * j * 0.093;
        blade.add(trail);
      }
    }
  });
  return quad;
}

export function release(quad) {
  quad.removeFromParent();
  const resources = new Set();
  quad.traverse((part) => {
    if (part.isMesh || part.isPoints) {
      resources.add(part.geometry);
      resources.add(part.material);
    }
  });
  for (const resource of resources) resource.dispose();
}

import { resolve } from "./firmware/registry.js";
export function menuQuad(button) {
  if (!globalThis.WebGL2RenderingContext) return;
  const canvas = button.querySelector("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  if (!gl) return;
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(24, 1.6, 0.1, 30);
  camera.position.z = 9;
  const key = new T.DirectionalLight(0xffeed9, 3.2);
  key.position.set(-3, 5, 4);
  const rim = new T.DirectionalLight(0xe0f4ff, 5.7);
  rim.position.set(3, 3, -4);
  const fill = new T.DirectionalLight(0xffc690, 1.4);
  fill.position.set(3, -1, 3);
  scene.add(new T.HemisphereLight(0xdceeff, 0x8897a8, 1.8), key, rim, fill);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const controls = document.getElementById("menuMotion");
  const menu = button.parentElement;
  let paused = false;
  try {
    paused = localStorage.getItem("apex.menuStill") === "1";
  } catch {}
  function syncMotion() {
    controls.hidden = reduced.matches;
    const label = paused ? "Play menu animation" : "Pause menu animation";
    controls.title = label;
    controls.setAttribute("aria-label", label);
    controls.classList.toggle("still", paused);
    button.title =
      reduced.matches || paused
        ? "Drag or tap to rotate"
        : "Drag to rotate · Tap to spin up";
    menu.classList.toggle("still", reduced.matches || paused);
    refresh();
  }
  let quad,
    model,
    last,
    time = 0,
    spin = 0,
    boost = 0,
    orbit = 0,
    target = 0,
    pointer = null,
    from,
    base,
    fromY,
    baseY,
    tilt = 0,
    moved,
    dirty = true;
  const refresh = () => {
    dirty = true;
  };
  window.addEventListener("resize", refresh);
  canvas.addEventListener("webglcontextrestored", refresh);
  reduced.addEventListener("change", syncMotion);
  controls.onclick = () => {
    paused = !paused;
    try {
      localStorage.setItem("apex.menuStill", paused ? "1" : "0");
    } catch {}
    syncMotion();
  };
  syncMotion();
  button.hidden = false;
  button.onpointerdown = (e) => {
    if (pointer !== null || e.button !== 0) return;
    pointer = e.pointerId;
    button.setPointerCapture(pointer);
    from = e.clientX;
    base = target;
    fromY = e.clientY;
    baseY = tilt;
    moved = false;
  };
  button.onpointermove = (e) => {
    if (pointer !== e.pointerId) return;
    moved ||= Math.hypot(e.clientX - from, e.clientY - fromY) > 4;
    if (moved) {
      tilt = baseY + ((e.clientY - fromY) * Math.PI) / button.clientHeight;
      target = base + ((e.clientX - from) * Math.PI * 2) / button.clientWidth;
      refresh();
    }
  };
  button.onlostpointercapture = button.onpointercancel = () => {
    pointer = null;
  };
  button.onclick = (e) => {
    if (e.detail && moved) return;
    if (reduced.matches || paused) target += Math.PI / 4;
    else boost = 1;
    refresh();
  };
  button.onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.stopPropagation();
      e.preventDefault();
      target += ((e.key === "ArrowLeft" ? -1 : 1) * Math.PI) / 8;
      refresh();
    }
  };
  return (now, frame, o, active) => {
    if (!active) {
      last = undefined;
      boost = 0;
      return;
    }
    const next = [
      o.frame,
      o.blades,
      o.span,
      o.diameter,
      o.quality,
      frame.accent,
      frame.led,
      frame.aspect,
      frame.sweep,
      frame.gps,
      JSON.stringify(frame.visual),
      JSON.stringify(o.wear),
    ].join("/");
    if (model !== next) {
      if (quad) release(quad);
      quad = displayCraft(frame, o);
      scene.add(quad);
      model = next;
      orbit = target = tilt = 0;
      dirty = true;
    }
    const motion = !reduced.matches && !paused;
    if (
      !dirty &&
      (!motion || now - last < [1000 / 24, 1000 / 30, 1000 / 60][o.quality] - 1)
    )
      return;
    if (dirty) {
      if (!button.clientWidth || !button.clientHeight) return;
      button.setAttribute(
        "aria-label",
        frame.name +
          " preview. Drag or use arrow keys to rotate. " +
          (motion ? "Press to spin up." : "Press to rotate."),
      );
      const ratio = Math.min(
        window.devicePixelRatio || 1,
        [1, 1.6, 2][o.quality],
        1024 / button.clientWidth,
      );
      const width = Math.round(button.clientWidth * ratio),
        height = Math.round(button.clientHeight * ratio);
      if (canvas.width !== width || canvas.height !== height)
        renderer.setSize(width, height, false);
      camera.aspect = button.clientWidth / button.clientHeight;
      camera.updateProjectionMatrix();
      dirty = false;
    }
    const dt = last === undefined ? 0 : Math.min(1 / 20, (now - last) * 0.001);
    last = now;
    if (motion) {
      time += dt;
      boost *= Math.exp(-dt * 1.45);
      spin =
        (spin +
          dt *
            2 *
            Math.PI *
            (1.12 + 0.065 * Math.sin(time * 2.6) + boost * 1.16)) %
        (2 * Math.PI);
    }
    orbit += (target - orbit) * (motion ? 1 - Math.exp(-dt * 18) : 1);
    displayPose(quad, time, orbit, spin, motion, boost);
    quad.userData.lights?.(
      motion ? o.ledMode : 0,
      time,
      o.bf && o.extensions?.bf?.strip ? resolve("bf", o.extensions.bf) : null,
      false,
    );
    quad.rotation.x += tilt;
    renderer.render(scene, camera);
  };
}
