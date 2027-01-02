// Decorative, local-space effects only. All distances are millimetres and
// all times are seconds. No timers, input hooks or simulation state here.
import {plume} from "./smoke.js";
import * as T from "three";
const tau = 2 * Math.PI;
const clamp = (t) => Math.max(0, Math.min(1, t));
const dissipate = (t) => (1 - clamp(t)) ** 3;
const directions = Array.from({ length: 15 }, (_, i) => {
  const a = 2.4 * i;
  return new T.Vector3(
    Math.sin(a) * (0.48 + (i % 3) * 0.25),
    0.4 + (i % 7) * 0.19,
    Math.cos(a) * 0.65,
  );
});

// One reusable set of tapered hot-metal streaks and a soft luminous core.
function discharge(root) {
  const g = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(directions.length * 6), 3);
  pos.setUsage(T.DynamicDrawUsage);
  g.setAttribute("position", pos);
  g.setAttribute(
    "color",
    new T.Float32BufferAttribute(
      directions.flatMap((_, i) =>
        i % 3 ? [1, 0.23, 0.015, 1, 0.91, 0.5] : [0.21, 0.65, 1, 0.82, 0.96, 1],
      ),
      3,
    ),
  );
  const streaks = new T.LineSegments(
    g,
    new T.LineBasicMaterial({
      vertexColors: true,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  streaks.name = "Electrical discharge";
  streaks.frustumCulled = false;
  streaks.visible = false;
  const core = new T.Points(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute([0, 0, 0], 3),
    ),
    new T.ShaderMaterial({
      uniforms: { flare: { value: 0 } },
      vertexShader: `uniform float flare; void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=9.+flare*32.;}`,
      fragmentShader: `uniform float flare; void main(){float a=max(0.,1.-length(gl_PointCoord-.5)*2.);gl_FragColor=vec4(mix(vec3(1.,.35,.03),vec3(1.,1.,.95),a*a),a*a*flare);}`,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  core.frustumCulled = false;
  streaks.add(core);
  root.add(streaks);
  return {
    fire(origin, t, radius) {
      streaks.visible = t >= 0 && t < 1;
      if (!streaks.visible) return;
      streaks.position.copy(origin);
      const blink = (0.72 + 0.28 * Math.cos(28 * t)) * (1 - t);
      core.material.uniforms.flare.value = blink;
      streaks.material.opacity = 1 - t * t;
      for (let i = 0; i < directions.length; i++) {
        const v = directions[i];
        for (let j = 0; j < 2; j++) {
          const u = Math.max(0, t - (i % 5) * 0.023 - j * 0.135);
          pos.setXYZ(
            i * 2 + j,
            radius * u * v.x,
            radius * u * (v.y - u * 1.68),
            radius * u * v.z,
          );
        }
      }
      pos.needsUpdate = true;
    },
    hide() {
      streaks.visible = false;
    },
    dispose() {
      streaks.removeFromParent();
      for (const item of [core, streaks]) {
        item.geometry.dispose();
        item.material.dispose();
      }
    },
  };
}
// A mounted quad can already be scaled for the turntable or rotated in
// the menu. Measure in its own units and exclude any effect geometry.
function localBounds(root, part) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const transform = new T.Matrix4();
  const bounds = new T.Box3();
  const box = new T.Box3();
  part.traverse((m) => {
    if (!m.isMesh) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    transform.multiplyMatrices(inverse, m.matrixWorld);
    bounds.union(box.copy(m.geometry.boundingBox).applyMatrix4(transform));
  });
  return bounds;
}
function contact(root, part) {
  // Derive visible contact points from the mounted box. A stack's centre
  // may be completely occluded by the battery, so sparks exit at the side.
  const pt = new T.Vector3();
  const bounds = localBounds(root, part);
  const size = bounds.getSize(new T.Vector3());
  bounds.getCenter(pt);
  if (part.name === "pack") {
    pt.x += size.x * 0.41;
    pt.y += size.y * 0.32;
    pt.z -= size.z * 0.4;
  } else {
    pt.x += size.x * (part.name === "esc" ? -0.56 : 0.56);
    pt.y += size.y * 0.26;
    pt.z += size.z * 0.16;
  }
  return pt;
}
const sockets = { shape: "frame", paint: "frame", power: "vtx" };
export function fitting(root, choice, span = 220) {
  const group = root.name === "Assembly";
  const kinds =
    choice === "stack" ? ["esc", "fc"] : [sockets[choice] ?? choice];
  const targets =
    group || choice === "stack"
      ? root.children.filter((c) => kinds.includes(c.name))
      : [root];
  // A power or finish selection can precede the corresponding component.
  if (!targets.length && group && root.children.length)
    targets.push(root.children[0]);
  const extent = group
    ? span
    : Math.max(8, localBounds(root, root).getSize(new T.Vector3()).length());
  const spin = choice === "prop" || choice === "motor";
  const electrical = choice === "pack";
  const duration = spin ? 1.52 : electrical ? 0.93 : 0.71;
  const items = targets.map((part, i) => {
    const at = part.position.clone(),
      rotation = part.rotation.clone(),
      scale = part.scale.clone();
    const id = part.userData.corner ?? i;
    const entry = new T.Vector3(0, 0.127, 0);
    switch (choice) {
      case "camera":
        entry.set(0, 0.03, 0.175);
        break;
      case "gps":
      case "antenna":
      case "cap":
      case "vtx":
      case "rx":
        entry.set(0, 0.09, -0.145);
        break;
      case "pack":
        entry.set(0.03, group && at.y < 0 ? -0.18 : 0.18, -0.035);
        break;
      case "led":
        entry.set(Math.sign(at.x) * 0.1, 0.07, Math.sign(at.z) * 0.1);
        break;
      case "flow":
        entry.set(0, -0.1, 0);
        break;
      case "buzzer":
        entry.set(0.1, 0.085, 0);
        break;
      case "radio":
        entry.set(0, 0.02, -0.12);
        break;
      case "frame":
      case "shape":
      case "paint":
      case "power":
        entry.set(0, 0, 0);
        break;
    }
    const pulse = [];
    if (["paint", "led", "power"].includes(choice))
      part.traverse((m) => {
        if (m.material?.emissive)
          pulse.push([
            m.material,
            m.material.emissive.clone(),
            m.material.emissiveIntensity,
          ]);
      });
    return {
      part,
      at,
      rotation,
      scale,
      entry: entry.multiplyScalar(extent),
      id,
      pulse,
    };
  });
  const sparks = electrical && targets.length ? discharge(root) : null;
  const origin = sparks ? contact(root, targets[0]) : null;
  let done = false;
  function settle() {
    if (done) return;
    done = true;
    sparks?.dispose();
    for (const { part, at, rotation, scale, pulse } of items) {
      part.position.copy(at);
      part.rotation.copy(rotation);
      part.scale.copy(scale);
      for (const [m, color, power] of pulse) {
        m.emissive.copy(color);
        m.emissiveIntensity = power;
      }
    }
  }
  return {
    duration,
    settle,
    sample(seconds) {
      if (done || seconds >= duration) {
        settle();
        return false;
      }
      for (const { part, at, rotation, scale, entry, id, pulse } of items) {
        const t = clamp(
          (seconds - (choice === "stack" && part.name === "fc" ? 0.12 : 0)) /
            0.42,
        );
        const residual =
          dissipate(t) -
          0.05 * Math.sin(t * Math.PI * 2) * Math.sin(t * Math.PI);
        part.position.copy(at).addScaledVector(entry, residual);
        part.rotation.copy(rotation);
        if (spin) {
          const handed = id === 0 || id === 2 ? 1 : -1;
          part.rotation.y +=
            handed * tau * 3.75 * dissipate(seconds / duration);
        } else part.rotation.y += residual * (choice === "radio" ? 0.54 : 0.21);
        part.scale
          .copy(scale)
          .multiplyScalar(1 - residual * (choice === "frame" ? 0.28 : 0.16));
        for (const [m] of pulse) {
          m.emissive.copy(m.color);
          m.emissiveIntensity = 0.8 * Math.sin((Math.PI * seconds) / duration);
        }
      }
      sparks?.fire(
        origin,
        (seconds - 0.31) / 0.37,
        extent * (group ? 0.147 : 0.29),
      );
      return true;
    },
  };
}

// The incident record determines the source. Bursts have staggered, slow
// cadences, and the motor with a damaged bearing shudders independently.
export function damagedIdle(quad, wear, span) {
  const sources = [];
  for (const [i, k] of ["pack", "esc", "fc", "vtx"].entries()) {
    const part = quad.getObjectByName(k),
      amount = wear?.[k]?.[0] ?? 0;
    if (!part || amount <= 0) continue;
    sources.push({ origin: contact(quad, part), amount, kind: k, i });
  }
  for (const motor of quad.children.filter(x=>x.name==="motor"&&x.userData.wear>=1))
    sources.push({origin:contact(quad,motor),amount:1,kind:"motor",i:sources.length});
  const smoke=sources.some(x=>x.amount>.45)?plume(quad):null;
  const sparks = sources.length ? discharge(quad) : null;
  const bent = quad.children
    .filter((c) => c.name === "motor" && c.userData.wear)
    .map((m) => [m, m.rotation.z, m.userData.wear]);
  const structural = Math.max(
    0,
    wear?.frame?.[0] || 0,
    ...(wear?.motor ?? []),
    ...(wear?.prop ?? []),
  );
  if (!sources.length && !bent.length && !structural) return;
  quad.userData.damagePose = (time, motion) => {
    sparks?.hide();
    smoke?.(null,-1);
    for (const [motor, z, a] of bent)
      motor.rotation.z = z + (motion ? 0.044 * Math.sin(36 * time) * a : 0);
    if (!motion) return;
    quad.rotation.z +=
      structural * (0.032 * Math.sin(6.2 * time) + 0.012 * Math.sin(time * 26));
    if (!sparks) return;
    // At most one brief, localized burst at a time.
    const interval = 2.13,
      cycle = Math.floor(time / interval);
    const { origin, amount, i } = sources[cycle % sources.length];
    const age =
      time - cycle * interval - 0.26 - 0.15 * Math.sin(7.6 * cycle + i);
    const t = age / (0.21 + 0.25 * amount);
    if(amount>.45) smoke?.(origin,age,span*.72*amount,amount);
    sparks.fire(origin, t, Math.max(10, span * (0.097 + 0.19 * amount)));
    if (t >= 0 && t < 1)
      quad.rotation.z += amount * 0.032 * Math.sin(t * 16) * dissipate(t);
  };
}

// Compose menu-style motion over the pilot's orbit without accumulating drift.
// The shop uses 100 mm per scene unit. Keep the bob proportional to the frame.
export function benchIdle(root, span, direction) {
  const sway = new T.Euler(0, 0, 0, "ZXY");
  const offset = new T.Quaternion();
  const props = root.children[0].children
    .filter(part => part.name === "prop" && !part.userData.bent && !part.userData.loss)
    .map(part => ({part, start:part.rotation.y, sign:-direction[part.userData.corner]}));
  return (orientation, seconds, angle, amount, fittingProps) => {
    root.position.y = amount * span * 0.00025 * Math.sin(2.1 * seconds);
    sway.set(
      amount * 0.035 * Math.sin(1.35 * seconds),
      amount * 0.12 * Math.sin(0.76 * seconds),
      amount * 0.044 * Math.sin(1.71 * seconds),
    );
    root.quaternion.copy(orientation).multiply(offset.setFromEuler(sway));
    if (!fittingProps)
      for (const {part, start, sign} of props) part.rotation.y = start + sign * angle;
  };
}
