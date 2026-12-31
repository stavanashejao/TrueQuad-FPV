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
      ["aurora", [30, 390, 280], [90, 476, 110], 23, "breeze"],
      ["glacier", [-670, 816, -1430], [-642, 693, -1770], 7, "mist"],
    ],
    [
      ["industrial", [-517, 82, 1799], [-547, 71, 1720], 16, "breeze"],
      ["rally", [-1343, 43, 1558], [-1355, 39, 1550], 10, "shower"],
      ["rally-dry", [-1343, 43, 1558], [-1355, 39, 1550], 10, "breeze"],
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
    if (name === "aurora" || name === "ferry" || name === "industrial" || name === "waterfall") {
      // Hold the scene and all reflection/shadow caches fixed. Change one
      // shader input at a time and verify restoration of the exact pixels.
      const u = scene.getObjectByName("Sky").material.uniforms;
      const render = (focus = 0) => {
        world.linearOutput(true);
        lens.draw(scene, cam, focus);
        world.linearOutput(false);
        const gl = renderer.getContext();
        const data = new Uint8Array(
          gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
        );
        gl.readPixels(
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        );
        if (gl.getError() || gl.isContextLost())
          throw Error("Invalid pixel readback");
        return data;
      };
      const base = render();
      function compare(key, obj, field, value, focus = 0) {
        const old = obj[field];
        obj[field] = value;
        const image = render(focus);
        obj[field] = old;
        let pixels = 0;
        for (let i = 0; i < base.length; i += 4) {
          if (
            image[i] !== base[i] ||
            image[i + 1] !== base[i + 1] ||
            image[i + 2] !== base[i + 2]
          )
            pixels++;
        }
        if (!pixels) throw Error(name + " no pixel response to " + key);
        console.log("pixels", name, key, pixels);
      }
      if (name === "aurora") {
        compare("Alpine curtain", u.aurora, "value", 0);
        compare("star field", u.nightSky, "value", 0);
        continue;
      }
      compare("grade", u.vibrance, "value", 0);
      compare("mist", u.mist, "value", 0.96);
      compare("sky irradiance", u.skyLight, "value", new T.Color(0));
      compare("rain film", u.rain, "value", 0.89);
      compare("photo focus", {}, "focus", null, 3);
      if (name === "ferry") {
        const water = scene.getObjectByName("Water").material.uniforms;
        compare("planar reflection", water.reflecting, "value", 0);
        compare("swell", water.surf, "value", 0);
        compare("boat wake", water.ferry, "value", new T.Vector4());
        const hull = fleet.actors[0].group.children.find(
          (m) => m.isInstancedMesh,
        );
        // Use a nonzero value to retain the same compiled clearcoat variant.
        compare("clearcoat", hull.material, "clearcoat", 0.001);
      }
      if (name === "waterfall") {
        const falls = scene.getObjectByName("Cascade");
        compare("spray", falls.children[0], "visible", false);
        compare("wind", u.breeze, "value", new T.Vector2(0, 0));
        const tex = new T.DataTexture(
          new Uint8Array([128, 128, 180, 255]),
          1,
          1,
        );
        tex.needsUpdate = true;
        compare("cliff normal and roughness", u.rockSurface, "value", tex);
        tex.dispose();
      }
      if (name === "industrial") {
        compare("instance shadow", u.texel, "value", 0);
        const empty = new T.DataTexture(new Uint8Array(4), 1, 1);
        empty.needsUpdate = true;
        compare("ambient footprints", u.ambientMap, "value", empty);
        empty.dispose();
      }
      if (!render().every((v, i) => v === base[i]))
        throw Error("Unstable camera " + name);
    }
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
