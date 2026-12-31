import { probeWater } from "./water-probe.js";
// Test camera for the game's actual landscape, district and weather passes.
// No gameplay, HUD or video-link noise in these material reference captures.
import * as T from "three";
import { landscape } from "../landscape.js";
import { course, makeLand } from "../world.js";
import { landmarks } from "../landmarks.js";
import { wildlife } from "../wildlife.js";
import { traffic } from "../parks/traffic.js";
import { scenario } from "../director.js";
import { precipitation } from "../weather-view.js";
import { finishPass, graphics } from "../parks/graphics.js";
import { Flight, factory } from "../physics.js";

import { envelope, mountOffset } from "../envelope.js";
import { hardware } from "../garage/parts.js";
globalThis.capturePark = async (id) => {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(71, 16 / 9, 0.038, 9900);
  const renderer = new T.WebGLRenderer({
    preserveDrawingBuffer: true,
    antialias: false,
  });
  renderer.setSize(896, 504);
  const lens = finishPass(renderer),
    land = makeLand(id),
    path = course(id, land.ground);
  const world = await landscape(scene, id, land, 2, path);
  const stuff = landmarks(scene, id, land.ground, path);
  const fleet = traffic(scene, id, path),
    birds = wildlife(scene, id, land, path);
  world.prepare(stuff);
  const rain = precipitation(scene, 2, false);
  const body = new Flight(factory(), path.start, { speed: 3, alt: 100, az: 0 });
  body.wind.set(3, 0, 1);
  const shots = [
    [
      ["alpine", [58, 2.1, -533], [33, 0, -618], 10, "breeze", 5],
      ["alpine-calm", [58, 2.1, -533], [33, 0, -618], 10, "breeze", 0],
    ],
    [
      ["canyon", [62, 1.8, -520], [51, 0, -584], 16, "breeze", 8],
      ["canyon-rain", [62, 1.8, -520], [51, 0, -584], 15, "shower", 8],
    ],
    [
      ["shore", [1475, 3.4, 1430], [1515, 0, 1448], 11, "breeze", 9],
      ["swell", [1450, 1.35, 1440], [1392, 0, 1510], 17, "breeze", 6],
      ["beach", [1500, 6, 1518], [1503, 0, 1552], 14, "breeze", 8],
      ["coast-low", [1475, 3.4, 1430], [1515, 0, 1448], 11, "breeze", 9],
    ],
  ][id];
  body.throttle = 0;
  probeWater(
    id,
    land,
    scene.getObjectByName("Water").material,
    cam,
    renderer,
    shots[0][1],
  );
  if (id === 0) {
    // Same observer and target for a matched pair, only the fitted lens
    // and scaled mount point vary. No camera smoothing or resize tricks.
    for (const i of [4, 0, 6]) shots.push(["pov-" + i, ...shots[0].slice(1)]);
  }
  if (id === 2 && globalThis.waterClip) {
    const beach = shots[2];
    shots.length = 0;
    for (let i = 0; i < 72; i++)
      shots.push(["f" + String(i).padStart(3, "0"), ...beach.slice(1)]);
  }
  for (const [name, p, to, hour, front, wind] of shots) {
    const frame = globalThis.waterClip ? Number(name.slice(1)) : 0;
    const t = 2.4 + frame / 18;
    body.wind.set(wind * 0.8, 0, wind * 0.6);
    body.director = scenario(
      { mode: "fixed", hour, start: front, seed: 411 },
      id,
      false,
    );
    cam.position.fromArray(p);
    cam.lookAt(...to);
    if (name.startsWith("pov-")) {
      const hw = hardware({ frame: "frame-" + name.slice(4) });
      const preset = envelope(hw.frame, hw);
      cam.fov = preset.fov;
      cam.updateProjectionMatrix();
      cam.position.add(
        mountOffset(new T.Vector3(), cam.quaternion, hw.frame.span / 1000),
      );
      console.log(
        "pixels lens",
        name,
        preset.fov,
        cam.position.toArray().join("/"),
      );
    }
    cam.updateMatrixWorld();
    body.p.copy(cam.position);
    const draw = (q, settings = {}) => {
      const tier = graphics({ quality: q, ...settings });
      world.display(q, 1, tier);
      stuff.updateDistricts(cam.position, q, hour);
      birds(t, body);
      fleet.draw(t, body.p, !!tier.effects, body.wind);
      rain(null, body.wind);
      renderer.info.autoReset = false;
      renderer.info.reset();
      for (let i = frame > 0 ? 27 : 0; i < 28; i++)
        world.reflect(renderer, cam, t, i === 27, body, 1, fleet.actors);
      rain(tier.effects ? body.director : null, body.wind, Math.min(2, q));
      world.linearOutput(tier.post);
      if (tier.post) lens.draw(scene, cam);
      else renderer.render(scene, cam);
      world.linearOutput(false);
      const gl = renderer.getContext();
      const error = gl.getError();
      if (error || gl.isContextLost()) throw Error("WebGL " + error);
      console.log(
        "pixels",
        name,
        renderer.info.render.calls,
        renderer.info.render.triangles,
      );
      return renderer.domElement.toDataURL("image/png");
    };
    const high = draw(name.endsWith("-low") ? 0 : 3);
    await window.keepView(name, high);
  }
};
