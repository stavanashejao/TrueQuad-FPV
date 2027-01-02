import * as T from "three";

// Light from the sky cannot reach the foot of a wall, a trunk or a boulder.
// A small map follows the camera and darkens the ground there. It is part of
// the ground material, so it lies on every slope and costs no extra draw.
const SIDE = 512,
  SPAN = 96,
  CELL = 24;

export const groundingGLSL = `
uniform sampler2D nearShade;uniform vec3 nearArea;
float grounded(vec2 at){
 if(nearArea.z<=0.)return 0.;
 vec2 k=(at-nearArea.xy)/nearArea.z;
 float rim=max(abs(k.x),abs(k.y));
 if(rim>.5)return 0.;
 return texture2D(nearShade,k+.5).r*(1.-smoothstep(.36,.49,rim));
}
`;

// trees and stones: [x, z, foot radius, height]. boxes: [x, y, z, half sizes].
export function grounding(ground, { trees = [], stones = [], boxes = [] }) {
  const cells = new Map();
  const put = (x, z, rx, rz, item) => {
    for (let i = Math.floor((x - rx) / CELL); i <= Math.floor((x + rx) / CELL); i++)
      for (let j = Math.floor((z - rz) / CELL); j <= Math.floor((z + rz) / CELL); j++) {
        const k = i + ":" + j;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(item);
      }
  };
  for (const [x, z, r, h] of trees) {
    const reach = r + 0.3 + Math.min(2.6, h * 0.2);
    put(x, z, reach, reach, { x, z, w: r, d: r, near: 0.22 + r, wide: reach, round: true, power: 0.9, canopy: 0.3 });
  }
  for (const [x, z, r] of stones) {
    const reach = r * 1.55 + 0.2;
    put(x, z, reach, reach, { x, z, w: r * 0.74, d: r * 0.74, near: r * 0.34 + 0.1, wide: reach, round: true, power: 0.85, canopy: 0 });
  }
  for (const [x, y, z, w, h, d] of boxes) {
    const base = ground(x, z);
    if (y - h > base + 0.6 || y + h < base + 0.12 || Math.max(w, d) > 160) continue;
    const near = Math.min(0.95, 0.1 + 0.22 * (y + h - base)),
      reach = near * 2.6;
    put(x, z, w + reach, d + reach, { x, z, w, d, near, wide: 0, round: false, power: 0.82, canopy: 0 });
  }
  const values = new Uint8Array(SIDE * SIDE);
  const tex = new T.DataTexture(values, SIDE, SIDE, T.RedFormat);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  const uniforms = {
    nearShade: { value: tex },
    nearArea: { value: new T.Vector3(0, 0, 0) },
  };
  const scale = SIDE / SPAN;
  let cx = Infinity,
    cz = Infinity;
  return {
    uniforms,
    update(p, active = true) {
      if (!active) {
        uniforms.nearArea.value.z = 0;
        cx = Infinity;
        return;
      }
      if (Math.max(Math.abs(p.x - cx), Math.abs(p.z - cz)) < 11) return;
      cx = Math.round(p.x);
      cz = Math.round(p.z);
      uniforms.nearArea.value.set(cx, cz, SPAN);
      values.fill(0);
      const seen = new Set(),
        half = SPAN / 2;
      for (let i = Math.floor((cx - half) / CELL); i <= Math.floor((cx + half) / CELL); i++)
        for (let j = Math.floor((cz - half) / CELL); j <= Math.floor((cz + half) / CELL); j++)
          for (const o of cells.get(i + ":" + j) ?? []) {
            if (seen.has(o)) continue;
            seen.add(o);
            stamp(o);
          }
      tex.needsUpdate = true;
    },
    dispose: () => tex.dispose(),
  };
  function stamp(o) {
    const reach = o.round ? o.wide : o.near * 2.6,
      left = cx - SPAN / 2,
      top = cz - SPAN / 2;
    const x0 = Math.max(0, Math.floor((o.x - o.w - reach - left) * scale)),
      x1 = Math.min(SIDE - 1, Math.ceil((o.x + o.w + reach - left) * scale)),
      z0 = Math.max(0, Math.floor((o.z - o.d - reach - top) * scale)),
      z1 = Math.min(SIDE - 1, Math.ceil((o.z + o.d + reach - top) * scale));
    for (let j = z0; j <= z1; j++) {
      const dz = Math.abs(top + (j + 0.5) / scale - o.z);
      for (let i = x0; i <= x1; i++) {
        const dx = Math.abs(left + (i + 0.5) / scale - o.x);
        const gap = o.round
          ? Math.max(0, Math.hypot(dx, dz) - o.w)
          : Math.hypot(Math.max(0, dx - o.w), Math.max(0, dz - o.d));
        let v = gap > o.near * 2.6 ? 0 : o.power * (1 - gap / (o.near * 2.6)) ** 2.4;
        if (o.canopy && gap < o.wide) v = Math.max(v, o.canopy * (1 - gap / o.wide) ** 1.5);
        if (v <= 0) continue;
        const k = j * SIDE + i;
        values[k] = 255 - (255 - values[k]) * (1 - v);
      }
    }
  }
}
