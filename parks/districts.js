import * as T from "three";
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
  const stone = [0x727b80, 0xad5935, 0x5b8086][id],
    steel = 0x364655;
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
        for (let k = 0; k < 3; k++)
          trim(
            u + side * (r + 0.65),
            h * (0.14 + 0.33 * k),
            d + 0.04,
            1.32,
            0.33,
            0.09,
            paint,
          );
        light(u + side * r, h - 0.36, d + 0.04, 0.65, 0.26);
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
        block(20 + (j % 2) * 5, h * 0.5, -27 + j * 10, 7 + (j % 3), h, 9, rock);
        block(-29, h * 0.36, -28 + j * 10, 10, h * 0.72, 8, rock);
        trim(
          20 + (j % 2) * 5,
          h + 0.15,
          -27 + j * 10,
          7.1 + (j % 3),
          0.32,
          9.1,
          id === 0 ? 0xe1f6ff : 0xd58e62,
        );
      }
      if (style === "cave" || style === "slot") {
        for (const offset of [-22, 22]) {
          block(-1, rise + 4, offset, 40, 5, 16, rock);
          block(14, 0.5 * rise, offset, 4, rise + 4, 16, rock);
          light(-6, rise + 1.45, offset + 8, 7, 0.3);
        }
      }
      if (style === "falls") {
        block(27, 34, -33, 21, 68, 12, rock);
        for (let i = 0; i < 10; i++)
          trim(
            18 + i * 2,
            33,
            -26 + (i % 2),
            2.2,
            66,
            1,
            i % 2 ? 0xb4ecf2 : 0x94d5e7,
          );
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
      z,
      main: batch(parts, solid),
      trim: batch(detail, solid),
      glow: batch(lights, lamp),
    });
  }
  return (camera, quality, hour) => {
    lamp.color.setHex(hour < 6 || hour >= 18 ? 0xffc65c : 0xffedbf);
    for (const b of batches) {
      const d = (camera.x - b.x) ** 2 + (camera.z - b.z) ** 2;
      b.main.visible = d < [750, 1300, 2200][quality] ** 2;
      b.trim.visible = d < [140, 265, 430][quality] ** 2;
      b.glow.visible = d < [215, 380, 670][quality] ** 2;
    }
  };
}
