// FPV camera optics. A real FPV lens squeezes the edges instead of stretching
// them, and its CMOS sensor reads the picture line by line, so a shaking
// frame bends it into jello.
import * as T from "three";
import { fullScreen } from "./parks/film-light.js";

// 0 is a flat photo lens, 1 a full equidistant fisheye.
export const curvature = 0.6;
const half = (fov) => (Math.min(160, fov) * Math.PI) / 360;
// Screen radius (1 at the top edge) to distance on the flat render, and back.
// The vertical field of view along the centre line never changes.
export function spread(r, fov, s = curvature) {
  const v = half(fov);
  return s ? (Math.tan(Math.min(1.5, s * r * v)) / Math.tan(s * v)) * Math.tan(v) : r * Math.tan(v);
}
export function gather(rho, fov, s = curvature) {
  const v = half(fov);
  return s ? Math.atan((rho / Math.tan(v)) * Math.tan(s * v)) / (s * v) : rho / Math.tan(v);
}
// The flat render has to reach the curved picture's corners.
export function sourceFov(fov, aspect, s = curvature) {
  const corner = Math.hypot(aspect, 1);
  return (Math.atan(spread(corner, fov, s) / corner) * 360) / Math.PI;
}
// Share of the flat render's detail left at the centre of the curved picture.
export function sharpness(fov, aspect, s) {
  const v = half(fov);
  return s ? ((s * v) / Math.tan(s * v)) * Math.tan(v) / Math.tan(half(sourceFov(fov, aspect, s))) : 1;
}
// Real cameras are 4:3 or 16:9. A phone filling its whole wide screen asks
// for corners no sensor has, so ease the curve before the middle goes soft.
const eased = new Map();
export function curveFor(fov, aspect) {
  const key = fov.toFixed(1) + "/" + aspect.toFixed(3);
  let s = eased.get(key);
  if (s === undefined) {
    s = curvature;
    if (sharpness(fov, aspect, s) < 0.75) {
      let low = 0.05, high = curvature;
      for (let i = 0; i < 24; i++) {
        s = (low + high) / 2;
        if (sharpness(fov, aspect, s) < 0.75) high = s;
        else low = s;
      }
      s = low;
    }
    if (eased.size > 64) eased.clear();
    eased.set(key, s);
  }
  return s;
}
// Diagonal view in degrees, the figure camera makers print on the box.
export function diagonal(fov, aspect, s = curvature) {
  return (Math.atan(spread(Math.hypot(aspect, 1), fov, s)) * 360) / Math.PI;
}
// Move a projected marker to where the curved picture shows that point.
export function bend(point, fov, aspect, s = curvature) {
  if (!s) return point;
  const tall = Math.tan(half(sourceFov(fov, aspect, s)));
  const x = point.x * tall * aspect, y = point.y * tall, rho = Math.hypot(x, y);
  if (rho < 1e-6) return point;
  const k = gather(rho, fov, s) / rho;
  point.x = (x * k) / aspect;
  point.y = y * k;
  return point;
}
export const pictures = [0, 16 / 9, 4 / 3];
// Largest picture of the camera's shape that fits the screen.
export function pictureSize(shape, width, height) {
  const aspect = pictures[shape];
  if (!aspect) return [width, height];
  const w = Math.min(width, height * aspect);
  return [Math.round(w), Math.round(w / aspect)];
}
// Lines of wobble down the picture follow the vibration frequency times the
// sensor readout time. The real lens always shows a rotor that lost material.
// Camera vibration adds the frame's own shake. Flat leaves damage out.
export function jello(s, level) {
  const camera = s.hw?.p.camera;
  const readout = !camera || camera.type === "Analog" ? 0.012 : 0.008;
  let worst = 0, which = 0;
  for (let i = 0; i < 4; i++) {
    const loss = s.damage[i], wear = s.motorDamage[i] + 0.65 * (s.armDamage?.[i] ?? 0);
    // Same imbalance as the frame model. A bare hub turns smoothly.
    const bare = Math.min(1, Math.max(0, (1 - loss) / 0.04));
    const pull = (0.27 * loss * (1 - 0.35 * loss) * bare + 0.044 * wear) * (s.rps[i] / s.maxSpin);
    if (pull > worst) (worst = pull), (which = i);
  }
  const damage = s.o.lens === 1 ? 0 : 0.18 * worst;
  return {
    amount: Math.min(0.018, damage + Math.max(0, level - 0.005) * 0.005 * s.o.cameraVib),
    waves: 2 * Math.PI * Math.min(14, s.rps[which] * readout),
    phase: s.rotorPhase?.[which] ?? 0,
  };
}

export function lensPass(renderer) {
  let copy, scene, eye, quad;
  const size = new T.Vector2();
  function dispose() {
    copy?.dispose();
    quad?.geometry.dispose();
    quad?.material.dispose();
    copy = quad = null;
  }
  function draw(fov, aspect, s, shake) {
    if (!renderer.copyFramebufferToTexture || (!s && !(shake?.amount > 2e-4))) return false;
    renderer.getDrawingBufferSize(size);
    if (copy && (copy.image.width !== size.x || copy.image.height !== size.y)) {
      copy.dispose();
      copy = null;
    }
    if (!copy) {
      copy = new T.FramebufferTexture(size.x, size.y);
      copy.minFilter = copy.magFilter = T.LinearFilter;
      copy.generateMipmaps = false;
    }
    if (!quad) {
      scene = new T.Scene();
      eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      quad = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          toneMapped: false,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            photo: { value: null },
            // tan(curve), its angle per radius, flat half height, aspect
            shape: { value: new T.Vector4() },
            shake: { value: new T.Vector3() },
          },
          vertexShader: fullScreen,
          // Both images are finished display colours, so copy them unchanged.
          fragmentShader: `varying vec2 v;uniform sampler2D photo;uniform vec4 shape;uniform vec3 shake;
          void main(){
            vec2 p=(2.*v-1.)*vec2(shape.w,1.);
            if(shape.y>0.){
              float r=length(p);
              p*=r>1e-4?shape.x*tan(shape.y*r)/r:shape.x*shape.y;
            }
            vec2 uv=p/vec2(shape.z*shape.w,shape.z)*.5+.5;
            float line=shake.y*v.y+shake.z;
            uv+=shake.x*vec2(sin(line),.45*cos(line));
            gl_FragColor=vec4(texture2D(photo,clamp(uv,0.,1.)).rgb,1.);
          }`,
        }),
      );
      quad.frustumCulled = false;
      scene.add(quad);
    }
    const u = quad.material.uniforms, v = half(fov);
    u.photo.value = copy;
    if (s) u.shape.value.set(Math.tan(v) / Math.tan(s * v), s * v, Math.tan(half(sourceFov(fov, aspect, s))), aspect);
    else u.shape.value.set(1, 0, 1, aspect);
    u.shake.value.set(shake?.amount ?? 0, shake?.waves ?? 0, shake?.phase ?? 0);
    renderer.copyFramebufferToTexture(copy);
    renderer.render(scene, eye);
    return true;
  }
  return { draw, dispose };
}
