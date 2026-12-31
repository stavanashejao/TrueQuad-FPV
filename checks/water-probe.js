import * as T from "three";
import { WaterField } from "../parks/water.js";

// Exercise the production vertex shader on actual bathymetry. The only
// override is raster position. Encode metres in RG bytes to avoid requiring
// renderable floating-point attachments or a readback in the game.
export function probeWater(id, land, water, cam, renderer, eye) {
  const field = new WaterField(id, land.ground);
  const N = 128;
  const grid = new T.BufferGeometry(),
    v = new Float32Array(N * 3);
  const salt = [-3.5, -1.75, 0, 1.25, 2.75];
  const x0 = id === 2 ? 1514 : eye[0],
    z0 = id === 2 ? 1440 : eye[2];
  for (let i = 0; i < N; i++) {
    v[i * 3] = 0.25 * ((i % 32) - 16);
    v[i * 3 + 2] = salt[i % salt.length];
  }
  grid.setAttribute("position", new T.BufferAttribute(v, 3));
  const uniforms = {
    ...water.uniforms,
    origin: { value: new T.Vector2(x0, z0) },
    waves: { value: null },
    waveHeight: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: water.vertexShader.replace(
      /gl_Position=projectionMatrix.*?;/g,
      "gl_PointSize=1.;gl_Position=vec4(2.*(float(gl_VertexID)+.5)/128.-1.,0.,0.,1.);",
    ),
    fragmentShader: `varying vec3 pos;void main(){
       float n=floor((pos.y+1.)*32767.+.5);
       gl_FragColor=vec4(floor(n/256.),mod(n,256.),0.,255.)/255.;
    }`,
  });
  const points = new T.Points(grid, material);
  points.frustumCulled = false;
  const target = new T.WebGLRenderTarget(N, 1);
  const pix = new Uint8Array(N * 4);
  let worst = 0,
    samples = 0;
  for (const speed of [0, 4, 17]) {
    field.setWind(-speed, speed * 0.3);
    uniforms.waveHeight.value = field.hs;
    for (const t of [0, 4.9, 4219.691]) {
      uniforms.waves.value = field.pack(t);
      renderer.setRenderTarget(target);
      renderer.render(points, cam);
      renderer.readRenderTargetPixels(target, 0, 0, N, 1, pix);
      renderer.setRenderTarget(null);
      for (let i = 0; i < N; i++) {
        const expected = field.height(x0 + v[i * 3], z0 + v[i * 3 + 2], t);
        const actual = (pix[i * 4] * 256 + pix[i * 4 + 1]) / 32767 - 1;
        worst = Math.max(worst, Math.abs(expected - actual));
        samples++;
      }
    }
  }
  grid.dispose();
  material.dispose();
  target.dispose();
  console.log("pixels water probe", id, samples, worst);
  if (!(worst < 0.002)) throw Error("Water height mismatch " + worst);
}
