// Local packaging only. Publication requires a separate, explicit release step.
import fs from "node:fs";
import path from "node:path";
import { createHash, createPublicKey, sign } from "node:crypto";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
const hash = (b) => createHash("sha256").update(b).digest("hex");
const table = Array.from({ length: 256 }, (_, i) =>
  createHash("sha256").update(String(i)).digest().readUInt32BE(),
);
// Content-defined boundaries resynchronize after an insertion in a bundle.
export function* blocks(data) {
  let from = 0,
    gear = 0;
  for (let i = 0; i < data.length; i++) {
    gear = ((gear << 1) + table[data[i]]) >>> 0;
    const n = i + 1 - from;
    if (n >= 65536 || (n >= 8192 && (gear & 16383) === 0)) {
      yield data.subarray(from, i + 1);
      from = i + 1;
      gear = 0;
    }
  }
  if (from < data.length) yield data.subarray(from);
}
export function pack(dir, out, build, sequence, keyFile, baseline) {
  if (!/^[1-9]\d{0,8}$/.test(build) || !/^\d{1,12}$/.test(sequence))
    throw Error("Expected Android build and integer update sequence");
  const base = Number(sequence) === 0;
  const bundled = new Set();
  const originals = new Set();
  let fingerprint = "";
  if (!base && !baseline) throw Error("Missing original baseline");
  if (!base && baseline) {
    const index = fs.readFileSync(baseline, "ascii");
    if (!index.startsWith("apex-v1 " + build + " 0\n"))
      throw Error("Baseline is for another build");
    fingerprint = " " + hash(index);
    for (const line of index.split("\n").slice(1)) originals.add(line);
    for (const match of index.matchAll(/:([0-9a-f]{64})/g))
      bundled.add(match[1]);
  }
  const lines = [`apex-v1 ${build} ${sequence}${fingerprint}`];
  const key = fs.readFileSync(keyFile);
  const pub = createPublicKey(key);
  if (
    pub.asymmetricKeyType !== "rsa" ||
    pub.asymmetricKeyDetails.modulusLength < 3072
  )
    throw Error("Use an RSA update key of at least 3072 bits");
  if (
    !base &&
    pub.export({ format: "pem", type: "spki" }).trim() === key.toString().trim()
  )
    throw Error("Signing needs APEX_OTA_KEY");
  if (!base) {
    const pinned = fs.readFileSync(
      path.join(path.dirname(baseline), "update.der"),
    );
    if (!pinned.equals(pub.export({ format: "der", type: "spki" })))
      throw Error("Signing key does not match installed game");
  }
  fs.mkdirSync(out, { recursive: true });
  if (!fs.existsSync(path.join(dir, "index.html")))
    throw Error("Missing game bundle");
  for (const file of fs.readdirSync(dir, { recursive: true }).sort()) {
    const f = path.join(dir, file);
    if (fs.lstatSync(f).isDirectory() || file === "sw.js") continue;
    // Web-only copies. The Android bundle already holds every layout.
    if (file.startsWith("map-packs")) continue;
    if (
      !fs.lstatSync(f).isFile() ||
      file.includes("..") ||
      !/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(html|js|wasm|mjs|css|webmanifest|svg|png|jpg|ogg|woff2|bin|txt)$/.test(
        file,
      )
    )
      throw Error("Unexpected game asset " + file);
    const bytes = fs.readFileSync(f);
    const list = [];
    for (const block of blocks(bytes)) {
      const id = hash(block);
      list.push(block.length + ":" + id);
      if (!base && !bundled.has(id)) {
        const dest = path.join(out, "objects", id);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        if (!fs.existsSync(dest))
          fs.writeFileSync(dest, gzipSync(block, { level: 9 }));
      }
    }
    if (!list.length) throw Error("Empty file " + file);
    const line = file + " " + hash(bytes) + " " + list.join(",");
    lines.push(originals.has(line) ? "=" + file : line);
  }
  const payload = lines.join("\n") + "\n";
  if (payload.length + 2048 > 1048576)
    throw Error("Index exceeds Android size limit");
  if (base) {
    fs.writeFileSync(path.join(out, "baseline.idx"), payload);
    fs.writeFileSync(
      path.join(out, "update.der"),
      pub.export({ format: "der", type: "spki" }),
    );
  } else {
    const sig = sign("RSA-SHA256", Buffer.from(payload), key);
    fs.writeFileSync(
      path.join(out, build + ".idx"),
      sig.toString("base64") + "\n" + payload,
    );
  }
}
if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [dir, out, build, sequence] = process.argv.slice(2);
  const key =
    Number(sequence) === 0
      ? process.env.APEX_OTA_PUBLIC
      : process.env.APEX_OTA_KEY;
  if (!key)
    throw Error(
      "Provide APEX_OTA_PUBLIC for the base, or APEX_OTA_KEY for an update",
    );
  if (Number(sequence) > 0 && !process.env.APEX_OTA_BASE)
    throw Error("Provide APEX_OTA_BASE for this Android version");
  pack(dir, out, build, sequence, key, process.env.APEX_OTA_BASE);
}
