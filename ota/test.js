import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { generateKeyPairSync, createHash } from "node:crypto";
import { pack } from "./package.js";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "apex-ota-"));
try {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 3072,
  });
  const pub = tmp + "/pub",
    priv = tmp + "/priv";
  fs.writeFileSync(priv, privateKey.export({ type: "pkcs8", format: "pem" }));
  fs.writeFileSync(pub, publicKey.export({ type: "spki", format: "pem" }));
  const base = tmp + "/base",
    next = tmp + "/next",
    feed = tmp + "/feed";
  fs.mkdirSync(base);
  fs.mkdirSync(next);
  const payload = Buffer.concat(
    Array.from({ length: 65536 }, (_, i) =>
      createHash("sha256").update(String(i)).digest(),
    ),
  );
  fs.writeFileSync(base + "/game.js", payload);
  fs.writeFileSync(
    next + "/game-v2.js",
    Buffer.concat([
      payload.subarray(0, 120000),
      Buffer.from("insert"),
      payload.subarray(120000),
    ]),
  );
  fs.writeFileSync(base + "/index.html", "game.js");
  fs.writeFileSync(next + "/index.html", "game-v2.js");
  for (const dir of [base, next])
    fs.writeFileSync(dir + "/unchanged.txt", "unchanged");
  pack(base, base, 6, 0, pub);
  const index = base + "/baseline.idx";
  pack(next, feed, 6, 1, priv, index);
  if (fs.readdirSync(feed + "/objects").length !== 2)
    throw Error("Published unchanged data");
  fs.copyFileSync(feed + "/6.idx", tmp + "/one");
  pack(next, feed, 6, 2, priv, index);
  const wrong = tmp + "/other-base";
  pack(next, wrong, 7, 0, pub);
  pack(next, tmp + "/wrong", 7, 1, priv, wrong + "/baseline.idx");
  fs.copyFileSync(tmp + "/wrong/7.idx", feed + "/7.idx");
  if (fs.existsSync("dist/index.html")) {
    const out = tmp + "/assets",
      copy = tmp + "/copy",
      live = tmp + "/delta";
    pack("dist", out, 6, 0, pub);
    fs.cpSync("dist", copy, { recursive: true });
    fs.appendFileSync(copy + "/index.html", "\n<!-- test -->\n");
    pack(copy, live, 6, 1, priv, out + "/baseline.idx");
    const files = fs.readdirSync(live + "/objects");
    if (files.length !== 1) throw Error("Shipping unchanged assets");
    fs.writeFileSync(tmp + "/gamebase", out);
    console.log(
      "Web game index-only patch",
      fs.statSync(live + "/objects/" + files[0]).size,
      "compressed bytes plus",
      fs.statSync(live + "/6.idx").size,
      "bytes signed index",
    );
  }
  const compile = ["-d", tmp, "android/Updates.java", "ota/UpdateTest.java"];
  const options = { stdio: "inherit" };
  if (process.env.ECJ)
    execFileSync(
      "java",
      [
        "-jar",
        process.env.ECJ,
        "-nowarn",
        "-source",
        "1.8",
        "-target",
        "1.8",
        ...compile,
      ],
      options,
    );
  else execFileSync("javac", compile, options);
  execFileSync(
    "java",
    ["-cp", tmp, "games.apexfpv.valleys.UpdateTest", tmp],
    options,
  );
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
