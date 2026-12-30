import { nearest } from "./intelligence/coach.js";
import { fault } from "./intelligence/models.js";
import { record, summary } from "./telemetry.js";
self.onmessage = ({ data }) => {
  try {
    if(data.coach){
      const rows=record(data.options[0],0,true,.48);
      const m=summary(rows,true);
      const match=!rows.at(-1).stopped && Math.abs(rows[355].target-171.84)<2 && m.clip<10 && !m.propLoss && !m.motorLoss && nearest(m);
      self.postMessage({pattern:match?fault(m):""});
      return;
    }
    self.postMessage({
      runs: data.options.map((o, i) =>
        record(o, data.scenario, data.both || i === 1, data.amplitude),
      ),
    });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
