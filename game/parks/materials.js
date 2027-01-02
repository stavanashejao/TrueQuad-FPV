import * as T from "three";
import { KTXLoader } from "three/addons/loaders/KTXLoader.js";

// Only albedo is block compressed. Data textures keep independent channels.
// KTX is already oriented for GL and includes every mip, including 2x2 and 1x1.
export const compressedSurfaces = new Set([
  "asphalt_02",
  "brick_wall_005",
  "concrete_floor_02",
  "concrete_tiles_02",
  "concrete_wall_004",
  "sand_01",
  "sandy_gravel",
  "weathered_brown_planks",
  "grass_path_2",
  "leafy_grass",
  "aerial_grass_rock",
  "cliff_side",
  "red_sand",
  "rock_face_03",
  "aerial_beach_01",
  "fir_tree_01_bark_diff",
]);

export function unpackSurface(buffer, low) {
  const data = new KTXLoader().parse(buffer, true);
  if (
    data.format !== T.RGB_ETC2_Format ||
    data.width !== 1024 ||
    data.height !== 1024 ||
    data.mipmapCount !== 11 ||
    data.mipmaps.some(
      ({ data, width, height }, i) =>
        width !== 1024 >> i ||
        height !== width ||
        data.byteLength !== Math.max(4, width) ** 2 / 2,
    )
  )
    throw Error("Invalid ETC2 mip chain");
  const mips = data.mipmaps.slice(low ? 1 : 0);
  const texture = new T.CompressedTexture(
    mips,
    mips[0].width,
    mips[0].height,
    data.format,
  );
  texture.needsUpdate = true;
  return texture;
}

// The plant sheet is the one surface with a cutout, so it keeps alpha and has
// twice the size. Its mips are baked with constant leaf coverage.
function unpackPlants(buffer, low) {
  const data = new KTXLoader().parse(buffer, true);
  if (data.format !== T.RGBA_ETC2_EAC_Format || data.width !== 2048 || data.mipmapCount !== 12)
    throw Error("Invalid plant sheet");
  const mips = data.mipmaps.slice(low ? 1 : 0);
  const texture = new T.CompressedTexture(mips, mips[0].width, mips[0].height, data.format);
  texture.needsUpdate = true;
  return texture;
}

export function materialLoader(renderer, quality) {
  const etc = renderer?.extensions?.has?.("WEBGL_compressed_texture_etc");
  const loader = new T.TextureLoader();
  return async (name) => {
    const base = name.startsWith("/") ? name : "/terrain/" + name;
    if (etc && compressedSurfaces.has(name)) {
      try {
        const response = await fetch(base + ".ktx.bin");
        if (response.ok)
          return unpackSurface(await response.arrayBuffer(), quality === 0);
      } catch {
        // Older offline packs and some WebViews only have the JPEG route.
      }
    }
    if (name === "plants") {
      if (etc)
        try {
          const response = await fetch(base + ".ktx.bin");
          if (response.ok) return unpackPlants(await response.arrayBuffer(), quality === 0);
        } catch {
          // Fall through to the picture file.
        }
      // Installed apps only accept the file types they shipped with, so the
      // picture travels as .bin and is unwrapped here.
      const response = await fetch(base + ".webp.bin");
      const url = URL.createObjectURL(new Blob([await response.arrayBuffer()], { type: "image/webp" }));
      try {
        return await loader.loadAsync(url);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return loader.loadAsync(base + ".jpg");
  };
}

// Continuous value noise. Sample straight from world metres, with no UV or
// cell-dependent seeds. Derivatives of the cubic interpolation vanish at edges.
export const patchGLSL = `
#ifndef GROUND_PATCH
#define GROUND_PATCH
 float patchKey(vec2 cell) {
   vec3 h=fract(cell.xyx*vec3(.1031,.11369,.13787));
   h+=dot(h,h.yzx+19.19);
   return fract((h.x+h.y)*h.z);
 }
 float groundPatch(vec2 p) {
   vec2 i=floor(p), t=fract(p);
   t=t*t*(3.-2.*t);
   return mix(mix(patchKey(i),patchKey(i+vec2(1,0)),t.x),
              mix(patchKey(i+vec2(0,1)),patchKey(i+vec2(1)),t.x),t.y);
 }
#endif
`;

// Thin foliage approximation for Lambert leaves. Use the same direct
// light as the front face. Cloud and night intensity propagate automatically.
export function leafLight(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <opaque_fragment>",
    `
    #if NUM_DIR_LIGHTS > 0
    vec3 incident=directionalLights[0].direction;
    float through=clamp(-dot(normal,incident),0.,1.);
    float rim=max(0.,dot(-normalize(vViewPosition),incident));
    outgoingLight+=diffuseColor.rgb*directionalLights[0].color*
      vec3(.16,.19,.055)*(.14+.86*through)*(.32+.68*rim*rim);
    #endif
    #include <opaque_fragment>`,
  );
}

export function loadRadiance(name, quality) {
  if (
    quality < 2 ||
    typeof Image === "undefined" ||
    /jsdom/i.test(globalThis.navigator?.userAgent || "")
  )
    return Promise.resolve(null);
  return new T.TextureLoader()
    .loadAsync("/terrain/" + name + "-radiance.png")
    .then(
      (tex) => {
        tex.wrapS = T.RepeatWrapping;
        tex.colorSpace = T.NoColorSpace;
        return tex;
      },
      () => null,
    );
}

export const radianceGLSL = `
 uniform sampler2D skyRadiance;
 uniform float useRadiance;
 vec3 skyEnergy(vec2 uv,vec2 dx,vec2 dy){
   return exp2(textureGrad(skyRadiance,uv,dx,dy).rgb*6.)-1.;
 }
`;
