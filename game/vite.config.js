import fs from "node:fs";
import path from "node:path";
const dir = path.resolve("node_modules/@huggingface/transformers/dist");
const files = [
  "transformers.min.js",
  "ort-wasm-simd-threaded.jsep.wasm",
  "ort-wasm-simd-threaded.jsep.mjs",
];
export default {
  plugins: [
    {
      name: "local-assistant",
      configureServer(server) {
        server.middlewares.use("/inference", (req, res, next) => {
          const name = req.url.slice(1).split("?")[0];
          if (!files.includes(name)) return next();
          res.setHeader(
            "Content-Type",
            name.endsWith(".wasm")
              ? "application/wasm"
              : "application/javascript",
          );
          fs.createReadStream(path.join(dir, name)).pipe(res);
        });
      },
      closeBundle() {
        if (!fs.existsSync("dist/index.html")) return;
        fs.mkdirSync("dist/inference", { recursive: true });
        for (const file of files)
          fs.copyFileSync(path.join(dir, file), "dist/inference/" + file);
        // Park layouts are fetched on demand. Android reads its bundled copy.
        fs.cpSync("map-packs", "dist/map-packs", { recursive: true });
      },
    },
  ],
};
