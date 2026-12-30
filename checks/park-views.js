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

globalThis.capturePark = async (id) => {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(71, 16 / 9, 0.038, 9900);
  const renderer = new T.WebGLRenderer({
    preserveDrawingBuffer: true,
    antialias: false,
  });
  renderer.setSize(960, 540);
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
      ["waterfall", [120, 127, 1429], [158, 116, 1370], 10, "breeze"],
      ["train", [-65, 48, 143], [0, 31, 109], 17, "breeze"],
      ["glacier", [-670, 816, -1430], [-642, 693, -1770], 7, "mist"],
    ],
    [
      ["industrial", [-517, 82, 1799], [-547, 71, 1720], 16, "breeze"],
      ["rally", [-1343, 43, 1558], [-1355, 39, 1550], 10, "shower"],
      ["arches", [50, 117, -1842], [-160, 41, -1890], 18, "breeze"],
    ],
    [
      ["ferry", [1704, 15, 2370], [1683, 3, 2341], 16, "breeze"],
      ["harbour", [1676, 19, 2187], [1660, 8, 2030], 22, "breeze"],
      ["cave", [1600, 13, 789], [1610, 6, 724], 11, "breeze"],
    ],
  ][id];
  body.throttle = 0;
  for (const [name, p, to, hour, front] of shots) {
    const t = 2.4;
    body.director = scenario(
      { mode: "fixed", hour, start: front, seed: 411 },
      id,
      false,
    );
    cam.position.fromArray(p);
    cam.lookAt(...to);
    cam.updateMatrixWorld();
    body.p.copy(cam.position);
    const draw = (q, settings = {}) => {
      const tier = graphics({ quality: q, ...settings });
      world.display(q, 1, tier);
      stuff.updateDistricts(cam.position, q, hour);
      birds(t, body);
      fleet.draw(t, body.p, !!tier.effects, body.wind);
      rain(null, body.wind);
      for (let i = 0; i < 14; i++)
        world.reflect(renderer, cam, t, i === 13, body, 1, fleet.actors);
      rain(tier.effects ? body.director : null, body.wind, Math.min(2, q));
      world.linearOutput(tier.post);
      if (tier.post) lens.draw(scene, cam);
      else renderer.render(scene, cam);
      world.linearOutput(false);
      const gl = renderer.getContext();
      const error = gl.getError();
      if (error || gl.isContextLost()) throw Error("WebGL " + error);
      return renderer.domElement.toDataURL("image/jpeg", 0.95);
    };
    const high = draw(2);
    await window.keepView(name, high);
    if (name === "ferry") {
      for (const [option, settings] of Object.entries({
        sky: { reflections: 0 },
        baked: { shadows: 1 },
        sharp: { effects: 0 },
      })) {
        const alternate = draw(2, settings);
        if (alternate === high) throw Error("No image change from " + option);
        await window.keepView(name + "-" + option, alternate);
      }
    }
    if (name === "waterfall" || name === "industrial" || name === "cave")
      await window.keepView(name + "-low", draw(0));
  }
  stuff.updateDistricts.dispose();
  world.dispose();
  lens.dispose();
  renderer.dispose();
};
