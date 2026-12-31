// Compile only the public scalar input functions. Inputs are pinned before
// compilation. No board, USB, hardware or aircraft functions are linked.
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { rate } from "../tuning/profile.js";
import { copterExpo, inavExpo } from "../garage/firmware.js";
import { source, body } from "./pinned.mjs";
const bf = source("bf");
const dir = mkdtempSync(join(tmpdir(), "stick-"));
try {
  writeFileSync(
    join(dir, "ref.cpp"),
    `
#include <cmath>
#include <cstdio>
#include <cstdint>
#define MAX(a,b) ((a)>(b)?(a):(b))
float constrainf(float x,float a,float b){return fmaxf(a,fminf(x,b));}
#define constrain_float constrainf
float power3(float x){return x*x*x;}
float power5(float x){return x*x*x*x*x;}
struct Profile{int rcExpo[1], rcRates[1], rates[1]; int quickRatesRcExpo;} p;
auto currentControlRateProfile=&p;
${bf.match(/^#define (?:SETPOINT_RATE_LIMIT_(?:MIN|MAX)|RC_RATE_INCREMENTAL) .*/gm).join("\n")}
${bf.slice(bf.indexOf("static float applyBetaflightRates"), bf.indexOf("STATIC_UNIT_TESTED void scaleRawSetpointToFpvCamAngle"))}
${body("inav", "int16_t rcLookup(")}
${body("ap", "float input_expo(")}
int main(){
 float (*functions[])(int,float,float)={applyBetaflightRates,applyRaceFlightRates,applyKissRates,applyActualRates,applyQuickRates};
 int mode,r,s,e,t,q;
 while(scanf("%d%d%d%d%d%d",&mode,&r,&s,&e,&t,&q)==6){
 p.rcRates[0]=r;p.rates[0]=s;p.rcExpo[0]=e;p.quickRatesRcExpo=q;
 float x=t/500.f;
 float v=mode<5?constrainf(functions[mode](0,x,fabsf(x)),-1998,1998):mode==5?rcLookup(t,e)/500.f:input_expo(x,e/100.f);
 printf("%.10g\\n",v);
 }}
`,
  );
  execFileSync("g++", ["-O2", "-ffp-contract=off", "ref.cpp", "-o", "ref"], {
    cwd: dir,
  });
  const names = [
    "BETAFLIGHT",
    "RACEFLIGHT",
    "KISS",
    "ACTUAL",
    "QUICK",
    "INAV",
    "COPTER",
  ];
  for (const [m, name] of names.entries()) {
    const cases = [];
    for (const [r, s] of m < 5
      ? [
          [7, 67],
          [100, 70],
          [200, 99],
          [1, 99],
        ]
      : [[1, 1]])
      for (const e of m === 6
        ? [-50, -10, 0, 30, 75, 94, 95, 100]
        : [0, 1, 20, 50, 70, 99, 100])
        for (const q of m === 4 ? [0, 1] : [0])
          for (let t = -500; t <= 500; t++) cases.push([m, r, s, e, t, q]);
    const out = execFileSync(join(dir, "ref"), [], {
      input: cases.map((c) => c.join(" ")).join("\n") + "\n",
      encoding: "utf8",
      maxBuffer: 8e6,
    })
      .trim()
      .split("\n")
      .map(Number);
    assert.equal(out.length, cases.length);
    let max = 0;
    for (const [i, [, r, s, e, t, q]] of cases.entries()) {
      const x = t / 500;
      const v =
        m === 6
          ? copterExpo(x, e / 100)
          : m === 5
            ? inavExpo(x, e)
            : rate(
                {
                  rates_type: name,
                  roll_rc_rate: r,
                  roll_srate: s,
                  roll_expo: e,
                  quickrates_rc_expo: q ? "ON" : "OFF",
                  roll_rate_limit: 1998,
                },
                "roll",
                x,
              );
      max = Math.max(max, Math.abs(out[i] - v));
    }
    console.log(name, cases.length, max);
    assert(max < (m < 5 ? 0.025 : 1e-6));
  }
} finally {
  rmSync(dir, { recursive: true });
}
