import {bevel} from "./organic.js";
import {mergeVertices} from "three/addons/utils/BufferGeometryUtils.js";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { parks, slug } from "./catalog.js";

// Keep the classic four sights and three passes intact, including their
// order in photo and progression saves. Extension markers are separate.
export function extendRoute(id, path) {
  const park = parks[id];
  path.destinations = park.districts.map((d) => ({
    ...d,
    p: new T.Vector3(d.x, d.y + d.rise, d.z),
  }));
  path.secrets = [];
  for (const d of park.districts) {
    for (const sign of [1, -1]) {
      const w = sign > 0 ? d.width : Math.min(3.6, d.width * 0.55),
        h = sign > 0 ? d.rise : 4;
      path.gaps.push({
        id: d.id + (sign > 0 ? "-main" : "-slot"),
        name: d.name + (sign > 0 ? " arch" : " slot"),
        w: w - 0.6,
        h: h * 0.5 - 0.6,
        d: 3.6,
        p: new T.Vector3(d.x + (sign > 0 ? 0 : -16), d.y + h * 0.5, d.z),
      });
    }
    if (d.secret)
      path.secrets.push({
        id: d.id + "-find",
        name: d.secret,
        p: new T.Vector3(d.x + 39, d.y + 3, d.z - 15),
      });
  }
  for (const d of park.starts)
    path.launches.push({
      name: d.name,
      id: d.id,
      p: new T.Vector3(d.x, d.y, d.z + 58),
      heading: 0,
      aim: new T.Vector3(d.x, d.y + 4, d.z),
    });
  for (const entry of [...path.sites, ...path.gaps])
    entry.id ??= park.id + "-" + slug(entry.name);
  for (const entry of path.launches)
    entry.id = park.id + "-pad-" + slug(entry.name);
  return path;
}

// A district has a permanent obstacle list, a coarse silhouette and one
// instanced detail batch. The same box dimensions drive contact and GPS.
export function districts(scene, id, boxes, path) {
  const park = parks[id],
    m = new T.Matrix4(),
    color = new T.Color(),
    cube = new T.BoxGeometry();
  const rawRock=new RoundedBoxGeometry(1,1,1,2,.145)
  rawRock.deleteAttribute("uv");rawRock.deleteAttribute("normal")
  const rockCube=mergeVertices(rawRock),weathered=bevel(.13);
  const verts = rockCube.attributes.position;
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      y = verts.getY(i),
      z = verts.getZ(i);
    const irregularity =
      1 + 0.075 * Math.sin(x * 15 + y * 9 + z * 3) * Math.cos(z * 9 - y * 15);
    verts.setXYZ(i, x * irregularity, y * irregularity, z * irregularity);
  }
  rockCube.computeVertexNormals();
  const stone = [0x727b80, 0xad5935, 0x5b8086][id],
    steel = 0x364655;
  let asphalt, rockDepth, rockMaterial;
  if (id === 1) {
    const field = park.districts.find((p) => p.name === "Dust Bowl Circuit");
    const g = new T.RingGeometry(0.926, 1.074, 128, 1)
      .rotateX(-Math.PI / 2)
      .scale(68, 1, 43);
    asphalt = new T.MeshStandardMaterial({
      roughness: 0.93,
      metalness: 0.03,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const road = new T.Mesh(g, asphalt);
    road.name = "Dust Bowl tyre marks";
    road.position.set(field.x, field.y + 0.012, field.z);
    scene.add(road);
  }
  const batches = [],
    solid = new T.MeshStandardMaterial({ roughness: 0.8 }),
    lamp = new T.MeshBasicMaterial({ color: 0xffdd89 });
  function batch(list, material) {
    const mesh = new T.InstancedMesh(cube, material, list.length);
    list.forEach(([x, y, z, w, h, d, tint], i) => {
      mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z));
      if (tint != null) mesh.setColorAt(i, color.setHex(tint));
    });
    mesh.computeBoundingSphere();
    scene.add(mesh);
    return mesh;
  }
  for (const [index, place] of park.districts.entries()) {
    const { x, y, z, style, rise, width } = place;
    const parts = [],
      detail = [],
      lights = [];
    const paint = [0xe65b25, 0x237d87, 0xf4bd38, 0xbb3933, 0x467293][index % 5];
    function block(u, v, w, a, b, c, tint = stone) {
      parts.push([x + u, y + v, z + w, a, b, c, tint]);
      boxes.push([x + u, y + v, z + w, a / 2, b / 2, c / 2]);
    }
    const trim = (u, v, w, a, b, c, tint) =>
      detail.push([x + u, y + v, z + w, a, b, c, tint]);
    const light = (u, v, w, a = 1, b = 0.4) =>
      lights.push([x + u, y + v, z + w, a, b, 0.13]);
    const wood = id === 0 ? 0x78472e : id === 1 ? 0xa46b48 : 0x286380;
    const natural = [
      "spire",
      "cave",
      "ridge",
      "slot",
      "arch",
      "forest",
      "falls",
    ].includes(style);
    const factory = ["factory", "hotel", "city", "hangar", "mill"].includes(
      style,
    );
    // Dual independent open corridors with a visible upper lintel.
    function arch(u, r, h, d, material) {
      for (const side of [-1, 1]) {
        block(u + side * (r + 0.65), h / 2, 0, 1.3, h, 2 * d, material);
        for (let k = 0; !natural && k < 3; k++)
          trim(
            u + side * (r + 0.65),
            h * (0.14 + 0.33 * k),
            d + 0.04,
            1.32,
            0.33,
            0.09,
            paint,
          );
        if (!natural) light(u + side * r, h - 0.36, d + 0.04, 0.65, 0.26);
      }
      block(u, h + 0.56, 0, 2 * r + 2.6, 1.12, 2 * d, material);
    }
    arch(0, width, rise, 3.6, natural ? stone : wood);
    arch(-16, Math.min(3.6, width * 0.55), 4, 3.6, steel);
    if (natural) {
      const rock = style === "cave" && id === 0 ? 0x7ad8ed : stone;
      for (let j = 0; j < 6; j++) {
        const h =
          11 +
          9 * Math.sin(index * 0.6 + j * 1.41) ** 2 +
          (style === "spire" ? j * 8 : 0);
        const east = style === "falls" && j < 2 ? 49 : 20 + (j % 2) * 5;
        // Overlapping ledges form one broken ridge with a wide foot. They only
        // widen away from the flight line, so every opening keeps its size.
        const wide = 7 + (j % 3),
          inner = east - wide / 2;
        for (let k = 0; k < 3; k++) {
          // The hidden find beyond the ridge, 39 m out, stays in the open.
          const a = Math.min(
              wide + 9 - 4.2 * k + 2 * Math.sin(j * 2.3 + k),
              inner > 39 ? 12 : 34 - inner - k * 0.8,
            ),
            b = 3.4 + Math.cos(j * 1.7 + k * 2);
          block(inner + k * 0.8 + a / 2, h * (0.13 + 0.31 * k), -27 + j * 10 + (k - 1) * 0.9, a, h * 0.38, 9 + b - 2.4 * k, rock);
          block(-24 - k * 0.8 - a / 2, h * (0.09 + 0.22 * k), -28 + j * 10 - (k - 1) * 0.9, a, h * 0.28, 8 + b - 2.4 * k, rock);
        }
        if (id === 0 && y > 310)
          trim(
            inner + 1.6 + (wide + 0.6) / 2,
            h * 0.94 + 0.15,
            -26.1 + j * 10,
            wide * 0.7,
            0.32,
            9.1,
            id === 0 ? 0xe1f6ff : 0xd58e62,
          );
      }
      if (style === "cave" || style === "slot") {
        for (const offset of [-22, 22]) {
          block(-1, rise + 4, offset, 40, 5, 16, rock);
          block(14, 0.5 * rise, offset, 4, rise + 4, 16, rock);
          for (let i = -2; i <= 2; i++) {
            const height = 1.5 + 5 * Math.sin(i * 17 + offset) ** 2;
            block(
              i * 7.8,
              rise + 6 + height * 0.5,
              offset + Math.cos(17 * i),
              9.4,
              height,
              13,
              rock,
            );
          }
          if (id === 2) {
            for (const side of [-1, 1])
              block(side * 18, -2, offset, 6, 9, 18, rock);
          }
        }
      }
      if (style === "falls") {
        // Nested shelves behind the lip and a broken amphitheatre of rock.
        block(27, 34, -42, 24, 68, 30, rock);
        for (let j = 0; j < 17; j++) {
          const side = j % 2 === 0 ? 1 : -1;
          const run = Math.floor(j / 2);
          const h =
            48 + 22 * Math.cos(run * 0.53 + side) + Math.sin(18 * j) * 8;
          block(
            27 + side * (17 + run * 6),
            h * 0.5,
            -43 + Math.sin(j * 4) * 6,
            13,
            h,
            28,
            rock,
          );
          block(
            27 + side * (18 + run * 6),
            h * 0.28,
            -34 + Math.cos(run) * 6,
            12,
            h * 0.56,
            16,
            rock,
          );
        }
        for (let j = 0; j < 11; j++) {
          const h = 42 + 32 * Math.sin(j * 1.1) ** 2;
          block(26 + (j - 5) * 12, h * 0.5, -68, 22, h, 34, rock);
        }
      }
    } else if (factory) {
      const n =
        style === "hangar"
          ? 1
          : style === "city"
            ? 8
            : style === "hotel"
              ? 6
              : 4;
      for (const side of [-1, 1]) {
        const cx = side * 35;
        for (let j = 0; j <= n; j++) {
          const floor = j * 7;
          // Three-sided floor sections with a continuous vertical shaft.
          for (const k of [-1, 1])
            block(cx + k * 8, floor, -1, 8, 0.55, 35, j === n ? paint : stone);
          for (const k of [-1, 1])
            block(cx, floor, -1 + k * 11, 8, 0.55, 13, stone);
          if (j === n) continue;
          for (const k of [-1, 1])
            for (const a of [-1, 0, 1])
              block(cx + k * 11.5, floor + 3.5, -1 + a * 17, 1, 7, 1, steel);
          block(cx - 6 * side, floor + 1, 16, 11, 2, 0.65, wood);
          for (let k = -2; k <= 2; k++)
            light(cx + k * 4, floor + 6.6, 16.56, 2.7, 0.19);
        }
      }
      block(0, rise + 2, 0, 48, 0.5, 4, paint);
    } else if (
      ["pier", "bridge", "station", "dam", "lift", "track", "pipe"].includes(
        style,
      )
    ) {
      for (let k = -3; k <= 3; k++) {
        block(k * 16, rise + 1.5, 0, 16, 0.75, 6, stone);
        if (Math.abs(k) > 1) block(k * 16, rise * 0.5, 0, 1.8, rise, 4, steel);
        light(k * 16, rise + 2, 3.1);
        for (const side of [-1, 1])
          trim(k * 16, rise + 2, side * 2.5, 16, 0.21, 0.22, paint);
      }
      if (style === "dam")
        for (const side of [-1, 1]) block(side * 39, 18, -8, 32, 36, 14, stone);
    } else if (
      ["crane", "tower", "dome", "turbine", "wheel", "shaft", "tank"].includes(
        style,
      )
    ) {
      const tall = style === "tower" ? 61 : style === "crane" ? 45 : 32;
      for (const u of [24, 37])
        for (const w of [-8, 5]) block(u, tall * 0.5, w, 1.6, tall, 1.6, steel);
      for (let v = 8; v < tall; v += 10)
        block(30.5, v, -1.5, 15, 0.8, 16, paint);
      block(30.5, tall, -1.5, 18, 2, 18, paint);
      block(30.5, tall + 3, -1.5, 9, 4, 9, wood);
      light(30.5, tall + 4, 3.1, 8, 1.3);
      if (style === "crane") block(10, tall + 7, -1, 72, 2.5, 3, 0xfda726);
    } else if (
      style === "meadow" ||
      style === "lake" ||
      style === "camp" ||
      style === "solar"
    ) {
      for (let j = 0; j < 7; j++) {
        const k = -50 + j * 7;
        block(k, 1.1, -26, 1, 2.2, 1, wood);
        block(k, 2.4, -26, 6, 0.45, 4, style === "solar" ? 0x184e74 : paint);
      }
    } else {
      for (let j = 0; j < 6; j++) {
        const u = (j % 2 ? 1 : -1) * 34,
          w = -38 + Math.floor(j / 2) * 32,
          h = 5 + 2 * (j % 3);
        for (const k of [-1, 1]) block(u + k * 8, h / 2, w, 1, h, 16, wood);
        block(u, h, w, 19, 1.3, 18, j % 2 ? paint : steel);
        if (style !== "yard") block(u, h + 1.4, w, 12, 1.6, 14, wood);
        for (const k of [-1, 1])
          light(u + k * 7.75, h - 1, w + 8.1, 0.45, 1.25);
      }
    }
    // Landmark-specific silhouettes, navigation references and collision
    // surfaces. Plain trim is reserved for painted details and lamps.
    if (place.name === "Gondola Base") {
      for (const side of [-1, 1]) {
        block(side * 74, 8, 14, 1, 16, 1, steel);
        block(side * 74, 16, 14, 3, 0.42, 3, paint);
      }
      block(0, 16, 14, 148, 0.19, 0.24, steel);
    }
    if (place.name === "Lakeside Camp") {
      for (const [u, v] of [
        [-10, 34],
        [-30, 29],
        [-47, 24],
      ]) {
        block(u, 0.85, v, 0.24, 1.7, 0.23, wood);
        trim(u, 1.68, v, 2, 0.53, 0.27, 0xf47814);
        light(u - 0.68, 1.7, v + 0.15, 0.36, 0.29);
      }
      for (let i = 0; i < 7; i++)
        block(-57, 0.18 + 0.32 * i, 20, 4.7 - 0.62 * i, 0.33, 4, 0xf75e1b);
    }
    if (place.name === "Pine Maze") {
      for (const [u, v] of [
        [0, 39],
        [-3, 21],
        [-18, 32],
        [18, 24],
        [6, -22],
        [-16, -32],
      ]) {
        block(u, 6, v, 0.75, 12, 0.72, wood);
        for (let i = 0; i < 5; i++)
          trim(
            u,
            6 + i * 1.55,
            v,
            5.4 - 0.86 * i,
            1.7,
            4.8 - 0.7 * i,
            0x38603a,
          );
      }
      block(-5, 0.6, -26, 17, 1.2, 1.2, wood);
    }
    if (place.name === "Devil's Chute") {
      for (const side of [-1, 1]) {
        block(-16 + side * 7, 21, -19, 5, 42, 16, stone);
        block(
          -16,
          side > 0 ? 23.6 : 21,
          -19 + side * 7,
          11,
          side > 0 ? 36.8 : 42,
          3,
          stone,
        );
      }
      block(-16, 2.8, -26, 10, 5.6, 2, stone);
    }
    if (place.name === "Dustwell Mine") {
      for (const dx of [-1, 1])
        trim(dx * 1.16, 0.099, 0, 0.14, 0.19, 75, steel);
      for (let i = -17; i <= 17; i++)
        trim(0, 0.04, 2 * i, 3.1, 0.09, 0.28, wood);
      for (const [u, w] of [
        [4, 21],
        [-5, -9],
        [-12, -24],
      ]) {
        block(u, 0.74, w, 0.18, 1.48, 0.18, steel);
        light(u, 1.68, w, 0.63, 0.46);
      }
    }
    if (place.name === "Lantern Island") {
      for (let j = 0; j < 7; j++) {
        const size = 11 - j * 0.44;
        block(
          30.5,
          4.5 + j * 9,
          -1.5,
          size,
          9,
          size,
          j % 2 ? 0xd74624 : 0xfbf1ce,
        );
      }
      block(30.5, 65, -1.5, 6, 5, 6, 0xffd986);
      light(30.5, 65, 1.51, 5, 3);
      block(30.5, 68, -1.5, 8, 1, 8, steel);
    }
    if (place.name === "Ocean Drive") {
      for (let j = 0; j < 96; j++) {
        const theta = (j * Math.PI) / 48;
        const u = Math.sin(theta) * 66,
          w = Math.cos(theta) * 44;
        trim(u, 0.015, w, 7, 0.029, 7, 0x4c514f);
        if (j % 2 === 0) trim(u, 0.045, w, 0.42, 0.039, 0.42, 0xffd186);
      }
    }
    if (place.name === "Pelican Platform") {
      light(30.5, 49, 7, 1.1, 0.9);
      light(-25, 52, 1, 1.3, 0.68);
    }
    if (place.secret) {
      // Diamond cache with a separate proximity trigger away from the arch.
      for (let j = -3; j <= 3; j++)
        trim(
          39,
          3 + j * 0.35,
          -15,
          0.5 + (3 - Math.abs(j)) * 0.48,
          0.34,
          0.65,
          0xffae17,
        );
      light(39, 3, -14.6, 1, 0.4);
    }
    batches.push({
      x,
      natural,
      z,
      main: batch(parts, solid),
      detail,
      lights,
      trim: null,
      glow: null,
    });
  }
  const clip = new T.Frustum(), vp = new T.Matrix4();
  // Static matrices are shared by the depth prepass and the colour pass.
  // Switch to the full set for the sun, and use each eye's own frustum.
  function selectCliffs(eye) {
    if (eye) clip.setFromProjectionMatrix(vp.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    for (const b of batches) {
      if (!b.full || !b.main.visible) continue;
      const attr = b.main.instanceMatrix;
      let count = 0, dirty = false;
      for (let j = 0; j < b.bounds.length; j++) {
        if (eye && !clip.intersectsBox(b.bounds[j])) continue;
        if (b.indices[count] !== j) {
          dirty = true;
          b.indices[count] = j;
          for (let k = 0; k < 16; k++) attr.array[16 * count + k] = b.full[16 * j + k];
        }
        count++;
      }
      if (dirty) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, 16 * count);
        attr.needsUpdate = true;
      }
      b.main.count = b.depth.count = count;
    }
  }
  const update = (camera, quality, hour) => {
    let budget = 2;
    function stream(b, key, items, material, d, limit) {
      if (!items.length) return;
      if (d > (limit + 65) ** 2) {
        const old = b[key];
        if (old) {
          scene.remove(old);
          old.dispose();
          b[key] = null;
        }
      } else if (d < limit ** 2 && !b[key] && (budget > 0 || d < 85 ** 2)) {
        b[key] = batch(items, material);
        budget--;
      }
    }
    const afterDark = hour < 6 || hour >= 18;
    lamp.color
      .setHex(afterDark ? 0xffc65c : 0xffedbf)
      .multiplyScalar(afterDark ? 3.4 : 1.1);
    for (const b of batches) {
      const d = (camera.x - b.x) ** 2 + (camera.z - b.z) ** 2;
      if (b.natural)
        b.main.geometry =
          d < [110, 220, 350, 500][quality] ** 2 ? rockCube : weathered;
      b.main.visible = d < [750, 1300, 2200, 2800][quality] ** 2;
      if(b.depth){
        // Pre-fill depth for overlapping cliff shelves, including the
        // waterfall wall, using the very same displaced mesh and matrices.
        b.depth.visible=b.main.visible && b.main.geometry===rockCube;
      }
      stream(b, "trim", b.detail, solid, d, [140, 265, 430, 600][quality]);
      stream(b, "glow", b.lights, lamp, d, [215, 380, 670, 820][quality]);
    }
  };
  update.selectCliffs = selectCliffs;
  update.bindSurfaces = (shared, vs, fs) => {
    const natural = rockMaterial=new T.ShaderMaterial({
      uniforms: shared,
      defines: { INSTANCED_ROCK: 1, STONE_ONLY: 1 },
      vertexShader: vs,
      fragmentShader: fs,
    });
    rockDepth=new T.ShaderMaterial({
      defines:{INSTANCED_ROCK:1},vertexShader:vs,colorWrite:false,
      fragmentShader:"void main(){gl_FragColor=vec4(0.);}"
    });
    for (const b of batches) if (b.natural) {
      b.main.material = natural;
      const front=b.depth=new T.InstancedMesh(rockCube,rockDepth,b.main.count);
      front.name="Cliff depth";
      front.instanceMatrix=b.main.instanceMatrix;
      front.boundingSphere = b.main.boundingSphere.clone();
      b.full = b.main.instanceMatrix.array.slice();
      b.indices = Uint16Array.from({length:b.main.count}, (_, i) => i);
      b.main.instanceMatrix.setUsage(T.DynamicDrawUsage);
      // Displaced rounded box reaches at most .5375 times each dimension.
      // Only the rock shader uses this batch and it ignores instance colour.
      b.bounds = Array.from(b.indices, i => {
        const a = b.full, k = 16*i;
        const centre = new T.Vector3(a[k+12], a[k+13], a[k+14]);
        const size = new T.Vector3(a[k], a[k+5], a[k+10]).multiplyScalar(1.076);
        return new T.Box3().setFromCenterAndSize(centre, size);
      });
      front.renderOrder=-3;
      front.visible=false;
      scene.add(front);
    }
    if (asphalt) {
      asphalt.onBeforeCompile = (shader) => {
        shader.uniforms.wetness = shared.rain;
        const mapped = shared.pavement?.value && shared.aggregate?.value;
        shader.uniforms.grit = mapped ? shared.aggregate : shared.soilSurface;
        shader.uniforms.pavement = shared.pavement;
        shader.vertexShader =
          "varying vec2 road;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            "#include <begin_vertex>\nroad=position.xz;",
          );
        shader.fragmentShader =
          "uniform float wetness;uniform sampler2D grit,pavement;varying vec2 road;\n" +
          shader.fragmentShader
            .replace(
              "#include <color_fragment>",
              `
          #include <color_fragment>
          vec3 stone=texture2D(grit,road*.13).rgb;
          vec2 n=stone.rb;
          ${mapped ? "diffuseColor.rgb*=clamp(texture2D(pavement,road*.13).rgb*2.45+.18,.51,1.47);" : ""}
          float t=(length(road/vec2(68.,43.))-1.)*52.;
          float tyre=1.-smoothstep(.12,.28,abs(abs(t)-.94)+.09*n.x);
          float crack=1.-smoothstep(.016,.09,abs(sin(road.x*.7+sin(road.y*.5)+n.x*.55)));
          float film=wetness*smoothstep(.46,.75,n.y+.11*tyre);
          diffuseColor.rgb*=vec3(.16,.121,.095)*(.72+.43*n.x-.28*tyre-.35*crack-.23*film);
          diffuseColor.rgb+=vec3(.53,.4,.23)*(1.-smoothstep(.04,.1,abs(abs(t)-3.35)));
        `,
            )
            .replace(
              "#include <roughnessmap_fragment>",
              "#include <roughnessmap_fragment>\nroughnessFactor=mix(.24+.72*n.y,.115,film);",
            )
            .replace(
              "#include <normal_fragment_maps>",
              `#include <normal_fragment_maps>
              normal=normalize(normal+mat3(viewMatrix)*vec3(stone.x-.5,0.,.5-stone.y)*(.45-.25*film));`,
            );
      };
    }
    solid.map = shared.rock.value;
    solid.normalMap = shared.rockSurface.value;
    solid.normalScale.set(0.19, 0.19);
    solid.roughness = 0.99;
    solid.metalness = 0.08;
    solid.color.setRGB(1.7, 1.7, 1.7);
    solid.onBeforeCompile = (shader) => {
      shader.uniforms.wetness = shared.rain;
      shader.uniforms.packedSurface = shared.rockSurface;
      shader.fragmentShader =
        "uniform float wetness;uniform sampler2D packedSurface;\n" +
        shader.fragmentShader
          .replace(
            "#include <roughnessmap_fragment>",
            `
          #include <roughnessmap_fragment>
          vec3 finish=texture2D(packedSurface,vMapUv).rgb;
          float stain=1.-smoothstep(.15,.49,finish.g+.12*finish.r);
          float cover=wetness*smoothstep(.28,.64,finish.x);
          diffuseColor.rgb*=1.-.22*stain-.12*cover;
          roughnessFactor=mix(.28+.66*finish.b,.18,cover);
        `,
          )
          .replace(
            "#include <normal_fragment_maps>",
            `
          vec2 tilt=(finish.xy-.5)*.35;
          normal=normalize(tbn*vec3(tilt,sqrt(max(.01,1.-dot(tilt,tilt)))));
        `,
          )
          .replace(
            "#include <metalnessmap_fragment>",
            `
         #include <metalnessmap_fragment>
         metalnessFactor=mix(.025,.38+.32*finish.b,smoothstep(.0,.045,diffuseColor.b-diffuseColor.r));
        `,
          );
    };
  };
  update.dispose = () => {
    rockDepth?.dispose();
    rockMaterial?.dispose();
    lamp.dispose();
    rockCube.dispose();weathered.dispose();
  };
  return update;
}
