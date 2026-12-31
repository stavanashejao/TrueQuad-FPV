import { makeLand } from "../world.js";
import { size } from "./terrain.js";

// One request per launch. No worker writes to a live scene. If the WebView
// refuses module workers (local assets), the same generator runs inline.
export async function loadPark(id) {
  if (id>=3 || typeof Worker === "undefined") return makeLand(id);
  let worker;
  try {
    worker = new Worker(new URL("./generate.js", import.meta.url), {
      type: "module",
    });
    const heights = await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Terrain preparation timed out")),
        12000,
      );
      worker.onmessage = (e) => {
        clearTimeout(timer);
        resolve(e.data);
      };
      worker.onerror = (e) => {
        clearTimeout(timer);
        e.preventDefault();
        reject(Error(e.message));
      };
      worker.postMessage(id);
    });
    if (
      heights instanceof Float32Array &&
      heights.length === (size(id) + 1) ** 2
    )
      return makeLand(id, null, heights);
  } catch (e) {
    console.warn("Local terrain fallback", e.message);
  } finally {
    worker?.terminate();
  }
  return makeLand(id);
}
