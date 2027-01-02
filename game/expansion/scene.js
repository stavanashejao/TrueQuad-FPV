import { climateSystem } from "./climate.js";
import { bevel } from "../parks/organic.js";
import { finish } from "./finish.js";
import { streets, design } from "./places.js";
import * as T from "three";
import { vehicleContact } from "../parks/traffic.js";
const V = T.Vector3,
  tau = Math.PI * 2;
function generator(seed) {
  return () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function construct(model) {
  const { spec: s, ground: g, path } = model,
    {
      n,
      side,
      half: H,
      width: w,
      height: h,
      offset: o,
      approach: q,
      accent: ink,
      room,
      small,
      wide,
    } = s;
  const boxes = [],
    draw = [],
    rand = generator(s.seed),
    metal = 0x253748,
    light = 0xf6e4b8,
    concrete = 0x9d9c94,
    rock = n === 24 ? 0x27293b : n === 23 ? 0xb85f35 : 0x656570;
  const box = (
    x,
    y,
    z,
    a,
    b,
    c,
    color,
    solid = true,
    kind = "box",
    yaw = 0,
  ) => {
    draw.push([x, y, z, a, b, c, color, kind, yaw]);
    if (solid) boxes.push([x, y, z, a / 2, b / 2, c / 2]);
  };
  const tree = (x, y, z, l) => {
    box(
      x,
      y + l * 0.4,
      z,
      l * 0.085,
      l * 0.8,
      l * 0.085,
      0x614027,
      true,
      "trunk",
    );
    for (let j = 0; j < 3; j++)
      box(
        x + (rand() - 0.5) * l * 0.28,
        y + l * (0.65 + j * 0.11),
        z + (rand() - 0.5) * l * 0.28,
        l * 0.5,
        l * 0.39,
        l * 0.57,
        [0x246340, 0x569340, 0x8ab740][j],
        false,
        "leaf",
      );
  };
  const tower = (x, y, z, a, b, c, color) => {
    box(x, y + b / 2, z, a, b, c, color);
    for (let k = 2; k < b; k += Math.max(3.6, b / 16)) {
      for (const sign of [-1, 1])
        box(
          x,
          y + k,
          z + sign * c * 0.502,
          a * 0.87,
          1.12,
          0.14,
          n === 1 || n === 17 ? ink : 0x345568,
          false,
          "glass",
        );
    }
    box(x, y + b + 0.25, z, a + 0.4, 0.5, c + 0.4, metal);
    box(x, y + b + 1.3, z, a * 0.48, 2, c * 0.51, concrete);
  };
  const frame = (gap, i) => {
    const {
        p: { x, y, z },
        w: a,
        h: b,
        d,
      } = gap,
      t = small ? 0.15 : wide ? 0.68 : 0.37,
      wall =
        n >= 19 && n <= 24
          ? rock
          : room
            ? 0xe9d4b5
            : [metal, concrete, 0x8a533b][(i + n) % 3];
    const base = Math.min(y - b, g(x, z)),
      top = y + b;
    const organic = [5, 12, 19, 20, 21, 22, 23, 24, 25, 29].includes(n);
    for (const side of [-1, 1]) {
      box(
        x + side * (a + t * 0.5),
        (top + base) / 2,
        z,
        t,
        top - base,
        d * 2,
        organic ? design(n).a : wall,
        true,
        organic ? "stone" : "box",
      );
      if (organic) {
        for (let j = 0; j < 4; j++)
          box(
            x + side * (a + t * (1.9 - 0.25 * j)),
            base + ((top - base) * (j + 0.45)) / 4,
            z + (j % 2 ? 0.2 : -0.2) * d,
            t * (3.6 - 0.5 * j),
            (top - base) * 0.4,
            d * (3.1 - 0.3 * j),
            design(n).a,
            false,
            "stone",
          );
      }
      if ([1, 3, 6, 13, 16, 17, 28, 34, 36].includes(n))
        box(
          x + side * (a + t * 0.45),
          y,
          z,
          t * 0.76,
          b * 1.7,
          2 * d + 0.04,
          ink,
          false,
          "glass",
        );
    }
    box(
      x,
      top + t * 0.5,
      z,
      2 * a + 2 * t,
      t,
      d * 2,
      organic ? design(n).a : wall,
    );
    if ([1, 13, 16, 36].includes(n))
      box(
        x,
        top + t * 0.5,
        z,
        2 * a,
        t * 0.44,
        2 * d + 0.07,
        light,
        false,
        "glass",
      );
    if (y - b > g(x, z) + 0.03) box(x, y - b - t / 2, z, a * 2, t, d * 2, wall);
    if (n >= 19 && n <= 24) {
      for (let k = -2; k <= 2; k++)
        box(
          x + k * a * 0.4,
          top + t + a * 0.07,
          z,
          a * 0.62,
          a * (0.3 + rand() * 0.16),
          d * 2.6,
          n === 19 ? 0xd7eff8 : rock,
          true,
          "stone",
        );
    }
  };
  path.gaps.forEach(frame);
  for (const [i, d] of s.districts.entries()) {
    const { x, y, z } = d,
      m = x + o,
      far = z - q * 0.45;
    if (g(x, z) < y - 0.1)
      box(x, y - 0.29, z, o * 2 + w * 1.5, 0.58, q * 2.7, 0x6c5040);
    const surface = (x, z) => Math.max(y, g(x, z));
    if ([1, 2, 4, 13, 16, 17, 18, 26, 32, 36].includes(n))
      box(
        x,
        y + 0.014,
        z,
        w * 1.92,
        0.028,
        q * 2.18,
        [0x504e4b, 0xa89981, 0x76665f][n % 3],
        false,
      );
    if ([13, 16, 18, 36].includes(n))
      for (const k of [-1, 1])
        box(
          x + w * 0.85 * k,
          y + 0.04,
          z,
          0.1,
          0.03,
          q * 1.98,
          ink,
          false,
          "glass",
        );
    if (i < s.finds.length) {
      const p = path.secrets[i].p;

      box(m, p.y, far, w * 0.29, h * 0.24, w * 0.29, 0xffcd34, false, "gem");
      for (let j = 0; j < 3; j++)
        box(
          m - j * w * 0.24,
          p.y - h * 0.32,
          far + w * 0.6 + j * 0.24,
          0.17,
          0.17,
          0.17,
          0xffcd34,
          false,
          "glass",
        );
    }
    const b = side * 0.092,
      ax = x + b,
      az = z + q * 0.82,
      base = surface(ax, az),
      height = wide ? 15 : 8;
    if (room || n === 7) {
      const floor = n === 33 ? 3.45 : room ? 5.3 : 4.8;
      const width = small ? 4.5 : Math.min(b * 1.4, 18);
      for (let j = 0; j < (n === 33 ? 1 : 3); j++) {
        const Y = y + j * floor;
        box(
          x,
          Y + floor,
          z,
          width,
          0.26,
          q * 1.55,
          j === 0 ? 0xc1a687 : j === 1 ? 0x807d68 : 0x3d5760,
        );
        for (const sign of [-1, 1]) {
          box(
            x + sign * width * 0.5,
            Y + floor * 0.5,
            z,
            0.22,
            floor,
            q * 0.67,
            sign === 1 ? ink : light,
          );
          box(
            x + sign * width * 0.33,
            Y + 1,
            z + q * 0.72,
            width * 0.29,
            2,
            0.15,
            0x7e9eae,
          );
        }
        if (n === 35 || n === 33 || n === 7)
          for (let l = 0; l < 2; l++) {
            const X = x + width * 0.34,
              Z = z + (l - 0.5) * 1.98;
            box(X, Y + 0.78, Z, 1.36, 0.1, 0.72, 0x9d5535);
            for (const k of [-1, 1])
              box(X + k * 0.59, Y + 0.39, Z, 0.09, 0.78, 0.62, metal);
            box(X, Y + 1.15, Z - 0.21, 0.82, 0.58, 0.1, n === 35 ? metal : ink);
          }
        if (n === 34)
          box(
            x,
            Y + 2.4,
            z + q * 0.78,
            width * 0.7,
            0.55,
            0.35,
            ink,
            false,
            "glass",
          );
      }
      if (n === 33 || n === 35)
        for (let j = 0; j < 10; j++)
          box(
            x - w * 1.3,
            y + (floor * (j + 0.5)) / 10,
            z + q * 0.8 - 0.32 * j,
            0.81,
            0.25,
            0.32,
            0xb87c55,
          );
      if (n === 7) tree(ax, base, az, 6);
    } else if (n <= 5 || n === 9 || n === 26 || n === 27 || n === 29) {
      const bh =
        n === 2
          ? 56 + i * 9
          : n === 3
            ? 38 + i * 11
            : n === 1
              ? 27 + i * 4
              : n === 5
                ? 7
                : n === 26 || n === 29
                  ? 5
                  : 16;
      for (let j = 0; j < (wide ? 3 : 2); j++) {
        const xx = ax + (j - 1) * b * 0.48,
          zz = az + b * 0.17,
          hh = bh * (1 - j * 0.16);
        if (
          s.districts.some(
            (p) =>
              Math.abs(xx - p.x) < o + w + b * 0.22 &&
              Math.abs(zz - p.z) < q + b * 0.2,
          )
        )
          continue;
        tower(
          xx,
          g(xx, zz) - 0.4,
          zz,
          b * 0.39,
          hh,
          b * 0.35,
          [0x56637a, 0xcb714c, 0xe3bb82, 0x71978c, 0xb1c3ce][(n + i + j) % 5],
        );
        if (n === 3 || n === 2)
          for (let t = 0; t < 4; t++)
            box(
              xx,
              g(xx, zz) + hh + 4 * t + 2,
              zz,
              b * (0.32 - t * 0.06),
              4,
              b * (0.31 - t * 0.06),
              n === 3 ? 0xe8dcd2 : 0x576674,
            );
      }
      if (n === 1)
        for (let j = 0; j < 5; j++)
          box(
            m,
            y + 6 + j * 3.4,
            z,
            5,
            2.5,
            1,
            [ink, 0x47ecfc, 0xffbf39][j % 3],
            true,
            "glass",
          );
      if (n === 9 && i === 0)
        for (let j = 0; j < 48; j++)
          box(
            ax + Math.sin((j * tau) / 48) * 22,
            base + 26 + Math.cos((j * tau) / 48) * 22,
            z,
            3,
            3,
            2,
            j % 4 ? metal : 0xdd963f,
          );
      if ([5, 26, 27, 29].includes(n))
        for (let j = 0; j < 6; j++)
          tree(ax + j * 2, g(ax + j * 2, z), z, 6 + rand() * 4);
    } else if ([6, 8, 10, 11, 30, 32, 36].includes(n)) {
      const a = n === 10 ? 5 + i * 2 : n === 8 ? 5 : 2;
      for (let k = 0; k < a; k++) {
        const yy = y + 5 * k;
        for (let j of [-1, 1])
          box(ax + 5 * j, yy + 2.5, az, 0.6, 5, 0.6, metal);
        box(ax, yy + 5, az, 12, 0.4, 7, k % 2 ? ink : concrete);
        if ([11, 30].includes(n))
          for (let j = 0; j < 4; j++)
            box(
              ax + 12 + j * 3,
              yy + 1.4,
              az,
              2.64,
              2.8,
              11,
              [0xbc4027, 0x286c89, 0xf7ac31][(j + i) % 3],
            );
      }
      if (n === 8 || n === 10 || n === 30 || n === 11 || n === 6) {
        const hh = n === 8 ? 65 : a * 5 + 9;
        box(ax, base + hh / 2, z, 2, hh, 2, ink);
        box(ax - 8, base + hh, z, 32, 1.1, 1.3, ink);
        box(ax - 19, base + hh - 3, z, 0.24, 6, 0.24, metal);
        if (n === 8)
          for (let j = 0; j < 16; j++)
            box(
              ax + 12 * Math.sin((tau * j) / 16),
              base + 25,
              az + 12 * Math.cos((tau * j) / 16),
              4.7,
              50,
              4.7,
              concrete,
            );
      }
    } else if ((n >= 13 && n <= 18) || n === 28) {
      for (let k = 0; k < 5; k++)
        box(
          ax,
          base + k * 0.7,
          az + k * 1.7,
          14,
          0.68,
          1.75,
          k % 2 ? ink : concrete,
        );
      for (let k = 0; k < 10; k++)
        box(x + w + 1, y + 0.4, z + k, 1, 0.8, 0.99, k % 2 ? light : metal);
      box(ax, base + 7, az, 17, 0.45, 10, metal);
      for (let k of [-1, 1]) box(ax + 7 * k, base + 3.5, az, 0.5, 7, 0.5, ink);
    } else if (n === 31) {
      for (let k = -6; k <= 6; k++)
        box(ax + k * 4, base + 12, z + k * k * 0.32, 4, 25, 3, concrete);
    } else {
      for (let j = 0; j < 11; j++) {
        const xx = ax + (rand() - 0.5) * b * 0.68,
          zz = az + rand() * b * 0.35,
          Y = g(xx, zz);
        if (Y < 0) continue;
        if ([19, 23, 24].includes(n)) {
          const r = 5 + rand() * 10,
            low = Math.min(g(xx - r * 0.4, zz), g(xx + r * 0.4, zz), g(xx, zz - r * 0.4), g(xx, zz + r * 0.4));
          if (Y - low > r * 0.25) continue;
          box(
            xx,
            low + r * 0.12,
            zz,
            r,
            r * 0.52,
            r * 0.84,
            n === 19 ? 0xd6eefc : rock,
            true,
            "stone",
          );
        } else tree(xx, Y, zz, (n === 22 ? 18 : 6) + rand() * 9);
      }
      if (n === 25)
        for (let j = 0; j < 16; j++)
          box(
            m + Math.cos((j * tau) / 16) * 3,
            y + 0.6,
            z + Math.sin((j * tau) / 16) * 3,
            0.95,
            1.2,
            0.95,
            light,
          );
    }
  }
  for (const l of path.launches) {
    const { x, y, z } = l.p;
    if (y > g(x, z) + 0.1) box(x, y - 0.25, z, 4, 0.5, 4, metal);
    box(x, y + 0.015, z, small ? 1.4 : 4, 0.03, small ? 1.4 : 4, ink, false);
    box(x, y + 0.04, z, 0.23, 0.03, 1.2, light, false);
  }
  // Different silhouettes at the launch and each decision point. Everything
  // below uses the same half-extent contact grid as the original parks.
  function identity(d, i) {
    const { x, y, z } = d,
      L = w * 1.65,
      A = x + L,
      Z = z - q * 0.5;
    const pillar = (X, Z, H, W, C) => box(X, y + H / 2, Z, W, H, W, C);
    const lintel = (a, b, c, color) => box(x, y + h + a, z, b, 0.48, c, color);
    const booth = (X, Z, color) => {
      box(X, y + 1, Z, 3, 2, 2.5, color);
      box(X, y + 2.4, Z, 4, 0.28, 3, metal);
      box(X, y + 1.4, Z + 1.27, 2.65, 0.72, 0.12, 0x304358);
    };
    const sign = (X, Y, Z, W, B, color) => {
      box(X, Y, Z, W, B, 0.33, metal);
      for (let j = 0; j < 6; j++)
        box(
          X + W * (j - 2.5) * 0.148,
          Y,
          Z + 0.19,
          W * 0.105,
          B * (0.42 + 0.41 * rand()),
          0.06,
          color,
          false,
          "glass",
        );
    };
    const lane = (Y, color) => {
      lintel(Y, 6 * w, 6, color);
      for (let k of [-1, 1])
        box(x, y + h + Y + 0.54, z + k * 2.6, 6 * w, 0.8, 0.15, metal);
    };
    const wing = (levels, dx, color) => {
      for (let k = 0; k < levels; k++) {
        box(
          x + dx,
          y + 3 * k + 1.4,
          z + q * 0.28,
          w * 0.84,
          2.8,
          w * 1.95,
          color,
        );
        for (let side of [-1, 1])
          box(
            x + dx,
            y + 3 * k + 1.6,
            z + q * 0.28 + side * w,
            0.64 * w,
            1.14,
            0.2,
            0x284762,
          );
      }
    };
    switch (n) {
      case 1:
        lane(1, metal);
        for (let j = 0; j < 8; j++) {
          const X = x + L + 3,
            Z = z + q * (j / 8 - 0.25);
          pillar(X, Z, 14, 3.9, [0x21283b, 0x46344b][j % 2]);
          sign(
            X,
            4 + rand() * 10,
            Z + 2.2,
            3.4,
            3.5,
            [0xe72770, 0x50d5ff, 0xff711e][j % 3],
          );
          box(x + w + 0.88, y + 3, Z, 0.9, 0.9, 0.9, 0xf84826, false, "gem");
        }
        sign(x, y + h + 2, z + 3.1, 8, 1.63, 0xff2956);
        break;
      case 2:
        for (const t of [-1, 1]) {
          pillar(x + t * L, z, 39, 2, 0x844239);
          for (let k = 0; k < 11; k++)
            box(x + t * L, y + 35 - k * 2, z + k * 2, 1, 1.8, 2.2, metal);
        }
        lane(3, concrete);
        break;
      case 3:
        for (let k = 0; k < 15; k++)
          box(
            A + Math.sin(k * 0.22) * 6,
            y + 2 + k * 3,
            z,
            6 - k * 0.27,
            3,
            7,
            0xf9f0dd,
          );
        for (let j = 0; j < 4; j++)
          lintel(1 + j, 3 * w - j * 2, 4 - j * 0.68, light);
        break;
      case 4:
        lane(2, concrete);
        for (let j = 0; j < 6; j++) {
          const Z = z + j * 4;
          box(
            A,
            y + 2.6,
            Z,
            5,
            0.3,
            3.8,
            [0xff6131, 0x43b2bd, 0xf3c333][j % 3],
          );
          box(A, y + 0.6, Z, 4, 1.2, 3, 0x855538);
        }
        break;
      case 5:
        for (let j = 0; j < 5; j++) {
          const X = A + 13 + 3 * j;
          box(
            X,
            y + 1 + j,
            Z,
            3,
            4 + 2 * j,
            9,
            [0xe55539, 0xf1bb26, 0x36b2bc, 0xbf6399, 0x92c849][j],
          );
          box(X, y + 3.2 + j * 2, Z, 3.2, 0.23, 10, light);
        }
        break;
      case 6:
      case 8:
      case 10:
        for (const k of [-1, 1]) {
          for (let j = 0; j < 5; j++)
            pillar(x + k * (w + 1), z + j * 3, h + 6, 1, concrete);
          for (let j = 0; j < 5; j++)
            box(
              x,
              y + h + 1,
              z + j * 3,
              w * 2 + 5,
              0.48,
              0.7,
              n === 6 ? 0xba5935 : ink,
            );
        }
        if (n === 10)
          for (let k = 0; k < 9; k++)
            lintel(6 + k * 4, w * 3, 11, k % 2 ? metal : concrete);
        break;
      case 7:
        lintel(0.47, 5, 1, 0x76432e);
        for (let j = 0; j < 4; j++)
          lintel(0.7 + j * 0.24, 5 - j, 1.1, 0x63382e);
        break;
      case 9:
        wing(6, L, concrete);
        tree(A + 4, baseAt(A + 4, Z), Z, 10);
        break;
      case 11:
      case 30:
        for (let j = 0; j < 3; j++) {
          box(
            A,
            y + 1.4 + j * 2.8,
            z + 4,
            3,
            2.8,
            12,
            [0xb84521, 0x257482, light][j],
          );
          for (let t = 0; t < 10; t++)
            box(
              A - 1.55,
              y + 1.4 + j * 2.8,
              z + t,
              0.12,
              2.63,
              0.25,
              metal,
              false,
            );
        }
        if (n === 11)
          for (let t = 0; t < 7; t++)
            box(x, y + h + 1, z + t, 9, 0.7, 0.98, 0xf0a912);
        break;
      case 12:
      case 21:
      case 22:
      case 29:
        for (let j = 0; j < 6; j++) {
          const X = A + j * 1.63;
          tree(X, baseAt(X, z + j), z + j, 7 + (j % 3) * 3);
        }
        for (let j = 0; j < 6; j++)
          lintel(
            1 + j * 0.5,
            3 * w - j * 1.7,
            5 - j * 0.6,
            n === 29 ? 0xad4025 : 0x927243,
          );
        break;
      case 13:
      case 14:
      case 15:
      case 16:
      case 17:
      case 18:
      case 28:
      case 36:
        for (let j = 0; j < 10; j++) {
          const Z = z + q * (0.75 - j * 0.09);
          box(
            x + w + 1.4,
            y + 0.61,
            Z,
            1.2,
            1.2,
            q * 0.084,
            (j + i) % 2 ? ink : light,
          );
          if (n === 16 || n === 18 || n === 17)
            box(
              x - w - 1.4,
              y + 0.55,
              Z,
              1.2,
              1.1,
              q * 0.084,
              j % 2 ? metal : light,
            );
        }
        if (n === 17) for (let j = 0; j < 4; j++) tree(A + 4, y, z + 6 * j, 15);
        if (n === 15 || n === 28)
          for (let j = 0; j < 8; j++)
            box(A, y + 0.18 * j, z + j, 4, 0.48 + 0.36 * j, 1, 0x884a2a);
        if (n === 14) booth(A, Z, ink);
        if (n === 18) lane(1, metal);
        if (n === 13 || n === 16)
          for (let j = 0; j < 12; j++)
            box(
              x + (j - 5.5),
              y + h + 1,
              z + 3,
              1,
              1.7,
              0.2,
              j % 2 ? 0xf1eee6 : metal,
            );
        if (n === 36)
          for (let j = 0; j < 7; j++) {
            pillar(A + j * 3, z, 3 + j, 1.1, ink);
            pillar(A + j * 3, z + 9, 3 + j, 1.1, metal);
          }
        sign(x, y + h + 2.8, z + 3, w * 2, 1.86, ink);
        break;
      case 19:
      case 20:
        for (const side of [-1, 1]) {
          const X = x + side * L;
          pillar(X, z, 21, 1.3, 0x515962);
          for (let j = 0; j < 9; j++)
            box(X, y + 14 - j, z + j, 1.7, 0.63, 0.34, j % 2 ? ink : light);
        }
        lintel(13, 7 * w, 0.35, metal);
        break;
      case 23:
      case 24:
        for (let k = 0; k < 10; k++) {
          const H = 8 + Math.sin(k * 0.57) * 6 + rand() * 4;
          box(
            A + k * 1.8,
            y + H * 0.5,
            z + Math.sin(k) * 1.3,
            2,
            H,
            7,
            n === 24 ? 0x37354a : [0xd28544, 0xb45934][k % 2],
          );
        }
        break;
      case 25:
        for (let k = 0; k < 22; k++)
          box(
            x + 5 * Math.cos(k * 0.15),
            y + h + 1 + Math.sin(k * 0.15) * 3,
            z,
            1.8,
            1.8,
            1.8,
            [ink, 0xffe132, 0x3e9e5c][k % 3],
            false,
            "gem",
          );
        for (let j = 0; j < 5; j++) tree(A + 3, y, z + 4 * j, 6);
        break;
      case 26:
      case 27:
        wing(2, L + 0.4, n === 27 ? 0x9e4834 : 0xbca178);
        lintel(0.6, w * 3.1, 7, n === 27 ? 0x942e22 : light);
        break;
      case 31:
        lane(9, concrete);
        for (let j = 0; j < 8; j++) {
          pillar(A + 3 * j, z + j, 28 - j * 2, 3, 0xb8ada2);
        }
        break;
      case 32:
        lane(1, 0x8f4f31);
        for (let j = 0; j < 9; j++) {
          pillar(A, z + 3 * j, 6, 0.4, metal);
          box(A, y + 6, z + 3 * j, 7, 0.3, 3.2, ink);
        }
        break;
      case 33:
      case 34:
      case 35:
        sign(x, y + h + 0.46, z + 1.7, 2.4, 0.48, ink);
        break;
    }
  }
  function baseAt(x, z) {
    return g(x, z);
  }
  s.districts.forEach(identity);
  streets(model, box, generator(s.seed + 17));
  return { draw, boxes };
}
function motion(scene, model, rate, enabled, climate) {
  const { spec: s, ground: g } = model,
    { half: H, n, actor, accent } = s;
  const train = ["train", "freight"].includes(actor),
    boat = ["yacht", "speedboat"].includes(actor),
    fixed = ["fan", "blind", "lift", "crane", "lantern"].includes(actor);
  // Precomputed clear loops. Local centre, radii and harmonic offsets in half-widths.
  const [cx, cz, rx, rz, hx, hz] = [
    [0.275369, 0.153836, 0.347736, 0.107727, 0.016, 0.013],
    [-0.386016, 0.539408, 0.269897, 0.172046, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.404414, -0.346315, 0.39228, 0.166842, 0.053, 0.048],
    [0.101415, -0.066738, 0.655988, 0.573952, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [-0.097426, -0.126983, 0.640449, 0.585018, 0.053, 0.048],
    [0.117478, -0.015962, 0.657119, 0.585899, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [-0.522528, 0.085054, 0.201936, 0.589999, 0.053, 0.048],
    [0.153195, 0.060526, 0.655536, 0.589501, 0.053, 0.048],
    [0.094908, 0.042783, 0.613995, 0.521648, 0.053, 0.048],
    [0.038193, -0.155347, 0.654531, 0.491497, 0.053, 0.048],
    [-0.246789, 0.030887, 0.285045, 0.243374, 0.053, 0.048],
    [-0.245134, -0.034375, 0.285147, 0.205075, 0.053, 0.048],
    [-0.11501, -0.13094, 0.643656, 0.578542, 0.053, 0.048],
    [0.412698, 0.143207, 0.216983, 0.572277, 0.053, 0.048],
    [0.153195, 0.060526, 0.655536, 0.589501, 0.053, 0.048],
    [-0.031226, 0.002155, 0.489571, 0.555818, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.153195, 0.060526, 0.655536, 0.589501, 0.053, 0.048],
    [0.265218, -0.063347, 0.542561, 0.583521, 0.053, 0.048],
    [0.153195, 0.060526, 0.655536, 0.589501, 0.053, 0.048],
    [0.43195, -0.18445, 0.312427, 0.277699, 0.053, 0.048],
    [-0.255459, -0.56679, 0.440001, 0.134693, 0.016, 0.013],
    [-0.233404, -0.318343, 0.50657, 0.088543, 0.016, 0.013],
    [-0.417817, 0.43704, 0.121238, 0.106344, 0.016, 0.013],
    [-0.372073, 0.07337, 0.260815, 0.377416, 0.016, 0.013],
    [-0.277519, -0.00498, 0.520019, 0.552383, 0.053, 0.048],
    [-0.007639, 0.09931, 0.643899, 0.589164, 0.053, 0.048],
    [0.126797, -0.086723, 0.651667, 0.589925, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.0, 0.13, 0.43, 0.59, 0.053, 0.048],
    [0.141871, 0.083553, 0.298389, 0.260022, 0.053, 0.048],
  ][n - 1];
  const airborne = actor === "bird" || actor === "cabin";
  const altitude = (x, z) =>
    boat ? 0.3 : g(x, z) + (train ? 9 : airborne ? 22 : 0.12);
  const route = new T.CatmullRomCurve3(
    Array.from({ length: 128 }, (_, i) => {
      const a = (tau * i) / 128;
      const x =
        H *
        (boat
          ? 0.55 * Math.sin(a)
          : cx + rx * Math.sin(a) + hx * Math.sin(3 * a + n));
      const z =
        H *
        (boat
          ? 0.86 + 0.055 * Math.cos(a)
          : cz + rz * Math.cos(a) + hz * Math.sin(n + 4 * a));
      return new V(x, altitude(x, z), z);
    }),
    true,
  );
  route.arcLengthDivisions = 512;
  const length = route.getLength(),
    count = train ? 4 : [13, 15, 16, 17, 18, 20, 32].includes(n) ? 2 : 1;
  const speed =
    rate *
    (actor === "runner"
      ? 2
      : boat || actor === "BMX"
        ? 7
        : s.room
          ? 1
          : train
            ? 14
            : 16);
  const lead = [],
    colors = [];
  if (enabled)
    for (let k = 0; k < count; k++) {
      const body = [],
        a = {
          id: k ? "tail" + k : "lead",
          body,
          x: 0,
          z: 0,
          y: 0,
          rx: H,
          rz: H,
          height: fixed || actor === "bird" ? 0 : 1,
          position: new V(),
          velocity: new V(),
          spin: 0,
        };
      function part(x, y, z, w, h, d, color) {
        colors.push(color);
        body.push([x, y, z, w, h, d]);
      }
      if (fixed || actor === "bird") {
        part(0, 0, 0, actor === "fan" ? 2 : 1, 0.14, 0.29, accent);
        part(0, 0, 0, 0.3, 0.22, 0.87, 0xffdb45);
      } else if (["bike", "BMX", "cycle", "runner"].includes(actor)) {
        part(0, 0.65, 0, 0.36, 0.4, 1.3, accent);
        part(0, 1.2, 0, 0.5, 0.8, 0.42, 0x142943);
        part(0, 1.77, 0, 0.35, 0.36, 0.36, 0xffda73);
        for (const d of [-1, 1])
          part(0, 0.32, d * 0.69, 0.2, 0.64, 0.56, 0x20232a);
      } else {
        const l = train ? 10 : boat ? 7 : actor === "truck" ? 6 : 4;
        part(0, 0.65, 0, train ? 2.9 : 2, 1, l, k ? 0xede3c4 : accent);
        part(
          0,
          1.44,
          0,
          train ? 2.7 : 1.62,
          train ? 1.3 : 0.72,
          l * (train ? 0.96 : 0.55),
          0x244052,
        );
        for (const sign of [-1, 1])
          part(sign * 0.67, 0.79, l / 2, 0.41, 0.19, 0.15, 0xffe194);
      }
      if (
        !fixed &&
        actor !== "bird" &&
        !["bike", "BMX", "cycle", "runner"].includes(actor)
      ) {
        const l = body[0][5];
        for (const sign of [-1, 1]) {
          if (!boat)
            for (const axle of [-1, 1])
              part(
                sign * (train ? 1.35 : 0.94),
                0.3,
                axle * l * 0.32,
                0.28,
                0.6,
                0.65,
                0x171c22,
              );
          if (train)
            for (let i = 0; i < 6; i++)
              part(
                sign * 1.36,
                1.52,
                -4 + i * 1.55,
                0.045,
                0.64,
                1.23,
                0xbadae9,
              );
          if (boat) part(sign * 0.91, 1.33, 0, 0.07, 0.06, l * 0.9, 0xf3eedb);
          part(sign * 0.66, 0.86, -l / 2, 0.36, 0.19, 0.1, 0xd12226);
        }
        part(
          0,
          train ? 2.13 : 1.82,
          0,
          train ? 2.8 : 1.65,
          0.11,
          l * (train ? 0.97 : 0.53),
          k ? 0xede3c4 : accent,
        );
      }
      const dir = new V(),
        anchor = s.districts[1];
      a.pose = (t) => {
        if (t === a.last) return a;
        a.last = t;
        const u = ((speed * t - k * (train ? 11 : 13)) / length + 1) % 1;
        // Avoid the two temporary vectors allocated by Curve.getTangentAt per tick.
        route.getPointAt(u, a.position);
        route
          .getPointAt((u + 0.0001) % 1, dir)
          .sub(a.position)
          .normalize();
        if (!airborne) a.position.y = altitude(a.position.x, a.position.z);
        a.velocity.copy(dir).multiplyScalar(speed);
        let angle = Math.atan2(dir.x, dir.z);
        if (fixed) {
          const dy = actor === "fan" ? 0 : Math.sin(t) * 1.1;
          a.position.set(
            anchor.x,
            anchor.y + s.height * 0.66 + dy * (s.small ? 0.3 : 0.72),
            anchor.z + s.approach * 0.63,
          );
          a.velocity.set(
            0,
            actor === "fan" ? 0 : Math.cos(t) * 1.1 * (s.small ? 0.3 : 0.72),
            0,
          );
          angle = t * (actor === "fan" ? 3 : 0.33);
          a.spin = actor === "fan" ? 3 : 0.33;
        }
        if (n === 13 || n === 17) angle += 0.34 * Math.sin(u * tau * 5);
        if (n === 15 || n === 28) {
          const dt = (t + k * 1.2) % 7;
          if (dt < 1.3) {
            a.position.y += 4.905 * dt * (1.3 - dt);
            a.velocity.y += 4.905 * (1.3 - 2 * dt);
          }
        }
        a.angle = angle;
        a.cos = Math.cos(angle);
        a.sin = Math.sin(angle);
        a.y = a.position.y;
        return a;
      };
      // Local sphere encloses every corner of every oriented body piece.
      a.radius = Math.max(
        ...body.map(([x, y, z, w, h, d]) =>
          Math.hypot(
            Math.abs(x) + w / 2,
            Math.abs(y) + h / 2,
            Math.abs(z) + d / 2,
          ),
        ),
      );
      lead.push(a.pose(0));
    }
  // The contact solver owns the pose. Stream the same transforms for
  // every car, window, wheel and lamp in a single draw per pass.
  let fleet;
  const transform = new T.Matrix4();
  const bound = new T.Sphere();
  let drawnAt;
  function draw(time) {
    if (!fleet) return;
    for (const a of lead) a.pose(time);
    if (time === drawnAt) return;
    drawnAt = time;
    fleet.boundingSphere.makeEmpty();
    let i = 0;
    for (const a of lead) {
      fleet.boundingSphere.union(bound.set(a.position, a.radius));
      const { cos: c, sin: r, position: p } = a;
      for (const [x, y, z, w, h, d] of a.body) {
        transform.set(
          c * w,
          0,
          r * d,
          p.x + c * x + r * z,
          0,
          h,
          0,
          p.y + y,
          -r * w,
          0,
          c * d,
          p.z - r * x + c * z,
          0,
          0,
          0,
          1,
        );
        fleet.setMatrixAt(i++, transform);
      }
    }
    fleet.instanceMatrix.needsUpdate = true;
  }
  if (colors.length) {
    const shell = bevel(0.085);
    const paint = new T.MeshPhysicalMaterial({
      roughness: 0.4,
      metalness: 0.16,
      clearcoat: 0.65,
      clearcoatRoughness: 0.18,
    });
    const lamps = colors.map((c) => (c === 0xffe194 || c === 0xd12226 ? 1 : 0));
    shell.setAttribute(
      "lamp",
      new T.InstancedBufferAttribute(new Uint8Array(lamps), 1),
    );
    paint.onBeforeCompile = (shader) => {
      shader.uniforms.dusk = climate.dusk;
      shader.vertexShader =
        "attribute float lamp; varying float lightMask;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nlightMask=lamp;",
        );
      shader.fragmentShader =
        "uniform float dusk; varying float lightMask;\n" +
        shader.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*lightMask*(.16+4.*dusk);",
        );
    };
    fleet = new T.InstancedMesh(shell, paint, colors.length);
    fleet.name = "Moving fleet";
    fleet.instanceMatrix.setUsage(T.DynamicDrawUsage);
    colors.forEach((color, i) => fleet.setColorAt(i, new T.Color(color)));
    fleet.castShadow = fleet.receiveShadow = true;
    // A cached spawn sphere would cull actors later on the loop.
    fleet.boundingSphere = new T.Sphere();
    draw(0);
    scene.add(fleet);
  }
  if (!fixed && !boat && actor !== "bird" && actor !== "cabin") {
    const road = new T.BufferGeometry(),
      points = [],
      uv = [],
      indices = [],
      dir = new V(),
      p = new V();
    for (let i = 0; i <= 256; i++) {
      route.getPointAt(i / 256, p);
      route.getTangentAt(i / 256, dir);
      for (const side of [-1, 1])
        points.push(
          p.x + side * dir.z * (train ? 2 : 4),
          altitude(p.x, p.z) - 0.06,
          p.z - side * dir.x * (train ? 2 : 4),
        );
      uv.push(0, (i * length) / 2048, 1, (i * length) / 2048);
      const j = i * 2;
      if (i) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
    }
    road.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    road.setIndex(indices);
    road.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    const roadMat = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.89,
    });
    road.computeVertexNormals();
    const asphalt = !train && ![14, 15, 29].includes(n) && climate.roadPbr;
    roadMat.onBeforeCompile = (sh) => {
      sh.vertexShader =
        "varying vec2 strip;\n" +
        sh.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nstrip=uv;",
        );
      Object.assign(sh.uniforms, climate);
      sh.fragmentShader =
        (asphalt
          ? "uniform sampler2D roadTex,roadPbr;uniform float roadReady;\n"
          : "") +
        "uniform float rainfall;varying vec2 strip;\n" +
        sh.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
        float x=abs(strip.x-.5),f=fract(strip.y);
        float dx=max(.001,.6*fwidth(strip.x)),dy=max(.002,.6*fwidth(strip.y));
        float wear=sin(strip.y*.74+sin(strip.x*16.+strip.y*.82))*.5+.5;
        float wet=rainfall*(.42+.58*wear);
        float tyre=1.-smoothstep(.012,.037+dx,abs(abs(x-.24)-.088));
        float edge=1.-smoothstep(.009-dx,.009+dx,abs(x-.457));
        float centre=(1.-smoothstep(.011-dx,.011+dx,x))*(1.-smoothstep(.23-dy,.23+dy,abs(f-.25)));
        ${train ? "diffuseColor.rgb=mix(mix(vec3(.065),vec3(.14,.077,.035),1.-smoothstep(.16-dy*10.,.16+dy*10.,abs(fract(f*10.)-.2))),vec3(.48),1.-smoothstep(.018-dx,.018+dx,abs(x-.18)));" : [14, 15, 29].includes(n) ? "diffuseColor.rgb=vec3(.36,.14,.055);" : "diffuseColor.rgb=mix(vec3(.059,.067,.078),vec3(.89,.83,.66),max(edge,centre)*(.88+.12*wear)*(1.-smoothstep(.012,.05,dx)));"}
        vec3 roadData=vec3(.5,.5,.88);
        ${
          asphalt
            ? `vec2 pavement=strip*vec2(2.,1.);
        roadData=mix(roadData,texture2D(roadPbr,pavement).rgb,roadReady);
        vec3 stone=texture2D(roadTex,pavement).rgb;
        diffuseColor.rgb*=mix(vec3(1.),clamp(.51+stone*7.,.55,1.56),roadReady*(1.-max(edge,centre)));`
            : ""
        }
        vec2 grit=floor(strip*447.);
        float grain=fract(sin(dot(grit,vec2(125.21,78.43)))*2772.);
        diffuseColor.rgb*=(.93+.07*wear-.23*wet-.25*tyre*(1.-smoothstep(.01,.055,dx)))+(.26*grain-.13)*(1.-smoothstep(.0003,.0024,dx));`,
          )
          .replace(
            "#include <roughnessmap_fragment>",
            "#include <roughnessmap_fragment>\nroughnessFactor=mix(roadData.b,.14,wet);",
          )
          .replace(
            "#include <normal_fragment_maps>",
            `#include <normal_fragment_maps>
             vec3 grainSlope=mat3(viewMatrix)*vec3(roadData.x-.5,0.,.5-roadData.y);
             normal=normalize(normal+grainSlope*(1.-wet)*.53);`,
          );
    };
    roadMat.customProgramCacheKey = () => "track" + n;
    const strip = new T.Mesh(road, roadMat);
    strip.receiveShadow = true;
    scene.add(strip);
  }
  return {
    actors: lead,
    subjects: { lead: lead[0], tail: lead.at(-1) },
    probe: (p, r, t, info) => vehicleContact(lead, p, r, t, info),
    draw,
  };
}
export function scenery(scene, model, light, options = {}) {
  const { spec: s, path, ground: g } = model,
    { n, half: H, accent: ink } = s,
    night = light === 3;
  const theme = design(n);
  const { boxes, draw } = construct(model),
    sky = new T.Color(
      [0xffdcb6, 0xfca376, 0x88d6ff, 0x17284b][light] ?? 0x88d6ff,
    );
  scene.background = sky;
  scene.fog = new T.FogExp2(sky, 0.56 / Math.max(110, H));
  const sun = new T.DirectionalLight(
    night ? 0x9caaff : 0xffdfb0,
    night ? 1 : 2.2,
  );
  sun.position.set(-0.6, light === 2 ? 1.2 : 0.56, 0.39);
  const ambient = new T.HemisphereLight(
    night ? 0x91adff : 0xe0f4ff,
    0xada4ac,
    night ? 1 : 1.68,
  );
  scene.add(sun, ambient);
  // A camera-centred hemisphere keeps the horizon stable even in a vertical dive.
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 32, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        cover: { value: 0 },
        day: { value: 1 },
        drift: { value: 0 },
        horizon: { value: sky },
        zenith: {
          value: new T.Color([0x4387bc, 0x534778, 0x1766bb, 0x050c24][light]),
        },
        solar: { value: sun.position.clone().normalize() },
        lightColor: { value: new T.Color(night ? 0xa7ceff : 0xffefbe) },
      },
      vertexShader: `varying vec3 ray;
   void main(){ray=position;gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;}`,
      fragmentShader: `varying vec3 ray;uniform float cover,day,drift;uniform vec3 horizon,zenith,solar,lightColor;
   void main(){
    vec3 d=normalize(ray);
    float a=max(dot(solar,d),0.);
    vec3 col=mix(horizon,zenith,sqrt(clamp(d.y*1.4,0.,1.)));
    col+=lightColor*(.18*pow(a,16.)+.35*pow(a,320.)+smoothstep(.9991,.9994,a));
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = 800;
  scene.add(dome);

  const resolution = g.heights.every((h) => h === g.heights[0]) ? 8 : g.N;
  const land = new T.PlaneGeometry(
    2 * H,
    2 * H,
    resolution,
    resolution,
  ).rotateX(-Math.PI / 2);
  const pos = land.attributes.position,
    colors = [];
  const sand = new T.Color(0xb7a66c),
    snow = new T.Color(0xf6fcff);
  for (let j = 0; j < pos.count; j++) {
    const y = g.heights[j];
    pos.setY(j, y);
    const c = new T.Color(theme.c);
    if (s.water) c.lerp(sand, 1 - T.MathUtils.smoothstep(y, -1.5, 1.2));
    if (n === 19) c.lerp(snow, T.MathUtils.smoothstep(y, 48, 81));
    c.multiplyScalar(
      0.94 + 0.09 * Math.sin(j * 713 + n) + 0.06 * Math.cos(pos.getZ(j) * 0.09),
    );
    colors.push(c.r, c.g, c.b);
  }
  land.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  land.computeVertexNormals();

  const details = finish(
    scene,
    s,
    light,
    sky,
    land,
    dome,
    draw,
    generator(s.seed),
    options,
    g,
  );
  const climate = climateSystem(
    scene,
    s,
    g,
    theme,
    light,
    options,
    sky,
    sun,
    ambient,
    dome,
    details,
    path.launches,
  );
  const { leaf, matrix } = details;
  const weather = { x: 0, z: 0 };
  const motifs = {
    rain: ["Rain curtain", 0x9dc7e2, 0.025, 0.78],
    paper: ["Newsprint gust", 0xeee0c9, 0.29, 0.08],
    gull: ["Gulls banking", 0xfff8ee, 0.75, 0.1],
    kite: ["Festival kites", 0xff3e25, 0.52, 0.68],
    dust: ["Dust devil", 0xc99261, 0.25, 0.16],
    leaf: ["Leaf spiral", n === 25 ? 0xffc6cb : 0x9eb956, 0.19, 0.07],
    spark: ["Welding sparks", 0xffb331, 0.047, 0.17],
    smoke: ["Drifting smoke", 0xafacaa, 0.62, 0.86],
    flag: ["Pennant run", theme.b, 0.51, 0.3],
    snow: ["Snow squall", 0xeefaff, 0.11, 0.11],
    mist: ["Spillway spray", 0x8cd0eb, 0.18, 0.3],
  };
  const events =
    options.events === false
      ? []
      : [0, 1].map((i) => {
          const anchor = path.destinations[i + 1].p.clone(),
            [title, color, size, height] = motifs[theme.event],
            name = s.districts[i + 1].name + " · " + title,
            period = 19 + i * 4;
          const mesh = new T.InstancedMesh(
            leaf,
            new T.MeshBasicMaterial({
              color,
              transparent: true,
              opacity: ["smoke", "mist", "dust"].includes(theme.event)
                ? 0.27
                : 0.92,
              depthWrite: false,
            }),
            18,
          );
          scene.add(mesh);
          mesh.frustumCulled = false;
          let shift = i * 9;
          const schedule = (t) => {
            const phase = (t + shift) % period;
            return {
              active: phase < 7,
              remaining: phase < 7 ? 7 - phase : period - phase,
              phase,
            };
          };
          return {
            key: s.id + "-" + i + "-event",
            anchor,
            name,
            site: s.districts[i + 1].name,
            schedule,
            replay(t) {
              shift = period - (t % period);
            },
            draw(t) {
              mesh.visible = schedule(t).active;
              if (!mesh.visible) return;
              const down = ["snow", "rain", "paper", "leaf"].includes(
                theme.event,
              );
              const phase = schedule(t).phase;
              for (let j = 0; j < 18; j++) {
                const age =
                  (phase * (theme.event === "rain" ? 1.6 : 0.34) + j * 0.618) %
                  1;
                const a = j * 2.4 + phase * (i ? 2 : -1);
                const r = (1 + age * 3) * (s.small ? 0.3 : 1);
                const k =
                  Math.min(1, phase * 3, 3 * (7 - phase)) *
                  Math.sin(age * Math.PI);
                mesh.setMatrixAt(
                  j,
                  matrix
                    .makeScale(k * size, k * height, k * size * 0.4)
                    .setPosition(
                      anchor.x + r * Math.sin(a) + weather.x * age * 0.4,
                      anchor.y +
                        (down ? 1 - age : age) * (s.small ? 1 : 6) +
                        Math.cos(a) * 0.36,
                      anchor.z + r * Math.cos(a) + weather.z * age * 0.4,
                    ),
                );
              }
              mesh.instanceMatrix.needsUpdate = true;
            },
          };
        });
  const life = motion(
    scene,
    model,
    options.speed || 1,
    options.traffic !== false,
    details.weather,
  );
  climate.adopt(scene);
  return {
    events,
    life,
    stuff: { boxes, blades: [] },
    world: {
      items: [],
      stones: [],
      crowns: details.crowns,
      ready: details.ready,
      dispose: climate.dispose,
      display: climate.display,
      reflect(renderer, cam, t, flag, state, scale) {
        details.wash.passing(s.room ? null : life.actors, cam.position);
        weather.x = state.wind?.x || 0;
        weather.z = state.wind?.z || 0;
        climate.update(renderer, cam, t, flag, state, scale);
      },
    },
  };
}
