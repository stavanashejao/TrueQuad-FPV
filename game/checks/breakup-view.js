// Render the merged flight mesh before and after a side impact. No UI
// overrides or replacement parts. Run with checks/fixed-ultra.py <dir> crash.
import * as T from "three";
import { craft, rotorPose } from "../craft.js";
import { rig } from "./flight-study.js";
import { impactDamage } from "../damage.js";
import { stepFragments, fragmentView } from "../fragments.js";
globalThis.capturePark = async () => {
  const renderer = new T.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(840, 520);
  const scene = new T.Scene();
  scene.background = new T.Color(0x8da3ae);
  const sun = new T.DirectionalLight(0xfff6e2, 2.8);
  sun.position.set(2, 5, -2);
  scene.add(new T.HemisphereLight(0xffffff, 0xa9c7ff, 2.1), sun);
  const s = rig({
    frame: "frame-1",
    gps: "gps-1",
    buzzer: "buzzer-1",
    led: "led-1",
  });
  const group = craft({ ...s.f, liveWear: true, blades: s.o.blades });
  group.quaternion.copy(s.q).multiply(new T.Quaternion(0, 1, 0, 0));
  group.scale.setScalar(s.arm / (s.f.duct ? 0.99 : 1.08));
  group.position.copy(s.p);
  scene.add(group);
  const renderPieces = fragmentView(scene, group.userData.accent);
  const camera = new T.PerspectiveCamera(35, 840 / 520, 0.001, 10);
  camera.position.copy(s.p).add(new T.Vector3(0.31, 0.49, -0.68));
  camera.lookAt(s.p);
  const shot = async (name) => {
    rotorPose(group, s);
    renderPieces(s.fragments, true);
    renderer.render(scene, camera);
    const gl = renderer.getContext();
    if (gl.getError() !== gl.NO_ERROR) throw new Error("WebGL rendering error");
    await globalThis.keepView(name, renderer.domElement.toDataURL());
  };
  await shot("intact");
  s.v.set(-35, 0, 0);
  impactDamage(s, new T.Vector3(1, 0, 0), s.v, s.w);
  for (let i = 0; i < 21; i++) stepFragments(s, 1 / 480, 0);
  await shot("impact");
  renderer.dispose();
};
