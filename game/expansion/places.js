// Metre-scaled streetscapes. Descriptors are core assets, independent of installed layout revisions.
// facade, roof, ground, terrain, street type, skyline, local motion
const designs = [
  "281f4a ff3878 505066 asphalt arcade towers rain",
  "8d5644 42616c 716c64 asphalt brownstone towers paper",
  "e2c395 20b5db ffd397 sand sail towers gull",
  "cf7758 f5c53a 976443 soil market port kite",
  "f08a53 45adc5 8fc444 grass favela hills kite",
  "827d72 f59119 857e78 stone rubble works dust",
  "b19882 552a30 867548 grass estate hills leaf",
  "6d4031 ffa83a 544f49 stone refinery works spark",
  "8d9077 72735f 718349 grass flats hills leaf",
  "ad9e87 ffc037 96806a stone scaffold towers dust",
  "655343 d75628 b68851 soil wrecks works spark",
  "f6e3bc 1babab 8ccc73 grass resort ocean gull",
  "222839 ff3864 575867 asphalt paddock hills smoke",
  "c37b45 ffcc52 f3bc73 soil tent dunes dust",
  "894523 aef032 b57142 soil berm hills dust",
  "d6d5e5 e51b30 575761 asphalt pit towers flag",
  "615663 ea3831 718342 grass shrine hills leaf",
  "656379 90c7d1 525465 asphalt gantry towers paper",
  "99b2c1 e9f5ff d7e9ff stone glacier snow snow",
  "ad734d d91c23 a39377 stone stupa snow flag",
  "94723a 20bfa5 fce799 sand palms ocean gull",
  "26592c aed952 669739 grass jungle hills leaf",
  "a34022 ef8943 db7a49 soil mesa dunes dust",
  "363443 e84c17 55515d stone basalt snow spark",
  "308b64 ff73a4 96db50 grass blossom hills leaf",
  "fff1d9 c25336 9bcc5d grass cottages hills paper",
  "a85438 efe1bb 78ab59 grass college towers flag",
  "737d89 f066cc a9a7ac stone ramps towers paper",
  "ac5427 f0bc4f add056 grass barn hills leaf",
  "255e85 df5531 827c76 asphalt cargo port gull",
  "96989b 38ccdd 9a957d stone spillway hills mist",
  "673722 ffd14b 836953 soil depot works smoke",
  "eee5da bc7a41 e7c698 wood lounge room dust",
  "d8d1e4 ec2399 e6dfea tile atrium room paper",
  "537178 30bbb7 8b8f97 carpet desks room paper",
  "304456 28fbe7 82948c asphalt training hills flag",
].map((row) => {
  const [a, b, c, floor, style, sky, event] = row.split(" ");
  return {
    a: parseInt(a, 16),
    b: parseInt(b, 16),
    c: parseInt(c, 16),
    floor,
    style,
    sky,
    event,
  };
});
export const design = (n) => designs[n - 1];

// Reserve corridors for the directed circuits and all launch, gap and collectible approaches.
export function streets(model, box, random) {
  const { spec: s, path, ground } = model,
    { half: H, n, width: w, height: h, approach: q } = s;
  const { a, b, style, sky } = design(n),
    iron = 0x293740,
    cream = 0xffedcc;
  const lines = [];
  for (const r of s.races) {
    let p = { x: r.place.x, y: r.place.y, z: r.place.z + 58 };
    for (const t of r.gates) {
      lines.push([p, t]);
      p = t;
    }
  }
  function clear(x, y, z, W, U, D, local = false) {
    W = W / 2 + 0.85;
    U = U / 2 + 0.85;
    D = D / 2 + 0.85;
    if (!local)
      for (const d of s.districts)
        if (
          Math.abs(x - d.x) < W + s.offset + w * 0.8 &&
          Math.abs(z - d.z) < D + q * 1.13
        )
          return false;
    for (const [p, t] of lines) {
      if (y + U < Math.min(p.y, t.y) || y - U > Math.max(p.y, t.y)) continue;
      let near = 0,
        far = 1;
      for (const key of ["x", "z", "y"]) {
        const k = key === "x" ? x : key === "z" ? z : y,
          r = key === "x" ? W : key === "z" ? D : U;
        const v = t[key] - p[key] || 1e-9,
          lo = (k - r - p[key]) / v,
          hi = (k + r - p[key]) / v;
        near = Math.max(near, Math.min(lo, hi));
        far = Math.min(far, Math.max(lo, hi));
      }
      if (near <= far) return false;
    }
    return true;
  }
  function plant(x, y, z, L, pine = false) {
    if (!clear(x, y + L * 0.5, z, 0.45, L, 0.45)) return;
    box(
      x,
      y + 0.39 * L,
      z,
      0.038 * L,
      L * 0.78,
      0.038 * L,
      0x675039,
      true,
      "trunk",
    );
    const palm = [3, 4, 5, 12, 21, 29].includes(n);
    for (let j = 0; j < (palm ? 6 : 3); j++) {
      const u = j * 2.4 + L,
        span = palm ? 0.2 : 0.082;
      box(
        x + Math.cos(u) * span * L,
        y + L * (palm ? 0.79 + random() * 0.1 : 0.58 + j * 0.14),
        z + Math.sin(u) * span * L,
        L * (palm ? 0.46 : pine ? 0.46 - j * 0.08 : 0.47),
        L * (palm ? 0.085 : pine ? 0.54 : 0.36),
        L * (palm ? 0.15 : pine ? 0.46 - j * 0.08 : 0.46),
        n === 25
          ? [0xe993b0, 0xfaccd0, 0xeebaba][j]
          : [0x285138, 0x477737, 0x789b3d, 0x517629][(j + n) % 4],
        false,
        palm ? "palm" : pine ? "fir" : "leaf",
        palm ? -u : 0,
      );
    }
  }
  const forest = [
    "palms",
    "blossom",
    "jungle",
    "shrine",
    "estate",
    "glacier",
    "resort",
  ].includes(style);
  const rocky = [
    "mesa",
    "basalt",
    "berm",
    "glacier",
    "stupa",
    "spillway",
    "tent",
  ].includes(style);
  const city = sky === "towers" || [4, 5, 9, 26, 27, 29].includes(n);
  const count = s.room ? 85 : forest ? 590 : rocky ? 290 : city ? 245 : 155;
  for (let i = 0; i < count; i++) {
    const x = (random() * 2 - 1) * H,
      z = (random() * 2 - 1) * H,
      y = ground(x, z);
    if (y < 0.2) continue;
    const L = random();
    if (
      (forest && (!rocky || i % 2)) ||
      ([5, 9, 26, 27, 29].includes(n) && i % 3 === 0)
    ) {
      plant(x, y, z, 4 + (n === 22 ? 26 : 13) * L, [17, 19].includes(n));
      continue;
    }
    if (rocky) {
      const u = 1.6 + L * L * (n === 23 ? 15 : 10),
        // Seat it on the lowest ground under its footprint. Nothing stays on
        // a face too steep to hold it.
        low = Math.min(ground(x - u * 0.4, z), ground(x + u * 0.4, z), ground(x, z - u * 0.4), ground(x, z + u * 0.4)),
        // Fallen and bedded rock lies on its broad side, sunk into the ground.
        v = u * (0.48 + 0.3 * random());
      if (y - low > u * 0.28) continue;
      if (clear(x, low + v * 0.24, z, u, v, u))
        box(x, low + v * 0.24, z, u, v, u * (0.72 + 0.3 * random()), a, true, "stone");
      continue;
    }
    if (s.room) {
      const v = n === 33 ? 1.2 : n === 34 ? 3 : 1.65,
        dx = n === 34 ? 5 : 2;
      if (!clear(x, y + v * 0.5, z, dx, v, 1)) continue;
      box(x, y + v * 0.5, z, dx, v, 1, a);
      box(x, y + v, z, dx + 0.07, 0.12, 1.08, b, false);
      continue;
    }
    const X = city ? 10 + L * 16 : 6 + L * 6,
      Z = X * 0.73,
      Y = city
        ? n === 3
          ? 18 + L ** 2 * 147
          : n === 2
            ? 20 + L * 90
            : n === 1
              ? 10 + L * 55
              : n === 26 || n === 29
                ? 3 + L * 3
                : 5 + L * 22
        : 3 + L * 6;
    if (!clear(x, y + Y / 2, z, X, Y + 2, Z)) continue;
    const color = [a, 0x8d8784, 0xc9b59a, b, 0x868e94][i % 5];
    box(
      x,
      y + Y * 0.5 - 0.5,
      z,
      X,
      Y + 1,
      Z,
      color,
      true,
      city ? "facade" : "box",
    );
    if ([26, 29, 27].includes(n))
      box(x, y + Y + 1, z, X + 1, 2, Z + 1, b, false, "roof");
    else box(x, y + Y + 0.13, z, X + 0.4, 0.26, Z + 0.4, iron);
    if (n === 3 || n === 1)
      box(x, y + Y / 2, z + Z * 0.501, X * 0.05, Y, 0.14, b, false, "glass");
  }
  for (const [i, d] of s.districts.entries()) {
    const { x, y, z } = d;
    const unit = s.small ? 0.32 : s.room ? 0.52 : w / 5;
    function part(X, Y, Z, A, B, C, color, kind = "box", solid = true) {
      const X1 = x + X * unit,
        Y1 = y + Y * unit,
        Z1 = z + Z * unit;
      // Keep a clear centre, aim and shortcut. Thin relief is decorative.
      const W = A * unit,
        U = B * unit,
        D = C * unit;
      if (solid) {
        if (
          path.gaps.some(
            (g) =>
              Math.abs(X1 - g.p.x) < W / 2 + g.w + 0.28 &&
              Math.abs(Z1 - g.p.z) < D / 2 + g.d + 1.5 &&
              Math.abs(Y1 - g.p.y) < U / 2 + g.h + 0.45,
          )
        )
          return;
        if (
          path.secrets.some(
            (o) =>
              Math.abs(X1 - o.p.x) < W / 2 + 0.65 &&
              Math.abs(Z1 - o.p.z) < D / 2 + 0.65,
          )
        )
          return;
        if (Math.abs(X1 - x) < W / 2 + 1 && Math.abs(Z1 - z - q) < D / 2 + 1)
          return;
        // Test pads and race segments independently of the district exclusion.
        if (!clearRace(X1, Y1, Z1, W, U, D)) return;
      }
      box(X1, Y1, Z1, W, U, D, color, solid, kind);
      return true;
    }
    const trim = (...args) => part(...args, "glass", false);
    const post = (X, Z, Y = 8, c = iron) => part(X, Y / 2, Z, 0.36, Y, 0.36, c);
    const span = (Y, Z, W, C) => part(0, Y, Z, W, 0.4, 2, C);
    for (const side of [-1, 1]) {
      const X =
          side *
          ([2, 9, 10, 27].includes(n)
            ? (side < 0 ? 21 : 11) + (i % 3)
            : 9 + (i % 3)),
        v = side === 1 ? 1 : -1;
      switch (style) {
        case "arcade":
        case "market":
          for (let j = 0; j < 5; j++) {
            const t = 5 + j * 5;
            if (!part(X, 7, t, 5, 14, 4.8, j % 2 ? a : iron, "facade"))
              continue;
            part(X - 2 * v, 3, t, 4, 0.33, 4.8, j % 2 ? b : cream);
            if (style === "arcade") {
              trim(
                X - 2.65 * v,
                7,
                t,
                1,
                6,
                2.7,
                [b, 0x1cbaff, 0xffcd17][j % 3],
              );
              trim(X - 3 * v, 2, t, 1, 1, 1, b);
            } else if (part(X - 2.6 * v, 2, t, 1.2, 1.6, 3, b, "roof"))
              // A pole for each market parasol. Relief only, no collider.
              part(X - 2.6 * v, 0.75, t, 0.06, 1.5, 0.06, iron, "box", false);
          }
          break;
        case "brownstone":
        case "flats":
        case "college":
        case "scaffold":
          if (n !== 10 && !part(X, 8, 9, 6, 16, 18, a, "facade")) break;
          if (n === 10)
            for (const dx of [-2.8, 2.8])
              for (const dz of [1, 9, 17]) post(X + dx, dz, 36);
          for (let j = 0; j < (n === 10 ? 9 : 4); j++) {
            part(X, j * 4 + 4, 9, 7, 0.23, 19, b);

            if (n === 2) part(X - 3.5 * v, j * 4 + 2, 10, 1.3, 0.22, 5, iron);
          }
          if (n === 2) {
            part(X, 18, 7, 4, 4, 4, 0x8c5639, "tank");
            part(X, 20.5, 7, 5, 1.1, 5, iron, "roof");
          }
          if (n === 27)
            for (let j = 0; j < 6; j++) post(6.3 * v, j * 3, 7, cream);
          break;
        case "sail":
        case "resort":
        case "palms":
          for (let j = 0; j < 7; j++) {
            post(X, j * 4, 3 + (j % 2), a);
            if (
              !part(
                X,
                1.5,
                j * 4,
                2,
                2,
                3,
                [b, 0xe68c46, 0x368cb6, 0x35ab87][(i + j) % 4],
                "canopy",
              )
            )
              continue;
            for (const side of [-0.84, 0.84])
              for (const end of [-1.32, 1.32])
                part(
                  X + side,
                  0.25,
                  j * 4 + end,
                  0.12,
                  0.5,
                  0.12,
                  iron,
                  "box",
                  false,
                );
          }
          if (n === 3) {
            post(X, 0, 30);
            for (let j = 0; j < 9; j++)
              part(X, 7 + j * 2, 0, 8 - j * 0.7, 2, 6, cream);
          }
          if (n === 12) part(X, 5, 10, 7, 10, 18, a, "facade");
          break;
        case "favela":
        case "cottages":
        case "barn":
        case "estate":
          for (let j = 0; j < (n === 5 ? 4 : 2); j++) {
            const t = 2 + j * 12,
              H = n === 5 ? 5 + j * 3 : n === 7 ? 10 : 4;
            if (
              !part(
                X + v * 3,
                H * 0.5,
                t,
                9,
                H,
                9,
                [a, b, 0xef9864, 0x9bc4c0][(i + j) % 4],
                "facade",
              )
            )
              continue;
            part(X + v * 3, H + 1, t, 10, 2.3, 10, b, "roof");
          }
          if (n === 29)
            for (let j = 0; j < 12; j++)
              part(X, 0.45, 6 + j * 1.6, 5, 0.9, 0.42, 0xbd9b38);
          break;
        case "rubble":
        case "refinery":
        case "wrecks":
        case "cargo":
        case "depot":
          for (let j = 0; j < 5; j++) {
            const t = 3 + j * 5;
            if (n === 8) {
              part(X, 8, t, 4, 16, 4, 0x9c7762, "tank");
              trim(X, 13, t, 4.1, 0.32, 4.1, b);
            } else if (n === 11) {
              part(X, 0.65, t, 2.7, 1.3, 4.6, j % 2 ? a : b);
              part(X, 1.6, t, 2.5, 0.8, 2.8, iron);
            } else if (n === 30 || n === 32) {
              for (let k = 0; k < (n === 30 ? 1 + ((i + j) % 3) : 1); k++)
                part(
                  X,
                  1.6 + k * 3.2,
                  t,
                  6,
                  3.1,
                  4.9,
                  [a, b, 0x428376, 0xb38335][(i + k + j) % 4],
                  "cargo",
                );
            } else {
              post(X, t, 9);
              part(X, 7, t, 4, 1, 4, 0x998c7e);
              part(X, 1, t, 3, 2, 3, a, "stone");
            }
          }
          if (n === 32) part(X, 5.3, 12, 8, 0.35, 26, iron);
          break;
        case "tent":
        case "paddock":
        case "pit":
        case "berm":
        case "gantry":
        case "shrine":
        case "ramps":
        case "training":
          for (let j = 0; j < 9; j++) {
            const t = j * 3.5;
            if (n === 14)
              part(X, 2, t, 5, 4, 3.45, j % 2 ? cream : b, "canopy");
            else if (n === 28 || n === 15)
              part(
                X,
                0.2 + (j % 4) * 0.35,
                t,
                5,
                0.45 + (j % 4) * 0.7,
                3.48,
                n === 15 ? a : 0xaeaab8,
              );
            else if (n === 16)
              for (let k = 0; k < 5; k++)
                part(
                  X + k * v,
                  k * 0.8 + 0.4,
                  t,
                  1,
                  0.8 * (k + 1),
                  3.46,
                  k % 2 ? a : b,
                );
            else if (n === 17 && j % 3 === 0) {
              post(X, t, 9, b);
              part(X, 9, t, 6, 0.7, 1, b);
            } else {
              part(6 * v, 0.53, t, 1, 1, 3.42, j % 2 ? b : cream);
              if (j % 2 === 0) {
                post(X, t, n === 18 ? 10 : 6);
                trim(X, 5, t, 0.2, 2, 1.7, b);
              }
            }
          }
          if (n === 18 || n === 36) span(10, 12, 20, n === 18 ? 0x18865f : b);
          break;
        case "glacier":
        case "stupa":
        case "jungle":
        case "mesa":
        case "basalt":
        case "blossom":
        case "spillway":
          for (let j = 0; j < 8; j++) {
            const t = j * 3.6,
              L = 5 + random() * 9;
            if (n === 25 || n === 22 || n === 19) {
              const px = x + X * unit,
                pz = z + t * unit;
              if (clearRace(px, y + L / 2, pz, 0.4, L, 0.4)) {
                box(
                  px,
                  y + L * 0.35,
                  pz,
                  0.4,
                  L * 0.7,
                  0.4,
                  0x624531,
                  true,
                  "trunk",
                );
                for (let k = 0; k < 3; k++)
                  box(
                    px + Math.sin(j + k),
                    y + L * (0.61 + 0.14 * k),
                    pz + Math.cos(k),
                    5 - k,
                    L * 0.44,
                    5 - k,
                    n === 25
                      ? [0xe588a3, 0xffdae3, 0xba537e][k]
                      : n === 19
                        ? 0x254d40
                        : 0x307732,
                    false,
                    n === 19 ? "fir" : "leaf",
                  );
              }
            } else if (n === 20) {
              part(X, 2, t, 3, 4, 3, cream, "tank");
              part(X, 5, t, 3, 3, 3, 0xc99245, "roof");
            } else if (n === 31) part(X, 5 + j * 0.5, t, 6, 10 + j, 3.56, a);
            else
              // Canyon walls are piled ledges with a wide foot.
              for (let k = 0; k < 3; k++)
              part(
                X + v * (2.6 - 1.2 * k),
                L * (0.14 + 0.29 * k),
                t + (k - 1) * 0.7,
                11 - 2.6 * k,
                L * 0.42,
                7.5 - 1.2 * k,
                n === 24 ? a : j % 2 ? 0xdf8655 : a,
                "stone",
              );
          }
          break;
        case "lounge":
        case "atrium":
        case "desks":
          for (let j = 0; j < 4; j++) {
            const t = 2 + j * 3;
            if (n === 34) {
              part(X, 4, t, 4, 8, 2.96, a, "facade");
              trim(X - v * 2, 6, t, 0.25, 1, 2.8, b);
            } else {
              part(X, 1, t, 6, 2, 2.9, n === 33 ? b : a);
              part(X, 2.7, t, 4, 1.3, 0.35, iron);
              trim(X, 2.7, t + 0.2, 3.2, 1, 0.055, b);
            }
          }
          break;
      }
    }
  }
  function clearRace(x, y, z, W, U, D) {
    return clear(x, y, z, W, U, D, true);
  }
}
