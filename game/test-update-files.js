import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

test("Every shipped file is a type that installed apps accept in an update", () => {
  const rule = readFileSync("android/Updates.java", "utf8").match(/\\\\\.\((html[^)]+)\)/)[1];
  assert(readFileSync("ota/package.js", "utf8").includes(rule), "packer and app agree");
  const ok = new RegExp("^([A-Za-z0-9_-]+/)*[A-Za-z0-9_.-]+\\.(" + rule + ")$");
  const files = readdirSync("public", { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => (f.parentPath + "/" + f.name).slice("public/".length));
  assert(files.length > 500);
  assert.deepEqual(files.filter((f) => f !== "sw.js" && !f.startsWith("map-packs") && !ok.test(f)), []);
});
