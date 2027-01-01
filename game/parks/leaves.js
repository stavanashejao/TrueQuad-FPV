import * as T from "three";

// Fallen leaves and petals lying around the spot where the air lands. They
// rest until the stream lifts them, then drift, tumble and settle. The patch
// moves with the footprint and wraps, so the cost does not depend on the park.
const patch = 11,
  most = 130,
  fall = 1.25;
const palettes = {
  plain: [0x8a5a2b, 0xa9762f, 0x6e4a26, 0xb08a3c, 0x76803a],
  blossom: [0xf3c6d2, 0xf7dbe3, 0xe9a9bd, 0xfbeef1],
  wood: [0x8f4a1f, 0xb5651d, 0x6b3f1e, 0xc98a2b],
};
export function looseLeaves(scene, ground, wash, park = {}) {
  const colours = palettes[park.n === 22 ? "blossom" : park.n === 17 ? "wood" : "plain"],
    size = park.n === 22 ? 0.014 : 0.03;
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(
    [0, 0, -1.25, -0.55, 0.14, -0.15, 0, 0.02, 0, 0.55, 0.14, -0.15, 0, 0.1, 1.2], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 3, 2, 4]);
  geometry.computeVertexNormals();
  const mesh = new T.InstancedMesh(
    geometry,
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    most,
  );
  mesh.name = "Loose leaves";
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const noise = (i, k) => {
    const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const colour = new T.Color();
  const leaves = Array.from({ length: most }, (_, i) => {
    mesh.setColorAt(i, colour.setHex(colours[i % colours.length]));
    return {
      p: new T.Vector3(noise(i, 1) * patch, 0, noise(i, 2) * patch),
      v: new T.Vector3(),
      turn: new T.Euler(0, noise(i, 3) * 6.28, 0),
      scale: size * (0.7 + 0.7 * noise(i, 4)),
      floor: 0,
      loose: false,
      placed: false,
    };
  });
  const air = new T.Vector3(),
    matrix = new T.Matrix4(),
    spin = new T.Quaternion(),
    scale = new T.Vector3();
  let clock = 0;
  return (s, tier) => {
    const foot = wash.state;
    // No leaf is big enough to see once the aircraft is well clear.
    const on = s && tier.effects && tier.quality > 0 && foot.hit && foot.length < 14;
    mesh.visible = !!on;
    if (!on) return;
    const dt = Math.min(0.05, wash.dt),
      n = [0, 30, 75, most][tier.quality],
      damp = 1 - 0.8 * (s.director?.rain ?? 0);
    clock += dt;
    for (let i = 0; i < n; i++) {
      const e = leaves[i],
        { p, v, turn } = e;
      const wx = Math.round((foot.x - p.x) / patch) * patch,
        wz = Math.round((foot.z - p.z) / patch) * patch;
      if (wx || wz || !e.placed) {
        p.x += wx;
        p.z += wz;
        e.floor = ground(p.x, p.z);
        p.y = e.floor + 0.02;
        v.set(0, 0, 0);
        e.loose = false;
        e.placed = true;
      }
      wash.at(p.x, p.y, p.z, air);
      const u = air.length() * damp;
      // A leaf lying flat needs about 2.5 m/s before it starts to move.
      if (!e.loose && u > 2.2 + 1.6 * noise(i, 5)) e.loose = true;
      if (e.loose && dt > 0) {
        const phase = clock * (5 + 4 * noise(i, 6)) + i;
        air.x += (s.wind?.x ?? 0) * 0.3 + Math.sin(phase) * u * 0.25;
        air.z += (s.wind?.z ?? 0) * 0.3 + Math.cos(phase * 1.1) * u * 0.25;
        air.y += u * (0.28 + 0.3 * Math.sin(phase * 0.7));
        const drag = 1 - Math.exp((-9.81 / fall) * dt);
        v.x += (air.x - v.x) * drag;
        v.z += (air.z - v.z) * drag;
        v.y += (air.y - fall - v.y) * drag;
        p.addScaledVector(v, dt);
        e.floor = ground(p.x, p.z);
        turn.x += v.length() * dt * 5 * (noise(i, 7) - 0.3);
        turn.z += v.length() * dt * 4 * (noise(i, 8) - 0.5);
        turn.y += dt * 2 * Math.sin(phase);
        if (p.y < e.floor + 0.02) {
          p.y = e.floor + 0.02;
          v.y = Math.abs(v.y) * 0.1;
          v.x *= 0.8;
          v.z *= 0.8;
          if (u < 1.5) {
            e.loose = false;
            v.set(0, 0, 0);
            turn.x = Math.round(turn.x / Math.PI) * Math.PI;
            turn.z = 0;
          }
        }
      }
      const edge = Math.max(Math.abs(p.x - foot.x), Math.abs(p.z - foot.z)) / patch;
      const shown = e.floor < 0.02 ? 0 : 1 - T.MathUtils.smoothstep(edge, 0.38, 0.49);
      matrix.compose(p, spin.setFromEuler(turn), scale.setScalar(e.scale * shown));
      mesh.setMatrixAt(i, matrix);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  };
}
