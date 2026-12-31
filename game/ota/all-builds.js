// Generate a complete, incremental feed for every OTA-capable Android APK.
// Publication is a separate, explicit operation after all reconstructions pass.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash, createPublicKey, verify } from "node:crypto";
import { pathToFileURL } from "node:url";
import { pack } from "./package.js";

const read = fs.readFileSync;
const hash = (b) => createHash("sha256").update(b).digest("hex");
const signer =
  "d9ea06788fe1e54f63a4dab087f449ac41c037ed1dec78abce3834b233c5d338";
function run(command, args, options = {}) {
  return execFileSync(command, args, {
    maxBuffer: 192 * 1024 * 1024,
    encoding: "utf8",
    ...options,
  });
}
function git(...args) {
  return run("git", args).trim();
}
function check(value, reason) {
  if (!value) throw Error(reason);
}

export function releases(refs) {
  const versions = new Set();
  for (const line of refs.trim().split("\n")) {
    const ref = line.split(/\s+/).at(-1);
    const match = ref.match(
      /^refs\/(?:heads\/android-|tags\/v)(\d+\.\d+(?:\.\d+)?)$/,
    );
    if (!match) continue;
    const [major, minor] = match[1].split(".").map(Number);
    if (major > 1 || (major === 1 && minor >= 5)) versions.add(match[1]);
  }
  check(versions.size, "No published OTA builds found");
  return [...versions].sort((a, b) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
}

// Never derive a sequence from unsigned data, a different baseline or another APK.
function previous(file, base, build) {
  const bytes = read(file),
    split = bytes.indexOf(10);
  const data = bytes.subarray(split + 1);
  const publicKey = createPublicKey({
    key: read(path.join(base, "update.der")),
    format: "der",
    type: "spki",
  });
  check(
    split > 0 &&
      verify(
        "RSA-SHA256",
        data,
        publicKey,
        Buffer.from(bytes.subarray(0, split).toString("ascii"), "base64"),
      ),
    "Invalid signature " + file,
  );
  const header = data.toString("ascii").split("\n", 1)[0].split(" ");
  const sequence = Number(header[2]);
  check(
    header.length === 4 &&
      header[0] === "apex-v1" &&
      header[1] === String(build) &&
      Number.isSafeInteger(sequence) &&
      sequence > 0 &&
      header[3] === hash(read(path.join(base, "baseline.idx"))),
    "Incompatible index " + file,
  );
  return { sequence, body: data.subarray(data.indexOf(10) + 1) };
}

export function plan({ target, base, build, feed, output, key }) {
  const index = path.join(base, "baseline.idx");
  const file = build + ".idx";
  const old = path.join(feed, file);
  const prior = fs.existsSync(old) ? previous(old, base, build) : null;
  const sequence = (prior?.sequence ?? 0) + 1;
  pack(target, output, build, sequence, key, index);
  const candidate = path.join(output, file);
  const next = previous(candidate, base, build);
  const same = prior
    ? next.body.equals(prior.body)
    : next.body
        .toString("ascii")
        .trimEnd()
        .split("\n")
        .every((line) => line.startsWith("=")) &&
      next.body.toString("ascii").trimEnd().split("\n").length ===
        read(index, "ascii").trimEnd().split("\n").length - 1;
  if (same) {
    if (prior) fs.copyFileSync(old, candidate);
    else fs.unlinkSync(candidate);
  }
  return {
    build,
    prior: prior?.sequence ?? 0,
    sequence: same ? sequence - 1 : sequence,
    changed: !same,
  };
}

function extract(version, root, tools) {
  const ref = "refs/remotes/origin/android-" + version;
  const names = git("ls-tree", "--full-tree", "--name-only", ref).split("\n");
  const namesAPK = names.filter((x) => /^[\w.-]+\.apk$/.test(x));
  check(namesAPK.length === 1, "Expected one published APK for " + version);
  const apk = namesAPK[0];
  const digest = git("show", ref + ":" + apk.replace(/\.apk$/, "-SHA256.txt"))
    .split("\n")
    .find((line) => line.endsWith("  " + apk))
    ?.split(" ")[0];
  const bytes = run("git", ["show", ref + ":" + apk], { encoding: null });
  check(hash(bytes) === digest, "APK checksum mismatch " + version);
  return unpack(version, root, tools, apk, bytes);
}

function unpack(version, root, tools, apk, bytes) {
  const src = path.join(root, version);
  fs.mkdirSync(src);
  const file = path.join(src, apk);
  fs.writeFileSync(file, bytes);
  const cert = run(path.join(tools, "apksigner"), [
    "verify",
    "--print-certs",
    file,
  ]);
  check(
    cert.includes("Signer #1 certificate SHA-256 digest: " + signer),
    "Unexpected APK certificate " + version,
  );
  const info = run(path.join(tools, "aapt2"), ["dump", "badging", file]);
  const match = info.match(
    /^package: name='games\.apexfpv\.valleys' versionCode='(\d+)' versionName='([^']+)'/,
  );
  check(match && match[2] === version, "APK identity mismatch " + version);
  run("unzip", ["-q", file, "assets/*", "-d", src]);
  const base = path.join(src, "assets");
  check(
    read(path.join(base, "baseline.idx"), "ascii").startsWith(
      "apex-v1 " + match[1] + " 0\n",
    ),
    "Missing or mismatched embedded baseline " + version,
  );
  return { version, build: Number(match[1]), base };
}

function runAll() {
  const { TOOLS: tools, ECJ: ecj, APEX_OTA_KEY: key } = process.env;
  check(
    tools && key,
    "Set TOOLS and APEX_OTA_KEY to the Android tools and external release key",
  );
  const target = path.resolve(process.argv[2] || "dist"),
    feed = path.resolve(process.argv[3] || "build/ota-feed");
  check(
    fs.existsSync(path.join(target, "index.html")),
    "Missing production game",
  );
  check(!fs.existsSync(feed), "Choose a new feed worktree path");
  const refs = git(
    "ls-remote",
    "--refs",
    "origin",
    "refs/heads/android-*",
    "refs/tags/v*",
    "refs/heads/ota",
  );
  const versions = releases(refs);
  git(
    "fetch",
    "--quiet",
    "origin",
    "refs/heads/ota:refs/remotes/origin/ota",
    ...versions.map(
      (v) => "refs/heads/android-" + v + ":refs/remotes/origin/android-" + v,
    ),
  );
  const tip = git("rev-parse", "origin/ota");
  check(
    refs.includes(tip + "\trefs/heads/ota"),
    "Feed changed while fetching. Retry.",
  );
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "truequad-all-"));
  try {
    const apks = versions.map((v) => extract(v, tmp, tools));
    // A previously distributed test build can predate its public branch.
    // Pin the exact file, then apply all the same Android identity checks.
    for (const extra of process.argv.slice(4)) {
      const match = extra.match(
        /^([0-9]+\.[0-9]+(?:\.[0-9]+)?)=([0-9a-f]{64})=(.+)$/,
      );
      check(match, "Expected version=sha256=path for test baseline");
      const [, version, digest, file] = match;
      check(
        !apks.some((apk) => apk.version === version),
        "Duplicate baseline " + version,
      );
      const bytes = read(file);
      check(hash(bytes) === digest, "Test APK checksum mismatch " + version);
      apks.push(unpack(version, tmp, tools, "test.apk", bytes));
    }
    const builds = new Set(apks.map((x) => x.build));
    check(builds.size === apks.length, "Duplicate Android build");
    const old = path.join(tmp, "old"),
      output = path.join(tmp, "output");
    fs.mkdirSync(old);
    fs.mkdirSync(output);
    for (const file of git("ls-tree", "--full-tree", "--name-only", tip)
      .split("\n")
      .filter((n) => n.endsWith(".idx"))) {
      check(
        builds.has(Number(file.slice(0, -4))),
        "No published APK for " + file,
      );
      fs.writeFileSync(
        path.join(old, file),
        run("git", ["show", tip + ":" + file], { encoding: null }),
      );
    }
    const compile = ["-d", tmp, "android/Updates.java", "ota/VerifyFeed.java"];
    if (ecj) run("java", ["-jar", ecj, "-17", "-nowarn", ...compile]);
    else run("javac", compile);
    const results = [];
    for (const apk of apks) {
      const { version, build, base } = apk;
      const result = plan({ target, base, build, feed: old, output, key });
      const prior = path.join(old, build + ".idx");
      const before = [];
      if (result.prior) {
        // The previous pack needs the original object store for its first install.
        if (!fs.existsSync(path.join(old, "objects"))) {
          // The OTA branch keeps its object store at repository root.
          const tar = run("git", ["archive", tip, "objects"], {
            cwd: git("rev-parse", "--show-toplevel"),
            encoding: null,
          });
          run("tar", ["-xf", "-", "-C", old], { input: tar });
        }
        before.push(old, prior);
      }
      run(
        "java",
        [
          "-cp",
          tmp,
          "games.apexfpv.valleys.VerifyFeed",
          base,
          target,
          output,
          ...before,
        ],
        { stdio: "inherit" },
      );
      results.push({ version, ...result });
    }
    check(
      git(
        "ls-remote",
        "--refs",
        "origin",
        "refs/heads/android-*",
        "refs/tags/v*",
        "refs/heads/ota",
      ) === refs,
      "Published versions changed. Retry with refreshed inputs.",
    );
    git("worktree", "add", "--detach", feed, tip);
    // Preserve all historical blocks for interrupted downloads. Copy verified
    // output only after every build passes. No signing material enters Git.
    fs.cpSync(output, feed, { recursive: true });
    console.table(results);
    console.log("Verified feed worktree", feed);
    console.log("Review changes before publishing to the ota branch.");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  runAll();
