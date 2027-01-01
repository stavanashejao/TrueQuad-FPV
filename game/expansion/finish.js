import {
  patchGLSL,
  materialLoader,
  loadRadiance,
  leafLight,
  radianceGLSL,
} from "../parks/materials.js";
import { canvasFabric, shelter, frond } from "./forms.js";
import { boulder, crag, bevel, horizonApron } from "../parks/organic.js";
import { skyMirror } from "../parks/sky-mirror.js";
import { masonry } from "./masonry.js";
import { mountains } from "./mountains.js";
import { crown, planting } from "./canopy.js";
import { rotorWash, washAirGLSL } from "../parks/wash.js";
import { stand, leafMaterial } from "../parks/flora.js";
import { geology } from "./geology.js";
import * as T from "three";
import { design } from "./places.js";
import { mood } from "./moods.js";

// Retain metre-based grain under non-uniform instance scaling.
export function finish(
  scene,
  s,
  light,
  sky,
  land,
  dome,
  draw,
  rand,
  options,
  ground,
) {
  const { n, half: H } = s,
    p = design(n),
    night = light === 3;
  const load = materialLoader(options.renderer, options.quality);
  const loaded = new Map();
  const textures = [],
    jobs = [];
  const photo = (name, apply) => {
    if (loaded.has(name)) {
      jobs.push(
        loaded.get(name).then((t) => {
          if (t) apply(t);
        }),
      );
      return;
    }
    if (
      typeof Image === "undefined" ||
      /jsdom/i.test(globalThis.navigator?.userAgent || "")
    )
      return;
    const request = load(name).then(
      (t) => {
        t.colorSpace = T.SRGBColorSpace;
        t.wrapS = t.wrapT = T.RepeatWrapping;
        // Anisotropy only pays for colour viewed at shallow grazing angles.
        // Leave normals, sky and alpha masks on the hardware mip sampler.
        if (
          t.isCompressedTexture ||
          !/(-n|_surface|_alpha|puresky)$/.test(name)
        )
          t.anisotropy = [1, 1, 2, 2][options.quality ?? 2];
        textures.push(t);
        apply(t);
        return t;
      },
      () => undefined,
    );
    loaded.set(name, request);
    jobs.push(request);
  };
  const panorama = [
    "kloppenheim_06_puresky",
    "qwantani_sunset_puresky",
    "kloofendal_48d_partly_cloudy_puresky",
    "kloppenheim_06_puresky",
  ][light];
  const radiance = { value: null },
    useRadiance = { value: 0 };
  if (!s.room)
    jobs.push(
      loadRadiance(panorama, options.quality ?? 2).then((tex) => {
        if (tex) {
          radiance.value = tex;
          textures.push(tex);
        }
      }),
    );
  const mirror = skyMirror();
  const turn = (n * 0.381) % 1;
  photo(panorama, (tex) => {
    mirror.mirrorPhoto.value = tex;
    const m = dome.material;
    m.uniforms.clouds = { value: tex };
    m.uniforms.skyRadiance = radiance;
    m.uniforms.useRadiance = useRadiance;
    m.fragmentShader =
      radianceGLSL +
      "uniform sampler2D clouds;\n" +
      m.fragmentShader.replace(
        "gl_FragColor=vec4(col,1.);",
        `
 vec2 st=vec2(atan(d.z,d.x)*.159155+${turn.toFixed(4)},.5+asin(clamp(d.y,-1.,1.))*.31831);
 st.x+=drift;
 vec2 dx=dFdx(st),dy=dFdy(st);
 dx.x-=round(dx.x);dy.x-=round(dy.x);
 vec3 rgb=textureGrad(clouds,st,dx,dy).rgb;
 if(useRadiance>.5)rgb=mix(rgb,skyEnergy(st,dx,dy),.24*day);
 rgb*=mix(vec3(.05,.085,.19),vec3(1.16),day);
 rgb=mix(rgb,horizon*(.5+rgb.g),cover*.74);
 float golden=day*(1.-smoothstep(.26,.68,solar.y))*(1.-cover);
 rgb*=mix(vec3(1.),vec3(1.4,.81,.58),golden*(1.-smoothstep(.04,.65,d.y)));
 col=mix(col,rgb,.81*smoothstep(-.085,.23,d.y));
 col+=lightColor*(.16*pow(a,26.)+.61*pow(a,410.)+.85*smoothstep(.9992,.99955,a))*(1.-cover);
 gl_FragColor=vec4(col,1.);`,
      );
    m.needsUpdate = true;
  });

  const low = options.quality === 0;
  const wind = {
    airMotion: { value: new T.Vector3() },
    detailRange: { value: 0 },
  };
  const wash = rotorWash((x, z) => Math.max(0, ground(x, z)));
  Object.assign(wind, wash.uniforms);
  const { plants, rest } = planting(draw, s, p, ground);
  draw = rest;
  const leafy = leafMaterial(wind, { 19: 0.85, 20: 0.4 }[n] ?? 0, options.quality >= 2);
  const forest = plants.length ? stand(scene, plants, leafy, { shadow: true, receive: options.quality >= 2 }) : null;
  const plantPhoto = (apply) => photo("plants", apply);
  plantPhoto((t) => {
    t.anisotropy = [1, 2, 4, 6][options.quality ?? 2];
    leafy.map = t;
    leafy.visible = true;
    leafy.needsUpdate = true;
  });
  const weather = { rainfall: { value: 0 }, dusk: { value: night ? 1 : 0 },
    mirrorDay: { value: 0 },
  };
  const damp = mood(n + 2).damp;
  if (
    !low &&
    ![14, 15, 29].includes(n) &&
    ![
      "train",
      "freight",
      "yacht",
      "speedboat",
      "bird",
      "cabin",
      "fan",
      "blind",
      "lift",
      "crane",
      "lantern",
    ].includes(s.actor)
  ) {
    weather.roadPbr = { value: null };
    weather.roadTex = { value: null };
    weather.roadReady = { value: 0 };
    photo("asphalt_02", (tex) => {
      weather.roadTex.value = tex;
      if (weather.roadPbr.value) weather.roadReady.value = 1;
    });
    photo("asphalt_02-n", (tex) => {
      tex.colorSpace = T.NoColorSpace;
      weather.roadPbr.value = tex;
      if (weather.roadTex.value) weather.roadReady.value = 1;
    });
  }
  const paved = [6, 8, 10, 28, 31].includes(n);
  const file = {
    soil: n === 4 || n === 11 ? "sandy_gravel" : "red_sand",
    stone: paved ? "concrete_floor_02" : "cliff_side",
    asphalt: "asphalt_02",
    grass: [7, 9, 26, 27, 29].includes(n) ? "grass_path_2" : "leafy_grass",
    sand: "sand_01",
    wood: "weathered_brown_planks",
    tile: "concrete_tiles_02",
    carpet: "aerial_grass_rock",
  }[p.floor];
  const wallFile = [2, 4, 9, 27, 32].includes(n)
    ? "brick_wall_005"
    : [7, 26, 29, 33, 35].includes(n)
      ? "weathered_brown_planks"
      : "concrete_wall_004";
  const propFile = [12, 14, 21, 26, 29, 32, 33, 35].includes(n)
    ? "weathered_brown_planks"
    : "concrete_floor_02";
  const { floor: mat, mineral } = geology(photo, s, p, low, weather, file);
  const stone = low
    ? boulder(0.57, 2, n)
    : crag(0.57, options.quality >= 2 ? 5 : 3, n, [14, 15, 23].includes(n));
  const rough = new T.MeshStandardMaterial({ roughness: 0.78 });
  const steel = new T.MeshStandardMaterial({ roughness: 0.5 });
  const foliage = new T.MeshLambertMaterial();

  photo(file, (tex) => {
    mat.map = tex;
    mat.needsUpdate = true;
  });
  if (!low && draw.some((a) => a[7] === "leaf" || a[7] === "fir")) {
    photo("fir_tree_01_twig_diff", (tex) => {
      foliage.map = tex;
      foliage.needsUpdate = true;
    });
  }

  const span = s.room
    ? 3.5
    : n === 19
      ? 24
      : p.floor === "asphalt"
        ? 5
        : p.floor === "sand"
          ? 7
          : 9;
  const uv = land.attributes.uv;
  for (let j = 0; j < uv.count; j++)
    uv.setXY(j, (uv.getX(j) * 2 * H) / span, (uv.getY(j) * 2 * H) / span);
  // Preserve the exact physical triangulation. Shared attributes keep cell seams
  // continuous, while tight bounds let the renderer skip cells behind the pilot.
  if (land.attributes.position.count <= 81) scene.add(new T.Mesh(land, mat));
  else {
    const N = ground.N,
      stride = N / 4,
      index = land.index.array;
    const pt = new T.Vector3();
    for (let z = 0; z < N; z += stride)
      for (let x = 0; x < N; x += stride) {
        const cell = new T.BufferGeometry();
        for (const [name, attribute] of Object.entries(land.attributes))
          cell.setAttribute(name, attribute);
        const ids = new Uint16Array(stride * stride * 6);
        const bounds = new T.Box3();
        for (let j = 0; j <= stride; j++) {
          const first = ((z + j) * N + x) * 6;
          if (j < stride)
            ids.set(index.subarray(first, first + stride * 6), j * stride * 6);
          for (let i = 0; i <= stride; i++)
            bounds.expandByPoint(
              pt.fromBufferAttribute(
                land.attributes.position,
                (z + j) * (N + 1) + x + i,
              ),
            );
        }
        cell.setIndex(new T.BufferAttribute(ids, 1));
        cell.boundingBox = bounds;
        cell.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
        scene.add(new T.Mesh(cell, mat));
      }
  }
  scene.traverse((o) => {
    if (o.material === mat) {
      o.receiveShadow = true;
      o.name = "Ground cell";
    }
  });
  // A continuous ridge with eroded flanks replaces the ring of cones.
  if (!s.room) {
    const apron = new T.Mesh(horizonApron(land, H, span, s.water), mat);
    apron.name = "Continuous horizon";
    apron.receiveShadow = true;
    scene.add(apron);
    const terrain = ["hills", "snow", "dunes"].includes(p.sky);
    if (terrain) {
      mountains(scene, H, n, p.sky, options.quality ?? 1, photo, apron);
    } else if (p.sky !== "ocean") {
      for (let i = 0; i < 138; i++) {
        const a = i * 2.39996,
          r = H * (1.43 + rand() * 0.29),
          h = (0.12 + rand() ** 2) * (p.sky === "towers" ? H * 0.42 : H * 0.14);
        draw.push([
          Math.sin(a) * r,
          h * 0.5,
          Math.cos(a) * r,
          H * 0.083,
          h,
          H * 0.065,
          rand() > 0.5 ? 0x718092 : 0x475469,
          "facade",
        ]);
      }
    }
  }
  const cube = new T.BoxGeometry(),
    softened = bevel(0.032),
    trunk = new T.CylinderGeometry(0.36, 0.54, 1, 7),
    bark = new T.MeshStandardMaterial({ roughness: 0.94 }),
    leaf = low
      ? new T.OctahedronGeometry(0.7)
      : new T.IcosahedronGeometry(0.61),
    spire = crown(true),
    broad = crown(false),
    canopy = shelter(n !== 14),
    fabric = canvasFabric(wind),
    palm = frond(),
    distant = {
      palm: frond(true),
      leaf: crown(false, true),
      fir: crown(true, true),
      stone: boulder(0.57, 1, n),
    },
    lod = [],
    // Round thatch for the mountain huts, hipped roofs everywhere else.
    roof =
      n === 20
        ? new T.ConeGeometry(0.76, 1, 24)
        : new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4),
    tank = new T.CylinderGeometry(0.5, 0.5, 1, 18);
  if (draw.some((v) => v[7] === "trunk"))
    photo("fir_tree_01_bark_diff", (tex) => {
      bark.map = tex;
      bark.needsUpdate = true;
      bark.onBeforeCompile = (sh) => {
        sh.fragmentShader = sh.fragmentShader.replace(
          "#include <map_fragment>",
          "#ifdef USE_MAP\ndiffuseColor.rgb*=.45+texture2D(map,vMapUv*vec2(1.,3.)).rgb*4.;\n#endif",
        );
      };
    });
  const glow = new T.MeshBasicMaterial({ color: new T.Color(2.7, 2.7, 2.7) });
  // Recessed sign housings and backlit segmented panels. The face treatment
  // applies to large advertising panels, leaving the small gate lights clear.
  const signage = new T.MeshBasicMaterial();
  signage.onBeforeCompile = (sh) => {
    sh.uniforms.dusk = weather.dusk;
    sh.vertexShader =
      "varying vec2 panel; varying float span;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
    panel=vec2(abs(normal.x)>.5?position.z:position.x,position.y)+.5;
    span=length(instanceMatrix[1].xyz);`,
      );
    sh.fragmentShader =
      "varying vec2 panel; varying float span; uniform float dusk;\n" +
      sh.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
    if(span>1.4){
      vec2 v=abs(panel-.5);
      vec2 uv=fract(panel*vec2(7.,14.));
      float frame=1.-smoothstep(.41,.47,max(v.x,v.y));
      float border=smoothstep(.37,.405,max(v.x,v.y));
      float pixel=1.-smoothstep(.22,.43,max(abs(uv.x-.5),abs(uv.y-.5)));
      float ink=smoothstep(.12,.18,sin(floor(panel.x*7.)*55.+floor(panel.y*14.)*2.))*pixel;
      vec3 display=diffuseColor.rgb*(.54+.55*panel.y)+vec3(.64*border+.46*ink*(1.-smoothstep(.012,.034,fwidth(panel.x))));
      diffuseColor.rgb=mix(vec3(.017,.019,.025),display,frame);
    }
    diffuseColor.rgb*=1.+1.4*dusk;`,
      );
  };
  const surfaces = new T.MeshStandardMaterial({ roughness: 0.62 });
  // Shared facade programme with windows, panel seams, sill shading and warm room variation.

  const chill = { 19: 1, 20: 0.5 }[n] ?? 0;
  foliage.customProgramCacheKey = () => "crown" + chill + low;
  foliage.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 crownP,crownN;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
 crownP=position;crownN=normal;`,
      );
    shader.fragmentShader =
      patchGLSL +
      "varying vec3 crownP,crownN;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 ${
   low
     ? ""
     : `// Clumps of leaves with deep gaps between them. Light reaches the outer
 // and upper leaves first, so the crown is darkest underneath.
 // The strongest axis alone picks the plane. Leaf clumps hide the change.
 vec3 face3=abs(crownN);
 vec2 leafUv=face3.y>max(face3.x,face3.z)?crownP.xz:face3.x>face3.z?crownP.zy+3.:crownP.xy+7.;
 float clump=.62*groundPatch(leafUv*9.)+.38*groundPatch(leafUv*31.);
 float gaps=smoothstep(.26,.64,clump);
 float rows=.5+.5*sin(crownP.y*26.+clump*11.);
 diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))),diffuseColor.rgb,.8);
 diffuseColor.rgb*=(.46+.72*gaps)*(.9+.14*rows)*mix(.5,1.16,smoothstep(-.5,.42,crownP.y));`
 }
 ${chill ? `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92),${chill.toFixed(1)}*smoothstep(.4,.68,${low ? ".2+.3*step(.5,fract(crownP.y*5.+.13*sin(atan(crownP.z,crownP.x)*9.)))" : "rows*.2+clump*.75"}+.3*(crownN.y-.25)));` : ""}`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 #ifdef USE_MAP
 float lobes=texture2D(map,vMapUv*1.8).g;
 float leafLight=texture2D(map,vMapUv*6.3).g;
 diffuseColor.rgb*=.52+min(.64,lobes*3.3)+min(.42,leafLight*2.4);
 #endif`,
    );
    leafLight(shader);
    Object.assign(shader.uniforms, wind);
    shader.vertexShader =
      "uniform vec3 airMotion;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.xz+=airMotion.xz*.01*sin(instanceMatrix[3].x+airMotion.y+position.y*4.)*(.6+position.y);",
      );
  };
  const palmSkin = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  palmSkin.onBeforeCompile = (sh) => {
    leafLight(sh);
    Object.assign(sh.uniforms, wind);
    sh.vertexShader =
      "uniform vec3 airMotion;\n" + washAirGLSL +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
    float flutter=sin(airMotion.y+instanceMatrix[3].z*.64+position.x*4.);
    transformed.y+=.056*length(airMotion.xz)*flutter*pow(position.x+.5,2.);
    transformed.z+=.016*airMotion.z*flutter*(position.x+.5);
    vec3 frondAt=(instanceMatrix*vec4(transformed,1.)).xyz;
    transformed+=washLocal(instanceMatrix,washBend(frondAt,frondAt.x+frondAt.z,7.,.5)*.7*pow(position.x+.5,2.));`,
      );
  };
  for (const [m, kind, skin] of [
    [rough, "box", propFile],
    [surfaces, "facade", wallFile],
    [steel, "cargo", "concrete_wall_004"],
  ]) {
    if (kind === "cargo" && !draw.some((a) => a[7] === "cargo")) continue;
    const surfaceNormal = { value: null };
    photo(skin, (tex) => {
      if (low && kind !== "box") return;
      m.map = tex;
      m.needsUpdate = true;
    });
    if (!low)
      photo(skin + "-n", (tex) => {
        tex.colorSpace = T.NoColorSpace;
        surfaceNormal.value = tex;
      });
    masonry(m, {
      skin,
      kind,
      low,
      fine: options.quality >= 2,
      uniforms: {
        ...weather,
        ...mirror,
        surfaceNormal,
        // Rooms use painted joinery. Outdoors the same colours are steel.
        finish: { value: s.room ? 0 : 1 },
      },
    });
  }
  const batches = new Map();
  const solids = new Set([
    "trunk",
    "canopy",
    "box",
    "stone",
    "facade",
    "cargo",
    "roof",
    "tank",
  ]);
  // Opaque instance depth never needs an albedo texture. The renderer's
  // default shared depth uniforms can otherwise re-upload a previous park's
  // map when a later shadow draw switches between textured and untextured.
  const depth = new T.MeshDepthMaterial();
  const opaqueDepth = (_renderer, _mesh, _camera, _shadowCam, material) => {
    material.map = null;
  };
  const shadow = [];
  // Partition dense natural features more tightly than architecture so that
  // an entire valley never switches to close detail with one nearby tree.
  for (const item of draw) {
    const [x, y, z, a, b, c, , kind] = item;
    if (
      solids.has(kind) &&
      b > 0.6 &&
      a > 0.18 &&
      c > 0.18 &&
      Math.max(Math.abs(x), Math.abs(z)) < H &&
      Math.abs(y - b * 0.5 - ground(x, z)) < 1.2
    )
      shadow.push([x, y, z, a, b, c]);
    const cell = distant[kind]
      ? Math.min(low ? 260 : 145, H * 0.52)
      : Math.max(200, H * 1.01);
    const key =
      kind +
      (s.room || ["gem", "glass", "roof", "tank"].includes(kind)
        ? ""
        : ":" + Math.floor(x / cell) + ":" + Math.floor(z / cell));
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(item);
  }
  const matrix = new T.Matrix4(),
    rotation = new T.Matrix4();
  for (const [key, items] of batches) {
    const k = key.split(":")[0],
      green = k === "leaf" || k === "fir";
    const geo =
      {
        canopy,
        palm,
        leaf: broad,
        fir: spire,
        roof,
        stone,
        tank,
        trunk,
        gem: leaf,
      }[k] || (k === "glass" ? cube : softened);
    const batch = new T.InstancedMesh(
      geo,
      k === "canopy"
        ? fabric
        : k === "palm"
          ? palmSkin
          : k === "stone"
            ? mineral
            : k === "trunk"
              ? bark
              : green
                ? foliage
                : k === "glass"
                  ? signage
                  : k === "gem"
                    ? glow
                    : k === "facade"
                      ? surfaces
                      : k === "cargo"
                        ? steel
                        : rough,
      items.length,
    );
    items.forEach(([x, y, z, a, b, c, color, , yaw], i) => {
      matrix.makeScale(a, b, c);
      if (k === "palm") matrix.premultiply(rotation.makeRotationY(yaw));
      if (green || k === "stone")
        matrix.premultiply(rotation.makeRotationY(x * 2.4 + z));
      batch.setMatrixAt(i, matrix.setPosition(x, y, z));
      batch.setColorAt(i, new T.Color(color));
    });
    batch.castShadow = k !== "glass" && k !== "gem";
    if (batch.castShadow) {
      batch.customDepthMaterial = depth;
      batch.onBeforeShadow = opaqueDepth;
    }
    batch.receiveShadow = batch.castShadow;
    batch.computeBoundingSphere();
    const far = distant[k] ?? (geo === softened ? cube : null);
    if (far) {
      batch.computeBoundingBox();
      batch.boundingSphere.radius += 1;
      lod.push({ batch, geo, far, natural: geo !== softened });
    }
    scene.add(batch);
  }
  // Keep contact shading even with shadow maps disabled.
  if (shadow.length) {
    const geometry = new T.PlaneGeometry().rotateX(-Math.PI / 2);
    const shade = new T.MeshBasicMaterial({
      color: 0x160f0a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    shade.onBeforeCompile = (sh) => {
      sh.vertexShader =
        "varying vec2 coord;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ncoord=uv;",
        );
      sh.fragmentShader =
        "varying vec2 coord;\n" +
        sh.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.12,.52,length(coord-.5));",
        );
    };
    const mesh = new T.InstancedMesh(geometry, shade, shadow.length);
    shadow.forEach(([x, , z, a, , c], i) =>
      mesh.setMatrixAt(
        i,
        matrix
          .makeScale(a * 1.52 + 1, 1, c * 1.52 + 1)
          .setPosition(x, ground(x, z) + 0.043, z),
      ),
    );
    scene.add(mesh);
  }
  return {
    leaf,
    matrix,
    weather,
    mirror,
    turn,
    plantPhoto,
    wash,
    ready: Promise.all(jobs),
    tick(t, state, cam, tier) {
      useRadiance.value = radiance.value && tier.post ? 1 : 0;
      // Some parks are damp on a dry day: drains, sprinklers, forest floor.
      weather.rainfall.value = Math.max(state.director?.rain ?? 0, damp);
      if (state.director)
        weather.dusk.value =
          1 - T.MathUtils.smoothstep(state.director.sun, -0.12, 0.19);
      const x = state.wind?.x || 0,
        z = state.wind?.z || 0;
      wash.update(s.room ? null : state, t);
      wind.airMotion.value.set(
        Math.tanh(x * 0.1) * 5 + 0.45,
        t * 1.9,
        Math.tanh(z * 0.1) * 5,
      );
      for (const { batch, geo, far, natural } of lod) {
        const range = (natural ? [0, 36, 63, 100] : [0, 80, 160, 240])[
          tier.quality
        ];
        const distance = batch.boundingBox.distanceToPoint(cam.position);
        // Hysteresis prevents geometry flicker near a cell transition.
        batch.geometry =
          range > 0 && distance < range + (batch.geometry === geo ? 12 : 0)
            ? geo
            : far;
      }
      forest?.update(cam, tier.vegetation);
    },
    dispose() {
      depth.dispose();
      forest?.dispose();
      leafy.dispose();
      cube.dispose();
      softened.dispose();
      trunk.dispose();
      spire.dispose();
      broad.dispose();
      canopy.dispose();
      fabric.dispose();
      palm.dispose();
      palmSkin.dispose();
      Object.values(distant).forEach((g) => g.dispose());
      leaf.dispose();
      stone.dispose();
      tank.dispose();
      roof.dispose();
      textures.forEach((t) => t.dispose());
    },
  };
}
