// Offline material preparation. Input files are the CC0 Poly Haven originals.
// node checks/bake-park-light.mjs <folder> (uses the sharp version in the lockfile)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { Vector3, SphericalHarmonics3, FloatType } from "three";
import { worlds } from "../world.js";
const dir = process.argv[2],
  probes = [];
for (const name of new Set(worlds.flatMap((p) => [p.rock, p.ground]))) {
  const size = 512,
    buffer = Buffer.alloc(size * size * 3);
  const [normals, rough] = await Promise.all(
    ["nor_gl", "rough"].map((kind) =>
      sharp(join(dir, name + "_" + kind + ".jpg"))
        .resize(size, size)
        .removeAlpha()
        .toColourspace("srgb")
        .raw()
        .toBuffer(),
    ),
  );
  for (let j = 0; j < buffer.length; j += 3) {
    buffer[j] = normals[j];
    buffer[j + 1] = normals[j + 1];
    buffer[j + 2] = rough[j];
  }
  await sharp(buffer, { raw: { width: size, height: size, channels: 3 } })
    .jpeg({ quality: 86, chromaSubsampling: "4:4:4" })
    .toFile("public/terrain/" + name + "_surface.jpg");
}
for (const [i, w] of worlds.entries()) {
  const buffer = readFileSync(join(dir, w.sky + ".hdr"));
  const { data, width, height } = new HDRLoader()
    .setDataType(FloatType)
    .parse(
      buffer.buffer.slice(
        buffer.byteOffset,
        buffer.byteOffset + buffer.byteLength,
      ),
    );
  const sh = new SphericalHarmonics3(),
    n = new Vector3(),
    rgb = new Vector3(),
    basis = [];
  const offset = [0.967, 0.958, 0.946][i];
  for (let j = 0; j < height; j++)
    for (let k = 0; k < width; k++) {
      const el = Math.PI * (0.5 - (j + 0.5) / height),
        az = 2 * Math.PI * ((k + 0.5) / width - offset);
      const weight = (Math.cos(el) * 2 * Math.PI ** 2) / (width * height);
      n.set(
        Math.cos(el) * Math.cos(az),
        Math.sin(el),
        Math.cos(el) * Math.sin(az),
      );
      SphericalHarmonics3.getBasisAt(n, basis);
      rgb.fromArray(data, 4 * (j * width + k));
      for (let m = 0; m < 9; m++)
        sh.coefficients[m].addScaledVector(rgb, basis[m] * weight);
    }
  const mean =
    sh.coefficients[0].dot(new Vector3(0.2126, 0.7152, 0.0722)) /
    Math.sqrt(4 * Math.PI);
  if (!(mean > 0)) throw Error("HDR decode failed");
  probes.push(
    sh
      .scale(0.35 / mean)
      .toArray()
      .map((v) => +v.toFixed(6)),
  );
}
writeFileSync("parks/probes.json", JSON.stringify(probes) + "\n");
