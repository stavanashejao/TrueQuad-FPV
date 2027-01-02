import * as T from "three";

// Leaves and needles knocked off by the propellers. The branch test counts
// how much foliage has been struck, and this pool lets the pieces go: thrown
// by the blades, carried by the wind, then falling at their own slow speed.
const most = 90;
const leaf = [0x4f7a2c, 0x6c9138, 0x3f6527, 0x88993a],
  needle = [0x2f4a25, 0x3d5a2b, 0x5a5a2d, 0x46391f],
  petal = [0xf3c6d2, 0xf9e4ea, 0xe9a9bd, 0xf7d3dd],
  dry = [0xa9762f, 0xb08a3c, 0x8a5a2b, 0xc2a04c];

export function shedLeaves(scene, ground) {
  const shape = new T.BufferGeometry();
  // A folded blade with a pointed tip, one unit long.
  shape.setAttribute("position", new T.Float32BufferAttribute(
    [0, 0, -0.5, -0.24, 0.07, -0.12, 0, 0, -0.1, 0.24, 0.07, -0.12, -0.2, 0.06, 0.15, 0, 0.01, 0.15, 0.2, 0.06, 0.15, 0, 0.05, 0.5], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 5, 5, 7, 6]);
  shape.computeVertexNormals();
  const mesh = new T.InstancedMesh(shape, new T.MeshLambertMaterial({ side: T.DoubleSide }), most);
  mesh.name = "Knocked-off leaves";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const tint = new T.Color();
  for (let i = 0; i < most; i++) mesh.setColorAt(i, tint.setHex(0xffffff));
  scene.add(mesh);
  const pieces = Array.from({ length: most }, () => ({
    p: new T.Vector3(), v: new T.Vector3(), turn: new T.Euler(), age: Infinity, size: 0, long: 1, fall: 1, floor: 0, seed: 0,
  }));
  const matrix = new T.Matrix4(),
    spin = new T.Quaternion(),
    scale = new T.Vector3();
  let next = 0,
    owed = 0,
    spent = 0,
    last = null;
  const update = (s, tier, t) => {
    const dt = last === null || t < last || t - last > 0.5 ? 0 : t - last;
    last = t;
    const struck = s?.leafStrike ?? 0;
    if (struck < spent) spent = struck;
    owed += (struck - spent) * 9;
    spent = struck;
    if (!s || !tier.effects || tier.quality < 1) {
      owed = 0;
      mesh.visible = false;
      return;
    }
    const limit = [0, 30, 60, most][tier.quality];
    for (let n = Math.min(6, Math.floor(owed)); n > 0; n--) {
      const e = pieces[next++ % limit],
        kind = s.struckTree?.kind ?? "leaf",
        fir = kind === "fir" || kind === "pine",
        list = fir ? needle : kind === "cherry" ? petal : kind === "heath" ? dry : leaf;
      const a = Math.random() * 6.283,
        r = (s.arm || 0.12) * (0.5 + Math.random());
      e.p.set(s.p.x + Math.cos(a) * r, s.p.y + (Math.random() - 0.3) * 0.12, s.p.z + Math.sin(a) * r);
      // Blades throw pieces outward and a little back along the path.
      const throwOut = 1.2 + 2.6 * Math.random();
      e.v.set(Math.cos(a) * throwOut + s.v.x * 0.35, 0.8 * Math.random() - 0.6, Math.sin(a) * throwOut + s.v.z * 0.35);
      e.turn.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      e.size = fir ? 0.02 + 0.02 * Math.random() : kind === "cherry" ? 0.018 : 0.035 + 0.035 * Math.random();
      e.long = fir ? 0.35 : 1;
      e.fall = fir ? 2.1 : kind === "cherry" ? 0.8 : 1.25;
      e.seed = Math.random() * 10;
      e.age = 0;
      e.floor = -Infinity;
      mesh.setColorAt(pieces.indexOf(e), tint.setHex(list[Math.floor(Math.random() * list.length)]));
      mesh.instanceColor.needsUpdate = true;
    }
    owed = Math.min(8, owed - Math.min(6, Math.floor(owed)));
    let live = 0;
    for (let i = 0; i < most; i++) {
      const e = pieces[i];
      let shown = 0;
      if (e.age < 9) {
        e.age += dt;
        if (e.floor === -Infinity) e.floor = ground(e.p.x, e.p.z);
        const down = e.p.y <= e.floor + 0.015;
        if (!down) {
          // Terminal speed fixes the drag. Flutter swings it from side to side.
          const k = 1 - Math.exp((-9.81 / e.fall) * dt),
            w = e.age * 6 + e.seed;
          e.v.x += ((s.wind?.x ?? 0) * 0.8 + 0.7 * Math.sin(w) - e.v.x) * k;
          e.v.z += ((s.wind?.z ?? 0) * 0.8 + 0.7 * Math.cos(w * 0.83) - e.v.z) * k;
          e.v.y += (-e.fall * (0.75 + 0.35 * Math.sin(w * 1.7)) - e.v.y) * k;
          e.p.addScaledVector(e.v, dt);
          e.floor = ground(e.p.x, e.p.z);
          e.turn.x += dt * (3 + e.v.length());
          e.turn.y += dt * 2.3 * Math.sin(e.seed);
          e.turn.z += dt * 4 * Math.cos(w);
          if (e.p.y < e.floor + 0.015) {
            e.p.y = e.floor + 0.014;
            e.turn.x = e.turn.z = 0;
          }
        }
        shown = 1 - T.MathUtils.smoothstep(e.age, 7.5, 9);
        live++;
      }
      matrix.compose(e.p, spin.setFromEuler(e.turn), scale.set(e.size * e.long * shown, e.size * shown, e.size * shown));
      mesh.setMatrixAt(i, matrix);
    }
    mesh.visible = live > 0;
    mesh.instanceMatrix.needsUpdate = true;
  };
  update.mesh = mesh;
  update.reset = () => {
    for (const e of pieces) e.age = Infinity;
    last = null;
    owed = spent = 0;
  };
  return update;
}
