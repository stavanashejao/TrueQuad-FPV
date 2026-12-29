import { record } from "./telemetry.js";
self.onmessage = ({ data }) => {
  try {
    self.postMessage({
      runs: data.options.map((o) => record(o, data.scenario)),
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
