// Compare the simulator against the tagged C function with a virtual meter.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Vector3 } from "three";
import { Flight, factory } from "../physics.js";
import { current } from "../tuning/profile.js";

const url = `https://raw.githubusercontent.com/betaflight/betaflight/${current}/src/main/sensors/battery.c`;
const source = process.argv[2]
  ? readFileSync(process.argv[2], "utf8")
  : execFileSync("curl", ["-fsSL", url], { encoding: "utf8" });
function extract(signature) {
  const start = source.indexOf(signature);
  const end = source.indexOf("\n}", start);
  assert(start >= 0 && end > start);
  return source.slice(start, end + 2);
}
const cases = [];
for (const capacity of [0, 1, 100, 199, 1100, 20000])
  for (const enabled of [0, 1])
    for (const threshold of [0, 10, 37, 100])
      for (const used of [0, 1, 100, 128, 1000, 1100, 20000])
        cases.push([capacity, enabled, threshold, used]);
const harness = `
#include <stdint.h>
#include <stdio.h>
#define constrain(x,lo,hi) ((x)<(lo)?(lo):((x)>(hi)?(hi):(x)))
enum { BATTERY_OK, BATTERY_WARNING, BATTERY_CRITICAL };
static int consumptionState, batteryCellCount = 4;
static struct { int useConsumptionAlerts; } config;
#define batteryConfig() (&config)
static struct {
  unsigned batteryCapacity, consumptionWarningPercentage;
  unsigned vbatmincellvoltage, vbatmaxcellvoltage;
} pack, *currentBatteryProfile = &pack;
static struct { unsigned mAhDrawn; } currentMeter;
static struct { unsigned displayFiltered; } voltageMeter;
${extract("uint8_t calculateBatteryPercentageRemaining(void)\n{")}
${extract("static void batteryUpdateConsumptionState(void)\n{")}
int main(void) {
  unsigned capacity, threshold, used;
  int enabled;
  while (scanf("%u %d %u %u", &capacity, &enabled, &threshold, &used) == 4) {
    pack.batteryCapacity = capacity;
    pack.consumptionWarningPercentage = threshold;
    config.useConsumptionAlerts = enabled;
    currentMeter.mAhDrawn = used;
    consumptionState = BATTERY_OK;
    batteryUpdateConsumptionState();
    printf("%d\\n", consumptionState);
  }
}
`;
const dir = mkdtempSync(join(tmpdir(), "apex-battery-"));
try {
  writeFileSync(join(dir, "probe.c"), harness);
  execFileSync("cc", ["-std=c11", "probe.c", "-o", "probe"], { cwd: dir });
  const expected = execFileSync(join(dir, "probe"), {
    input: cases.map((c) => c.join(" ")).join("\n") + "\n",
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .map(Number);
  assert.equal(expected.length, cases.length);
  cases.forEach(([capacity, enabled, threshold, used], i) => {
    const s = new Flight(
      {
        ...factory(),
        bf: {
          v: current,
          bat_capacity: capacity,
          use_cbat_alerts: enabled ? "ON" : "OFF",
          cbat_alert_percent: threshold,
          vbat_cutoff_percent: 60,
        },
      },
      new Vector3(0, 1, 0),
      { speed: 0, az: 0, alt: 0 },
    );
    s.amps = 0;
    s.meter.used = used;
    s.meter.update(s, 1);
    assert.equal(s.meter.stage, expected[i], cases[i].join(" "));
    assert.equal(s.meter.alert, expected[i] > 0, cases[i].join(" "));
    assert.equal(s.meter.cut, 1);
  });
  console.log(
    `Matched tagged Betaflight consumption state in ${cases.length} cases`,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
