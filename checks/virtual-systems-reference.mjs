// Optional upstream differential test. The production app stays offline.
// Compile just the named pure calculations, with synthetic inputs in a temp dir.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { resolve, pack, unpack, registry, video } from "../firmware/registry.js";
import { screen } from "../firmware/display.js";
import { predictor, kalman } from "../firmware/filters.js";
import { current } from "../firmware/sensors.js";
const dir = mkdtempSync(join(tmpdir(), "apex-virtual-"));
function get(file) {
  return execFileSync(
    "curl",
    ["-fsSL", "--retry", "2", "https://raw.githubusercontent.com/" + file],
    { encoding: "utf8", maxBuffer: 3e6 },
  );
}
const bf = (k) => get("betaflight/betaflight/2026.12.2/src/main/" + k);
const ap = (k) => get("ArduPilot/ardupilot/Copter-4.6.3/libraries/" + k);
const inav = (k) => get("iNavFlight/inav/9.0.1/src/main/" + k);
function code(source, start, end) {
  const a = source.indexOf(start),
    b = source.indexOf(end, a + start.length);
  assert(a >= 0 && b > a, start + " missing");
  return source.slice(a, b);
}
try {
  const osd = bf("osd/osd.h"),
    meter = bf("sensors/current.c"),
    hud = ap("AP_OSD/AP_OSD.cpp"),
    vtx = ap("AP_VideoTX/AP_VideoTX.cpp");
  const smooth = inav("common/filter.c"),
    smith = inav("flight/smith_predictor.c"),
    kal = inav("flight/kalman.c");
  const bands = code(
    vtx,
    "const uint16_t AP_VideoTX::VIDEO_CHANNELS",
    "};",
  ).split("=")[1];
  // The decision is independent of user-configurable power table values.
  const rules = [bf("io/vtx.c"), inav("io/vtx.c")].map((text) =>
    code(text, "if (!ARMING_FLAG(ARMED) && !failsafeIsActive()", "{").slice(3));
  const source = `
#include <stdio.h>
#include <stdint.h>
#include <stdbool.h>
#include <math.h>
#include <string.h>
#define OSD_PROFILE_COUNT 3
#define USE_OSD_PROFILES
#define FAST_CODE
#define NOINLINE
#define UNUSED(x) ((void)x)
#define M_PIf 3.14159265358979f
#define US2S(x) ((x)*1.e-6f)
#define SITL_BUILD
#define X 0
#define Y 1
#define Z 2
#define XYZ_AXIS_COUNT 3
${code(osd, "#define OSD_PROFILE_BITS_POS", "#define OSD_SD_COLS")}
${code(osd, "#define OSD_TIMER(src", "#define OSD_TIMER_ALARM")}
typedef struct {float RC,alpha,state,dT;} pt1Filter_t;
${code(smooth, "static float pt1ComputeRC", "float pt1FilterApply3")}
${code(inav("flight/smith_predictor.h"), "#define MAX_SMITH_SAMPLES", "float applySmithPredictor")}
${code(smith, "float applySmithPredictor", "#endif")}
${code(inav("flight/kalman.h"), "#define MAX_KALMAN_WINDOW_SIZE", "void gyroKalmanInitialize")}
${kal.slice(kal.indexOf("kalman_t kalmanFilterStateRate"), kal.lastIndexOf("#endif"))}
static struct {int scale,offset;} config;
#define currentSensorVirtualConfig() (&config)
static struct {int amperage,mahDrawnState;} currentMeterVirtualState;
#define updateCurrentmAhDrawnState(...) ((void)0)
${code(meter, "void currentMeterVirtualRefresh", "void currentMeterVirtualRead")}
typedef struct {int enabled,channel_min,channel_max;} screen_t;
screen_t screens[4];
#define get_screen(i) screens[i]
uint16_t channels[11][8]=${bands}};
#define ARMING_FLAG(x) (x)
#define failsafeIsActive() fail
#define VTX_LOW_POWER_DISARM_ALWAYS 1
#define VTX_LOW_POWER_DISARM_UNTIL_FIRST_ARM 2
int main(void){
 struct {int lowPowerDisarm;} settings;
 for(int mode=0; mode<3; mode++)
 for(int ARMED=0; ARMED<=1; ARMED++)
 for(int WAS_EVER_ARMED=0; WAS_EVER_ARMED<=1; WAS_EVER_ARMED++)
 for(int fail=0;fail<=1;fail++) {
  settings.lowPowerDisarm=mode;
  printf("%d %d\\n",${rules[0]},${rules[1]});
 }
 for(unsigned n=0;n<65536;n++){
 unsigned x=OSD_X(n),y=OSD_Y(n),p=0;
 for(int j=1;j<=3;j++)if(VISIBLE_IN_OSD_PROFILE(n,j))p|=1<<(j-1);
 printf("%u %u %u %u %u\\n",x,y,p,OSD_TYPE(n),OSD_POS(x,y));
 }
 for(int i=0;i<11;i++)for(int j=0;j<8;j++)printf("%d\\n",channels[i][j]);
 for(int i=0;i<4;i++)for(int on=0;on<2;on++)for(int channel_value=900;channel_value<=2100;channel_value+=25){
  screens[i]=(screen_t){on,1100+i*50,1750+i*50};
  printf("%d\\n",${code(hud, "get_screen(i).enabled && get_screen(i).channel_min", ") {")});
 }
 for(int j=0;j<3;j++){
   config.scale=100+j*225;config.offset=j*17;
   for(int t=0;t<=1000;t+=5){
     currentMeterVirtualRefresh(0,true,false,t);
     printf("%d\\n",currentMeterVirtualState.amperage);
   }
 }
 for(int j=0;j<4;j++){
  smithPredictor_t p={0};
  smithPredictorInit(&p,j*2.0f,.15f*j,23+j*30,2000);
  gyroKalmanInitialize(25+j*125);
  for(int i=0;i<256;i++){
   float x=(i*37)%213-100;
   gyroKalmanUpdateSetpoint(0,45);
   printf("%.9g %.9g\\n",applySmithPredictor(0,&p,x),gyroKalmanUpdate(0,x));
  }
 }
}
`;
  writeFileSync(join(dir, "probes.c"), source);
  execFileSync("cc", ["-std=c11", "probes.c", "-lm", "-o", "probes"], {
    cwd: dir,
  });
  const rows = execFileSync(join(dir, "probes"), {
    encoding: "utf8",
    maxBuffer: 3e6,
  })
    .trim()
    .split("\n");
  let i = 0;
  const next = () => rows[i++].split(" ").map(Number);
  for (const mode of [0,1,2])
    for (const armed of [false,true])
      for (const ever of [false,true])
        for (const fail of [false,true]) {
          const pair = next();
          for (const [idx,f] of ["bf","inav"].entries()) {
            const profile = resolve(f,{video:1,vtx_power:4,vtx_low_power_disarm:mode});
            assert.equal(video(profile,f,armed,!ever,fail).mw,pair[idx]?25:400);
          }
        }
  console.log("Matched 48 tagged low-power decisions across mode, arm history and failsafe flags.");
  for (let n = 0; n < 65536; n++) {
    const [x, y, b, v, xy] = next();
    assert.deepEqual(unpack(n), [x, y, b, v]);
    assert.equal(pack(x, y, 0), xy);
    assert.equal(pack(x, y, b, v), n);
  }
  for (let band = 0; band < 11; band++)
    for (let ch = 0; ch < 8; ch++)
      assert.equal(
        resolve("ap", { VTX_BAND: band, VTX_CHANNEL: ch }).VTX_FREQ,
        next()[0],
      );
  for (let j = 0; j < 4; j++)
    for (let on = 0; on < 2; on++)
      for (let pwm = 900; pwm <= 2100; pwm += 25) {
        const p = "OSD" + (j + 1) + "_";
        assert.equal(
          !!screen({
            pwm,
            [p + "ENABLE"]: on,
            [p + "CHAN_MIN"]: 1100 + j * 50,
            [p + "CHAN_MAX"]: 1750 + j * 50,
          }),
          !!next()[0],
        );
      }
  for (let j = 0; j < 3; j++) {
    const ex = {
      f: "bf",
      current: 0,
      c: resolve("bf", {
        meter: 1,
        ibatv_scale: 100 + j * 225,
        ibatv_offset: j * 17,
      }),
    };
    for (let t = 0; t <= 1000; t += 5)
      assert.equal(
        Math.round(100 * current(ex, { tick: 1, throttle: t / 1000 }, 0.002)),
        next()[0],
      );
  }
  let max = 0;
  for (let j = 0; j < 4; j++) {
    const a = predictor(0.002, j * 2, 0.15 * j, 23 + j * 30),
      b = kalman(25 + j * 125),
      r = Math.PI / 180;
    for (let n = 0; n < 256; n++) {
      const x = ((n * 37) % 213) - 100,
        [expected, estimate] = next();
      max = Math.max(
        max,
        Math.abs(a(x) - expected),
        Math.abs(b(x * r, 45 * r) / r - estimate),
      );
    }
  }
  assert(max < 0.01, "INAV error " + max);
  assert.equal(rows.length, i);
  // Verify every key against the pinned tables (separate from behavior checks).
  const macros = bf("fc/parameter_names.h");
  const catalogs = {
    bf: bf("cli/settings.c"),
    inav: inav("fc/settings.yaml"),
    ap: execFileSync(
      "curl",
      [
        "-fsSL",
        "--retry",
        "2",
        "https://ardupilot.org/copter/docs/parameters-Copter-stable-V4.6.3.html",
      ],
      { encoding: "utf8", maxBuffer: 6e6 },
    ),
  };
  const local = JSON.parse(
    (await import("node:fs")).readFileSync(
      new URL("../tuning/2026.12.2-catalog.json", import.meta.url),
    ),
  );
  for (const f in registry)
    for (const k in registry[f]) {
      const a = catalogs[f];
      if (f === "bf") {
        // Some identifiers are macros, use the original indexed declaration.
        const line = local.find((x) => x[0] === k)[4];
        const decl = a.split("\n")[line - 1],
          id = decl.match(/PARAM_NAME_\w+/)?.[0];
        assert(
          id
            ? macros
                .split("\n")
                .some((row) => row.includes(id) && row.includes('"' + k + '"'))
            : decl.includes('"' + k + '"'),
          k,
        );
      } else
        assert(
          f === "inav"
            ? new RegExp("^      - name: " + k + "\\s*$", "m").test(a)
            : a.includes("<h3>" + k + ":") || a.includes("<h3>" + k + " "),
          k,
        );
    }
  console.log(
    "Tagged sources matched 923 identifier rows, 65,536 OSD encodings, 88 VTX frequencies, 392 screen conditions, 603 current readings and 1,024 INAV filter pairs. Peak filter delta",
    max,
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}
