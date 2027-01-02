import { flightWear } from "./garage/weathering.js";
import { glass } from "./garage/optics.js";
import * as T from "three";
import { softBox } from "./parks/figure.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { led as firmwareLED } from "./firmware/lights.js";
import { surface, carbonTone, darkTone } from "./garage/surfaces.js";
const pi = Math.PI;
// The mesh faces +Z locally and is turned by pi on the simulated body.
export function rotorPose(drone, s) {
  drone.userData.impacts?.update(s,drone);
  const lens = drone.userData.lens;
  if(lens && drone.userData.impacts) {
    lens.matrixAutoUpdate=false;
    lens.updateMatrix();
    if(s.detached?.[6])lens.matrix.premultiply(drone.userData.impacts.motion[6]);
    lens.matrixWorldNeedsUpdate=true;
    lens.frustumCulled=!s.detached;
  }
  const strip=drone.userData.strip;
  if (strip) {
    strip.visible=!(s.ledger?.led?.[0]>=1 || s.detached);
    if(!strip.visible && drone.userData.glow)drone.userData.glow.visible=false;
  }
  drone.userData.rotors.forEach((obj, j) => {
    const i = [2, 1, 3, 0][j],
      loss = s.damage[i];
    obj.rotation.y = s.rotorPhase[i];
    if(s.layout){
      obj.scale.x=Math.sign(s.layout.props[i])*Math.abs(obj.scale.x);
      obj.scale.y=(Math.abs(s.layout.props[i])===2?-1:1)*Math.abs(obj.scale.y);
    }
    obj.visible = loss < 1;
    obj.rotation.x = (s.motorDamage?.[i] || 0) * 0.54 + (s.practice?.shaft[i]??0)*.09*Math.sin(s.rotorPhase[i]);
    obj.position.y = 0.19 + Math.sin(obj.rotation.x) * 0.13;
    obj.material.opacity = 0.24 * (1 - loss) * Math.min(1, s.rps[i] / 60);
    for (const [k, blade] of obj.children.entries()) {
      const remain =
        1 - Math.min(1, Math.max(0, loss * obj.children.length - k));
      blade.visible = remain > 0;
      blade.scale.set(Math.sqrt(remain), 1, Math.sqrt(remain));
      blade.material.opacity = 0.88 - 0.57 * Math.min(1, s.rps[i] / 60);
      blade.material.color.setHex(
        remain < 0.94 ? 0xb2682f : drone.userData.accent,
      );
    }
  });
}
export function craft(c) {
  const drone = new T.Group(),
    parts = new Map(),
    dark = darkTone,
    carbon = carbonTone,
    metal = 0x9da3a9,
    film = 0x1b1d20,
    accent = c.accent ?? 0xff5015,
    led = c.led || 0;
  const base =
    c.base ??
    [
      "Freestyle",
      "Cinewhoop",
      "Long range",
      "Tiny whoop",
      "Toothpick",
      "Recreational race",
      "Large cruiser",
    ].indexOf(c.class);
  const tiny = base === 3,
    light = base === 4,
    racer = base === 5,
    large = base === 6,
    long = base === 2 || large,
    cine = base === 1;
  const compact = tiny || light,
    bottom = compact || racer;
  const spec = c.visual || {},
    wear = c.wear || {};
  const paint = spec.colors ?? {};
  const signature = paint.frame ?? accent;
  // The compact flight mesh has one material batch per finish. Mark the
  // per-part vertices before merging to isolate wear on matching colors.
  const impacts = c.liveWear ? flightWear() : null;
  if (impacts) drone.userData.impacts = impacts;
  let slot = 0;
  const lamps = [],
    lit = 0x1000000 + led;
  const carbonWidth =
    [0.22, 0.18, 0.157, 0.089, 0.095, 0.148, 0.142][base] ?? 0.2;
  const motorR =
    ([0.196, 0.188, 0.163, 0.161, 0.144, 0.19, 0.135][base] ?? 0.2) *
    (spec.motor ?? 1);
  drone.userData.base = base;
  const scar = 0xed934a,
    soot = 0x392525;
  const fracture = wear.frame?.[0] || 0;
  const motorLoss = wear.motor || [];
  const packSize = spec.pack ?? 1;
  const packColor = wear.pack?.[0] ? soot : (paint.pack ?? 0x263548);
  const copper = 0xc4682a;
  function lamp(x, y, z) {
    if (!led) return;
    lamps.push(x, y, z);
    box(x, y, z, 0.06, 0.026, 0.053, lit);
  }
  function wire(x, y, z, ex, ey, ez, r, col) {
    const v = new T.Vector3(ex - x, ey - y, ez - z);
    const g = new T.CylinderGeometry(r, r, v.length(), 8);
    g.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(
        new T.Vector3(0, 1, 0),
        v.normalize(),
      ),
    );
    add(g, col, (x + ex) / 2, (y + ey) / 2, (z + ez) / 2);
  }
  drone.userData.accent = paint.prop ?? accent;
  function add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    g.rotateX(rx);
    g.rotateY(ry);
    g.rotateZ(rz);
    g.translate(x, y, z);
    impacts?.tag(g, slot);
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(g);
  }
  function box(x, y, z, w, h, d, col, ry = 0, rx = 0, rz = 0) {
    const thin = Math.min(w, h, d);
    // Moulded and milled edges. The smallest fittings stay plain.
    add(
      thin > 0.05 ? softBox(w, h, d, Math.min(0.03, thin * 0.24)) : new T.BoxGeometry(w, h, d),
      col, x, y, z, rx, ry, rz,
    );
  }
  function tube(x, y, z, r, h, col, front = false, n = 32) {
    add(new T.CylinderGeometry(r, r, h, n), col, x, y, z, front ? pi / 2 : 0);
  }
  function ring(x, y, z, r, w, col) {
    add(new T.TorusGeometry(r, w, 6, 56), col, x, y, z, pi / 2);
  }
  let a = c.duct ? 0.99 : 1.08;
  for (let i of [-1, 1])
    for (let j of [-1, 1]) {
      let x = a * i * ((c.aspect ?? 1) + j * (c.sweep || 0)),
        z = a * j * Math.sqrt(2 - (c.aspect ?? 1) ** 2);
      const idx = j > 0 ? (i > 0 ? 0 : 1) : i > 0 ? 3 : 2;
      const bent = motorLoss[idx] || 0;
      const broken = wear.guards?.[idx] || 0;
      const angle = Math.atan2(x, z),
        length = Math.hypot(x, z);
      const depth = tiny ? 0.069 : compact ? 0.08 : 0.113;
      slot = 19+idx;
      const damaged = wear.arms?.some(Boolean) ? wear.arms[idx] : fracture && idx === 0;
      // One milled arm, wide at the root and waisted toward the motor.
      const plan = new T.Shape(), half = carbonWidth / 2;
      [[0.08, 1.35], [0.3, 1.05], [0.58, 0.74], [0.86, 0.72], [0.97, 1], [1.02, 0.6]].forEach(([f, w], n) =>
        n ? plan.lineTo(half * w, -length * f) : plan.moveTo(half * w, -length * f));
      for (const [f, w] of [[1.02, 0.6], [0.97, 1], [0.86, 0.72], [0.58, 0.74], [0.3, 1.05], [0.08, 1.35]])
        plan.lineTo(-half * w, -length * f);
      if (!compact) {
        const slot = new T.Path();
        [[0.36, 0], [0.4, 0.24], [0.62, 0.17], [0.66, 0], [0.62, -0.17], [0.4, -0.24]].forEach(([f, w], n) =>
          n ? slot.lineTo(half * w, -length * f) : slot.moveTo(half * w, -length * f));
        plan.holes.push(slot);
      }
      const bevel = depth * 0.12;
      const arm = new T.ExtrudeGeometry(plan, { depth: depth - bevel * 2, bevelEnabled: true,
        bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1 });
      add(arm, carbon, 0, -0.075 - depth / 2 + bevel, 0, -pi / 2, angle);
      if (!c.duct)
        box(
          x * 0.72,
          -0.012,
          z * 0.72,
          carbonWidth * 0.78,
          0.022,
          0.05,
          dark,
          angle,
        );
      if (spec.design === 1) {
        wire(
          x * 0.24,
          -0.04,
          z * 0.23,
          x * 0.85,
          -0.04,
          z * 0.85,
          0.036,
          signature,
        );
        wire(
          x * 0.3,
          -0.065,
          -z * 0.16,
          x * 0.92,
          -0.065,
          z * 0.92,
          0.033,
          carbon,
        );
      } else if (spec.design === 2) {
        wire(x * 0.1, -0.005, z * 0.05, x, -0.005, z, 0.056, metal);
        if (j === 1) wire(x, -0.07, z, x, -0.07, -z, 0.028, signature);
      }
      if (damaged) {
        for (let j = 0; j < 3; j++)
          box(
            x * (0.51 + j * 0.05),
            -0.012,
            z * (0.51 + j * 0.05),
            carbonWidth * 1.07,
            0.018,
            0.036,
            j === 1 ? scar : soot,
            angle + 0.29,
          );
        wire(
          0.47 * x,
          -0.12,
          0.47 * z,
          0.7 * x,
          -0.37,
          0.66 * z,
          0.014,
          0xf94c28,
        );
      }
      tube(x, -0.079, z, motorR * 1.09, depth, dark);
      for (let k = 0; k < 3; k++) {
        const offset = (k - 1) * 0.032;
        wire(
          0.18 * x + offset,
          0.003,
          0.18 * z,
          0.91 * x + offset,
          0.003,
          0.91 * z,
          0.014,
          k === 1 ? 0x48576c : dark,
        );
      }
      slot = 19+idx;
      if (led) {
        const sign = i * j;
        for (let k = 0; k < 5; k++) {
          const f = 0.39 + k * 0.091;
          lamp(x * f + sign * z * 0.052, 0.058, z * f - sign * x * 0.052);
        }
        ring(x, 0.055, z, motorR * 1.04, 0.015, lit);
        for (let k = 0; k < 6; k++) {
          const t = (k * pi) / 3;
          lamp(
            x + motorR * 1.07 * Math.cos(t),
            0.088,
            z + motorR * 1.07 * Math.sin(t),
          );
        }
      }
      if (c.duct) {
        slot = 11 + idx;
        const h = tiny ? 0.16 : 0.363,
          y0 = tiny ? 0.069 : -0.026;
        const arc = broken ? pi * (1.85 - 0.7 * broken) : pi * 2;
        const wall = new T.CylinderGeometry(
          0.962,
          0.944,
          h,
          56,
          1,
          true,
          -0.55,
          arc,
        );
        if (spec.design !== 1)
          add(wall, tiny || spec.design === 2 ? signature : dark, x, y0, z);
        else
          for (let n = 0; n < 8; n++) {
            const a = (n * pi) / 4;
            box(
              x + 0.955 * Math.sin(a),
              y0,
              z + 0.955 * Math.cos(a),
              0.051,
              h,
              0.041,
              signature,
              a,
            );
          }
        for (const off of [-1, 1]) {
          // Match the missing piece of the guard to the open arc of the rim.
          const rim = new T.TorusGeometry(
            0.954,
            tiny ? 0.024 : 0.036,
            7,
            56,
            arc,
          );
          rim.rotateZ(-0.55);
          add(
            rim,
            off > 0 ? signature : accent,
            x,
            y0 + off * h * 0.5,
            z,
            -pi / 2,
            -pi / 2,
          );
        }
        if (broken) box(x - 0.49, y0, z + 0.82, 0.09, h, 0.06, scar, 0.91);
        for (let k = 0; k < 4; k++) {
          const t = (k * pi) / 2;
          box(
            x + 0.52 * Math.sin(t),
            -0.146,
            z + 0.52 * Math.cos(t),
            tiny ? 0.034 : 0.065,
            0.044,
            0.87,
            carbon,
            t,
          );
          if (led)
            lamp(
              x + 0.952 * Math.sin(t),
              y0 + h * 0.5 + 0.026,
              z + 0.952 * Math.cos(t),
            );
        }
      }
      slot = 7 + idx;
      tube(x, 0.048, z, motorR, 0.137, bent ? soot : dark);
      for (let k = 0; k < 3; k++)
        ring(x, 0.016 + k * 0.026, z, motorR, 0.014, bent ? scar : copper);
      tube(
        x,
        0.116,
        z,
        motorR * 1.04,
        0.055,
        bent ? soot : (paint.motor ?? metal),
      );
      tube(x, 0.147, z, motorR * 0.89, 0.024, paint.motor ?? accent);
      for (let k = 0; k < 6; k++) {
        let t = (pi * k) / 3;
        box(
          x + motorR * 0.53 * Math.sin(t),
          0.162,
          z + motorR * 0.53 * Math.cos(t),
          0.034,
          0.014,
          motorR * 0.45,
          dark,
          t,
        );
      }
      const disc = new T.Mesh(
        new T.CylinderGeometry(0.9, 0.9, 0.017, 40),
        new T.MeshBasicMaterial({
          color: paint.prop ?? accent,
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
        }),
      );
      disc.position.set(x, 0.19, z);
      disc.userData.loss = wear.prop?.[idx] || 0;
      disc.userData.bent = bent;
      if (bent) {
        disc.rotation.x = 0.16 + 0.48 * bent;
        disc.position.y += 0.06;
      }
      disc.visible = disc.userData.loss < 1;
      // Motor geometry uses normalized arms. Match the swept diameter in
      // real units, including the curved tip after blade twist.
      const radius =
        c.diam && c.span ? (c.diam * 25.4 * a * Math.SQRT2) / c.span : 0.9;
      disc.geometry.scale(radius / 0.9, 1, radius / 0.9);
      disc.userData.radius = radius;
      drone.add(disc);
      for (let k = 0; k < (c.blades || 3); k++) {
        let t = (k * pi * 2) / (c.blades || 3) + i * j * 0.77;
        let blade = new T.Shape();
        blade.moveTo(-0.06, 0);
        blade.bezierCurveTo(-0.15, 0.35, -0.04, 0.76, 0.12, 0.855);
        blade.lineTo(0.25, 0.845);
        blade.bezierCurveTo(0.14, 0.59, 0.17, 0.22, 0.06, 0);
        let foil = new T.ExtrudeGeometry(blade, {
          depth: 0.024,
          bevelEnabled: false,
        });
        foil.rotateX(pi / 2);
        foil.rotateZ(0.21 * i * j * (spec.pitch ?? 1));
        const pos = foil.getAttribute("position");
        let tip = 0;
        for (let n = 0; n < pos.count; n++)
          tip = Math.max(tip, Math.hypot(pos.getX(n), pos.getZ(n)));
        foil.scale(radius / tip, 1, radius / tip);
        foil.rotateY(t);
        impacts?.tag(foil, 15 + idx);
        disc.add(
          new T.Mesh(
            foil,
            new T.MeshBasicMaterial({
              color: paint.prop ?? accent,
              transparent: true,
              opacity: 0.31,
              depthWrite: false,
            }),
          ),
        );
      }
      if (impacts)
        for (const blade of disc.children) impacts.apply(blade.material);
      tube(x, 0.205, z, motorR * 0.57, 0.079, dark);
      tube(x, 0.252, z, motorR * 0.34, 0.044, bent ? scar : metal, false, 6);
      tube(x, 0.278, z, motorR * 0.18, 0.018, dark, false, 6);
      slot = 1;
      if (!bottom) {
        tube(i * 0.302, 0.156, j * 0.61, 0.026, 0.49, accent, false, 14);
        tube(i * 0.302, 0.419, j * 0.61, 0.045, 0.045, metal, false, 6);
      }
    }
  const width = compact ? 0.52 : racer ? 0.57 : long ? 0.64 : 0.73;
  const length = tiny
    ? 0.83
    : light
      ? 1.04
      : racer
        ? 1.2
        : long
          ? 2.19
          : cine
            ? 1.66
            : 1.95;
  box(0, -0.1, 0, width, 0.092, length, dark);
  // Stack, spacers, controller package and pad rows.
  const board = width * 0.93;
  for (let j = 0; j < (compact && !impacts ? 1 : 2); j++) {
    slot = j ? 2 : 3;
    const y = 0.028 + 0.122 * j;
    box(
      0,
      y,
      0,
      board,
      0.042,
      board,
      (j ? wear.fc : wear.esc)?.[0]
        ? soot
        : ((j ? paint.fc : paint.esc) ??
            [0x12424b, 0x172935, 0x1d395d][j ? spec.fc || 0 : spec.esc || 0]),
    );
    box(0, y + 0.045, 0, 0.244, 0.064, 0.21, dark, 0.74);
    for (const sign of [-1, 1]) {
      for (let n = 0; n < 6; n++)
        box(
          (board * 0.5 - 0.015) * sign,
          y + 0.022,
          (n - 2.5) * board * 0.135,
          0.065,
          0.029,
          0.043,
          0xeeb56b,
        );
      for (const k of [-1, 1])
        tube(sign * board * 0.39, y, k * board * 0.39, 0.029, 0.116, metal);
    }
  }
  slot = 1;
  const camR =
    (tiny ? 0.139 : light ? 0.157 : racer ? 0.182 : 0.214) * (spec.lens || 1);
  const front = length * 0.47,
    cy = compact ? 0.24 : 0.289;
  slot = 26;
  if (bottom) {
    if (impacts) {
      slot = 4;
      box(0,.116,-length*.32,width*.52,.066,.24,paint.vtx ?? dark);
      slot = 26;
    }
    const shell = new T.SphereGeometry(1, 28, 16, 0, pi * 2, 0, pi * 0.54);
    shell.scale(width * 0.66, tiny ? 0.46 : racer ? 0.55 : 0.38, length * 0.59);
    add(shell, light ? carbon : accent, 0, 0.061, 0);
    if (light)
      for (const i of [-1, 1]) {
        wire(i * 0.28, 0.062, -0.33, i * 0.14, 0.46, 0, 0.028, accent);
        wire(i * 0.14, 0.46, 0, i * 0.28, 0.16, 0.44, 0.028, accent);
      }
    for (let j = -1; j <= 1; j++) {
      box(
        j * 0.091,
        tiny ? 0.496 : racer ? 0.583 : 0.413,
        -0.039,
        0.051,
        0.039,
        0.264,
        dark,
        0,
        -0.11,
      );
    }
    for (let i of [-1, 1]) {
      box(
        i * width * 0.506,
        0.184,
        front * 0.7,
        0.058,
        0.32,
        0.26,
        carbon,
        0,
        -0.29,
      );
      if (racer)
        box(i * 0.235, 0.45, -0.48, 0.046, 0.38, 0.227, accent, 0, -0.6);
    }
  } else {
    box(0, 0.384, -0.065, width, 0.059, length - 0.21, carbon);
    for (let i of [-1, 1]) {
      box(i * 0.298, 0.236, front, 0.034, 0.56, 0.4, carbon, 0, -0.26);
      box(i * 0.326, 0.236, front + 0.065, 0.036, 0.36, 0.233, dark, 0, -0.26);
      tube(i * 0.313, 0.25, front, 0.062, 0.12, metal, false, 6);
      box(
        i * width * 0.5,
        0.21,
        -0.385,
        0.05,
        0.07,
        0.24,
        wear.vtx?.[0] ? scar : metal,
      );
    }
    slot = 4;
    const digital = spec.video && spec.video !== "Analog";
    box(
      0,
      0.151,
      -0.53,
      digital ? 0.64 : 0.465,
      0.13,
      digital ? 0.48 : 0.36,
      wear.vtx?.[0] ? soot : (paint.vtx ?? dark),
    );
    for (let k = -3; k <= 3; k++)
      box(
        k * (digital ? 0.093 : 0.067),
        0.242,
        -0.53,
        0.04,
        0.07,
        digital ? 0.475 : 0.34,
        metal,
      );
    slot = 1;
    if (long) {
      for (const i of [-1, 1]) {
        box(i * 0.306, 0.363, -0.56, 0.036, 0.1, 0.956, carbon);
        wire(i * 0.209, -0.11, 0.643, i * 0.209, -0.261, 0.471, 0.037, carbon);
        wire(i * 0.209, -0.261, 0.471, i * 0.209, -0.261, -0.56, 0.037, carbon);
        if (large) {
          wire(i * 1.08, -0.081, -1.08, i * 0.967, -0.08, 0.953, 0.042, carbon);
          for (let k = 0; k < 4; k++)
            box(
              i * 0.347,
              0.167,
              0.09 + k * 0.127,
              0.051,
              0.298,
              0.067,
              metal,
              0,
              -0.33,
            );
        }
      }
    }
    if (cine) {
      box(0, 0.48, front + 0.018, 0.56, 0.114, 0.39, carbon);
      for (const i of [-1, 0, 1])
        box(i * 0.123, 0.584, front + 0.03, 0.062, 0.19, 0.154, accent);
    }
  }
  slot = 6;
  const shell = wear.camera?.[0] ? soot : (paint.camera ?? dark),
    variant = spec.cameraIndex ?? 0;
  if ([2, 5, 8].includes(variant))
    tube(
      0,
      cy,
      front,
      camR * 1.18,
      camR * 1.73,
      dark,
      true,
      variant === 8 ? 8 : 18,
    );
  else
    box(
      0,
      cy,
      front,
      camR * 2.28,
      camR * (variant === 3 ? 1.93 : 2.28),
      camR * 1.73,
      dark,
      0,
      -0.21,
    );
  for (const [r, z, col] of [
    [1.09, 0.79, carbon],
    [1, 0.98, dark],
    [0.91, 1.17, shell],
    [0.87, 1.28, dark],
  ])
    tube(0, cy + camR * 0.1, front + z * camR, r * camR, 0.041, col, true);
  const lens = glass(camR * 0.776, variant, true);
  lens.position.set(0, cy + camR * 0.1, front + camR * 1.28 + 0.021);
  drone.userData.lens=lens;drone.add(lens);
  if (wear.camera?.[0]) {
    for (let i = -1; i <= 1; i++)
      wire(
        0,
        cy,
        front + camR * 1.77 + 0.02,
        i * 0.12,
        cy + (i === 0 ? -0.13 : 0.14),
        front + camR * 1.77 + 0.02,
        0.012,
        0xd4d9eb,
      );
  }
  slot = 5;
  const bw = width * (tiny ? 0.59 : 0.84),
    bh = (compact ? 0.24 : racer ? 0.303 : long ? 0.379 : 0.4) * packSize;
  const bl =
    (long ? 1.76 : compact ? 1.03 : racer ? 1.34 : cine ? 1.08 : 1.29) *
    packSize;
  const by = bottom ? -0.18 - bh * 0.5 : 0.436 + bh * 0.5,
    bz = cine ? -0.23 : -0.06;
  // Cells in heat-shrink with a printed label around the middle.
  for (let n = 0; n < 4; n++)
    box(0, by + (n - 1.5) * bh * 0.25, bz, bw, bh * 0.248, bl, wear.pack?.[0] ? soot : film);
  box(0, by, bz, bw + 0.014, bh + 0.014, bl * 0.56, packColor);
  for (const sign of [-1, 1]) {
    box(sign * bw * 0.502, by, bz, 0.014, bh * 0.22, bl * 0.3, 0xcddbe3);
    const z = bz + sign * bl * 0.273;
    box(0, by, z, bw + 0.079, bh + 0.06, 0.143, dark);
    box(
      0,
      by + (bottom ? -1 : 1) * (bh * 0.5 + 0.036),
      z,
      bw * 0.3,
      0.02,
      0.08,
      0xcddbe3,
    );
  }
  for (let i = -2; i <= 2; i++)
    box(
      i * 0.052,
      by + (bottom ? -1 : 1) * (bh * 0.5 + 0.012),
      bz,
      0.024,
      0.02,
      0.22,
      0xcddbe3,
    );
  slot = 5;
  const rear = -length * 0.47;
  for (let i of [-1, 1]) {
    wire(
      i * 0.115,
      by,
      bz - bl * 0.47,
      i * 0.138,
      by,
      rear - 0.23,
      0.028,
      i === -1 ? 0xef382d : dark,
    );
    wire(
      i * 0.138,
      by,
      rear - 0.23,
      i * 0.138,
      0.018,
      rear,
      0.028,
      i === -1 ? 0xef382d : dark,
    );
  }
  box(0, by, rear - 0.217, 0.24, 0.13, 0.113, 0xe9991a);
  slot = 4;
  const mast = long ? 1.16 : compact ? 0.325 : racer ? 0.434 : 0.712;
  for (let i of spec.dual || long ? [-1, 1] : [0]) {
    const off = spec.dual || long ? 0.36 : 0;
    wire(i * 0.182, 0.106, rear, i * off, mast, rear - 0.421, 0.027, dark);
    wire(
      i * off,
      mast,
      rear - 0.421,
      i * (off + 0.046),
      mast + 0.146,
      rear - 0.504,
      0.064,
      wear.vtx?.[0] ? scar : accent,
    );
  }
  if (impacts && c.visual) {
    slot = 25;
    box(.14,.254,rear+.12,.17,.045,.24,0x197e67);
    box(.14,.292,rear+.12,.091,.04,.106,dark);
    wire(.14,.25,rear,.45,.19,rear-.21,.014,dark);
  }
  // Fitted extras, in the same places as on the workshop model.
  slot = 1;
  const mm = (1.08 * Math.SQRT2 * 2) / (c.span || 222);
  if (spec.action) {
    const [w, h, d] = [[24, 48, 21], [50, 34, 16], [52, 39, 29], [71, 50, 30], [46, 62, 30]][spec.action - 1].map((v) => v * mm);
    const y = (bottom ? 0.5 : 0.46) + h * 0.62, z = front * 0.94;
    box(0, y, z, w, h, d, spec.action === 2 ? 0x2f83d8 : film, 0, -0.35);
    tube(w * 0.24, y + h * 0.16, z + d * 0.55, h * 0.24, 0.03, metal, true);
    tube(w * 0.24, y + h * 0.16, z + d * 0.58, h * 0.19, 0.03, 0x17355e, true);
    box(0, y - h * 0.6, z, w * 0.8, 0.07, d, dark, 0, -0.35);
  }
  if (spec.antenna > 1) {
    const top = [0, 0, 0.34, 1.0, 0.6][spec.antenna] + 0.3;
    wire(0.2, 0.3, rear, 0.2, top, rear - 0.05, spec.antenna === 3 ? 0.045 : 0.025, dark);
    tube(0.2, top + 0.07, rear - 0.05, spec.antenna === 4 ? 0.14 : 0.1, 0.15, spec.antenna === 4 ? 0xe2b32d : spec.antenna === 2 ? 0xff6a2c : dark);
  }
  if (spec.guard) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = a * sx * ((c.aspect ?? 1) + sz * (c.sweep || 0)), z = a * sz * Math.sqrt(2 - (c.aspect ?? 1) ** 2);
    const col = spec.guardColor, R = (c.diam * 25.4 / 2) * mm * 1.07;
    if (spec.guard === 1) tube(x, -0.13, z, motorR * 1.3, 0.13, col);
    if (spec.guard === 2) tube(x, -0.22, z, motorR * 0.45, 0.26, col, false, 14);
    if (spec.guard === 3 || spec.guard === 4) {
      const rim = new T.TorusGeometry(R, 0.022, 7, 40, 3.5);
      rim.rotateZ(pi / 2 - 1.75);
      add(rim, col, x, 0.2, z, pi / 2, Math.atan2(x, z));
      for (const t of [-1.3, 0, 1.3]) {
        const g = Math.atan2(x, z) + t;
        wire(x, -0.08, z, x + R * Math.sin(g), 0.2, z + R * Math.cos(g), 0.018, col);
      }
    }
  }
  slot = 24;
  if (spec.buzzer)
    tube(
      -0.28,
      0.21,
      rear + 0.02,
      spec.buzzer === 1 ? 0.081 : 0.126,
      0.128,
      metal,
    );
  slot = 23;
  if (c.gps) {
    const size = c.gps > 5 ? 0.459 : 0.335;
    if (spec.gpsCase === 2 || spec.gpsCase === 4) {
      tube(
        0,
        0.295,
        rear - 0.067,
        size * 0.72,
        0.1,
        paint.gps ?? dark,
        false,
        spec.gpsCase === 2 ? 24 : 8,
      );
    } else
      box(
        0,
        0.295,
        rear - 0.067,
        size + 0.08,
        0.09,
        size + (spec.gpsCase === 3 ? 0.22 : 0.08),
        paint.gps ?? dark,
      );
    if (spec.gpsCase === 2) {
      tube(0, 0.367, rear - 0.067, size * 0.63, 0.058, dark);
      ring(0, 0.398, rear - 0.067, size * 0.49, 0.012, metal);
      box(0, 0.403, rear - 0.067, 0.044, 0.02, size * 0.76, 0xee343a, 0.65);
    } else box(0, 0.367, rear - 0.067, size, 0.071, size, 0xe8c994);
    tube(0, 0.414, rear - 0.067, 0.054, 0.029, metal);
  }
  if (led && lamps.length) {
    const glow = new T.Points(
      new T.BufferGeometry().setAttribute(
        "position",
        new T.Float32BufferAttribute(lamps, 3),
      ),
      new T.ShaderMaterial({
        uniforms: {
          tint: { value: new T.Color(led) },
          delta: { value: 0 },
          hue: { value: -1 },
        },
        vertexShader: `uniform float hue,delta; varying vec3 rainbow;void main(){rainbow=hue<0.?vec3(-1.):clamp(abs(fract(hue+delta*float(gl_VertexID)+vec3(0.,.66667,.33333))*6.-3.)-1.,0.,1.);vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=projectionMatrix[2][3]==0.?clamp(100.*projectionMatrix[1][1]*length(modelViewMatrix[0].xyz),6.,54.):clamp(390.*length(modelViewMatrix[0].xyz)/max(.01,-p.z),2.,64.); }`,
        fragmentShader: `uniform vec3 tint;varying vec3 rainbow;void main(){float d=distance(gl_PointCoord,vec2(.5));float a=pow(max(0.,1.-2.*d),2.6);gl_FragColor=vec4((rainbow.r<0.?tint:rainbow*max(tint.r,max(tint.g,tint.b)))+vec3(.07),a*.92);}`,
        blending: T.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    drone.userData.glow = glow;
    glow.name = "LED glow";
    drone.add(glow);
  }
  for (let [col, geo] of parts) {
    // 2.1 mm carbon tows, in the units of this model.
    const tow = (2.1 * 1.08 * Math.SQRT2 * 2) / (c.span || 222);
    const role = [carbon, dark].includes(col) ? "carbon" : [metal, copper].includes(col) ? "metal"
      : col === paint.motor ? "anodised" : col === film || col === packColor ? "wrap" : "plastic";
    const mat = surface(col === lit ? led : col, role, tow);
    if (col === lit) {
      mat.emissive.setHex(led);
      mat.emissiveIntensity = 2.2;
    }
    if (col === lit) {
      const base = new T.Color(led);
      const glow = drone.userData.glow;
      drone.userData.lights = (
        mode,
        time,
        c,
        armed = true,
        warning = false,
      ) => {
        const tint = glow.material.uniforms.tint.value;
        const ledState = firmwareLED(c, time, armed, warning);
        glow.material.uniforms.hue.value = ledState?.hue ?? -1;
        glow.material.uniforms.delta.value =
          (c?.ledstrip_rainbow_delta || 0) / 360;
        if (ledState) {
          if (ledState.hue != null) tint.setHSL(ledState.hue, 1, 0.5);
          else tint.setHex(ledState.color);
          tint.multiplyScalar(ledState.brightness);
          glow.visible =
            !!ledState.brightness && (ledState.hue != null || !!ledState.color);
          mat.emissive.copy(tint);
          mat.emissiveIntensity = 2.2;
          mat.color.copy(tint);
          return;
        }
        if (mode === 3) tint.setHSL((time * 0.16) % 1, 1, 0.52);
        else if (mode === 2)
          tint.setHex(
            [led, 0x15ceff, 0xb147ff, 0xff7431, 0x1aff79][
              Math.floor(time * 2) % 5
            ],
          );
        else tint.copy(base);
        const litNow = mode !== 1 || time % 0.85 < 0.42;
        glow.visible = litNow;
        mat.emissive.copy(tint);
        mat.emissiveIntensity = litNow ? 2.2 : 0;
        mat.color.copy(tint).multiplyScalar(litNow ? 1 : 0.04);
      };
    }
    if (col !== lit) impacts?.apply(mat);
    const batch = new T.Mesh(mergeGeometries(geo.some((g) => !g.index) ? geo.map((g) => g.index ? g.toNonIndexed() : g) : geo), mat);
    if (col === lit) drone.userData.strip = batch;
    if (impacts) batch.frustumCulled=false;
    drone.add(batch);
  }
  drone.userData.rotors = drone.children.slice(0, 4);
  return drone;
}
