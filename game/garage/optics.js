import * as T from "three";

// An optical dome with a recessed pupil under a reflective front element.
// Evaluate the studio's overhead windows, wall lights and floor in the
// reflected world direction. No per-frame six-pass capture on mobile.
const studio = /* glsl */ `
  vec3 viewRay = isOrthographic ? vec3(0.,0.,1.) : normalize(vViewPosition);
  vec3 ray = transformDirectionByInverseViewMatrix(reflect(-viewRay,normal), viewMatrix);
  float facing = clamp(dot(normal, viewRay),0.,1.);
  float fresnel = .12 + .88 * pow(1.-facing,5.);
  float radius = length(opticLocal);
  float edgeBlur = clamp(fwidth(radius),.002,.04);
  float iris = smoothstep(.34-edgeBlur,.36+edgeBlur,radius);
  float lip = smoothstep(.90,.99,radius);
  float etch = .5+.5*cos(radius*105.);
  vec3 coating = mix(diffuseColor.rgb, vec3(.10,.036,.29), smoothstep(.55,1.,radius));
  vec3 pupil = vec3(.001,.003,.012) + coating*(.09+iris*(.25 + .18*etch) + lip*.8);
  vec3 light = mix(vec3(.02,.04,.12),vec3(.19,.55,.93),smoothstep(-.04,.45,ray.y));
  light *= .30 + .70*smoothstep(-.6,.38,ray.z);
  // Sky window, divided into three panes by narrow mullions.
  vec2 roof = ray.xz / max(.03,ray.y);
  float aa = clamp(fwidth(roof.x)+fwidth(roof.y),.035,.28);
  vec2 panes = abs(roof-vec2(-.29,.44));
  float windowLight = (1.-smoothstep(.84-aa,.84+aa,panes.x)) *
    (1.-smoothstep(.32-aa,.32+aa,panes.y)) * smoothstep(.05,.25,ray.y);
  float gap = smoothstep(.0,.03+aa*.35,abs(panes.x-.28));
  light += vec3(5.,10.,15.) * windowLight * gap;
  // Vertical side strips, then the cool rim reflected off the tabletop.
  vec2 strip = ray.yz / max(.05,abs(ray.x));
  float w = clamp(fwidth(strip.y),.02,.18);
  float bar = 1.-smoothstep(.09-w,.09+w,abs(strip.y-.40));
  light += (ray.x<0. ? vec3(6.,2.6,1.2) : vec3(.9,4.,9.)) * bar *
    (1.-smoothstep(.53,.68,abs(strip.x-.08))) * smoothstep(.2,.5,abs(ray.x));
  light += vec3(.04,1.1,2.7) * exp(-90.*pow(abs(ray.y+.72),2.)) * max(ray.z,0.);
  outgoingLight = outgoingLight*.34 + pupil + light * (fresnel + .065 * iris);
  #include <opaque_fragment>
`;
export function glass(radius, variant = 0, compact = false) {
  const sphere =
    radius * [1.25, 1.45, 1.21, 1.36, 1.19, 1.33, 1.22, 1.42, 1.25, 1.23][variant];
  const depth = Math.sqrt(sphere * sphere - radius * radius);
  const g = new T.SphereGeometry(
    sphere,
    compact ? 24 : 56,
    compact ? 8 : 20,
    0,
    Math.PI * 2,
    0,
    Math.asin(radius / sphere),
  );
  g.rotateX(Math.PI / 2).translate(0, 0, -depth);
  const m = new T.MeshPhysicalMaterial({
    color: [
      0x145aa1, 0x078880, 0x5141a2, 0x23597d, 0x177bb8, 0x663798, 0x1245ac,
      0x137578, 0x4236b0, 0x1c4f96,
    ][variant],
    metalness: 0.6,
    roughness: 0.13,
    clearcoat: 1,
    clearcoatRoughness: 0.07,
  });
  m.name = "Coated optical glass";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.opticRadius = { value: radius };
    shader.vertexShader =
      "uniform float opticRadius; varying vec2 opticLocal;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n opticLocal=position.xy/opticRadius;",
      );
    shader.fragmentShader =
      "varying vec2 opticLocal;\n" +
      shader.fragmentShader.replace("#include <opaque_fragment>", studio);
  };
  const lens = new T.Mesh(g, m);
  lens.name = "Front element";
  return lens;
}

// An assembly is rigid. Capture its neighbours once in the turntable's
// coordinate system, then rotate lookup rays into that system on the GPU.
// The studio lighting stays stationary while the reflected parts turn.
export function reflectAssembly(renderer, scene, object) {
  const lens = object.getObjectByName("Front element");
  if (!lens) return;
  const target = new T.WebGLCubeRenderTarget(64, { depthBuffer: true });
  const probe = new T.CubeCamera(0.002, 12, target);
  const inverse = new T.Matrix3();
  const m = lens.material;
  m.customProgramCacheKey = () => "glass-with-workshop-probe";
  const compile = m.onBeforeCompile;
  m.onBeforeCompile = (shader) => {
    compile(shader);
    shader.uniforms.workshop = { value: target.texture };
    shader.uniforms.localRay = { value: inverse };
    shader.fragmentShader =
      "uniform samplerCube workshop; uniform mat3 localRay;\n" +
      shader.fragmentShader.replace(
        "outgoingLight = outgoingLight*.34",
        `vec4 nearby = textureCube(workshop,localRay*ray);
       light=mix(light,nearby.rgb*2.3,nearby.a);
       outgoingLight = outgoingLight*.34`,
      );
  };
  lens.onBeforeRender = () =>
    inverse.setFromMatrix4(object.matrixWorld).invert();
  m.addEventListener("dispose", () => target.dispose());
  object.updateMatrixWorld(true);
  lens.geometry.computeBoundingBox();
  probe.position
    .set(0, 0, lens.geometry.boundingBox.max.z)
    .applyMatrix4(lens.matrixWorld);
  // Mounted before the first paint, while the outer group is unrotated.
  const visible = lens.visible;
  lens.visible = false;
  try {
    probe.update(renderer, scene);
  } finally {
    lens.visible = visible;
  }
}
