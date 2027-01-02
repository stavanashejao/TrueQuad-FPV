import * as T from "three";
import { washAirGLSL } from "../parks/wash.js";

// Closed canvas section, with a rounded crown, seams and an inset end flap.
// Unit bounds follow the existing district obstacle rather than adding poles
// to the pilot's line. Longitudinal seams are shared between adjacent strips.
export function shelter(beach) {
  const v = [],
    rgb = [],
    indices = [],
    uv = [],
    N = 14,
    M = 6;
  const push = (x, y, z, tint, u, w) => {
    v.push(x, y, z);
    rgb.push(tint, tint, tint);
    uv.push(u, w);
    return v.length / 3 - 1;
  };
  for (let j = 0; j <= M; j++) {
    for (let i = 0; i <= N; i++) {
      const f = i / N,
        t = j / M,
        angle = f * Math.PI;
      const x = -0.5 * Math.cos(angle),
        arch = Math.sin(angle);
      const z = t - 0.5;
      const height = beach ? 0.53 : 0.91;
      const y = 0.5 - height + arch * height - (0.014 + 0.012 * arch) * (j % 2);
      const k = push(x, y, z, 0.81 + arch * 0.32 + 0.067 * (1 - (j % 2)), f, t);
      if (i && j) indices.push(k - N - 2, k - 1, k, k - N - 2, k, k - N - 1);
    }
  }
  for (const j of [0, M]) {
    const side = j ? 1 : -1;
    for (let i = 0; i <= N; i++) {
      const a = (j * (N + 1) + i) * 3,
        x = v[a];
      const seam = Math.abs(x) < 0.024;
      const b = push(x, v[a + 1], side * 0.5, 0.86, i / N, 1);
      push(0.98 * x, -0.5, side * 0.492, seam ? 0.2 : 0.56, i / N, 0);
      if (i) indices.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  }
  for (const x of [-0.5, 0.5]) {
    for (let j = 0; j <= M; j++) {
      const p = (j * (N + 1) + (x > 0 ? N : 0)) * 3;
      const k = push(x, v[p + 1], v[p + 2], 1, j / M, 1);
      push(0.99 * x, -0.5, v[p + 2], 0.56, j / M, 0);
      if (j) indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
export function canvasFabric(wind) {
  const m = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.77,
  });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wind);
    sh.vertexShader =
      "varying vec2 stitch;uniform vec3 airMotion;\n" + washAirGLSL +
      sh.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
 stitch=uv;
 transformed.y+=.0015*length(airMotion.xz)*sin(airMotion.y*1.7+position.z*11.+instanceMatrix[3].x)*(.5+position.y);
 vec3 clothAt=(instanceMatrix*vec4(transformed,1.)).xyz;
 transformed+=washLocal(instanceMatrix,washBend(clothAt,position.x*9.+position.z*7.,9.,.3)*.16*(.5+position.y));`,
      );
    sh.fragmentShader =
      "varying vec2 stitch;\n" +
      sh.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float thread=abs(fract(stitch.y*3.)-.5);
 float aa=max(.008,fwidth(stitch.y)*2.);
 float line=smoothstep(.25-aa,.25+aa,thread);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.77,.57),line*.79);
 diffuseColor.rgb*=.62+.38*smoothstep(.0,.022+aa,abs(thread-.25));`,
      );
  };
  return m;
}

// Pinnae emerge in pairs along a bending rachis. No alpha sorting.
export function frond(far = false) {
  const v = [],
    rgb = [],
    uv = [];
  const leaf = (a, b, c, m) => {
    for (const p of [a, b, c]) {
      v.push(...p);
      uv.push(p[0] + 0.5, p[2] + 0.5);
      rgb.push(m * 0.91, m, 0.8 * m);
    }
  };
  const n = far ? 4 : 10;
  function at(f, z) {
    return [
      f - 0.5,
      0.28 * Math.sin(f * 3.45) - 0.22 * f - 0.48 * Math.abs(z),
      z,
    ];
  }
  for (let i = 0; i < n; i++) {
    const f = i / n,
      t = (i + 1) / n;
    for (const side of [-1, 1]) {
      const w = side * (0.04 + 0.41 * Math.sin(Math.pow(t, 0.74) * Math.PI));
      const a = at(f, 0),
        b = at(t, 0),
        edge = at(Math.min(1, t + 0.13), w);
      leaf(a, b, edge, 0.94 + f * 0.34);
      if (!far)
        leaf(a, edge, at(Math.min(1, t + 0.043), w * 0.86), 0.78 + f * 0.34);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(v, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}
