import { boulder, bevel, stitch, horizonApron } from "../parks/organic.js";
import { grove, crown } from "./canopy.js";
import { geology } from "./geology.js";
import * as T from "three";
import { design } from "./places.js";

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
  const textures = [],
    jobs = [];
  const photo = (name, apply) => {
    if (
      typeof Image === "undefined" ||
      /jsdom/i.test(globalThis.navigator?.userAgent || "")
    )
      return;
    jobs.push(
      new Promise((resolve) => {
        const tex = new T.TextureLoader().load(
          "/terrain/" + name + ".jpg",
          (t) => {
            t.colorSpace = T.SRGBColorSpace;
            t.wrapS = t.wrapT = T.RepeatWrapping;
            apply(t);
            resolve();
          },
          undefined,
          () => resolve(),
        );
        textures.push(tex);
      }),
    );
  };
  photo(
    [
      "kloppenheim_06_puresky",
      "qwantani_sunset_puresky",
      "kloofendal_48d_partly_cloudy_puresky",
      "kloppenheim_06_puresky",
    ][light],
    (tex) => {
      const m = dome.material;
      m.uniforms.clouds = { value: tex };
      m.fragmentShader =
        "uniform sampler2D clouds;\n" +
        m.fragmentShader.replace(
          "gl_FragColor=vec4(col,1.);",
          `
 vec2 st=vec2(atan(d.z,d.x)*.159155+${((n * 0.381) % 1).toFixed(4)},.5+asin(clamp(d.y,-1.,1.))*.31831);
 vec3 rgb=texture2D(clouds,st+vec2(drift,0.)).rgb*mix(vec3(.05,.085,.19),vec3(1.16),day);
 rgb=mix(rgb,horizon*(.5+rgb.g),cover*.74);
 col=mix(col,rgb,.95*smoothstep(-.1,.18,d.y));
 gl_FragColor=vec4(col,1.);`,
        );
      m.needsUpdate = true;
    },
  );

  const low = options.quality === 0;
  const wind = {
    airMotion: { value: new T.Vector3() },
    detailRange: { value: 0 },
  };
  const branches = grove(scene, draw, wind, photo);
  const weather = { rainfall: { value: 0 }, dusk: { value: night ? 1 : 0 } };
  const { floor: mat, mineral } = geology(photo, s, p, low, weather);
  const file = {
    soil: "red_sand",
    stone: "cliff_side",
    asphalt: "rock_face_03",
    grass: n === 19 ? "aerial_grass_rock" : "leafy_grass",
    sand: "aerial_beach_01",
    wood: "fir_tree_01_bark_diff",
    tile: "rock_face_03",
    carpet: "aerial_grass_rock",
  }[p.floor];
  const stone = boulder(0.57, 2, n);
  const rough = new T.MeshStandardMaterial({ roughness: 0.78 });
  const foliage = new T.MeshLambertMaterial();

  photo(file, (tex) => {
    mat.map = tex;
    mat.needsUpdate = true;
    if (!low) {
      rough.map = tex;
      rough.needsUpdate = true;
    }
  });
  if (!low && draw.some((a) => a[7] === "leaf" || a[7] === "fir")) {
    photo("fir_tree_01_twig_diff", (tex) => {
      foliage.map = tex;
      foliage.needsUpdate = true;
    });
  }

  const span = s.room ? 4 : n === 19 ? 36 : 14;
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
      const slate = new T.Color(0x687893),
        ice = new T.Color(0xdfedff);
      const v = [],
        c = [],
        idx = [],
        N = low ? 208 : 384,
        K = 14;
      for (let j = 0; j <= K; j++)
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2,
            u = j / K,
            r = H * (1.42 + u * 0.67);
          const ridge =
            0.5 +
            0.18 * Math.sin(7 * a + n) +
            0.105 * Math.cos(16 * a) +
            0.045 * Math.sin(31 * a + n) +
            0.019 * Math.cos(72 * a) +
            0.009 * Math.sin(109 * a);
          const high =
            H * (p.sky === "snow" ? 1.8 : p.sky === "dunes" ? 0.55 : 0.97);
          const y =
            high *
              (ridge * Math.sin(u * 1.61) +
                0.016 * Math.sin(70 * a + u * 8 + n) +
                0.022 * Math.sin(31 * a - u * 11)) -
            (1 - u) * H * 0.14;
          v.push(r * Math.sin(a), y, r * Math.cos(a));
          const color = new T.Color(
            p.sky === "snow"
              ? y / high > 0.39
                ? 0xdcebfa
                : 0x758697
              : p.sky === "dunes"
                ? n === 23
                  ? 0xbe622d
                  : 0xe1ae6e
                : 0x477253,
          ).multiplyScalar(0.7 + 0.35 * u + 0.12 * Math.cos(47 * a));
          if (p.sky === "snow")
            color
              .copy(slate)
              .lerp(
                ice,
                T.MathUtils.smoothstep(
                  y / high + 0.046 * Math.sin(34 * a),
                  0.2,
                  0.46,
                ),
              )
              .multiplyScalar(0.84 + 0.13 * Math.cos(47 * a));
          c.push(...color.toArray());
          const k = j * (N + 1) + i;
          if (i && j) idx.push(k, k - 1, k - N - 2, k, k - N - 2, k - N - 1);
        }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
      geo.setIndex(idx);
      stitch(geo, N, K + 1);
      const cliffs = new T.MeshLambertMaterial({
        vertexColors: true,
        side: T.DoubleSide,
      });
      if (!low) {
        const uv = [];
        for (let j = 0; j <= K; j++)
          for (let i = 0; i <= N; i++) uv.push((i / N) * 83, (j / K) * 12);
        geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
        photo("cliff_side", (tex) => {
          cliffs.map = tex;
          cliffs.needsUpdate = true;
        });
        cliffs.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace(
            "#include <map_fragment>",
            `
 #ifdef USE_MAP
 diffuseColor.rgb*=.45+min(1.,texture2D(map,vMapUv).g*4.);
 #endif`,
          );
        };
      }
      scene.add(new T.Mesh(geo, cliffs));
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
    distant = {
      leaf: crown(false, true),
      fir: crown(true, true),
      stone: boulder(0.57, 1, n),
    },
    lod = [],
    roof = new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4),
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
  const glow = new T.MeshBasicMaterial();
  // Recessed sign housings and backlit segmented panels. The face treatment
  // applies to large advertising panels, leaving the small gate lights clear.
  const signage = new T.MeshBasicMaterial();
  signage.onBeforeCompile = (sh) => {
    sh.vertexShader =
      "varying vec2 panel; varying float span;\n" +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
    panel=vec2(abs(normal.x)>.5?position.z:position.x,position.y)+.5;
    span=length(instanceMatrix[1].xyz);`,
      );
    sh.fragmentShader =
      "varying vec2 panel; varying float span;\n" +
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
    }`,
      );
  };
  const surfaces = new T.MeshStandardMaterial({
    roughness: 0.62,
    metalness: 0.09,
  });
  // Shared facade programme with windows, panel seams, sill shading and warm room variation.

  foliage.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 #ifdef USE_MAP
 diffuseColor.rgb*=.58+min(.93,texture2D(map,vMapUv*2.).g*4.);
 #endif`,
    );
    Object.assign(shader.uniforms, wind);
    shader.vertexShader =
      "uniform vec3 airMotion;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.xz+=airMotion.xz*.01*sin(instanceMatrix[3].x+airMotion.y+position.y*4.)*(.6+position.y);",
      );
  };
  for (const [m, isBuilding] of [
    [rough, false],
    [surfaces, true],
  ]) {
    m.customProgramCacheKey = () =>
      isBuilding ? "building" + night : "masonry";
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, weather);
      shader.vertexShader =
        "varying vec3 localP;varying vec3 axis;varying vec2 face;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 vec3 dims=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 localP=(instanceMatrix*vec4(position,1.)).xyz;
 axis=abs(normal); face=vec2(axis.x>.6?position.z:position.x,position.y)*vec2(axis.x>.6?dims.z:dims.x,dims.y);`,
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
 #ifdef USE_MAP
 vec2 uvFace=axis.y>.65?localP.xz:axis.x>.65?localP.zy:localP.xy;
 float textureLuma=dot(texture2D(map,uvFace*.19).rgb,vec3(.3,.59,.11));
 diffuseColor.rgb*=.63+min(.73,textureLuma*2.9);
 #endif`,
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.17,rainfall*(.45+.35*sin(localP.x*.82+sin(localP.z))));`,
      );
      shader.fragmentShader =
        "uniform float rainfall,dusk;varying vec3 localP;varying vec3 axis;varying vec2 face;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec2 coords=axis.y>.65?localP.xz:face;
 vec2 cell=coords/vec2(2.2,3.15);
 vec2 f=fract(cell);
 float lines=smoothstep(.0,max(.045,fwidth(cell.x)),min(f.x,f.y));
 diffuseColor.rgb*=.88+.12*lines;
 ${
   isBuilding
     ? `
 if(axis.y<.5){
 vec2 blur=min(vec2(.45),.5*fwidth(cell)+.009);
 vec2 lit=smoothstep(vec2(.12,.22)-blur,vec2(.12,.22)+blur,f)*(1.-smoothstep(vec2(.91,.84)-blur,vec2(.91,.84)+blur,f));
 float h=fract(sin(dot(floor(cell),vec2(17.6,33.71)))*132.795);
 vec3 sight=normalize(localP-cameraPosition);
 vec3 reflection=reflect(sight,normalize(axis));
 vec3 win=mix(vec3(.016,.027,.042),vec3(.32,.53,.68),smoothstep(-.26,.56,reflection.y)*(.6+.4*h));
 win=mix(win,h>.65?vec3(1.5,1.,.46):win*.25,dusk);
 win*=.54+.46*smoothstep(0.,max(.015,blur.x),abs(f.x-.515));
 diffuseColor.rgb=mix(diffuseColor.rgb,win,lit.x*lit.y);
 }`
     : `diffuseColor.rgb*=.955+.045*cos(coords.x*122.+coords.y*137.)*(1.-smoothstep(3.,18.,length(localP-cameraPosition)));`
 }`,
        );
    };
  }
  const batches = new Map();
  const solids = new Set([
    "trunk",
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
      (kind === "cargo" ? "box" : kind) +
      (s.room || ["gem", "glass", "roof", "tank"].includes(kind)
        ? ""
        : ":" + Math.floor(x / cell) + ":" + Math.floor(z / cell));
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(item);
  }
  const matrix = new T.Matrix4(),
    rotation = new T.Matrix4();
  for (const items of batches.values()) {
    const k = items[0][7],
      green = k === "leaf" || k === "fir";
    const geo =
      { leaf: broad, fir: spire, roof, stone, tank, trunk, gem: leaf }[k] ||
      (k === "glass" ? cube : softened);
    const batch = new T.InstancedMesh(
      geo,
      k === "stone"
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
                  : rough,
      items.length,
    );
    items.forEach(([x, y, z, a, b, c, color], i) => {
      matrix.makeScale(a, b, c);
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
      opacity: 0.36,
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
    ready: Promise.all(jobs),
    tick(t, state, cam, tier) {
      weather.rainfall.value = state.director?.rain ?? 0;
      if (state.director)
        weather.dusk.value =
          1 - T.MathUtils.smoothstep(state.director.sun, -0.12, 0.19);
      const x = state.wind?.x || 0,
        z = state.wind?.z || 0;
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
      branches(cam, tier);
    },
    dispose() {
      depth.dispose();
      cube.dispose();
      softened.dispose();
      trunk.dispose();
      spire.dispose();
      broad.dispose();
      Object.values(distant).forEach((g) => g.dispose());
      leaf.dispose();
      stone.dispose();
      tank.dispose();
      roof.dispose();
      textures.forEach((t) => t.dispose());
    },
  };
}
