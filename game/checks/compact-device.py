"""Summarise TrueQuad frame exports for an Android QA session. Does not certify display timing."""

import argparse, json, math, statistics
from pathlib import Path


def calculate(data, rate):
    if data.get("format") != "truequad-render-sample" or data.get("version") != 1:
        raise ValueError("Use Save frame timings from a paused flight")
    frames = data["frameMs"]
    if not frames or not all(
        isinstance(x, (int, float)) and math.isfinite(x) and x > 0 for x in frames
    ):
        raise ValueError("Missing or invalid frame intervals")
    ordered = sorted(frames)

    def pct(p):
        return ordered[math.ceil(len(frames) * p) - 1]

    budget = 1000 / rate
    fps = 1000 / statistics.mean(frames)
    duration = sum(frames) / 1000

    def minute(seq):
        elapsed = 0
        for i, x in enumerate(seq):
            elapsed += x
            if elapsed >= 60000:
                return round(1000 * (i + 1) / elapsed, 2)

    return dict(
        park=data.get("park"),
        revision=data.get("revision"),
        target=rate,
        seconds=round(duration, 2),
        median=statistics.median(frames),
        p95=pct(0.95),
        p99=pct(0.99),
        average=round(fps, 2),
        slowestPercentFPS=round(
            1000 / statistics.mean(ordered[-math.ceil(0.01 * len(frames)) :]), 2
        ),
        overBudget=sum(ms > budget for ms in frames),
        over50=sum(ms > 50 for ms in frames),
        over100=sum(ms > 100 for ms in frames),
        firstMinute=minute(frames),
        lastMinute=minute(reversed(frames)),
        truncated=len(frames) < data["totalDrawIntervals"],
        meetsDrawThresholds=duration >= 90
        and fps >= 0.95 * rate
        and pct(0.95) <= 1.1 * budget
        and pct(0.99) <= 2 * budget
        and max(frames) <= 100,
        displayVerified=False,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", type=int, choices=[30, 60, 120])
    parser.add_argument("files", type=Path, nargs="+")
    args = parser.parse_args()
    for file in args.files:
        print(json.dumps(calculate(json.loads(file.read_text()), args.target)))
