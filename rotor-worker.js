import { RotorFlow } from "./rotor-flow.js";
self.onmessage = ({ data }) => {
  try {
    const flow = new RotorFlow(data);
    let mean = 0;
    for (let t = 1; t <= flow.steps; t++) {
      flow.step();
      const r = flow.result();
      if (t > flow.steps / 2) mean += (2 * r.mean) / flow.steps;
      if (t % Math.max(1, flow.steps / 36) === 0)
        self.postMessage({ ...r, average: mean }, [
          r.top.buffer,
          r.plane.buffer,
        ]);
    }
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
