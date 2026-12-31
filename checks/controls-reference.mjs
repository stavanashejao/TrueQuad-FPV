// Run only pure scalar calculations in pinned upstream sources.
import { body, source } from "./pinned.mjs";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { throttleCurve } from "../tuning/profile.js";
import { inavThrottle, copterShape } from "../garage/firmware.js";
const dir = mkdtempSync(join(tmpdir(), "controls-"));
try {
  const bf = source("bf");
  const code = `
#include <cmath>
#include <cstdio>
#include <cstdint>
#define MAX(a,b) ((a)>(b)?(a):(b))
#define MIN(a,b) ((a)<(b)?(a):(b))
float constrainf(float x,float a,float b){return fmaxf(a,fminf(x,b));}
#define constrain_float constrainf
namespace bf {
struct Profile{int thrMid8,thrExpo8,thrHover8;} p;
auto currentControlRateProfile=&p;
${bf.slice(bf.indexOf("#ifndef THROTTLE_LOOKUP_LENGTH"), bf.indexOf("#define SETPOINT_RATE_LIMIT_MIN"))}
${bf.slice(bf.indexOf("static float quadraticBezier"), bf.indexOf("    switch (currentControlRateProfile->rates_type)", bf.indexOf("void initRcProcessing")))}
}
}
#undef THROTTLE_LOOKUP_LENGTH
namespace inav {
struct controlConfig_t{struct {int rcMid8,rcExpo8;} throttle;} c;
int idle=0, rx=0;
struct Rx{int mincheck;} r;
Rx* rxConfig(){return &r;}
#define PWM_RANGE_MIN 1000
#define PWM_RANGE_MAX 2000
#define feature(x) false
#define constrain constrainf
#define EXTENDED_FASTRAM
int getThrottleIdleValue(){return 1000+idle*10;}
int getMaxThrottle(){return 2000;}
int rxGetChannelValue(int){return rx;}
#define THROTTLE 0
${source("inav").slice(source("inav").indexOf("#define THROTTLE_LOOKUP_LENGTH"))}
${body("rc", "int16_t throttleStickMixedValue(")}
}
#define is_negative(x) ((x)<-1e-7f)
#define is_zero(x) (fabsf(x)<1e-7f)
#define is_positive(x) ((x)>1e-7f)
#define sq(x) ((x)*(x))
#define safe_sqrt sqrtf
${body("ap", "float sqrt_controller(")}
${body("attitude", "float AC_AttitudeControl::input_shaping_ang_vel(").replace("AC_AttitudeControl::", "")}
int main(){
 int kind;
 float a,b,c,d,e;
 while(scanf("%d%f%f%f%f%f",&kind,&a,&b,&c,&d,&e)==6) {
  if(kind==0){
   bf::p={(int)a,(int)b,(int)c};
   bf::initRcProcessing();
   printf("%.10g\\n",bf::rcLookupThrottle(d));
  }else if(kind==1){
   using namespace inav;
   inav::c.throttle={(int)a,(int)b};
   idle=(int)c;
   r.mincheck=(int)d;
   rx=(int)e;
   generateThrottleCurve(&inav::c);
   printf("%d\\n",throttleStickMixedValue());
  }else printf("%.10g\\n",input_shaping_ang_vel(a,b,c,d,e));
 }
}`;
  writeFileSync(join(dir, "ref.cpp"), code);
  execFileSync("g++", ["-O2", "-ffp-contract=off", "ref.cpp", "-o", "ref"], {
    cwd: dir,
  });
  function compare(title, rows, calculate, limit) {
    const output = execFileSync(join(dir, "ref"), [], {
      input: rows.map((r) => r.join(" ")).join("\n") + "\n",
      encoding: "utf8",
      maxBuffer: 12e6,
    })
      .trim()
      .split("\n")
      .map(Number);
    assert.equal(output.length, rows.length);
    let max = 0;
    for (let i = 0; i < rows.length; i++) {
      const error = Math.abs(output[i] - calculate(...rows[i]));
      assert(error <= limit, [...rows[i], error].join(" "));
      max = Math.max(max, error);
    }
    console.log(title, rows.length, max);
  }
  const betaflight = [],
    inav = [],
    ap = [];
  for (const m of [0, 1, 23, 50, 82, 99, 100])
    for (const e of [0, 30, 100]) {
      for (let x = 0; x <= 1000; x++) {
        for (const h of [0, 35, 50, 100])
          betaflight.push([0, m, e, h, x / 1000, 0]);
        for (const idle of [0, 8, 30])
          for (const low of [1000, 1100, 1999])
            inav.push([1, m, e, idle, low, x + 1000]);
      }
    }
  for (const prev of [-7, 0, 0.5, 12])
    for (const accel of [0, 1, 45, 2000])
      for (const dt of [1 / 480, 0.02])
        for (const tc of [0, 0.005, 0.12, 0.4])
          for (let y = -100; y <= 100; y++)
            ap.push([2, prev, y / 10, accel, dt, tc]);
  compare(
    "BF throttle",
    betaflight,
    (_, thr_mid, thr_expo, thr_hover, x) =>
      throttleCurve({ thr_mid, thr_expo, thr_hover }, x),
    2e-6,
  );
  compare(
    "INAV PWM",
    inav,
    (_, thr_mid, thr_expo, throttle_idle, min_check, x) =>
      1000 +
      10 * throttle_idle +
      Math.round(
        inavThrottle(
          { thr_mid, thr_expo, throttle_idle, min_check },
          x / 1000 - 1,
        ) *
          (1000 - 10 * throttle_idle),
      ),
    0,
  );
  compare("Copter rad/s", ap, (_, ...args) => copterShape(...args), 3e-6);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
