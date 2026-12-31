// Compile only the public scalar input functions. Inputs are pinned before
// compilation. No board, USB, hardware or aircraft functions are linked.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { rate } from "../tuning/profile.js";
import { copterExpo, inavExpo } from "../garage/firmware.js";
const sources = {
  bf: [
    "betaflight/betaflight/2026.12.2/src/main/fc/rc.c",
    "cd6d4462ea704e1e9fc269ab4cd9abf558e0c5ca3e3e01f46840d8e554855f86",
  ],
  inav: [
    "iNavFlight/inav/9.0.1/src/main/fc/rc_curves.c",
    "915cc4c5c8d0ec6f0aa5968ce4ce4ce647e5f3179a12484fd77cd482d3fa3639",
  ],
  ap: [
    "ArduPilot/ardupilot/Copter-4.6.3/libraries/AP_Math/control.cpp",
    "baa8adfe92785a8c04c580a5e8dd23e81cf133982902c22ae008129fe5f7d5cb",
  ],
};
function source(f) {
  const [path, digest] = sources[f];
  const s = process.argv[2]
    ? readFileSync(join(process.argv[2], f + ".src"))
    : execFileSync("curl", [
        "-fsSL",
        "https://raw.githubusercontent.com/" + path,
      ]);
  assert.equal(createHash("sha256").update(s).digest("hex"), digest);
  return s.toString();
}
function body(f, start) {
  const s = source(f),
    a = s.indexOf(start),
    b = s.indexOf("\n}", a);
  assert(a >= 0 && b > a);
  return s.slice(a, b + 2);
}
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
