import { optionIndex } from "./options.js";
import { JSDOM } from "jsdom";
import { createCanvas } from "@napi-rs/canvas";
import fs from "node:fs";
import assert from "node:assert/strict";
import * as T from "three";
import { landscape } from "./landscape.js";
import {launchSite} from "./launch.js";
import {skyMask} from "./navigation.js";
import { landmarks, collisionGrid } from "./landmarks.js";
import { makeLand, course, worlds } from "./world.js";
import { craft } from "./craft.js";
import { frames, dt, factory, Flight } from "./physics.js";
import { registerHooks } from "node:module";
const source = process.argv.includes("--source");
if (source) {
  registerHooks({
    resolve(name, c, next) {
      if (name.startsWith("@fontsource") || name.endsWith(".css"))
        return {
          shortCircuit: true,
          url: 'data:text/javascript,export default ""',
        };
      if (
        name.startsWith("./") &&
        !name.endsWith(".js") &&
        !name.endsWith(".json")
      )
        name += ".js";
      return next(name, c);
    },
  });
}
const dom = new JSDOM(
  fs.readFileSync(source ? "index.html" : "dist/index.html", "utf8"),
  {
    url: "https://appassets.androidplatform.net/",
    pretendToBeVisual: true,
  },
);
for (let key of [
  "window",
  "document",
  "MutationObserver",
  "location",
  "localStorage",
  "HTMLDialogElement",
])
  globalThis[key] = dom.window[key];
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
}
globalThis.fetch = async () => new Response();
let acknowledged = false;
let otaState = "idle 0 0 0 0";
const operations = [];
window.ApexUpdates = {
  ready() {
    acknowledged = true;
  },
  status() {
    return otaState;
  },
  request(op) {
    operations.push(op);
    if (op === "check") otaState = "available 0 2 0 4096";
    if (op === "install") otaState = "staged 0 0 4096 4096";
  },
};
await import(
  source
    ? "./main.js"
    : "./dist/assets/" +
      fs.readdirSync("dist/assets").find((file) => /^index-.*js$/.test(file))
);
const click = (q) => {
  const elm = document.querySelector(q);
  assert(elm, q);
  elm.click();
};
assert(document.querySelector("#shop"));
assert(document.querySelector('[data-step="next"]').disabled);
assert.equal(document.querySelector("#shop .modelSlot").childElementCount,0);
assert(document.querySelectorAll(".skuGrid img").length>=15);
click('[data-step="pick-frame-1"]');
click('[data-step="category-build"]');
const harness = document.querySelector('[data-build="lead"]');
harness.value = "2";
harness.dispatchEvent(new window.Event("change",{bubbles:true}));
assert.equal(document.querySelector('[data-build="lead"]').value,"2");
click('[data-step="category-frame"]');
assert.equal(document.querySelectorAll("#shop .staticKit img").length,1);
assert.equal(document.querySelector("#shop .staticKit img").getAttribute("src"),"/parts/frame-1.png");
click('[data-step="group-Stack"]');
click('[data-step="stack-0"]');
assert.equal(document.querySelectorAll("#shop .staticKit img").length,3);
click('[data-step="group-Airframe"]');
click('[data-step="pick-frame-4-1"]');
assert.equal(document.querySelectorAll("#shop .staticKit img").length,1);
click('[data-step="pick-frame-1"]');
assert.equal(document.querySelectorAll("#shop .staticKit img").length,3);
click('[data-step="group-Powertrain"]');
click('[data-step="category-pack"]');
click('[data-step="chem-Li-ion"]');
assert(document.querySelector('[data-step="pick-pack-1-3"][aria-pressed=true]'));
click('[data-step="chem-LiPo"]');
click('[data-step="group-Video"]');
assert(!document.querySelector('[data-step="category-power"]'));
assert(!document.querySelector(".txSteps"));
for (const [index, steps] of [[0,["Auto","25 mW","100 mW","400 mW","1 W"]],[1,["Auto","25 mW","400 mW","800 mW","1.6 W"]]]) {
  click('[data-step="pick-vtx-'+index+'"]');
  assert.deepEqual(Array.from(document.querySelectorAll(".txSteps button"), b=>b.textContent), steps);
  assert.equal(document.querySelector(".txSteps [aria-pressed=true]").textContent,"Auto");
  click('[data-step="output-power-'+(index?1600:1000)+'"]');
  assert.equal(document.querySelector(".txSteps [aria-pressed=true]").textContent,steps.at(-1));
}
click('[data-step="pick-vtx-4"]');
assert(!document.querySelector(".txSteps"));
click('[data-step="next"]');
click('[data-step="next"]');
const purchased = JSON.parse(localStorage.getItem("apex.garage"));
assert.equal(purchased.parts.power,"power-auto");
assert(purchased.pending && purchased.owned.includes("frame-1"));
assert.equal(purchased.builds["frame-1"].lead,2);
click('[data-step="fw-inav"]');
click('[data-step="next"]');
click('[data-step="next"]');
assert(!document.querySelector("dialog").open);
assert.equal(
  JSON.parse(localStorage.getItem("apex.build")).altTune.family,
  "inav",
);
click('#tabs [data-act="nav:1"]');
{
  click('[data-act="packBench"]');
  click("#storePack");
  click("#packClimate");
  click("#packApply");
  assert.equal(JSON.parse(localStorage.getItem("apex.build")).charge,50);
  click('[data-act="packBench"]');
  click("#fullPack");
  click("#packApply");
  assert.equal(JSON.parse(localStorage.getItem("apex.build")).charge,100);
}
click('[data-act="close"]');
click('[data-act="nav:5"]');
function editSystem(key,x){
 const el=document.querySelector('[data-option="'+key+'"]');assert(el,key);el.value=String(x);el.dispatchEvent(new window.Event("input",{bubbles:true}));assert(el.validity.valid,key);
}
const inavGain = document.querySelector('[data-gain="mc_p_roll"]');
inavGain.value = "67";
inavGain.dispatchEvent(new window.Event("input", { bubbles: true }));
// Mission Planner keeps its pages under DATA, SETUP, CONFIG and SIMULATION.
function openPage(name){
 const q='#altSettings [data-step="'+name+'"]';
 for(const top of ["SETUP","CONFIG","SIMULATION"]){
  if(document.querySelector(q)) break;
  click('#altSettings [data-top="'+top+'"]');
 }
 click(q);
}
function checkFeatureTabs(){
 assert(!document.querySelector("#gpsSetup,#editOSD"));
 openPage("GPS");
 assert(document.querySelector("#gpsSetup")&&!document.querySelector("#editOSD"));
 openPage("OSD");
 assert(document.querySelector("#editOSD")&&!document.querySelector("#gpsSetup"));
}
checkFeatureTabs();
click('[data-hud="objective"]');
editSystem("osd_units",2);
click('[data-step="save"]');
assert.equal(
  JSON.parse(localStorage.getItem("apex.build")).altTune.values.mc_p_roll,
  67,
);
assert.equal(JSON.parse(localStorage.getItem("apex.build")).extensions.inav.osd_units,2);
assert.equal(JSON.parse(localStorage.getItem("apex.build")).osd.hud.objective,false);
// Existing FC stays programmed through cosmetic buys.
assert(!document.querySelector("dialog").open);
click('[data-act="nav:4"]');
click('[data-step="category-led"]');
click('[data-step="pick-led-3"]');
click('[data-step="pattern-3"]');
click('[data-step="next"]');
click('[data-step="next"]');
assert(!document.querySelector('[data-step="fw-inav"]'));
assert(!JSON.parse(localStorage.getItem("apex.garage")).pending);
assert(!document.querySelector('[data-step="tune"]'));
assert.equal(JSON.parse(localStorage.getItem("apex.build")).ledMode, 3);
click('[data-step="next"]');
click('[data-act="nav:5"]');
assert.equal(document.querySelector('[data-gain="mc_p_roll"]').value, "67");
click('[data-act="close"]');
assert(!document.querySelector("dialog").open);
click('[data-act="nav:4"]');
click('[data-step="group-Stack"]');
click('[data-step="stack-1"]');
click('[data-step="next"]');
click('[data-step="next"]');
assert(!JSON.parse(localStorage.getItem("apex.garage")).pending);
click('[data-step="next"]');
click('[data-act="nav:5"]');
function selectFirmware(family) {
  const select = document.querySelector("#modelTune");
  select.value = family;
  select.dispatchEvent(new window.Event("change", { bubbles:true }));
}
selectFirmware("ap");
assert(document.querySelector("#altSettings.ap"));
checkFeatureTabs();
for (const tab of ["DATA", "Radio", "Battery", "Motors", "FailSafe", "Video", "Logging", "Flight Modes", "GeoFence", "Basic Tuning", "Loiter", "Acro", "Filters", "Extended Tuning"]) {
  openPage(tab);
  assert(document.querySelector('#altSettings [data-step="' + tab + '"][aria-pressed="true"]'), tab);
}
// The FailSafe pictures press the real parameter.
openPage("FailSafe");
click('#altSettings [data-pick="FS_THR_ENABLE:3"]');
assert.equal(document.querySelector('[data-option="FS_THR_ENABLE"]').value, "3");
openPage("Basic Tuning");
const basicSlider = document.querySelector('[data-basic="0"]');
basicSlider.value = "0.15";
basicSlider.dispatchEvent(new window.Event("input", { bubbles: true }));
openPage("Extended Tuning");
for (const k of ["RLL_P", "RLL_I", "PIT_P", "PIT_I"])
  assert.equal(document.querySelector('[data-gain="ATC_RAT_' + k + '"]').value, "0.15");
openPage("Virtual systems");editSystem("VTX_BAND",4);editSystem("VTX_CHANNEL",7);
assert.match(document.querySelector("[data-freq]").textContent,/5917/);
openPage("Full Parameter List");
const apSearch = document.querySelector("#firmwareSearch");
apSearch.value = "ATC_RAT_RLL_P";
apSearch.dispatchEvent(new window.Event("input", { bubbles: true }));
assert(document.querySelector('#indexResults input[data-gain="ATC_RAT_RLL_P"]'));
click('[data-step="save"]');
click('[data-act="nav:4"]');
click('[data-step="group-Stack"]');
click('[data-step="stack-2"]');
click('[data-step="next"]');
click('[data-step="next"]');
assert(!JSON.parse(localStorage.getItem("apex.garage")).pending);
click('[data-step="next"]');
click('[data-act="nav:5"]');
selectFirmware("bf");
assert(document.querySelector("#bfSave"));
assert(!document.querySelector("#resetSlot"));
click('[data-page="motors"]');
click("#rotorSetup");
const channel=document.querySelector('.motorEditor select');
channel.selectedIndex=1;
channel.dispatchEvent(new window.Event("change",{bubbles:true}));
assert.equal(document.querySelector('.motorEditor select[data-i="1"]').value,"4");
click(".motorEditor footer button");
assert.equal(document.querySelectorAll("#restoreTune").length,1);
assert(!document.querySelector("#gpsSetup,#editOSD"));
click('[data-page="gps"]');
assert(document.querySelector("#gpsSetup")&&!document.querySelector("#editOSD"));
click('[data-page="osd"]');
click("#editOSD");
click("[data-on=gpsFix]");
click("#applyOSD");
for (const { dataset: { page } } of document.querySelectorAll(".bfShell aside [data-page]")) {
  click(`.bfShell aside [data-page="${page}"]`);
  assert(document.querySelector(`.bfShell aside [data-page="${page === "cli" ? "catalog" : page}"][aria-pressed="true"]`), page);
}
click('[data-page="osd"]');editSystem("overlay",1);editSystem("osd_crosshairs_pos",3111);
// The switch beside an on / off list and the element list both write the draft.
const overlayFlip = document.querySelector('[data-option="overlay"]').nextElementSibling;
assert(overlayFlip.matches('[role="switch"][aria-checked="true"]'));
click('[data-page="vtx"]');
click('.vtxGrid [aria-pressed="false"]');
const chosenChannel = [document.querySelector('[data-option="vtx_band"]').value, document.querySelector('[data-option="vtx_channel"]').value];
assert.deepEqual(chosenChannel, ["1", "1"]);
click("#bfSave");
assert.equal(JSON.parse(localStorage.getItem("apex.build")).extensions.bf.vtx_band,1);
assert.equal(JSON.parse(localStorage.getItem("apex.build")).extensions.bf.osd_crosshairs_pos,3111);
assert.equal(JSON.parse(localStorage.getItem("apex.build")).osd.bf.gpsFix[0],1);
click('[data-act="nav:4"]');
click('[data-step="group-Stack"]');
click('[data-step="stack-0"]');
click('[data-step="next"]');
click('[data-step="next"]');
click('[data-step="next"]');
assert.equal(
  JSON.parse(localStorage.getItem("apex.build")).altTune.values.mc_p_roll,
  67,
);
click('[data-act="nav:5"]');
assert(document.querySelector("#altSettings.inav"));
for (const tab of ["Setup", "Sensors", "Motors", "Configuration", "Failsafe", "Advanced", "Receiver", "Modes", "Video", "Blackbox", "PID gains", "Rates & Expo", "Filters", "Mechanics", "Settings", "PID gains"])
  click(`#altSettings nav [data-step="${tab}"]`);
click('#altSettings [data-step="save"]');
click('[data-act="nav:1"]');
click('[data-act="frame:2"]');
assert(!JSON.parse(localStorage.getItem("apex.build")).parts);
click('[data-act="restoreBuild"]');
const restored = JSON.parse(localStorage.getItem("apex.build"));
assert.equal(restored.frame, 1);
assert.equal(restored.parts.vtx, "vtx-4");
assert.equal(restored.altTune.values.mc_p_roll, 67);
click('[data-act="defaults"]');
click('[data-act="close"]');
assert.equal(document.querySelector("#menu .logo img").getAttribute("src"), "/icon192.png");
assert(!document.querySelector("#menuUpdates").hidden);
// Startup waits for two animation frames before the first bridge request.
// Poll the observed result, including on a busy software renderer.
async function waitForUpdate(label) {
  const output = document.querySelector("#menuUpdateState");
  for (let i = 0; i < 100 && output.textContent !== label; i++)
    await new Promise((r) => setTimeout(r, 50));
  assert.equal(output.textContent, label);
}
await waitForUpdate("Update Available");
document.dispatchEvent(new window.Event("visibilitychange"));
assert.deepEqual(operations, ["check"]);
click("#menuUpdates");
assert(!document.querySelector("dialog").open);
await waitForUpdate("Restarting…");
assert.deepEqual(operations, ["check","install","restart"]);
assert(acknowledged);
otaState = "downloading 2 3 512 1024";
document.dispatchEvent(new window.Event("visibilitychange"));
assert.equal(document.querySelector("#menuUpdateState").textContent,"Downloading 50%");
otaState = "ready 2 3 1024 1024";
await waitForUpdate("Install update");
assert.equal(operations.length,3);
click("#menuUpdates");
assert(!document.querySelector("dialog").open);
assert.equal(operations.at(-1),"install");
otaState = "current 3 0 0 0";
console.log("Native menu update workflow passed with a simulated bridge");
const parkButtons = [...document.querySelectorAll("#cards .card")];
const parkNames = worlds.slice(0, 3).concat(JSON.parse(fs.readFileSync("expansion/catalog.json", "utf8")));
assert.equal(parkButtons.length, 39);
for (const [i, button] of parkButtons.entries()) {
  assert.equal(button.dataset.act, "loc:" + i);
  assert.equal(button.querySelector("strong").textContent, parkNames[i].name);
  if (i >= 3) assert.equal(button.querySelector("img").getAttribute("src"), "/art/compact/" + (i-2) + ".jpg");
}
for (let i = 0; i < 3; i++) {
  click('[data-act="loc:' + i + '"]');
  assert.equal(document.querySelector("#cards .chosen"), parkButtons[i]);
  assert.equal(document.querySelectorAll('#cards [aria-pressed="true"]').length, 1);
  assert.equal(
    document.querySelector("h1").textContent,
    worlds[i].name.replace(" ", ""),
  );
  click('[data-act="trip"]');
  click('[data-act="weather:0"]');
  const modeSelect = document.getElementById("wxMode");
  modeSelect.value = "adaptive";
  modeSelect.dispatchEvent(new window.Event("input", { bubbles: true }));
  click('[data-front="shower"]');
  const wind = document.querySelector('[data-air="wind"]');
  assert.equal(document.querySelectorAll("[data-air]").length, 12);
  wind.value = "170";
  wind.dispatchEvent(new window.Event("input", { bubbles: true }));
  assert.equal(document.querySelector("#airRead-wind").value, "170 %");
  assert(!document.querySelector("#wxLoad").textContent.includes("NaN"));
  const profileRows=document.querySelectorAll(".wxColumn tbody tr");
  assert.equal(profileRows.length,6);
  assert(+profileRows[0].cells[1].textContent < +profileRows[4].cells[1].textContent);
  const beforeHeight=profileRows[1].cells[3].textContent;
  const elevation=document.querySelector('[data-air="elevation"]');
  elevation.value="2300";
  elevation.dispatchEvent(new window.Event("input",{bubbles:true}));
  assert.notEqual(document.querySelectorAll(".wxColumn tbody tr")[1].cells[3].textContent,beforeHeight);
  click("#wxDefaults");
  assert.equal(wind.value, "100");
  click("#wxApply");
  assert.equal(
    JSON.parse(localStorage.getItem("apex.weather")).start,
    "shower",
  );
  click('[data-act="sky:3"]');
  assert.equal(JSON.parse(localStorage.getItem("apex.weather")).mode, "off");
  click('[data-act="departure:3"]');
  click('[data-act="close"]');
  assert(document.querySelector(".conditions").textContent.includes("mist"));
}
assert(!document.querySelector('[data-act^="collection:"],#menuMotion'));
assert.equal(document.querySelector('#mapLabel').textContent,"Flight parks");
for (let i = 1; i < 4; i++) {
  click('[data-act="nav:' + i + '"]');
  assert(document.querySelector("dialog").open);
  if (i === 1) {
    for(const tab of ["practice","physics","quad"]){
      click('[data-act="hangarTab:'+tab+'"]');
      assert.deepEqual([...document.querySelectorAll("[data-hangar]:not([hidden])")].map(x=>x.dataset.hangar),[tab]);
    }
    click('[data-act="openTab:controls"]');
    assert(!document.querySelector('[data-act="setSticks:0"]'));
    click('[data-act="controlMode:0"]');
    click('[data-act="setSticks:3"]');
    click('[data-act="setThrottle:1"]');
    const pref = JSON.parse(localStorage.getItem("apex.build"));
    assert.equal(pref.stickMode, 3);
    assert.equal(pref.throttleCenter, 1);
    click('[data-act="controlMode:1"]');
    assert(!document.querySelector('[data-act="setThrottle:1"]'));
    click('[data-act="controlMode:0"]');
    assert(document.querySelector('[data-act="setSticks:3"].live'));
    assert(document.querySelector('[data-act="setThrottle:1"].live'));
    click('[data-act="close"]');
    click('[data-act="nav:1"]');
    click('[data-act="defaults"]');
    click('[data-act="frame:1"]');
    assert(document.querySelector("#mass").textContent.includes("315"));
    click('[data-act="nav:5"]');
    click("#activate");
    click("#showAll");
    window.dispatchEvent(
      new window.KeyboardEvent("keydown", { ctrlKey: true, code: "KeyK" }),
    );
    assert.equal(document.activeElement.id, "query");
    click('[data-page="pid"]');
    const choose = (q, v) => {
      const el = document.querySelector(q);
      el.value = v;
      el.dispatchEvent(new window.Event("change", { bubbles: true }));
    };
    choose('[data-bf="simplified_pids_mode"]', "OFF");
    choose('[data-bf="p_roll"]', 51);
    click('[data-page="filter"]');
    choose('[data-weight="0"]', 40);
    click('[data-page="sensors"]');
    choose('[data-bf="acc_lpf_hz"]', 12);
    click("#bfSave");
    const saved = JSON.parse(localStorage.getItem("apex.build"));
    assert.equal(saved.bf.p_roll, 51);
    assert.equal(saved.bf.acc_lpf_hz, 12);
    assert.equal(saved.bf.rpm_filter_weights[0], 40);
    click('[data-act="nav:1"]');
    click('[data-act="frame:3"]');
    assert(!JSON.parse(localStorage.getItem("apex.build")).bf);
    click('[data-act="close"]');
    click('[data-act="nav:4"]');
    assert(document.querySelector('[data-step="pick-frame-3"][aria-pressed="true"]'));
    click('[data-act="close"]');
    click('[data-act="nav:1"]');
    click('[data-act="frame:1"]');
    click('[data-act="close"]');
    click('[data-act="nav:5"]');
    assert.match(document.querySelector("#popup h2").textContent,/Halo/);
    assert.equal(document.querySelector('[data-bf="p_roll"]').value,"51");
    click('[data-page="pid"]');
    choose('[data-bf="p_roll"]', 61);
    click("#bfRefresh");
    click('[data-page="pid"]');
    assert.equal(document.querySelector('[data-bf="p_roll"]').value, "51");
    click("#restoreTune");
    assert.equal(document.querySelector("#presetState").textContent,"Quad preset");
    assert.notEqual(document.querySelector('[data-bf="p_roll"]').value,"51");
    assert.equal(JSON.parse(localStorage.getItem("apex.build")).bf.p_roll,51);
    click("#bfRefresh");
    choose("#modelTune", 0);
    click("#bfSave");
    click('[data-act="nav:1"]');
    click('[data-act="bench"]');
    for (let k = 0; k < 15; k++) {
      const sel = document.getElementById("experiment");
      sel.value = k;
      sel.dispatchEvent(new window.Event("change"));
      const scrub = document.querySelector(".scrub input");
      scrub.value = 3;
      scrub.dispatchEvent(new window.Event("input", { bubbles: true }));
      assert.equal(
        document.querySelector(".scrub output").textContent,
        "8.3 ms",
      );
      assert(!document.querySelector(".graph").innerHTML.includes("NaN"));
    }
    click('[data-act="close"]');
  }
  click('[data-act="close"]');
}
for (let i = 0; i < 6; i++) {
  click("#mode");
  click('[data-act="task:' + i + '"]');
}
click("#gear");
// Every listed option must exist where the menu and the search send the pilot.
for (const [name, tab, target, , where] of optionIndex) {
  if (where === 2) continue;
  if (target[0] === ">") {
    if (target.startsWith(">show:")) continue;
    click('[data-act="tab:'+tab+'"]');
    assert(document.querySelector('#optPane [data-act="'+target.slice(1)+'"]'), name);
    continue;
  }
  click('[data-act="findOption"]');
  const search = document.getElementById("optionSearch");
  search.value = name;
  search.dispatchEvent(new window.Event("input"));
  click('#foundOptions [data-act="show:'+tab+':'+target+'"]');
  const found = document.querySelector("#optPane .foundOption");
  assert(found, name);
  assert(!found.closest("details:not([open])"), name);
}
assert(!document.querySelector('[data-act="tab:quick"]'));
click('[data-act="tab:quad"]');
click('[data-act="linkPanel"]');
for(const key of ["videoFree","radioFree","videoNoise","radioNoise","polarization","djiRegion","rcPower","packetMode"]){
  click('[data-act="'+key+':1"]');
  assert.equal(JSON.parse(localStorage.getItem("apex.build"))[key],1);
  click('[data-act="'+key+':0"]');
}
click('[data-act="close"]');
assert(document.querySelector('[data-act="tab:quad"][aria-current="true"]'));
click('[data-act="tab:controls"]');
click('[data-act="controlMode:2"]');
click('[data-act="response:0"]');
assert.equal(JSON.parse(localStorage.getItem("apex.build")).response, 0);
assert.equal(JSON.parse(localStorage.getItem("apex.build")).aid, 1);
assert(!document.querySelector('[data-act="setSticks:0"]'));
click('[data-act="response:1"]');
click('[data-act="controlMode:1"]');
click('[data-act="tab:graphics"]');
for (const bloom of [0,1]) {
  click('[data-act="bloom:'+bloom+'"]');
  assert.equal(JSON.parse(localStorage.getItem("apex.build")).bloom,bloom);
}
click('[data-act="quality:0"]');
click('[data-act="close"]');
assert(!document.querySelector("dialog").open);
console.log("UI logic passed · maps, aircraft, menus, six modes and settings");
const change = (id, value) => {
  const e = document.getElementById(id);
  assert(e, id);
  e.value = value;
  e.dispatchEvent(new window.Event("change", { bubbles: true }));
};
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
window.HTMLCanvasElement.prototype.getContext = function () {
  this.surface ??= createCanvas(this.width, this.height);
  return this.surface.getContext("2d");
};
click("#labLaunch");
const wait = () => new Promise((r) => setTimeout(r, 100));
await wait();
assert(
  !document.getElementById("viewRun").hidden,
  document.getElementById("labMsg").textContent,
);
click("#rotorStudies");
assert(document.querySelector(".rotorPanel").open);
assert.match(document.getElementById("motorResult").textContent,/15924 RPM/);
const duty=document.getElementById("benchDuty");
duty.value=75;
duty.dispatchEvent(new window.Event("input"));
assert.match(document.getElementById("motorResult").textContent,/20539 RPM/);
click("#flowRun");
assert.match(document.getElementById("flowResult").textContent,/Worker unavailable/);
click("#closeStudy");
click("#importDrive");
assert(document.querySelector("#driveFile"));
click("#fitDrive");
assert.match(document.querySelector("#driveResult").textContent,/Choose a CSV/);
click("#cancelFit");
assert(!document.querySelector(".rotorPanel"));
change("model", 5);
click("#fawkesDrive");
assert(document.getElementById("fawkesDrive").checked);
change("model", 0);
assert(!document.getElementById("fawkesDrive"));
change("scenario",28);
await wait();
assert.match(document.getElementById("diagnosis").textContent,/32 g pair/);
change("scenario",0);
await wait();
change("level", 2);
assert(document.querySelectorAll("[data-field]").length >= 60);
const p = document.querySelector('[data-field="P"]');
p.value = 85;
p.dispatchEvent(new window.Event("input", { bubbles: true }));
click("#run");
await wait();
click("#saveExp");
click("#factory");
click("#library button");
await wait();
assert.equal(document.querySelector('[data-field="P"]').value, "85");
for (let i = 0; i < 11; i++) {
  change("lesson", i);
  for (const n of [0, 1]) click("#answer" + n);
}
assert(document.getElementById("badges").textContent.includes("11 / 11"));
click("#lessonRun");
await wait();
change("window", 2);
const select = document.getElementById("channel");
for (let i = 0; i < select.options.length; i++) {
  change("channel", i);
  assert(!document.getElementById("readout").textContent.includes("NaN"));
}
click("#playback");
click("#playback");
click('[data-act="close"]');
click("#gear");
click('[data-act="controller"]');
assert(document.getElementById("padStatus").textContent.includes("Waiting"));
click('[data-act="close"]');
click('[data-act="close"]');
console.log(
  "Physics lab navigation, twin recording, all channels, saved settings, quizzes, controller panel passed",
);
for (let frame of frames) assert(craft(frame).children.length >= 5);
const makeNode=document.createElement.bind(document);
document.createElement = (tag,...args) => tag==="canvas"?createCanvas(384, 768):makeNode(tag,...args);
T.TextureLoader.prototype.loadAsync = async function (url) {
  assert(fs.existsSync((source ? "public" : "dist") + url));
  return new T.Texture();
};
let alpineBrush;
for (let id = 0; id < 3; id++) {
  const scene = new T.Scene(),
    land = makeLand(id),
    route = course(id, land.ground);
  const world = await landscape(scene, id, land, 1, route);
  let structures = landmarks(scene, id, land.ground, route);
  world.prepare(structures);
  const collision = collisionGrid(structures.boxes, world, land, route.pad);
  const sky = skyMask(land.ground, structures.boxes, world.items);
  for(const spot of route.launches) {
    const mat = launchSite(spot.p, land.ground, collision, spot.heading||0);
    assert(mat.y>0 && mat.y - land.ground(mat.x,mat.z)<.2);
    assert(sky(mat,0,16).length >= 8, "Open sky at "+worlds[id].name+" start");
  }
  if (id === 0) {
    // Pick a point inside a generated pine, away from solid wood and the ground.
    for (const tree of world.items) {
      const [x, y, z, h] = tree;
      if (Math.max(Math.abs(x), Math.abs(z)) > 750 || h < 10) continue;
      const pos = new T.Vector3(x + tree.width * h * 0.55, y + h * 0.42, z);
      const info = collision(pos, 0.15);
      if (info.foliage === tree && !info.hit && pos.y - info.floor > 3) {
        alpineBrush = pos;
        break;
      }
    }
    assert(alpineBrush);
  }
  for (let j = 1; j < 4; j++) {
    let gap = route.gaps[j - 1];
    let exit = gap.p.clone();
    exit.z -= gap.d + 2;
    for (let i = 0; i <= 100; i++) {
      let pos = route.launches[j].p.clone().lerp(exit, i / 100),
        c = collision(pos, 0.2);
      assert(
        !c.hit && c.floor < pos.y - 0.2,
        gap.name + " approach " + i + " contact at " + pos.toArray(),
      );
    }
  }
  const g=["Sky","Terrain","Water"].map(name=>scene.getObjectByName(name));
  assert(g.every(m=>m?.material?.isShaderMaterial),"Outdoor background shaders");
  assert(scene.getObjectByName("Wind particles"));
  assert(scene.getObjectByName("Near contact"));
  assert(scene.getObjectByName("Understory"));
  // Inspect real scene state and pass selection without requiring GPU APIs.
  // The companion browser run compiles and draws the production shaders.
  const cam=new T.PerspectiveCamera(77,1.9,.04,9900);
  const passes=[];
  const mock={capabilities:{maxTextureSize:1024},setRenderTarget(t){this.t=t},render(s,c){
    assert(!g[2].visible);
    passes.push(c.isOrthographicCamera?"shadow":"reflection");
  }};
  const u=g[1].material.uniforms;
  const rocks=scene.getObjectByName("Local rocks");
  const here=route.launches[0].p;
  const move=(x,z)=>{
    cam.position.set(x,Math.max(0,land.ground(x,z))+6,z);
    cam.lookAt(x,0,z-10);cam.updateMatrixWorld();
    world.reflect(mock,cam,20,true);
  };
  world.display(0,1);
  move(here.x,here.z);
  assert.equal(passes.length,0);assert(rocks.count>0);
  const initial=rocks.instanceMatrix.array.slice(0,rocks.count*16);
  const footprint=world.stones.length;
  move(-land.ground.half,land.ground.half);
  assert(rocks.count<footprint);
  move(here.x,here.z);
  assert.deepEqual(rocks.instanceMatrix.array.slice(0,rocks.count*16),initial);
  assert.equal(world.stones.length,footprint);
  world.display(3,2);
  move(0,0);assert.equal(passes[0],"shadow");assert.equal(u.texel.value,1/1024);
  assert.equal(u.vibrance.value,1);
  assert.equal(mock.t,null);
  if(id===2){
    move(1670,2280);
    assert(passes.includes("reflection"));
    assert.equal(g[2].material.uniforms.reflecting.value,1);
    assert.equal(scene.overrideMaterial,null);
    assert(g[2].visible);
    const sim=new Flight(factory(),cam.position,worlds[id]);
    const light=(hour,sun)=>{
      sim.director={hour,sun,windX:21,windZ:1,rain:.64,mist:.42};
      world.reflect(mock,cam,20,true,sim,.6);
    };
    const times=passes.length;
    light(23,-.8);
    assert.equal(u.nightSky.value,1);
    // Clouds travel faster than the wind near the ground.
    assert.equal(u.cloudTravel.value.x,21*1.6);
    assert.equal(u.rain.value,.64);
    assert.equal(g[2].material.uniforms.reflecting.value,0);
    assert.equal(passes.length,times+1);
    light(23,-.8);assert.equal(passes.length,times+1);
    light(9,.62);assert.equal(passes.length,times+2);
    assert.equal(u.nightSky.value,0);
    world.linearOutput(true);assert.equal(u.linearTarget.value,1);world.linearOutput(false);
    world.reflect(mock,cam,21,true,sim,1);
    assert.equal(g[2].material.uniforms.reflecting.value,1);
  }
  for (let [i, m] of g.entries())
    if (process.env.SHADERS) {
      const vs =
        "#version 300 es\nprecision highp float;\n#define varying out\n#define attribute in\nuniform mat4 projectionMatrix,modelViewMatrix,viewMatrix;in vec3 normal,position;\n";
      const fsPre =
        "#version 300 es\nprecision highp float;\n#define varying in\n#define texture2D texture\nout vec4 pc_fragColor;\n#define gl_FragColor pc_fragColor\nuniform vec3 cameraPosition;\n";
      fs.writeFileSync(
        process.env.SHADERS + "/" + i + ".vert",
        vs + m.material.vertexShader,
      );
      fs.writeFileSync(
        process.env.SHADERS + "/" + i + ".frag",
        fsPre + m.material.fragmentShader,
      );
    }
  let last = route.start;
  const hits = [];
  for (let [i, marker] of route.markers.entries()) {
    for (let k = 0; k <= 50; k++) {
      const pos = last.clone().lerp(marker, k / 50);
      const c = collision(pos, 0.14);
      if (c.hit || c.floor >= pos.y - 0.15) hits.push([i, pos.toArray()]);
    }
    last = marker;
  }
  console.log(
    worlds[id].name,
    world.items.length + " pines",
    structures.boxes.length + " colliders",
    hits.length + " course contacts",
    hits.slice(0, 3),
  );
  const sim = new Flight(factory(), route.start, worlds[id]);
  for (let n = 0; n < 480 * 5; n++) sim.step({ pitch: 1 });
  console.log(
    "Five seconds forward",
    sim.p.toArray().map((x) => x.toFixed(1)),
  );
  assert(sim.p.z < 210 && sim.p.y > 8);
  assert(!hits.length);
}
// Drive the actual fixed-step game loop with a virtual clock and a render spy.
const { enterGame } = await import("./game.js");
let callback = null,
  now = performance.now(),
  draws = 0;
// Resume, feedback throttling and simulated animation frames need the same
// clock. Host load must not change the duration of the first resumed frame.
const originalClock = Object.getOwnPropertyDescriptor(performance, "now");
Object.defineProperty(performance, "now", { configurable: true, value: () => now });
Object.assign(globalThis, {
  innerWidth: 844,
  innerHeight: 390,
  matchMedia: () => ({ matches: true }),
  requestAnimationFrame: (fn) => {
    callback = fn;
    return 1;
  },
  cancelAnimationFrame: () => {
    callback = null;
  },
});
const spy = {
  setPixelRatio() {},
  setSize() {},
  setRenderTarget() {},
  render(scene, camera) {
    draws++;
    this.camera = camera;
    assert(Number.isFinite(camera.position.y));
  },
  renderLists: { dispose() {} },
};
let paused = false,
  done,
  saved = 0;
for (let run of [0, 1, 2, 3, 4, 5, 6, 7]) {
  let mode = run < 6 ? run : 0,
    venue = run < 6 ? 0 : run - 5;
  done = false;
  paused = false;
  let g = await enterGame({
    o: {
      ...factory(),
      sound: false,
      ...(run >= 5 ? { parts: { gps:"gps-2", vtx: ["vtx-2", "vtx-4", "vtx-5"][run - 5] } } : {}),
      assist: mode !== 4,
      stickMode: mode === 4 ? 1 : 0,
      throttleCenter: mode === 4 ? 2 : 0,
      quality: mode % 3,
      ...(venue
        ? { fov: 86, tilt: 23, video: 75, blur: 60, cameraVib: 70 }
        : {}),
    },
    id: mode % 3,
    mode,
    venue,
    log() {},
    save() {
      saved++;
    },
    openPause() {
      paused = true;
    },
    finish(reason) {
      done = reason;
    },
    rendererForTest: spy,
  });
  const advance = (n) => {
    for (let i = 0; i < n && callback; i++) {
      now += 1000 / 60;
      callback(now);
    }
  };
  advance(2);
  assert.equal(g.info().time, 0);
  const matY=g.info().sim.p.y;
  assert(g.info().sim.rps.every(n=>n===0));
  if(venue===2) {
    assert(!g.info().gpsReady);
    const sim = g.info().sim;
    sim.o.navigation={basic:{min:6,require:true}};
    document.getElementById("motorSwitch").click();
    advance(2);
    assert(!g.info().armed);
    window.dispatchEvent(new window.KeyboardEvent("keydown",{code:"KeyE"}));
    advance(12);
    window.dispatchEvent(new window.KeyboardEvent("keyup",{code:"KeyE"}));
    assert.equal(sim.t,0,"Cold start gate holds on the mat");

    g.info().sim.powertrain.idleTime=25;
    advance(10);
  }
  if (!g.info().view) {
    assert.equal(document.getElementById("play").dataset.videoView, run >= 5 ? "digital" : "analog");
    if (run < 5) assert.match(document.getElementById("viewport").style.filter,/^blur\(0\.55px\)/);
    assert.match(document.getElementById("link").textContent, /VTX 100%/);
    assert(!document.getElementById("interference").classList.contains("videoLost"));
    assert(document.getElementById("videoWarning").hidden);
  }
  document.getElementById("cam").click();
  if(run===5){
    const sim=g.info().sim,original=sim.hw;
    const {hardware}=await import("./garage/parts.js");
    sim.hw=hardware({vtx:"vtx-2",camera:"camera-0"});
    if(g.info().view)document.getElementById("cam").click();
    advance(10);
    const warning=document.getElementById("videoWarning");
    assert(!warning.hidden&&!warning.classList.contains("hudOff"));
    assert.match(warning.textContent,/NO SIGNAL .*Camera \/ VTX mismatch/);
    assert.equal(sim.rxQuality,1);
    warning.click();
    assert(g.info().view && warning.hidden);
    sim.hw=original;
    advance(12);
  }
  const arm = document.getElementById("motorSwitch");
  assert(!g.info().armed && !g.info().sim.powered);
  window.dispatchEvent(new window.KeyboardEvent("keydown", {code:"KeyE"}));
  advance(2);
  assert.equal(g.info().time,0);
  window.dispatchEvent(new window.KeyboardEvent("keyup", {code:"KeyE"}));
  window.dispatchEvent(new window.KeyboardEvent("keydown", {code:"KeyH"}));
  advance(2);
  arm.click();
  advance(2);
  assert(g.info().armed && arm.textContent === "Disarm", "Arm run "+run);
  arm.click();
  advance(2);
  assert(!g.info().armed && !g.info().sim.powered && arm.textContent === "Arm");
  window.dispatchEvent(new window.KeyboardEvent("keydown", {code:"KeyB"}));
  advance(2);
  assert(g.info().armed && g.info().time===0);
  const stick = document.getElementById("throttle");
  stick.setPointerCapture = () => {};
  stick.getBoundingClientRect = () => ({
    width: 150,
    height: 150,
    left: 0,
    top: 0,
  });
  stick.onpointerdown({ clientX: 75, clientY: 75, pointerId: 3 });
  // A tap alone must not move the throttle. Sliding does.
  advance(2);
  assert.equal(g.info().time,0);
  stick.onpointermove({ clientX: 75, clientY: mode === 4 ? -32 : 28, pointerId: 3 });
  advance(45);
  stick.onpointerup({ pointerId: 3 });
  assert(g.info().sim.p.y > matY+.35,"Lift off "+run+" "+g.info().sim.p.y+" "+matY);
  if (mode === 1)
    assert(
      document.getElementById("marker").style.transform.includes("translate3d"),
    );
  if (run === 0) {
    const before = g.info();
    const pos = before.sim.p.clone();
    const charge = before.sim.energy;
    click('[data-fly-mode="2"]');
    assert(!before.sim.o.assist && before.sim.o.aid === 1);
    for (const code of ["Digit1", "Digit2"]) {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { code }));
      window.dispatchEvent(new window.KeyboardEvent("keyup", { code }));
      assert.equal(before.sim.o.assist, code === "Digit2");
      assert.equal(before.sim.o.aid, 0);
    }
    assert.equal(g.info().time, before.time);
    assert.equal(g.info().recorder, before.recorder);
    assert.equal(g.info().sim.energy, charge);
    assert(g.info().sim.p.equals(pos));
  }
  const startVz = g.info().sim.v.z;
  window.dispatchEvent(new window.KeyboardEvent("keydown", { code: "KeyW" }));
  if (mode === 4) {
    // Acro commands continuous pitch. Check the first quarter turn, then inversion.
    advance(8);
    assert(g.info().sim.w.x < -5 && g.info().sim.v.z < startVz);
    assert(g.info().sim.throttle > 0.9);
    advance(13);
    assert(g.info().sim.up.y < -0.65);
    advance(24);
    assert(g.info().sim.up.y > 0.5);
  } else {
    advance(45);
    assert(g.info().sim.v.z < startVz);
  }
  window.dispatchEvent(new window.KeyboardEvent("keyup", { code: "KeyW" }));

  assert(!done);
  if (venue === 2) {
    const rth = document.getElementById("returnHome");
    assert(!rth.hidden && !rth.disabled);
    rth.click();
    advance(6);
    assert.equal(g.info().returning,"Climb");
    assert(g.info().atlas.home.equals(g.info().sim.origin));
    window.dispatchEvent(new window.KeyboardEvent("keydown", {code:"KeyG"}));
    window.dispatchEvent(new window.KeyboardEvent("keyup", {code:"KeyG"}));
    assert(!g.info().returning);
    rth.click();
    window.dispatchEvent(new window.KeyboardEvent("keydown", {code:"KeyA"}));
    advance(2);
    window.dispatchEvent(new window.KeyboardEvent("keyup", {code:"KeyA"}));
    assert(!g.info().returning);
    const pad = {
      index: 1,
      id: "Simulated controller",
      axes: [0, 0, 0, 0],
      buttons: Array(16).fill(0),
      connected: true,
      mapping: "standard",
    };
    globalThis.apexControllers = { 1: pad };
    advance(2);
    pad.buttons[13] = 1;
    advance(2);
    assert.equal(g.info().sim.o.aid, 1);
    assert(!g.info().sim.o.assist);
    pad.buttons[13] = 0;
    click('[data-fly-mode="1"]');
    pad.buttons[3] = 1;
    pad.axes[2] = 0.5;
    advance(8);
    assert(g.info().sim.setpoint[2] < 0);
    // Digital FPV uses the velocity-dependent lens pass only. The entire
    // CSS canvas must stay sharp, even with 60% blur during a yaw input.
    assert.equal(g.info().sim.o.blur,60);
    assert.doesNotMatch(document.getElementById("viewport").style.filter,/blur\(/);
    document.getElementById("scope").click();
    advance(10);
    assert(document.getElementById("legend").textContent.includes("gyro"));
    globalThis.apexControllers = {};
    advance(1);
  } else document.getElementById("pause").click();
  assert(paused && callback === null);
  const pausedState = g.info();
  if (venue === 2) {
    assert.equal(pausedState.graphOpen,true);
    const hidden = {objective:false,acroButton:false,cam:false,scope:false,plotPanel:false,returnHome:false,homeStatus:false};
    g.configure({osd:{hud:hidden}});
    assert.equal(g.info().graphOpen,false);
    for (const key of ["objective","acroButton","cam","scope","returnHome"])
      assert(document.getElementById(key).classList.contains("hudOff"),key);
    assert(!document.getElementById("levelButton").classList.contains("hudOff"));
    g.configure({osd:{hud:{plotPanel:true}}});
    assert.equal(g.info().graphOpen,true);
    assert(!document.getElementById("cam").classList.contains("hudOff"));
    assert.equal(g.info().time,pausedState.time);
  }
  const original = pausedState.sim.p.clone();
  const tune = pausedState.sim.tune,
    attitude = pausedState.sim.q.clone();
  const before = g.info().view;
  const was = pausedState.sim.o.quality;
  g.setDisplay({
    refresh: 2,
    quality: (was + 1) % 3,
    meter: 1,
    color: 2,
    resolution: 1,
    reflections: 0,
    bloom: 0,
    blur: 40,
    weight: 200,
  });
  assert.equal(pausedState.sim.o.refresh, 2);
  assert.equal(pausedState.sim.o.resolution, 1);
  assert.equal(pausedState.sim.o.reflections, 0);
  assert.equal(pausedState.sim.o.bloom, 0);
  assert.equal(pausedState.sim.o.blur, 40);
  assert.equal(pausedState.sim.o.quality, (was + 1) % 3);
  assert.equal(pausedState.sim.o.weight, 100);
  assert.equal(document.getElementById("frameRate").hidden, false);
  g.setDisplay({ refresh: 0, quality: was, meter: 0, color: 1 });
  assert.equal(document.getElementById("frameRate").hidden, true);
  const {envelope}=await import("./envelope.js");
  const lens=envelope(pausedState.sim.f,pausedState.sim.hw);
  g.setCamera({view:0,autoFov:true});
  assert.equal(spy.camera.fov,lens.fov);
  // No class ceiling unless the pilot switches it on.
  if(!venue)assert.equal(pausedState.sim.climbLimit,null);
  g.setCamera({ view: 0, fov: 35, tilt: 25, video: 3 });
  assert.equal(g.info().sim.o.autoFov,false);
  assert.equal(spy.camera.fov, 35);
  assert.equal(g.info().view, 0);
  g.setCamera({ view: before, fov: 110, tilt: 8, video: 23 });
  assert.equal(spy.camera.fov, 110);
  assert.equal(g.info().sim.tune, tune);
  assert(g.info().sim.q.equals(attitude));
  assert.equal(g.info().time, pausedState.time);
  assert.equal(g.info().score, pausedState.score);
  assert(original.equals(g.info().sim.p));
  g.configure({ weight: 106, blades: 2, bf: { v: "2026.12.2", p_roll: 66 } });
  assert.equal(g.info().recorder, pausedState.recorder);
  assert.equal(g.info().time, pausedState.time);
  assert.equal(g.info().score, pausedState.score);
  assert(original.equals(g.info().sim.p));
  assert.equal(g.info().sim.tune.c.p_roll, 66);
  const pid=g.info().sim.tune;
  g.configure({extensions:{bf:{overlay:1,pilot_name:"TEST",osd_pilot_name_pos:2100}}});
  assert.equal(g.info().sim.tune,pid);
  assert.match(document.querySelector("#firmwareOSD").textContent,/TEST/);
  if (venue) {
    g.changeWeather({ mode: "sequence", start: "shower" });
    assert.equal(Boolean(g.info().sim.director), venue === 2);
    g.practiceFault("chip", 2, 0);
    assert(g.info().sim.damage[2] > 0);
    assert.equal(g.info().time, pausedState.time);
    g.practiceFault("repair");
    assert.equal(g.info().sim.damage[2], 0);
  } else if (mode !== 0)
    assert.throws(() => g.practiceFault("chip", 1, 0), /Free Flight/);
  g.resume();
  assert.throws(() => g.practiceFault("stop", 1), /Pause/);
  assert.throws(() => g.changeWeather({ mode: "off" }), /Pause/);
  assert.throws(() => g.configure({ weight: 102 }), /Pause/);
  assert.throws(() => g.setCamera({ view: 1 }), /Pause/);
  assert.throws(() => g.setDisplay({ quality: 1 }), /Pause/);
  advance(3);
  if (run === 0) {
    const s = g.info().sim;
    if (g.info().view) document.getElementById("cam").click();
    const interference = document.getElementById("interference");
    s.powertrain.vtx = 89;
    advance(6);
    assert.match(document.getElementById("link").textContent, /°C/);
    assert(Number(interference.style.opacity) > 0.25);
    s.powertrain.vtx = 25;
    advance(6);
    assert.equal(Number(interference.style.opacity), 0.09);
    s.p.copy(alpineBrush);
    s.v.set(-5, 0, 0);
    advance(4);
    assert.equal(
      s.incidents.filter((event) => event.what.includes("branch contact"))
        .length,
      1,
    );
    assert(Math.max(...s.propWear) > 0 && Math.max(...s.propWear) <= 0.04);
    assert(!done);
    console.log(
      "FPV thermal interference, cooling and live Alpine Valley branch contact passed",
    );
  }
  if (run === 0) {
    const s = g.info().sim;
    const toast = document.getElementById("toast");
    const { parks } = await import("./parks/catalog.js");
    const half = parks[0].half;
    // Stay above the ridge. Move just across the east edge and back.
    s.heightLimit = null;
    s.p.set(half + 3, 1200, 0);
    s.v.set(0, 0, 0);
    advance(10);
    assert(!done && !toast.hidden);
    assert.match(toast.textContent, /Return to map · 20 s · Turn west/);
    const clock = s.t;
    g.pause();
    now += 25000;
    g.resume();
    advance(3);
    assert(!done && s.t < clock + 0.1);
    s.p.x = half - 20;
    advance(10);
    assert(!done && !toast.textContent.includes("Return to map"));
    s.p.x = half + 5;
    advance(10);
    assert.match(toast.textContent, /20 s/);
    s.t += 19;
    advance(10);
    assert(!done && toast.textContent.includes("1 s"));
    s.t += 1;
    advance(1);
    assert.equal(done, "Map return timed out");
  }
  if (run === 1) {
    const s = g.info().sim;
    const pad = {index: 1, id: "Motor switch", axes: [0,0,0,0],
      buttons: Array(16).fill(0), connected: true, mapping: "standard"};
    globalThis.apexControllers = { 1: pad };
    advance(2);
    pad.buttons[4] = 1;
    advance(3);
    assert(!s.armed && !s.powered && s.outputs.every(x => x === 0));
    assert(arm.disabled);
    const vy = s.v.y;
    advance(7);
    assert(s.v.y < vy && !s.powered, "Disarm keeps gravity and cuts thrust");
    globalThis.apexControllers = {};
  }
  if (venue === 1) {
    assert(!g.info().gpsReady && document.getElementById("returnHome").disabled);
    const pulses = [];
    let stops = 0;
    globalThis.apexControllers = {
      4: {
        index: 4,
        id: "Haptic controller",
        mapping: "standard",
        axes: [0, 0, 0, 0],
        buttons: Array(16).fill(0),
        connected: true,
        vibrationActuator: {
          playEffect(type, effect) {
            pulses.push({ type, ...effect });
            return "complete";
          },
          reset() {
            stops++;
          },
        },
      },
    };
    advance(2);
    assert.equal(pulses.length, 0); // Previously repaired while paused.
    g.pause();
    g.practiceFault("bent", 1, 0);
    assert.equal(pulses.length, 0);
    g.resume();
    advance(4);
    assert.equal(pulses.length, 1);
    assert(pulses[0].weakMagnitude > pulses[0].strongMagnitude);
    g.pause();
    assert.equal(stops, 1);
    g.practiceFault("repair");
    g.practiceFault("bearing", 2, 3);
    g.practiceFault("cancel");
    g.resume();
    advance(3);
    const s = g.info().sim;
    assert.equal(s.pending, null);
    assert.equal(s.incidents[0].kind, "cancel");
    assert.equal(s.motorDamage[2], 0);
    // Repair changes thrust. The fixed clock captures one brief acceleration
    // tap, distinct from a fault shudder (110 ms or longer).
    assert.equal(pulses.length, 2);
    assert(pulses[1].duration >= 26 && pulses[1].duration <= 65, "Acceleration tap envelope");
    assert(pulses[1].strongMagnitude < pulses[0].strongMagnitude);
    // A loose mount produces a fine buzz even indoors with propwash off.
    g.pause();
    g.configure({ loose: 90, vibrationOn: true, wakeOn: false });
    g.resume();
    advance(16);
    assert(pulses.slice(2).some(p => p.weakMagnitude > 0.9 &&
      p.strongMagnitude < 0.5 && p.duration <= 67), "Frame vibration reaches the gamepad");
    g.pause();
    g.configure({ loose: 0, vibrationOn: true, wakeOn: true });
    const impacts = pulses.length;
    function drop(speed) {
      s.q.identity();
      s.w.set(0, 0, 0);
      s.p.set(0, 0.01 + s.d * 0.52, 7);
      s.v.set(0, -speed, 0);
      advance(1);
    }
    g.pause();
    g.configure({ damageOn: false });
    g.resume();
    drop(1.8);
    assert.equal(pulses.length, impacts + 1);
    g.pause();
    g.configure({ damageOn: true });
    g.resume();
    drop(8);
    assert.equal(s.incidents[0].kind, "impact");
    assert.equal(pulses.length, impacts + 2); // One combined impact and damage pulse.
    const beforeCrash = stops;
    drop(23);
    assert(done);
    assert.equal(pulses.length, impacts + 3);
    assert.equal(pulses[impacts + 2].type, "dual-rumble");
    assert(
      pulses[impacts + 2].strongMagnitude > pulses[impacts + 1].strongMagnitude &&
        pulses[impacts + 1].strongMagnitude > pulses[impacts].strongMagnitude,
    );
    assert.equal(stops, beforeCrash); // The results screen lets the crash finish.
    g.dispose();
    assert.equal(stops, beforeCrash + 1);
    for (const id of ["cam","pause","motorSwitch","videoWarning","restart","snap","scope"])
      assert.equal(document.getElementById(id).onclick, null, id+" released");
    globalThis.apexControllers = {};
    console.log("Haptic flight sequence passed");
  } else g.dispose();
}
assert.equal(saved, 8);
const {catalog,compile,models}=await import("./expansion/plan.js")
const {parks:registry}=await import("./parks/catalog.js")
for (const meta of catalog) {
 const id=meta.n+2
 const model=compile(meta,JSON.parse(fs.readFileSync("map-packs/"+meta.id+".json")))
 models.set(id,model)
 registry[id]=model.spec
 worlds[id]={...meta,indoor:model.spec.room,az:.1,roughness:.04,speed:model.spec.room?0:2}
 for (const mode of [0,1,3,4,5,...(meta.water?[2]:[]),-1,-2]) {
  let ended
  const g=await enterGame({o:{...factory(),sound:false,quality:0,frame:model.spec.room?3:0},id,
   mode:Math.max(0,mode),light:meta.light,venue:0,missionIndex:mode===-1?0:mode===-2?model.tasks.length:-1,
   rendererForTest:spy,log(){},save(){},openPause(){},finish(reason){ended=reason}})
  const advance=n=>{while(n--&&callback){now+=1000/60;callback(now)}}
  advance(2)
  document.getElementById("motorSwitch").click()
  advance(2)
  window.dispatchEvent(new window.KeyboardEvent("keydown",{code:"KeyE"}))
  advance(7)
  window.dispatchEvent(new window.KeyboardEvent("keyup",{code:"KeyE"}))
  assert(!ended&&g.info().time>0&&Number.isFinite(g.info().sim.p.y),meta.id+" "+mode+" "+ended)
  g.pause();g.resume();advance(1)
  g.dispose()
 }
 models.delete(id);delete worlds[id];delete registry[id]
 console.log("Compact start, input, pause, disposal",meta.id)
}
console.log(
  "All game modes advanced under touch and keyboard input, camera toggle, pause, resume and exit. Render spy calls",
  draws,
);

if (originalClock) Object.defineProperty(performance, "now", originalClock);
else delete performance.now;
