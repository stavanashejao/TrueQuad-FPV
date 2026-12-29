import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
test("Offline worker fetches only changed files, rejects mismatches and keeps the previous version playable", async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "apex-web-"));
  const assets = temp + "/dist",
    origin = "https://example.test";
  const data = new Map(),
    fetched = [];
  const cache = {
    match: (key) => data.get(key)?.clone(),
    put: (key, r) => data.set(key, r),
    keys: () => Array.from(data.keys(), (k) => new Request(origin + k)),
    delete: (r) => data.delete(new URL(r.url).pathname),
  };
  const caches = { open: async () => cache, keys: () => [] };
  const create = () => {
    execFileSync(process.execPath, [path.resolve("cache.js")], { cwd: temp });
    const self = { location: { origin }, clients: { claim() {} } };
    const fetch = async (file) => {
      fetched.push(file);
      return new Response(
        fs.readFileSync(assets + (file === "/" ? "/index.html" : file)),
      );
    };
    vm.runInNewContext(fs.readFileSync(assets + "/sw.js", "utf8"), {
      caches,
      self,
      crypto,
      URL,
      fetch,
    });
    return self;
  };
  const dispatch = (handler, url = "/") =>
    new Promise((resolve) =>
      handler({
        waitUntil: resolve,
        respondWith: resolve,
        request: new Request(origin + url),
      }),
    );
  try {
    fs.mkdirSync(assets);
    fs.writeFileSync(assets + "/index.html", "before");
    fs.writeFileSync(assets + "/sound.ogg", "song");
    const old = create();
    await dispatch(old.oninstall);
    await dispatch(old.onactivate);
    assert.equal(fetched.length, 2);
    fs.writeFileSync(assets + "/index.html", "after");
    const next = create();
    fs.writeFileSync(assets + "/index.html", "truncated");
    await assert.rejects(dispatch(next.oninstall), /Content changed/);
    assert.equal(await (await dispatch(old.onfetch)).text(), "before");
    fs.writeFileSync(assets + "/index.html", "after");
    fetched.length = 0;
    await dispatch(next.oninstall);
    assert.equal(await (await dispatch(old.onfetch)).text(), "before");
    await dispatch(next.onactivate);
    assert.equal(data.size, 2);
    assert.equal(
      await (await dispatch(next.onfetch, "/index.html")).text(),
      "after",
    );
    assert.equal(
      await (await dispatch(next.onfetch, "/sound.ogg")).text(),
      "song",
    );
    assert.deepEqual(fetched, ["/"]);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
