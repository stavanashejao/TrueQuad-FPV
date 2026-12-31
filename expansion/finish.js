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
 vec3 rgb=texture2D(clouds,st).rgb*${night ? "vec3(.05,.085,.19)" : "vec3(1.2)"};
 col=mix(col,rgb,.95*smoothstep(-.1,.18,d.y));
 gl_FragColor=vec4(col,1.);`,
        );
      m.needsUpdate = true;
    },
  );
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  const low = options.quality === 0;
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
  const stone = new T.DodecahedronGeometry(0.64);
  const rough = new T.MeshLambertMaterial();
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
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 #ifdef USE_MAP
 vec3 grain=texture2D(map,vMapUv).rgb;
 float lum=dot(grain,vec3(.3,.59,.11));
 diffuseColor.rgb*=clamp(.35+lum*3.9,.35,1.95);
 ${p.floor === "tile" || p.floor === "wood" ? "vec2 joint=fract(vMapUv*vec2(4.,8.));diffuseColor.rgb*=.62+.38*smoothstep(0.,.04,min(joint.x,joint.y));" : ""}
 #endif`,
    );
  };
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
  // A continuous ridge with eroded flanks replaces the ring of cones.
  if (!s.room) {
    const terrain = ["hills", "snow", "dunes"].includes(p.sky);
    if (terrain) {
      const v = [],
        c = [],
        idx = [],
        N = 224,
        K = 14;
      for (let j = 0; j <= K; j++)
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * Math.PI * 2,
            u = j / K,
            r = H * (1.42 + u * 0.67);
          const ridge =
            0.5 +
            0.19 * Math.sin(7 * a + n) +
            0.13 * Math.cos(16 * a) +
            0.12 * Math.sin(31 * a + n) +
            0.065 * Math.cos(72 * a) +
            0.04 * Math.sin(109 * a);
          const high =
            H * (p.sky === "snow" ? 1.8 : p.sky === "dunes" ? 0.55 : 0.97);
          const y =
            high *
              (ridge * Math.pow(u, 0.86) +
                0.028 * Math.sin(70 * a + u * 8 + n) +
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
          c.push(...color.toArray());
          const k = j * (N + 1) + i;
          if (i && j) idx.push(k, k - 1, k - N - 2, k, k - N - 2, k - N - 1);
        }
      const geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
      geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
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
    leaf = low
      ? new T.OctahedronGeometry(0.7)
      : new T.IcosahedronGeometry(0.61),
    spire = new T.ConeGeometry(0.63, 1, 6),
    roof = new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4),
    tank = new T.CylinderGeometry(0.5, 0.5, 1, 10);
  const glow = new T.MeshBasicMaterial();
  const surfaces = new T.MeshLambertMaterial();
  // Shared facade programme with windows, panel seams, sill shading and warm room variation.
  const clock = { value: 0 };
  foliage.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `
 #ifdef USE_MAP
 diffuseColor.rgb*=.58+min(.93,texture2D(map,vMapUv*2.).g*4.);
 #endif`,
    );
    shader.uniforms.clock = clock;
    shader.vertexShader =
      "uniform float clock;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed.x+=.028*sin(clock+instanceMatrix[3].x+position.y);",
      );
  };
  for (const [m, isBuilding] of [
    [rough, false],
    [surfaces, true],
  ]) {
    m.customProgramCacheKey = () =>
      isBuilding ? "building" + night : "masonry";
    m.onBeforeCompile = (shader) => {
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
      shader.fragmentShader =
        "varying vec3 localP;varying vec3 axis;varying vec2 face;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec2 coords=axis.y>.65?localP.xz:face;
 vec2 cell=coords/vec2(2.2,3.15);
 vec2 f=fract(cell);
 float lines=smoothstep(.0,.05,min(f.x,f.y));
 diffuseColor.rgb*=.79+.21*lines;
 ${
   isBuilding
     ? `
 if(axis.y<.5&&f.y>.22&&f.y<.84&&f.x>.12&&f.x<.91){
 float h=fract(sin(dot(floor(cell),vec2(17.6,33.71)))*132.795);
 vec3 win=mix(vec3(.014,.028,.047),vec3(.28,.42,.55),f.y*h);
 diffuseColor.rgb=(f.x>.5&&f.x<.53)?vec3(.08):${night ? "(h>.6?vec3(1.5,1.,.46):win*.46)" : "win"};
 }`
     : `diffuseColor.rgb*=.93+.07*fract(dot(floor(coords*38.),vec2(.321,.799)));`
 }`,
        );
    };
  }
  const batches = new Map();
  const solids = new Set(["box", "stone", "facade", "cargo", "roof", "tank"]);
  const shadow = [];
  for (const item of draw) {
    const [x, y, z, a, b, c, , kind] = item;
    if (
      solids.has(kind) &&
      b > 0.6 &&
      a > 0.48 &&
      c > 0.48 &&
      Math.max(Math.abs(x), Math.abs(z)) < H &&
      Math.abs(y - b * 0.5 - ground(x, z)) < 1.2
    )
      shadow.push([x, y, z, a, b, c]);
    const key =
      (kind === "cargo" ? "box" : kind) +
      (s.room || ["gem", "glass", "roof", "tank"].includes(kind)
        ? ""
        : ":" +
          Math.floor(
            x / (kind === "leaf" ? H * 0.5 : Math.max(200, H * 1.01)),
          ) +
          ":" +
          Math.floor(
            z / (kind === "leaf" ? H * 0.5 : Math.max(200, H * 1.01)),
          ));
    if (!batches.has(key)) batches.set(key, []);
    batches.get(key).push(item);
  }
  const matrix = new T.Matrix4(),
    rotation = new T.Matrix4();
  for (const items of batches.values()) {
    const k = items[0][7],
      green = k === "leaf" || k === "fir";
    const geo = { leaf, fir: spire, roof, stone, tank, gem: leaf }[k] || cube;
    const batch = new T.InstancedMesh(
      geo,
      green
        ? foliage
        : k === "gem" || k === "glass"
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
    batch.computeBoundingSphere();
    scene.add(batch);
  }
  // One instanced contact pass, no offscreen shadow camera.
  if (shadow.length) {
    const geometry = new T.PlaneGeometry().rotateX(-Math.PI / 2);
    const shade = new T.MeshBasicMaterial({
      color: 0x160f0a,
      transparent: true,
      opacity: 0.46,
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
          "#include <color_fragment>\ndiffuseColor.a*=1.-smoothstep(.25,.5,max(abs(coord.x-.5),abs(coord.y-.5)));",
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
    ready: Promise.all(jobs),
    tick(t, speed) {
      clock.value = t * (0.64 + speed * 0.18);
    },
    dispose() {
      textures.forEach((t) => t.dispose());
    },
  };
}
