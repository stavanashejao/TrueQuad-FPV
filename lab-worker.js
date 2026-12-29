import { record } from "./telemetry.js";
self.onmessage = ({ data }) => {
  try {
    self.postMessage({
      runs: data.options.map((o, i) =>
        record(o, data.scenario, i === 1, data.amplitude),
      ),
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
