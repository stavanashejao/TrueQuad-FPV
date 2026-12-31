// Optional art export. Keep the standalone models outside the Android bundle.
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { Box3 } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { catalog, stackKits } from "../garage/parts.js";
import { partModel, stackModel } from "../garage/models.js";
import { release } from "../menu-quad.js";

// GLTFExporter uses the asynchronous FileReader interface to pack binary chunks.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const dest = process.argv[2] ?? "artwork";
const out = join(dest, "models");
mkdirSync(out, { recursive: true });
const exporter = new GLTFExporter();
const loader = new GLTFLoader();
let count = 0;
async function save(id, name, mesh) {
  mesh.name = name;
  mesh.scale.multiplyScalar(0.001); // millimeters to glTF meters
  const bounds = new Box3().setFromObject(mesh, true);
  const bytes = await exporter.parseAsync(mesh, { binary: true });
  const doc = await loader.parseAsync(bytes, "");
  const restored = new Box3().setFromObject(doc.scene, true);
  if (
    restored.isEmpty() ||
    ![
      restored.min.distanceTo(bounds.min),
      restored.max.distanceTo(bounds.max),
    ].every((v) => v < 1e-6)
  )
    throw new Error("Export mismatch " + id);
  writeFileSync(join(out, id + ".glb"), new Uint8Array(bytes));
  release(mesh);
  release(doc.scene);
  count++;
}
for (const p of Object.values(catalog).flat())
  if (!p.id.endsWith("-off")) await save(p.id, p.name, partModel(p));
for (const [i, {name}] of stackKits.entries())
  await save("stack-" + i, name, stackModel(i));
console.log("Exported and checked", count, "3D models.");
