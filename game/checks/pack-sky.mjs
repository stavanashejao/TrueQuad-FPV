// A low-frequency HDR radiance layer over the existing 3K cloud photographs.
// Source is the same 1K Radiance file as checks/bake-park-light.mjs.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import { FloatType } from "three";
import { worlds } from "../world.js";
for (const { sky } of worlds) {
  const source = readFileSync(join(process.argv[2], sky + ".hdr"));
  const { data, width, height } = new HDRLoader()
    .setDataType(FloatType)
    .parse(
      source.buffer.slice(source.byteOffset, source.byteOffset + source.length),
    );
  const w = 512,
    h = 256,
    pixels = new Float64Array(w * h * 3);
  let total = 0,
    mass = 0;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const p = 4 * (j * width + i),
        k =
          3 * (Math.floor((j * h) / height) * w + Math.floor((i * w) / width));
      const weight = Math.sin((Math.PI * (j + 0.5)) / height);
      total +=
        weight *
        (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]);
      mass += weight;
      for (let c = 0; c < 3; c++)
        pixels[k + c] += (data[p + c] * (w * h)) / (width * height);
    }
  const scale = (0.35 * mass) / total;
  const image = Buffer.from(
    pixels.map((x) =>
      Math.round((255 * Math.log2(1 + Math.min(63, x * scale))) / 6),
    ),
  );
  await sharp(image, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toFile("public/terrain/" + sky + "-radiance.png");
}
