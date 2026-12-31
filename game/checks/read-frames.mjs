// Local reader for Pause → Graphics → Save frame timings. A draw sample
// cannot establish Android presentation cadence, power or input latency.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function inspect(sample, hz) {
  if (![30, 60, 90, 120].includes(hz))
    throw Error("Use a target of 30, 60, 90 or 120 Hz.");
  if (sample?.format !== "truequad-render-sample" || sample.version !== 1)
    throw Error("Expected a v1 render sample.");
  const intervals = sample.frameMs;
  if (
    !Array.isArray(intervals) ||
    !intervals.length ||
    intervals.length > 14400 ||
    intervals.some((x) => !Number.isFinite(x) || x <= 0)
  )
    throw Error("Invalid draw intervals.");
  const sorted = intervals.slice().sort((a, b) => a - b);
  const pct = (p) => sorted[Math.ceil(p * sorted.length) - 1];
  const duration = intervals.reduce((a, b) => a + b, 0) / 1000;
  const nominal = 1000 / hz;
  const stalls = intervals.flatMap((dt, i) =>
    dt > 100 ? [{ interval: i + 1, ms: dt }] : [],
  );
  return {
    park: sample.park,
    targetHz: hz,
    draws: sorted.length + 1,
    sampleSeconds: +duration.toFixed(2),
    drawsPerSecond: +(sorted.length / duration).toFixed(2),
    p50Ms: pct(0.5),
    p95Ms: pct(0.95),
    p99Ms: pct(0.99),
    worstMs: pct(1),
    onePercentProxy: +(1000 / pct(0.99)).toFixed(2),
    missedTargetIntervalsEstimate: intervals.reduce(
      (a, dt) => a + Math.max(0, Math.round(dt / nominal) - 1),
      0,
    ),
    stalls,
    summary: sample.summary,
    measuredPresentation: false,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (!process.argv[3])
    throw Error("node checks/read-frames.mjs TARGET_HZ FILE.json [MORE.json]");
  for (const file of process.argv.slice(3)) {
    const text = readFileSync(file, "utf8");
    if (text.length > 6000000) throw Error("Unexpected export size.");
    console.log(
      JSON.stringify(
        inspect(JSON.parse(text), Number(process.argv[2])),
        null,
        2,
      ),
    );
  }
}
