import { faultCard } from "./garage/fault-card.js";
import {packetProfile} from "./rf.js";
import {library,mount,unload,installed,openPark,parkList,rememberPark} from "./expansion/library.js";
import { parkStrip } from "./expansion/strip.js";
import {catalog,models,profile as parkProfile} from "./expansion/plan.js";
import {album} from "./parks/album.js";
import {spots,courseCard,bestSectors} from "./parks/flow.js";
import { editor as lineEditor,customRace,parkKey } from "./parks/lines.js";
import { watch } from "./parks/film.js";
import {
  flightModes,
  modesFor,
  flightMode,
  modeSettings,
  modeHints,
  autoThrottle,
  responses,
  stickLayout,
} from "./flight-controls.js";
import { packBench } from "./pack-bench.js";
import { heatPanel } from "./heat-lab.js";
import { optionTabs, findOptions } from "./options.js";
import { selectLens, envelope } from "./envelope.js";
import { cameraPanel } from "./camera-panel.js";
import { grade } from "./pacing.js";
import { directorOptions, fronts, clock, Director } from "./director.js";
import {
  weatherEditor,
  damageEditor,
  healthReport,
  overview,
} from "./scenario-panel.js";
import { curves, grabs, layouts, layoutDescription, travels } from "./sticks.js";
import { lighting } from "./survey.js";
import { skyFlock } from "./flock.js";
import { openings } from "./routes.js";
import { laboratory } from "./lab.js";
import { refreshFeel, validated } from "./settings.js";
import { curveFor, diagonal, pictures } from "./fpv-lens.js";
import { latitudeOf } from "./solar.js";
import {
  controller,
  controllerPanel,
  feedbackMarkup,
  bindFeedback,
} from "./controller.js";
import { menuQuad } from "./menu-quad.js";
import { plot } from "./bench.js";
import { atlas } from "./atlas.js";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource-variable/inter";
import "./style.css";
import "./garage/style.css";
import "./flight-hud.css";
import { garage, tuneAlternate } from "./garage/ui.js";
import { alternate, firmware } from "./garage/firmware.js";
import { hardware } from "./garage/parts.js";
import { migrateSpin } from "./garage/rotors.js";
import {
  account,
  snapshot,
  settle,
  installedWear,
  earnings,
  unlimited,
  quote,
} from "./garage/store.js";
import {
  createElement,
  ShoppingBag,
  Gamepad2,
  Joystick,
  Vibrate,
  Activity,
  Gauge,
  Monitor,
  CircleHelp,
  Search,
  Zap,
  Map as MapIcon,
  Wrench,
  LogOut,
  Grid2X2,
  Thermometer,
  House,
  ChartSpline,
  RefreshCw,
  Video,
  Radio,
  SlidersHorizontal,
  Compass,
  Timer,
  Waves,
  Camera,
  SwitchCamera,
  Rotate3d,
  CircleDot,
  Wind,
  MapPin,
  Sun,
  Sunset,
  Sunrise,
  Settings,
  Volume2,
  VolumeX,
  Trophy,
  Drone,
  ChevronDown,
  ChevronsRight,
  ChevronLeft,
  ChevronRight,
  Check,
  Play,
  X,
  Pause,
  RotateCcw,
  ChartNoAxesCombined,
  Download,
  Expand,
} from "lucide";
import {parks} from "./parks/catalog.js";
import {activities,allFlights} from "./parks/activities.js";
import { worlds, tasks } from "./world";
import { editor } from "./tuning/editor.js";
import { coachKey,signature } from "./intelligence/flight-coach.js";
import { controller as tuneFamily, restoreTune, syncTune } from "./tuning/presets.js";
import { basicKeys, profile } from "./tuning/profile.js";
import { frames, factory } from "./physics";
import {
  startAudio,
  effect,
  audioScene,
  configureAudio,
  mixSettings,
  tracks,
  playing,
} from "./sound";
const native = location.hostname === "appassets.androidplatform.net";
const icons = { Compass, Timer, Waves, Camera, Rotate3d, CircleDot };
const $ = (id) => document.getElementById(id),
  icon = (k, size = 20) =>
    createElement(k, { width: size, height: size, "stroke-width": 1.85 })
      .outerHTML;
const read = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const put = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
let conditions = directorOptions(read("apex.weather", {}));
function weatherButton(source) {
  return btn(
    icon(Wind) +
      "Weather director" +
      (conditions.mode !== "off" ? " · " + fronts[conditions.start][0] : ""),
    "weather:" + source,
  );
}
function editWeather(source) {
  const sim = game?.info().sim;
  weatherEditor({
    panel: draftPanel,
    close,
    back: sim ? () => openPause(game.info()) : source === 1 ? hangar : source === 3 ? settings : trip,
    config: conditions,
    sim,
    options: o,
    latitude: latitudeOf(id - 2),
    base: sim?.weather ?? worlds[id],
    save(n, time, air) {
      game?.changeWeather(n, time, air);
      Object.assign(o, air);
      put("apex.build", o);
      conditions = n;
      put("apex.weather", conditions);
      render();
    },
  });
}
function editDamage() {
  const sim = game.info().sim;
  damageEditor({
    panel,
    sim,
    drills: mode === 0,
    back: () => openPause(game.info()),
    change(...args) {
      game.practiceFault(...args);
      editDamage();
    },
    setImpacts(value) {
      game.configure({ damageOn: value });
      o.damageOn = value;
      put("apex.build", o);
      editDamage();
    },
  });
}
// Saves from before 1.19 kept motor direction only in the firmware switch.
if (!read("apex.spinSaved", false)) {
  for (const k of ["apex.build", "apex.parked", ...frames.map((_, i) => "apex.loaner." + i)]) {
    const old = read(k, null), next = migrateSpin(old);
    if (next !== old) put(k, next);
  }
  const garage = read("apex.garage", null);
  if (garage?.tunes) {
    for (const k of Object.keys(garage.tunes)) garage.tunes[k] = migrateSpin(garage.tunes[k]);
    put("apex.garage", garage);
  }
  put("apex.spinSaved", true);
}
let mix = mixSettings(read("apex.mix", {}));
const restoredWorld=read("apex.world",0);
let id = [0,1,2].includes(restoredWorld)?restoredWorld:0,
  mode = read("apex.mode", 0),
  o = validated({ ...factory(), ...refreshFeel(read("apex.build", {})) }, frames.length),
  stats = read("apex.stats", {
    xp: 0,
    time: 0,
    travel: 0,
    speed: 0,
    peak: 0,
    visits: [],
    wins: {},
    best: {},
  }),
  game = null,
  install,
  ready = "Loading offline files…",
  busy = false,
  photos = [],
  launched = false;
const storePhoto=album(photos,()=>{
  const target=document.getElementById("recentShots");
  if(target)target.innerHTML=photoCards();
});
const dialog = $("popup"),
  nav = [
    ["Fly", Compass],
    ["Hangar", Drone],
    ["Challenges", Trophy],
    ["Pilot Log", ChartNoAxesCombined],
    ["Shop", ShoppingBag],
    ["Tune", SlidersHorizontal],
  ];
let user = account(read("apex.garage", null));
let first =
  user.pending ||
  (!user.parts &&
    !read("apex.garageStarted", false) &&
    !read("apex.build", null));
if (first) put("apex.garageStarted", "pending");
else if (!user.parts && read("apex.garageStarted", null) === "pending")
  first = true;
if (o.parts && user.parts) {
  o.parts = user.parts;
  o.construction = user.builds[user.parts.frame];
  o.wear = installedWear(user);
  o.packCycles = user.cycles?.[user.parts.pack]??0;
  o.frame = hardware(o.parts, o.construction).base;
} else {
  delete o.parts;
  delete o.wear;delete o.packCycles;
}
o.bf = profile(o.bf);
o.altTune = o.bf ? null : alternate(o.altTune?.family, o.altTune?.values);
// A new pilot starts on Betaflight, as most real quads do. Saves keep theirs.
const newPilot = !read("apex.build", null);
if (newPilot && !o.bf && !o.altTune) o = restoreTune(o, "bf");
o = syncTune(o);
// Keep a parked tune through practice flights and lab experiments. Treat
// storage as untrusted and accept only the matching build and typed settings.
// Loaner profiles are independent from the pilot's purchased controllers.
function parkBuild() {
  if (o.parts) put("apex.parked", o);
  else put("apex.loaner." + o.frame, o);
}
function loaner(frame) {
  if (!o.parts && o.frame === frame) return o;
  parkBuild();
  const saved = refreshFeel(read("apex.loaner." + frame, null));
  const next = factory();
  if (saved?.frame === frame && !saved.parts) {
    for (const k of Object.keys(next))
      if (typeof saved[k] === typeof next[k]) next[k] = saved[k];
    Object.assign(next, snapshot(saved), { autoVideo: saved.autoVideo, autoFov:saved.autoFov });
  } else {
    next.assist = o.assist;
    next.aid = o.aid === 1 ? 1 : 0;
    next.hold = o.hold > 0 && o.hold < 3 ? o.hold : 0;
  }
  for (const key of [
    "quality",
    "shadows","foliage","effects","bloom","contact",
    "resolution",
    "reflections",
    "refresh",
    "night",
    "radioHud",
    "hideSticks",
    "meter",
    "sound",
    "color",
    "view",
    "blur",
    "response",
    "stickMode", "stickGrab", "stickTravel",
    "throttleCenter",
    "steady", "lens", "picture", "footage", "climbLimit", "videoFree", "radioFree",
  ])
    next[key] = o[key];
  return syncTune(validated({ ...next, frame }, frames.length));
}
function parkedBuild() {
  if (o.parts || !user.parts) return null;
  const parked = refreshFeel(read("apex.parked", null));
  if (
    !parked?.parts ||
    !Object.keys(user.parts).every((k) => user.parts[k] === parked.parts[k])
  )
    return null;
  const bf = profile(parked.bf);
  const altTune = bf
    ? null
    : alternate(parked.altTune?.family, parked.altTune?.values);
  const defaults = factory();
  const fields = Object.fromEntries(
    Object.keys(defaults)
      .filter((k) => typeof parked[k] === typeof defaults[k])
      .map((k) => [k, parked[k]]),
  );
  const {
    quality,
    refresh,
    night,
    radioHud,
    hideSticks,
    meter,
    sound,
    color,
    view,
    response,
    stickMode, stickGrab, stickTravel,
    throttleCenter,
    steady, lens, picture, climbLimit, footage, videoFree, radioFree,
  } = o;
  return syncTune(validated(
    {
      ...defaults,
      ...fields,
      frame: hardware(user.parts).base,
      parts: user.parts,
      wear: installedWear(user),
      packCycles:user.cycles?.[user.parts.pack]??0,
      bf,
      altTune,
      aid: parked.aid,
      hold: parked.hold,
      extensions: parked.extensions,
      osd: parked.osd,
      construction: user.builds[user.parts.frame],
      navigation:parked.navigation,
      ledMode: parked.ledMode,
      resolution: o.resolution,
      shadows:o.shadows, foliage:o.foliage, effects:o.effects, bloom:o.bloom, contact:o.contact,
      reflections: o.reflections,
      blur: o.blur,
      quality,
      refresh,
      night,
      radioHud,
      hideSticks,
      meter,
      sound,
      color,
      view,
      response,
      stickMode, stickGrab, stickTravel,
      throttleCenter,
      steady, lens, picture, climbLimit, footage, videoFree, radioFree,
      banks: snapshot(parked).banks,
      presetMode: parked.presetMode,
      autoVideo: parked.autoVideo, autoFov:parked.autoFov,
    },
    frames.length,
  ));
}
let custom = o.parts ? hardware(o.parts, o.construction) : null;
function shop(repair = false) {
  if (game) leave();
  garage({
    user,
    config: parkedBuild() || o,
    initialFrame:
      !first && !repair && !o.parts ? "frame-" + o.frame : undefined,
    first,
    panel,
    repair,
    save(next, config, stay = false) {
      const options = validated(config, frames.length);
      if (options.parts) next.tunes[options.parts.fc] = snapshot(options);
      // Write both records before dismissing onboarding. A failed local save
      // should not charge credits or discard the draft.
      const old = localStorage.getItem("apex.build");
      try {
        localStorage.setItem("apex.build", JSON.stringify(options));
        localStorage.setItem("apex.garage", JSON.stringify(next));
      } catch {
        try {
          if (old) localStorage.setItem("apex.build", old);
          else localStorage.removeItem("apex.build");
        } catch {}
        throw new Error("Storage unavailable. Free space and try again.");
      }
      if (!o.parts) parkBuild();
      user = next;
      o = options;
      first = next.pending;
      put("apex.garageStarted", first ? "pending" : true);
      if (stay) {
        render();
        return;
      }
      onClose = () => {};
      close();
      render();
    },
  });
}
function fittedFrame() {
  return custom ? { ...frames[o.frame], ...custom.frame } : frames[o.frame];
}
const parkOptions=read("apex.parkOptions",{});
const pictureNames = [["Full screen"], ["16:9", "HD systems"], ["4:3", "Most FPV cameras"]];
let myCircuit=null,testLine=false;
function studio(){
 let prior=null;
 try{prior=customRace(id,read("apex.line."+id,null)).definition}catch{}
 lineEditor(id,myCircuit?.definition||prior,panel,()=>selectMode(),(r,test)=>{
   if(!test){
      const k="apex.line."+id;
      if(JSON.stringify(read(k,null))!==JSON.stringify(r.definition)){
          localStorage.setItem(k,JSON.stringify(r.definition));
          if(stats.races)delete stats.races[parkKey(id)];
          if(stats.sectors)delete stats.sectors[parkKey(id)];
          put("apex.stats",stats);
      }
   }
   missionIndex=raceIndex=-1;mode=1;venue=0;launchIndex=0;
   myCircuit=r;testLine=test;
   close();render();if(test)launch();
 });
}
let practiceGate=0,missionIndex=-1,rehearsal=false,raceIndex=-1;
const mission=()=>!venue&&mode===0?allFlights[id][missionIndex]:null;
function briefing(i){
 const a=allFlights[id][i],record=stats.missions?.[a.id];
 panel(a.name,
   '<section class="fieldBrief"><small>'+(a.pair?"Acro":a.id)+' · '+a.group+'</small><h2>'+a.area+'</h2><p>'+a.brief+'</p></section>'+
   '<h4>Flight plan · '+a.limit+' seconds</h4>'+
   '<p>Tap Arm, then raise throttle. Follow the orange cue or view the route on Pause → Map. Manual return only. Landing ends the run.</p>'+
   (a.group==="Cinematography"||a.id==="A07"||a.id==="P10"?"<p>Use FPV. Centre the subject with a clear sight line. Keep 4–65 m away. A low camera tilt helps.</p>":"")+
   (record?.wins?"<p>Best "+record.best.toFixed(1)+" s · "+record.rating+" points · "+record.wins+" finishes</p>":"")+
   btn("Fly challenge","mission:"+i,"primary")+
   btn("Practice · more time, no XP or wear","rehearse:"+i)+btn("All activities","challenges"),
   ()=>selectMode(true));
}
function missionList(){
 const groups=[...new Set(activities[id].map(a=>a.group))];
 return '<h4>Signature flights · '+activities[id].filter(a=>stats.missions?.[a.id]?.wins).length+' / '+activities[id].length+'</h4><div class="tagStrip">'+["All",...groups].map(g=>'<button aria-pressed="'+(g==="All")+'" data-filtergroup="'+g+'">'+g+'</button>').join("")+'</div><div class="fieldCards">'+activities[id].map((a,i)=>
   btn('<small>'+(a.pair?"Acro":a.id)+' · '+a.group+'</small><strong>'+a.name+'</strong><span>'+a.area+(stats.missions?.[a.id]?.wins?' ✓':'')+'</span>',"brief:"+i,"fieldCard"+(mission()?.id===a.id?" selected":""))).join("")+"</div>";
}
const activityName=()=>myCircuit?myCircuit.name+(testLine?" · Test":""):mission()?mission().name+(rehearsal?" · Practice":""):mode===1&&raceIndex>=0?parks[id].races[raceIndex].name+(testLine?" · Practice G"+(practiceGate+1):""):tasks[mode][0];
let venue = 0;
let light = id,
  launchIndex = 0;
const current = () => worlds[id];
function objective(i = mode) {
  return myCircuit?"Cross "+myCircuit.gates.length+" gates in order. "+(testLine?"Test run · no XP or wear.":""):mission()?.brief??tasks[i][2];
}
function trip() {
  const starts = models.get(id)?.spec.starts.map(d=>d.name)??["Original start", ...openings[id],...parks[id].starts.map(s=>s.name)];
  const label = (name, act, chosen) =>
    btn(
      icon(chosen ? Check : MapPin, 18) + name,
      act,
      "btn " + (chosen ? "live" : ""),
    );
  panel(
    current().name,
    (id>=3?'<p>'+parks[id].region+' · '+parks[id].side+' × '+parks[id].side+' m · '+parks[id].challenge+'</p><div class="choices">'+btn('Start flight','startCompact','primary')+btn('Activities','challenges')+btn('All parks','library')+btn('Free flight traffic · '+(parkOptions.speed||1)+'×','compactSpeed')+(parks[id].room?btn('Use Midge 1.6″ loaner','indoorLoaner'):'')+'</div><img style="width:100%;max-height:145px;object-fit:cover" src="/art/covers/'+(id-2)+'.jpg" alt="">':
    '<div class="tripPhoto" style="background-image:url(/art/worlds.png);background-size:100% 300%;background-position:50% ' +
      (id<3?id:parks[id].biome) * 50 + '%"><span>Flight park</span></div>') +
      weatherButton(0) +
      (conditions.mode !== "off"
        ? "<p>Choosing a static sky below turns off the director.</p>"
        : "") +
      '<h4>Light & visibility</h4><div class="travelGrid">' +
      lighting
        .map((l, i) =>
          label(l, "sky:" + i, light === i && conditions.mode === "off"),
        )
        .join("") +
      "</div>" +
      (mode === 0 && !mission()
        ? '<h4>Free Flight start</h4><div class="travelGrid">' +
          starts
            .map((l, i) => label(l, "departure:" + i, launchIndex === i))
            .join("") +
          "</div>"
        : "<p>Challenges use a fixed start. Choose Free Flight for more launch points.</p>") +
      (id<3&&mode===0&&!mission()&&launchIndex>3?`<p>${starts[launchIndex]} · Face north · ${parks[id].starts[launchIndex-4].width*2} m main opening · 58 m approach</p>`:"")+
      (id===2&&mode===0&&!mission()&&parkOptions.traffic!==false?"<p>Ferry landing · From Pelican Platform fly south 250 m. Match the ship, settle on H and hold for 1.5 seconds.</p>":"")+
      "<h4>Park options</h4>"+grid(...["guidance","wildlife","traffic","events","aurora"].slice(0,id===0?5:4).map((k,i)=>shortcut([MapPin,Wind,Activity,Camera,Sun][i],["Guidance","Wildlife","Traffic","Sightings","Night aurora"][i],"parkOption:"+i,parkOptions[k]===false?"Off":"On")))+
      btn("Done", "close", "primary"),
    render,
  );
}

function openLab(log = null, compare = false) {
  let release;
  panel(
    log ? "Flight replay" : compare ? "Response test" : "Physics Lab",
    '<section id="lab"></section>',
    () => {
      release?.();
      if (game) openPause(game.info());
      else if (compare) hangar();
      else render();
    },
    true,
  );
  dialog.classList.add("labPanel");
  release = laboratory(
    $("lab"),
    log || compare
      ? { ...o, wear: game?.info().sim.ledger ?? o.wear }
      : {
          ...o,
          bf: null,
          altTune: null,
          parts: null,
          packCycles:0,
          wear: null,
          banks: undefined,
        },
    (next) => {
      parkBuild();
      o = { ...next, bf: null, banks: undefined, presetMode: "custom" };
      close();
      hangar();
    },
    log,
    compare,
    o.parts ? o : parkedBuild(),
  );
}
let onClose = () => {};
$("tabs").innerHTML = nav
  .map(
    ([s, k], i) =>
      '<button class="' +
      (i === 0 ? "selected" : "") +
      '" title="' +
      s +
      '" data-act="nav:' +
      i +
      '">' +
      icon(k, 18) +
      "<span>" +
      s +
      "</span>" +
      "</button>",
  )
  .join("");

$("fly").innerHTML = icon(Play, 23) + "Start Flight" + icon(ChevronsRight, 26);
$("gear").innerHTML = icon(Settings, 22);
$("pause").innerHTML = icon(Pause);
$("scope").innerHTML = icon(Activity);
$("updateGlyph").innerHTML = icon(Download);
for (const el of document.querySelectorAll(".tools button, .bar > button"))
  el.title = el.getAttribute("aria-label") || "";
$("cam").innerHTML = icon(SwitchCamera);
$("restart").innerHTML = icon(RotateCcw);
$("snap").innerHTML = icon(Camera, 20);
const strip = parkStrip($("cards"), parkList, {
  back: icon(ChevronLeft, 19),
  forward: icon(ChevronRight, 19),
  grid: icon(Grid2X2, 15),
  check: icon(Check, 15),
});
let previewRevision = 0;
let loadingPark = null;
function cancelParkLoad() {
  if (!loadingPark) return;
  loadingPark = null;
  strip.loading(null);
  $("fly").disabled = false;
}
function choosePark(i, model, fromLibrary = false) {
  cancelParkLoad();
  unload();
  if (model) mount(model);
  id = i;
  venue = launchIndex = 0;
  light = model?.spec.light ?? i;
  myCircuit = null;
  testLine = rehearsal = false;
  missionIndex = raceIndex = -1;
  if (fromLibrary || (mode === 2 && model && !model.spec.water)) mode = 0;
  rememberPark(i);
  render();
}
async function pickPark(i, restore = false) {
  const park = parkList[i];
  if (!park || game || dialog.open || loadingPark?.index === i) return;
  cancelParkLoad();
  if (park.base) return choosePark(i, null);
  // A later tap, even on an original park, always wins a slow download.
  const request = { index: i };
  loadingPark = request;
  strip.loading(i);
  $("fly").disabled = true;
  let model;
  try {
    model = await (restore ? installed(park) : openPark(park));
  } catch (error) {
    if (loadingPark !== request) return;
    cancelParkLoad();
    if (restore) return;
    panel("Could not open " + park.name,
      '<p id="parkError"></p>' + btn("Retry", "retryPark:" + i, "primary") +
      btn("Park library", "library"));
    $("parkError").textContent = error.message;
    return;
  }
  if (loadingPark !== request) return;
  choosePark(i, model);
}

function parkTitle(name) {
  if (id < 3) return "<h1>" + name.replace(" ", "<br><span>") + "</span></h1>";
  // Keep both lines in the left half of the landscape menu, clear of the quad.
  const words = name.split(" ");
  let split = 1;
  for (let i = 2; i < words.length; i++) {
    if (Math.abs(words.slice(0, i).join(" ").length - name.length / 2) <
        Math.abs(words.slice(0, split).join(" ").length - name.length / 2))
      split = i;
  }
  const firstLine = words.slice(0, split).join(" ");
  const secondLine = words.slice(split).join(" ");
  const width = Math.max(firstLine.length, secondLine.length);
  return '<h1 class="parkName" aria-label="' + name + '" style="--title-size:' +
    (86 / width) + 'vw;--portrait-size:' + (155 / width) + 'vw">' +
    firstLine + '<br><span>' + secondLine + '</span></h1>';
}
function render() {
  previewRevision++;
  custom = o.parts ? hardware(o.parts, o.construction) : null;
  selectLens(o,fittedFrame(),custom);
  let w = current();
  configureAudio(o.sound, mix);
  if (!game) audioScene("menu", parks[id].biome??id, mode);
  $("sound").setAttribute(
    "aria-label",
    o.sound ? "Mute sound" : "Enable sound",
  );
  $("sound").setAttribute("aria-pressed", String(!!o.sound));
  $("sound").innerHTML = icon(o.sound ? Volume2 : VolumeX, 22);
  $("cover").style.filter = grade(o.color);
  $("cover").className = ["alpine", "canyon", "coast"][parks[id].biome??id];
  $("cover").style.backgroundSize=id>=3?"cover":"";
  // Only the selected park loads its full-resolution scene. The small
  // thumbnail stays underneath during decode and if the cover is missing.
  $("cover").style.backgroundPosition = id >= 3 ? "center" : "";
  $("cover").style.backgroundImage = id >= 3
    ? `linear-gradient(90deg,#08112091,transparent),url(/art/covers/${id-2}.jpg),url(/art/compact/${id-2}.jpg)`
    : "";
  strip.select(id);
  const front = conditions.mode !== "off" ? new Director(conditions, parks[id].biome??id) : null;
  $("place").innerHTML =
    '<div class="location">' +
    icon(MapPin, 18) +
    w.region +
    "</div>" + parkTitle(w.name) +
    '<button class="conditions" data-act="trip" aria-label="Weather, light and launch point"><span>' +
    icon([Sunrise, Sunset, Sun, Wind][light]) +
    (front ? clock(front.hour) + " " + fronts[front.key][0] : lighting[light]) +
    "</span><em></em><span>" +
    icon(Wind) +
    (o.windOn
      ? (worlds[id].speed * o.wind * (front?.speed ?? 1)) / 100
      : 0
    ).toFixed(1) +
    " m/s</span>" +
    icon(ChevronDown, 16) +
    '</button><button class="quad" data-act="' + (o.parts && quote(user, o.parts).damage.length ? "shop:1" : "nav:1") + '">' +
    icon(Drone, 21) +
    fittedFrame().name +
    " <small> / </small> " +
    (o.parts && quote(user, o.parts).damage.length
      ? '<strong class="wearAlert">Damaged</strong>'
      : flightModes[flightMode(o)]) +
    icon(ChevronRight, 16) +
    "</button>";
  $("mode").innerHTML =
    icon(icons[tasks[mode][1]], 23) +
    "<span><small>Activity</small>" +
    activityName() +
    "</span>" +
    icon(ChevronDown);
  if (!loadingPark) put("apex.world", id<3?id:parks[id].id);
  put("apex.mode", mode);
  put("apex.build", o);
}
// True only while a paused flight can continue.
let flying = false;
function close() {
  if (dialog.open) dialog.close();
  let cb = onClose;
  onClose = () => {};
  cb();
}
function panel(title, body, cb = () => {}, large = false) {
  cancelParkLoad();
  onClose = cb;
  dialog.className = large ? "large" : "";
  dialog.innerHTML =
    '<div class="panelHead"><h2>' +
    title +
    "</h2>" +
    (flying ? '<button class="quickResume" data-act="resumeFlight">' + icon(Play, 15) + "Resume</button>" : "") +
    '<button data-act="close" aria-label="' + (flying ? "Back" : "Close") + '">' +
    icon(flying ? ChevronLeft : X, 23) +
    '</button></div><div class="body">' +
    body +
    "</div>";
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
// Panels holding an unsaved draft leave through Save or Back.
function draftPanel(...args) {
  panel(...args);
  dialog.querySelector(".quickResume")?.remove();
}
function btn(label, action, style = "btn") {
  return (
    '<button class="' +
    style +
    '" data-act="' +
    action +
    '">' +
    label +
    "</button>"
  );
}
function choices(title, key, arr, action = key, selected = +o[key]) {
  return (
    "<h4>" +
    title +
    '</h4><div class="choices">' +
    arr
      .map(([s, t], i) =>
        btn(
          s + (t ? "<small>" + t + "</small>" : ""),
          action + ":" + i,
          "choice " + (selected === i ? "live" : ""),
        ),
      )
      .join("") +
    "</div>"
  );
}
const groups = [
  [
    "Airframe & mass",
    [
      [
        "weight",
        "Mass",
        "%",
        75,
        135,
        "More mass needs more lift and carries more momentum.",
      ],
      [
        "area",
        "Drag area",
        "%",
        60,
        160,
        "Changes body resistance to airflow. A larger silhouette slows a fall.",
      ],
      [
        "spread",
        "Mass distribution",
        "%",
        75,
        130,
        "Spread mass away from the center to slow rotation.",
      ],
      [
        "cg",
        "CG offset",
        " mm",
        -7,
        7,
        "A lateral offset creates roll torque at equal thrust.",
      ],
      [
        "pitch",
        "Prop pitch",
        "%",
        75,
        125,
        "Pitch changes the modeled thrust coefficient and loaded RPM.",
      ],
      [
        "propMass",
        "Prop mass",
        "%",
        60,
        150,
        "Changes rotor inertia and response to throttle.",
      ],
      [
        "lag",
        "Motor lag",
        "%",
        60,
        160,
        "The motor takes time to reach the requested speed.",
      ],
      [
        "flex",
        "Frame vibration",
        "%",
        0,
        100,
        "Motor imbalance excites a damped frame mode.",
      ],
    ],
  ],
  [
    "Rate controller & gyro",
    [
      ["P", "Proportional", "%", 50, 150, "Responds to current rate error."],
      [
        "I",
        "Integral",
        "%",
        0,
        160,
        "Accumulates persistent error and counters a shifted CG.",
      ],
      [
        "D",
        "Damping",
        "%",
        0,
        160,
        "Brakes changes in measured rotation. Also responds to vibration.",
      ],
      [
        "rate",
        "Acro full stick",
        "°/s",
        180,
        900,
        "Maximum roll and pitch request in Acro.",
      ],
      [
        "filter",
        "Gyro low-pass",
        " Hz",
        20,
        190,
        "A lower cutoff trades noise for delay.",
      ],
      [
        "noise",
        "Sensor noise",
        "%",
        0,
        100,
        "Seeded noise is added to measured rotation.",
      ],
      [
        "latency",
        "Sensor latency",
        " ms",
        0,
        10,
        "Delays the sample reaching the controller.",
      ],
      [
        "processing",
        "Controller delay",
        " ms",
        0,
        8,
        "Delays the command reaching the motors.",
      ],
    ],
  ],
  [
    "Wind & atmosphere",
    [
      [
        "wind",
        "Mean wind",
        "%",
        0,
        230,
        "Scales the prevailing wind for this location.",
      ],
      [
        "gust",
        "Gust strength",
        "%",
        0,
        120,
        "Adds time-varying crosswinds and vertical disturbances.",
      ],
      [
        "temp",
        "Air temperature offset",
        " °C",
        -20,
        25,
        "Warmer, thinner air produces less thrust at equal RPM.",
      ],
    ],
  ],
];
function slider([key, name, unit, min, max, help]) {
  return (
    '<label class="range">' +
    name +
    "<output>" +
    o[key] +
    unit +
    '</output><input data-key="' +
    key +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    o[key] +
    '"><small>' +
    help +
    "</small></label>"
  );
}
function experiment(index) {
  let view;
  try {
    view = plot(index, o, fittedFrame().name);
  } catch (e) {
    panel(
      "Comparison unavailable",
      "<p>These settings exceed the virtual geometry or motion limits. Check the wheelbase and propeller diameter.</p>",
      hangar,
    );
    return;
  }
  panel(
    "Flight experiments",
    view.html + btn("Back to Hangar", "close", "primary"),
    hangar,
    true,
  );
  view.bind(dialog);
  $("experiment").onchange = (e) => experiment(+e.target.value);
}
function stickOptions() {
  const help =
    "<p>" +
    layoutDescription(stickLayout(o), autoThrottle(o), o.throttleCenter) +
    "</p>";
  const thumb = choices("Thumb landing", "stickGrab", grabs, "setGrab", o.stickGrab) +
    choices("Stick travel", "stickTravel", travels, "setTravel", o.stickTravel);
  if (autoThrottle(o)) return "<h4>Stick release</h4>" + help + thumb;
  const allowed = flightMode(o) >= 2 ? [1, 2, 3] : [0, 1, 2, 3];
  return (
    '<h4>Stick release</h4><div class="choices">' +
    allowed
      .map((i) =>
        btn(
          layouts[i][0] + "<small>" + layouts[i][1] + "</small>",
          "setSticks:" + i,
          "choice " + (stickLayout(o) === i ? "live" : ""),
        ),
      )
      .join("") +
    "</div>" +
    choices("Throttle at center", "throttleCenter", curves, "setThrottle") +
    help + thumb
  );
}
function rememberTune() {
  if (o.parts) {
    user.tunes[o.parts.fc] = snapshot(o);
    put("apex.garage", user);
  } else parkBuild();
}
function tuneEditor(start, returnTo) {
  const back = returnTo || (game ? backToHub : hangar);
  function applyTune(next) {
    game?.configure(next);
    o = next;
    rememberTune();
    render();
    back();
  }
  // When tuning from pause, reflect the live graph button in the draft.
  // Closing without saving leaves both the flight and saved defaults alone.
  const initial = game ? {
    ...o, osd: {...o.osd, hud:{...o.osd?.hud,plotPanel:game.info().graphOpen}}
  } : o;
  const drafts = new Map([[tuneFamily(o),initial]]);
  function open(config) {
    const previous=read(coachKey(config),null);
    const issue=game && tuneFamily(o)===tuneFamily(config) ? game.info().observation :
      previous?.signature===signature(config) ? previous.issue : null;
    const changeFirmware = (family,draft) => {
      if (!["basic","bf","inav","ap"].includes(family))return;
      drafts.set(tuneFamily(config),draft);
      open(drafts.get(family) ?? restoreTune(config,family));
    };
  if (config.altTune && start === "pid") {
    tuneAlternate({
      config, changeFirmware,issue,
      panel: draftPanel,
      back,
      save(next) {
        applyTune(next);
      },
    });
    return;
  }
  editor({
    config, changeFirmware,issue,
    start,
    cancel: back,
    show(cancel) {
      draftPanel(
        fittedFrame().name +
          " · " +
          (start === "pid" && config.bf
            ? "Betaflight"
            : start === "quad"
              ? "Quad & physics"
              : start === "controller"
                ? "Advanced input"
                : "TrueQuad"),
        '<section id="tuneEditor"></section>',
        cancel,
        true,
      );
      dialog.classList.add("tunePanel");
      return $("tuneEditor");
    },
    save(draft) {
      const next = validated(draft, frames.length);
      if (next.bf) next.altTune = null;
      const frame = frames[next.frame];
      if (
        !next.parts && frame.diam * 0.0254 * next.diameter >=
        (frame.span * 0.001 * next.span) / Math.SQRT2
      )
        throw new RangeError(
          "Prop disks overlap. Reduce diameter or increase wheelbase.",
        );
      applyTune(next);
    },
  });
  }
  open(initial);
}
function modeChoices(action) {
  return choices(
    "Flight mode",
    action,
    flightModes.slice(0, Math.max(6, modesFor(o).at(-1) + 1))
      .map((name, i) => [name, i > 4 && i < 9 && !(o.parts && modesFor(o).includes(5)) ? "Needs GPS" : ""]),
    action,
    flightMode(o),
  );
}
function responseChoices() {
  return choices(
    "Stick response",
    "response",
    responses.map((name, i) => [name, i === 1 && (o.bf || o.altTune) ? "Firmware rates only" : ""]),
  );
}
function shortcut(glyph, label, action, note = "") {
  return btn(
    icon(glyph, 22) +
      "<span>" +
      label +
      (note ? "<small>" + note + "</small>" : "") +
      "</span>",
    action,
    "shortcut",
  );
}
const grid = (...items) =>
  '<div class="shortcuts">' + items.join("") + "</div>";
function backToHub() {
  if (game) openPause(game.info());
  else settings();
}
// Settings and the pause sheet share one shell. The tab stays put while a
// detail panel is open, so Back returns to the place the pilot came from.
let optionTab = "controls",
  pauseNotice = "",
  lensFrame;
const tabIcons = {
  quick: Zap,
  controls: Joystick,
  camera: Camera,
  graphics: Monitor,
  sound: Volume2,
  quad: Drone,
  more: Grid2X2,
};
const mixSlider = ([key, label]) =>
  '<label class="range">' +
  label +
  "<output>" +
  mix[key] +
  '%</output><input data-mix="' +
  key +
  '" type="range" min="0" max="100" value="' +
  mix[key] +
  '"></label>';
const viewChoices = () =>
  choices(
    "View",
    "view",
    [["FPV"], ["Chase"]],
    "view",
    flying ? game.info().view : o.view,
  );
const tiltSlider = () =>
  slider(["tilt", "FPV camera tilt", "°", -30, 65, "More tilt suits faster forward flight."]);
const qualityChoices = () =>
  choices("Graphics", "quality", [
    ["Low", "Eco"],
    ["Medium", "Balanced"],
    ["High", "Fine detail"],
    ["Ultra", "Max detail"],
  ]);
const stickChoices = () =>
  choices("Touch sticks", "hideSticks", [["Show"], ["Hide"]]);
const fold = (name, body) =>
  '<details data-fold="' +
  name +
  '"><summary>' +
  name +
  icon(ChevronDown, 16) +
  "</summary>" +
  body +
  "</details>";
const tuneName = () =>
  o.altTune
    ? o.altTune.family === "ap"
      ? "ArduPilot"
      : "INAV"
    : o.bf
      ? "Betaflight"
      : "TrueQuad";
const weatherTile = () =>
  flying && game.info().sim.weather.indoor
    ? ""
    : shortcut(
        Wind,
        "Weather",
        flying ? "weather:2" : "weather:3",
        conditions.mode !== "off" ? fronts[conditions.start][0] : "",
      );
const optionPanes = {
  quick() {
    return (
      pauseNotice +
      modeChoices("controlMode") +
      responseChoices() +
      viewChoices() +
      tiltSlider() +
      grid(
        shortcut(SlidersHorizontal, "Tune", "pidTune", tuneName()),
        weatherTile(),
        shortcut(Vibrate, "Vibration", "flightFeedback"),
      ) +
      "<h4>Volume</h4>" +
      mixSlider(["master", "Master"]) +
      mixSlider(["music", "Music"]) +
      qualityChoices() +
      stickChoices()
    );
  },
  controls() {
    return (
      modeChoices("controlMode") +
      '<p class="modeHint">' +
      modeHints[flightMode(o)] +
      (flightMode(o) === 2 && o.altTune?.family === "ap" ? " Simulator assist on ArduPilot." : "") +
      "</p>" +
      responseChoices() +
      '<p class="modeHint">Soft and Balanced ease small inputs and slow fast yaw turns in the self-leveling modes. Direct uses your original rates.</p>' +
      grid(
        shortcut(Gamepad2, "Gamepad", "controller", "Set up"),
        shortcut(Vibrate, "Vibration", "flightFeedback"),
        shortcut(Radio, "Advanced input", "flightPad"),
      ) +
      stickChoices() +
      choices("Gamepad gimbals", "radioHud", [["Hidden"], ["Show in flight"]]) +
      stickOptions()
    );
  },
  camera() {
    const preset = selectLens(o, fittedFrame(), custom);
    const shape = pictures[o.picture] || window.innerWidth / window.innerHeight;
    return (
      viewChoices() +
      choices("Field of view", "autoFov", [["Manual"], ["By size · " + preset + "°"]]) +
      slider([
        "fov",
        "Vertical field of view",
        "°",
        25,
        120,
        "Lower for a tighter view, higher for a wider one.",
      ]) +
      "<p>Diagonal view " + Math.round(diagonal(o.fov, shape, o.lens === 1 ? 0 : curveFor(o.fov, shape))) + "°</p>" +
      tiltSlider() +
      choices("Lens", "lens", [["Real FPV lens", "Curved edges"], ["Flat", "Straight edges"]]) +
      choices("Picture shape", "picture", pictureNames) +
      choices("View in Level modes", "steady", [["Fixed to the quad", "Real"], ["Steady horizon", "Easier"]]) +
      (flying
        ? btn("Lens presets, video delay & vibration", "flightLens")
        : "<p>Lens presets, video delay and camera vibration are under Pause → Camera during a flight.</p>")
    );
  },
  graphics() {
    const perf = flying && game.info().performance;
    return (
      qualityChoices() +
      choices("Video look", "footage", [["Real FPV video", "Analog grain and haze"], ["Clean HD", "Sharp and clear"]]) +
      choices("Frame rate · display dependent", "refresh", [
        ["Auto", "Up to 120"],
        ["60 Hz", "Battery saver"],
        ["120 Hz", "High refresh"],
        ["30 Hz", "Steady"],
      ]) +
      choices("Frame counter", "meter", [["Hidden"], ["FPS + resolution"]]) +
      fold(
        "Picture",
        choices("Color grade", "color", [["Natural"], ["Vivid"], ["Punch"]]) +
          choices("Night visibility", "night", [["Dim"], ["Moonlight"], ["Bright"]]) +
          slider([
            "blur",
            "Motion blur",
            "%",
            0,
            100,
            "Edge blur above 60 km/h with effects on High or Ultra.",
          ]),
      ) +
      fold(
        "Fine detail",
        choices("Render resolution", "resolution", [["Adaptive"], ["80%"], ["65%"]]) +
          choices("Shadows", "shadows", [["Auto"], ["Baked"], ["Soft"], ["Fine"]]) +
          choices("Vegetation", "foliage", [["Auto"], ["Low"], ["Medium"], ["High"]]) +
          choices("Water reflections", "reflections", [["Sky"], ["Auto"], ["Low"], ["High"]]) +
          choices("Particles & camera effects", "effects", [["Off"], ["On"]]) +
          choices("Emissive bloom · High / Ultra", "bloom", [["Off"], ["On"]]) +
          choices("Contact shading · High / Ultra", "contact", [["Off"], ["On"]]) +
          "<p>Auto detail follows the graphics preset. Low uses sky reflections.</p>",
      ) +
      (perf ? fold("Frame report", frameReport(perf)) : "")
    );
  },
  sound() {
    return (
      '<div class="nowPlaying"><div>' +
      icon(Volume2) +
      '<strong id="playingNow" role="status">' +
      playing() +
      '</strong></div><button class="btn" id="toggleMix">' +
      (o.sound ? "Mute" : "Enable sound") +
      '</button></div><div class="soundMix">' +
      [
        ["master", "Master"],
        ["music", "Music"],
        ["motors", "Motors"],
        ["air", "Wind"],
        ["world", "Environment"],
        ["effects", "Effects"],
      ]
        .map(mixSlider)
        .join("") +
      '</div><h4>Soundtrack</h4><div class="trackList">' +
      [{ name: "Auto", genre: "Map & activity" }, ...tracks]
        .map(
          ({ name, genre }, i) =>
            '<button data-track="' +
            i +
            '" aria-pressed="' +
            (mix.track === i) +
            '" class="choice ' +
            (mix.track === i ? "live" : "") +
            '"><span>' +
            name +
            "</span><small>" +
            genre +
            "</small></button>",
        )
        .join("") +
      '</div><p>Auto chooses an opening track for the map or challenge, then cycles through the score. Pick a track to repeat it. Music softens during flight.</p><button class="btn" id="mixRestore">Reset mix</button>'
    );
  },
  quad() {
    return (
      grid(
        shortcut(SlidersHorizontal, "Tune", "pidTune", tuneName()),
        weatherTile(),
        shortcut(Radio, "Video & radio", "linkPanel"),
        flying
          ? shortcut(Wrench, "Damage & repairs", "damage")
          : shortcut(ShoppingBag, "Parts shop", "shop"),
        flying
          ? shortcut(Drone, "Quad & physics", "quadTune")
          : shortcut(Drone, "Hangar", "nav:1", "Loaners & practice"),
      ) +
      signalChoices() +
      choices("Climb limit", "climbLimit", [
        ["Off", "Real"],
        ["On", envelope(fittedFrame(), custom).climb + " m for this quad"],
      ]) +
      (flying
        ? "<p>Save a tune or apply weather, then resume the same flight.</p>"
        : "<p>Change the quad itself in the Hangar or Parts shop.</p>")
    );
  },
  more() {
    if (!flying)
      return (
        grid(
          shortcut(CircleHelp, "Flight guide", "help"),
          shortcut(Activity, "Physics Lab", "lab"),
          native ? "" : shortcut(Expand, "Fullscreen", "full"),
          install ? shortcut(Download, "Install", "install") : "",
        ) +
        '<p id="ready">' +
        ready +
        "</p>" +
        (!native && !install
          ? "<p>On Android, select Add to Home screen in Chrome to install.</p>"
          : "")
      );
    const s = game.info();
    return (
      grid(
        shortcut(Gauge, "Live physics", "flightData"),
        s.take ? shortcut(Video, "Flight film", "film", "Last 45 s") : "",
        s.recorder.cursor > 6
          ? shortcut(ChartSpline, "Telemetry replay", "flightReplay")
          : "",
        o.bf || o.altTune
          ? shortcut(ChartSpline, "Response test", "testResponse")
          : "",
        shortcut(Thermometer, "Thermal test", "heatLab"),
        shortcut(CircleHelp, "Flight guide", "help"),
        shortcut(ShoppingBag, "End & shop", "confirm:2"),
      ) +
      "<p>" +
      s.gpsStatus +
      "</p><p>" +
      objective() +
      "</p>"
    );
  },
  find() {
    return (
      '<input id="optionSearch" type="search" placeholder="Find a setting, e.g. tilt" aria-label="Find a setting" autocomplete="off"><div id="foundOptions" class="foundOptions">' +
      foundOptions("") +
      "</div>"
    );
  },
};
function foundOptions(query) {
  const names = Object.fromEntries(optionTabs);
  return (
    findOptions(query, flying)
      .map(([name, tab, target]) =>
        btn(
          icon(tabIcons[tab]) + "<span>" + name + "<small>" + names[tab] + "</small></span>" + icon(ChevronRight, 16),
          target[0] === ">" ? target.slice(1) : "show:" + tab + ":" + target,
          "rowbtn",
        ),
      )
      .join("") || "<p>No setting found. Try another word.</p>"
  );
}
function frameReport(perf) {
  return `<section id="renderReport"><h4>Flight sample · ${perf.draws} draws</h4><div class="numbers">
        <div><small>FPS · 1% low</small><b>${perf.fps} · ${perf.low1}</b></div>
        <div><small>P95 · P99 ms</small><b>${perf.p95} · ${perf.p99}</b></div>
        <div><small>Peak ms · stalls &gt;100</small><b>${perf.peakMs} · ${perf.stalls}</b></div>
        <div><small>Poll to submit P95</small><b>${perf.poll95} ms</b></div></div>
        <p>Render scale ${Math.round(perf.minScale*100)}–${Math.round(perf.maxScale*100)}%${perf.gpuSamples?` · GPU P95 ${perf.gpu95} ms (${perf.gpuSamples} samples)`:""}</p>
        <p>Peak ${perf.calls} calls · ${Math.ceil(perf.triangles/1000)}k triangles · ${perf.tiles} detail tiles · ${perf.textures} textures · ${perf.geometries} geometries
        ${perf.jsHeap?' · JS heap '+Math.round(perf.jsHeap/1048576)+' MB':''}</p><button class="btn" data-act="exportFrames">Save frame timings</button></section>`;
}
function optionShell(title, foot, done) {
  const tabs = optionTabs.filter(([key]) => flying || key !== "quick");
  if (!tabs.some(([key]) => key === optionTab)) optionTab = tabs[0][0];
  panel(
    title,
    '<div class="optLayout"><div class="optRail" role="navigation" aria-label="Options">' +
      tabs
        .map(([key, name]) =>
          btn(icon(tabIcons[key], 18) + "<span>" + name + "</span>", "tab:" + key, "optTab"),
        )
        .join("") +
      '</div><section id="optPane" tabindex="-1"></section></div>' +
      foot,
    done,
  );
  dialog.classList.add("optionsSheet");
  dialog.querySelector(".quickResume")?.remove();
  dialog
    .querySelector('.panelHead [data-act="close"]')
    .insertAdjacentHTML(
      "beforebegin",
      '<button class="findOption" data-act="findOption" aria-label="Find a setting">' +
        icon(Search) +
        "</button>",
    );
  paintOptions(true);
}
// Redraw the open tab only. Keep scroll, open sections and focus in place.
function paintOptions(fresh = false) {
  const pane = $("optPane");
  if (!pane) return;
  const top = fresh ? 0 : pane.scrollTop;
  const focused = document.activeElement?.dataset?.act;
  const open = fresh
    ? []
    : [...pane.querySelectorAll("details[open]")].map((d) => d.dataset.fold);
  pane.innerHTML = optionPanes[optionTab]();
  for (const d of pane.querySelectorAll("details"))
    d.open = open.includes(d.dataset.fold);
  for (const b of pane.querySelectorAll(".choice"))
    b.setAttribute("aria-pressed", String(b.classList.contains("live")));
  pane.scrollTop = top;
  for (const b of dialog.querySelectorAll(".optTab")) {
    const current = b.dataset.act === "tab:" + optionTab;
    b.setAttribute("aria-current", String(current));
    if (current && fresh) b.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  const perf = flying && game.info().performance;
  if (perf && $("renderReport"))
    $("renderReport").dataset.frames = JSON.stringify(perf);
  const search = $("optionSearch");
  if (search)
    search.oninput = () => {
      $("foundOptions").innerHTML = foundOptions(search.value);
    };
  const line = dialog.querySelector(".flightLine b");
  if (line && flying) line.textContent = flightStatus();
  bindMix(pane);
  if (!fresh && focused)
    pane
      .querySelector('[data-act="' + focused + '"]')
      ?.focus({ preventScroll: true });
}
function showTab(tab, target) {
  if (!optionPanes[tab] || (tab === "quick" && !flying)) return;
  optionTab = tab;
  paintOptions(true);
  if (!target) return;
  const found = $("optPane").querySelector(
    `[data-act^="${target}:"],[data-key="${target}"],[data-mix="${target}"]`,
  );
  if (!found) return;
  const fold = found.closest("details");
  if (fold) fold.open = true;
  const row = found.closest(".choices,.range") ?? found;
  row.classList.add("foundOption");
  row.scrollIntoView?.({ block: "center" });
  found.focus({ preventScroll: true });
}
function bindMix(root) {
  function apply() {
    put("apex.mix", mix);
    put("apex.build", o);
    configureAudio(o.sound, mix);
    if (o.sound) startAudio();
    if ($("playingNow")) $("playingNow").textContent = playing();
  }
  root.querySelectorAll("[data-track]").forEach((b) => {
    b.onclick = () => {
      mix.track = +b.dataset.track;
      for (const el of root.querySelectorAll("[data-track]")) {
        el.classList.toggle("live", el === b);
        el.setAttribute("aria-pressed", String(el === b));
      }
      apply();
    };
  });
  root.querySelectorAll("[data-mix]").forEach((b) => {
    b.oninput = () => {
      mix[b.dataset.mix] = +b.value;
      b.previousElementSibling.textContent = b.value + "%";
      apply();
    };
    b.onchange = () => {
      if (b.dataset.mix === "effects") effect("reward");
    };
  });
  if (!$("toggleMix")) return;
  $("mixRestore").onclick = () => {
    mix = mixSettings();
    apply();
    paintOptions();
  };
  $("toggleMix").onclick = () => {
    o.sound = !o.sound;
    apply();
    $("toggleMix").textContent = o.sound ? "Mute" : "Enable sound";
  };
}
// Draw the paused scene at most once per display frame while dragging.
function previewLens() {
  cancelAnimationFrame(lensFrame);
  lensFrame = requestAnimationFrame(() => {
    if (flying && game) game.setCamera({ fov: o.fov, tilt: o.tilt, autoFov: o.autoFov });
  });
}
function settings() {
  optionShell("Settings", "", render);
}
let hangarTab = "quad";
function paintHangar() {
  for (const el of dialog.querySelectorAll("[data-hangar]"))
    el.hidden = el.dataset.hangar !== hangarTab;
  for (const el of dialog.querySelectorAll('[data-act^="hangarTab:"]'))
    el.setAttribute("aria-current", String(el.dataset.act === "hangarTab:" + hangarTab));
  dialog.scrollTop = 0;
}
function hangar() {
  const f = fittedFrame();
  const section = (name, body) =>
    '<section data-hangar="' + name + '">' + body + "</section>";
  panel(
    "Hangar",
    '<div class="hangarTabs" role="navigation" aria-label="Hangar">' +
      [
        ["quad", "My quad"],
        ["practice", "Practice & tests"],
        ["physics", "Physics"],
      ]
        .map(([key, name]) => btn(name, "hangarTab:" + key, "optTab"))
        .join("") +
      "</div>" +
      section(
        "quad",
        btn(
          unlimited
            ? "Parts shop · ∞ credits"
            : "Parts shop · " + user.credits + " cr",
          "shop",
          "primary",
        ) +
          (parkedBuild() ? btn("Return to my quad & tune", "restoreBuild") : "") +
          (custom
            ? "<p>Equipped · " +
              f.name +
              " · " +
              custom.p.motor.name +
              " · " +
              custom.p.vtx.name +
              " · " +
              (o.altTune
                ? firmware[o.altTune.family]
                : o.bf
                  ? "Betaflight " + o.bf.v
                  : "TrueQuad") +
              "</p>"
            : "") +
          '<div class="numbers"><div><small>Mass</small><b id="mass">' +
          Math.round((f.mass * o.weight) / 100) +
          " g</b></div><div><small>Prop</small><b>" +
          f.diam +
          "″ " +
          (f.duct ? "ducted" : "open") +
          "</b></div><div><small>Battery</small><b>" +
          f.cells +
          "S · " +
          f.capacity +
          " mAh</b></div></div>" +
          "<p>FPV " +
          o.fov +
          "° · Climb limit " +
          (o.climbLimit === 1 ? envelope(f, custom).climb + " m above launch" : "off") +
          "</p>" +
          grid(
            shortcut(SlidersHorizontal, "Tune", "nav:5", tuneName()),
            shortcut(Joystick, "Flight mode & sticks", "openTab:controls", flightModes[flightMode(o)]),
            custom ? shortcut(Gauge, "Battery bench", "packBench") : "",
          ) +
          choices(
            "Free loaners · picking one parks your build",
            "frame",
            frames.map((f) => [
              f.name,
              f.class + " · " + envelope(f).fov + "°",
            ]),
          ),
      ) +
      section(
        "practice",
        "<h4>Practice</h4>" +
          grid(
            shortcut(Drone, "Indoor gym", "practice:1"),
            shortcut(Sun, "Open field", "practice:2"),
            shortcut(Wind, "Weather", "weather:1"),
          ) +
          "<h4>Tests</h4>" +
          grid(
            shortcut(Activity, "Physics Lab", "lab"),
            shortcut(ChartNoAxesCombined, "Compare", "bench"),
            shortcut(Thermometer, "Thermal test", "heatLab"),
            o.bf || o.altTune
              ? shortcut(ChartSpline, "Response test", "testResponse")
              : "",
          ),
      ) +
      section(
        "physics",
        "<p>Illustrative models. Sliders use game values only. No aircraft connection or real tuning profiles.</p>" +
          groups
            .map(
              ([heading, fields], i) =>
                "<details><summary>" +
                heading +
                icon(ChevronDown, 16) +
                "</summary>" +
                fields
                  .filter(
                    ([key]) => !(o.bf || o.altTune) || !basicKeys.includes(key),
                  )
                  .map(slider)
                  .join("") +
                (i === 2
                  ? '<h4>Video band</h4><div class="choices">' +
                    [2.4, 5.8]
                      .map((x, i) =>
                        btn(
                          x + " GHz",
                          "band:" + i,
                          "choice " + (o.band === x ? "live" : ""),
                        ),
                      )
                      .join("") +
                    "</div>"
                  : "") +
                "</details>",
            )
            .join("") +
          btn("Reset quad tune", "defaults"),
      ),
    render,
    true,
  );
  dialog.classList.add("hangarPanel");
  paintHangar();
}
function selectMode(challenges = false) {
  panel(
    challenges ? "Challenges" : "Activity",
    (challenges?missionList():"") + "<h4>" +
      (challenges ? worlds[id].name : current().name) +
      "</h4>" +
      tasks
        .map(([name, k, desc], i) => {
          if (challenges && !i) return "";
          if(id>=3&&i===2&&!parks[id].water)return "<p>Water Rush unavailable · No open water course</p>";
          if(id>=3&&i===3)desc="Centre each sight at 3–145 m and tap the shutter.";
          let won =
              stats.wins[id + "-" + i],
            status = won
              ? i === 1
                ? " · Best " + stats.best[id].toFixed(1) + " s"
                : " · Completed"
              : "";
          return btn(
            icon(icons[k], 23) +
              "<span>" +
              name +
              status +
              "<small>" +
              desc +
              "</small></span>" +
              icon(!mission()&&raceIndex<0&&mode === i ? Check : ChevronRight, 18),
            "task:" + i,
            "rowbtn " + (!mission()&&raceIndex<0&&mode === i ? "live" : ""),
          );
        })
        .join("") +
      (challenges?"":missionList())+
      '<details class="spotList"><summary>Freestyle lines · '+spots[id].filter(t=>stats.missions?.[t.id]?.wins).length+' / '+spots[id].length+'</summary>'+spots[id].map((t,i)=>btn(icon(Drone)+'<span>'+t.area+'<small>'+t.name+(stats.missions?.[t.id]?.wins?' ✓':'')+'</small></span>'+icon(ChevronRight),'brief:'+(activities[id].length+i),'rowbtn')).join("")+'</details>'+
      "<h4>Racing tools</h4>"+
      btn(icon(Timer)+" Circuit studio · Edit, test & share","studio")+
      grid(shortcut(Video,"PB ghost","shadow",parkOptions.ghost===false?"Off":"On"),
         shortcut(Drone,"Pace pilot","companion",["Off","7 m/s","14 m/s","23 m/s"][parkOptions.companion||0]))+
      grid(shortcut(CircleDot,"Race gates","raceGates",parkOptions.gates===1?"Real · 1.52 m square":"Park size"))+
      "<p>Teal follows your best run up to five minutes. Gold follows a guide line. Neither can collide with you.</p>"+
      "<h4>Park races · 10 gates</h4>" + parks[id].races.map((r,i)=>
        btn(icon(Timer)+"<span>"+r.name+"<small>"+r.place.name+" · Ø "+r.radius*2+" m"+(stats.races?.[r.id]?" · Best "+stats.races[r.id].toFixed(1)+" s":"")+"</small></span>"+icon(ChevronRight),"race:"+i,"rowbtn")).join("")+
      "<p>Clear the ten gates in order. Start Flight begins at the course pad. Arm and raise throttle to start the timer.</p>",
  );
}
function gamepadSettings(back = settings) {
  let stop;
  panel(
    "Gamepad",
    '<section id="padConfig"></section>' + btn("Done", "close", "primary"),
    () => {
      stop?.();
      back();
    },
    true,
  );
  stop = controllerPanel(
    $("padConfig"),
    controller,
    custom?.p.radio.style ?? 1,
  );
}
const updateButton = $("menuUpdates");
function showUpdateState(value) {
  const [state, , , done, total] = value.split(" ");
  const percent = Math.floor((100 * done) / Math.max(1, total));
  const label =
    {
      ready: "Install update",
      downloading: "Downloading " + percent + "%",
      restarting: "Restarting…",
      idle: "Check now",
      checking: "Checking…",
      available: "Update Available",
      installing: "Installing…",
      staged: "Restart",
      current: "Up to date",
      unpublished: "No release",
      error: "Retry",
      unavailable: "Unavailable",
    }[state] || "Unavailable";
  const output = $("menuUpdateState");
  if (output.textContent !== label) {
    output.textContent = label;
    updateButton.dataset.state = state;
    updateButton.title = "Game updates · " + label;
    updateButton.setAttribute("aria-label", updateButton.title);
    $("updateGlyph").innerHTML = icon(
      { staged: RotateCcw, checking: RefreshCw, error: RefreshCw }[state] ||
        Download,
    );
  }
}
let updateTimer,
  updateReady = false,
  restartAfterInstall = false;
function syncMenuUpdates() {
  clearTimeout(updateTimer);
  const api = window.ApexUpdates;
  const value = api.status();
  showUpdateState(value);
  const state = value.split(" ")[0];
  // Older APKs combine staging and activation. Never start that operation
  // without a tap. They need a second bridge request for the restart.
  if (restartAfterInstall && state === "staged") {
    restartAfterInstall = false;
    showUpdateState("restarting");
    api.request("restart");
    return;
  }
  if (["error", "unavailable", "current", "unpublished"].includes(state))
    restartAfterInstall = false;
  if (
    ["checking", "downloading", "installing"].includes(state) ||
    restartAfterInstall
  )
    updateTimer = setTimeout(syncMenuUpdates, 350);
}
function checkOnOpen() {
  const api = window.ApexUpdates;
  if (!updateReady || document.hidden || !api?.request) return;
  if (/^(idle|current|unpublished|error) /.test(api.status())) {
    showUpdateState("checking");
    api.request("check");
    clearTimeout(updateTimer);
    updateTimer = setTimeout(syncMenuUpdates, 350);
  } else syncMenuUpdates();
}
if (native && window.ApexUpdates) {
  updateButton.hidden = false;
  updateButton.onclick = () => {
    if (game || busy || restartAfterInstall) return;
    const api = window.ApexUpdates;
    const state = api.status().split(" ")[0];
    if (state === "ready" || state === "available") {
      restartAfterInstall = state === "available";
      showUpdateState("installing");
      api.request("install");
      clearTimeout(updateTimer);
      updateTimer = setTimeout(syncMenuUpdates, 250);
    } else if (state === "staged") api.request("restart");
    else checkOnOpen();
  };
  syncMenuUpdates();
}
function signalChoices() {
  return (
    choices("Video signal limits", "videoFree", [
      ["Realistic", "Range, obstacles and VTX setup"],
      ["Off", "Always a full picture"],
    ]) +
    choices("Radio signal limits", "radioFree", [
      ["Realistic", "Range, obstacles and receiver"],
      ["Off", "Never loses control link"],
    ])
  );
}
function linkPanel(){
  const noise=[["Quiet"],["Busy"],["Severe"]];
  const packetRates=[0,1,2,3].map(i=>{
    const p=packetProfile(o.parts?.rx,i);
    const label=p.rate+" Hz";
    return [i?label:"Auto · "+label,p.sensitivity==null?"":p.sensitivity+" dBm"];
  });
  panel("Video & radio",
    signalChoices()+
    choices("Video interference","videoNoise",noise)+
    choices("RC interference","radioNoise",noise)+
    choices("Virtual RC packet rate","packetMode",packetRates)+
    choices("RC power","rcPower",[["Fixed"],["Adaptive"]])+
    choices("Video antenna polarization","polarization",[["Matched"],["Mixed"],["Opposite"]])+
    choices("DJI range scenario","djiRegion",[["FCC"],["CE"]])+
    "<p>Simulated conditions. RC loss holds the last input for a moment, then runs the failsafe set in your firmware: drop, land or return home. Set it in Tune › Virtual systems.</p>"+
    btn("Done","close","primary"),backToHub);
}
function controls(back) {
  panel(
    "Flight guide",
    '<h4>Touch controls · Mode 2</h4><div class="guide"><div><b>Left stick</b><p>Up adds throttle. Down reduces it. Left and right turn the nose.</p></div><div><b>Right stick</b><p>Up pitches forward, down pitches back. Left and right bank the quad.</p></div></div><p>Tap Acro, Level or Horizon during flight. Tap Angle again for altitude hold and GPS position hold. Land on open ground to stop, then raise the throttle to take off again. The camera button switches FPV and chase. Pause to change settings. Most apply at once and Resume is always on screen.</p><h4>Stick release · ' +
      (autoThrottle(o) ? flightModes[flightMode(o)] : layouts[stickLayout(o)][0]) +
      "</h4><p>" +
      layoutDescription(stickLayout(o), autoThrottle(o), o.throttleCenter) +
      "</p><h4>Keyboard or gamepad</h4><p>B or LB to arm or disarm · 1–6 or D-pad down to change modes · W/S pitch · A/D roll · E/Q throttle · Z/X yaw · C camera · H center held axes · G Return to Home · P pause · R restart · F shutter. Set up buttons under Controls → Gamepad. Hold directions to steer. Flip upright works when inverted and nearly stationary on the ground. Reset immediately restarts the flight.</p><h4>GPS &amp; Return to Home</h4><p>Fit a GPS in Shop → Control. Outdoors, arm and lift off, then tap RTH or D-pad up to start a simulated return. Configure altitude, speed and landing in Tune → GPS. Watch for obstacles. Move a stick or tap Cancel to take over.</p><h4>What to watch</h4><p>AGL is height over terrain or water. VTX shows video quality. A ridge can weaken the picture. Descending fast into your own wake can cause wobble. A gentle descent with forward motion feels different.</p><p>Flight parks are fictional. In Settings → Controls → Vibration, adjust flight vibration separately from impacts. Choose the sky control for visibility and launch points. Press M for the map or use Pause. The shutter works anywhere in Free Flight. Alpine Valley is 4 km wide, Red Canyon 5 km and Pacific Coast 6 km. Wind, aircraft and video reception are simulated.</p>" +
      btn("Got it", "close", "primary"),
    back,
  );
}
function pilot() {
  const discoveries=stats.expanded||[];
  const total=i=>catalog.reduce((sum,m)=>sum+parkProfile[m.profile][i]+(m.n===36?[9,5,10,0,0,0,13][i]:0)+([33,34,35].includes(m.n)?[0,2,4,0,0,0,0][i]:0),0);
  const wins=(list,kind)=>list.slice(0,3).flat().filter(t=>stats.missions?.[t.id]?.wins).length+
    Object.keys(stats.missions||{}).filter(key=>key.startsWith("tq.")&&key.includes("."+kind)&&stats.missions[key].wins&&new RegExp("\\."+kind+"[0-9]+$").test(key)).length;
  let values = [
    ["XP", stats.xp],
    ["Flight time", (stats.time / 60).toFixed(1) + " min"],
    ["Distance", (stats.travel / 1000).toFixed(2) + " km"],
    ["Top speed", Math.round(stats.speed * 3.6) + " km/h"],
    ["Peak AGL", Math.round(stats.peak) + " m"],
    ["Classic sights", stats.visits.filter(s=>worlds.slice(0,3).some(w=>w.places.includes(s))).length + " / 12"],
    ["Park finds", discoveries.filter(x=>x!=="coast-deck-landing"&&!x.endsWith("-event")).length+" / "+(parks.slice(0,3).reduce((n,p)=>n+p.districts.length+20,0)+total(1)+total(3))],
    ["Signature flights",wins(activities,"m")+" / "+(30+total(6))],
    ["Freestyle lines",wins(spots,"line")+" / "+(30+total(5))],
    ["Park races",Object.keys(stats.races||{}).filter(k=>!k.startsWith("custom-")).length+" / "+(30+total(4))],
    ["Sightings",discoveries.filter(k=>k.endsWith("-event")).length+" / "+(10+2*catalog.length)],
    ["Gaps cleared", (stats.passes || []).length + " / "+(parks.slice(0,3).reduce((n,p)=>n+3+2*p.districts.length,0)+total(2))],
  ];
  panel(
    "Pilot log",
    '<div class="numbers">' +
      values
        .map(([s, n]) => "<div><small>" + s + "</small><b>" + n + "</b></div>")
        .join("") +
      "</div><h4>Flight badges</h4>" +
      parks.map((p,i)=>'<div class="record"><b>'+worlds[i].name+'</b><small>'+
      (activities[i].some(a=>stats.missions?.[a.id]?.wins)?"✓ ":"○ ")+"First mission · "+
      (p.races.every(r=>stats.races?.[r.id])?"✓ ":"○ ")+"All races · "+
      ((stats.expanded||[]).some(k=>k.startsWith(p.id+"-")&&k.endsWith("-event"))?"✓ ":"○ ")+"Spotter</small></div>").join("")+
      "<h4>Map records</h4>" +
      worlds
        .map(
          (w, i) =>
            '<div class="record"><b>' +
            w.name +
            "</b><small>" +
            tasks.slice(1).filter((_, j) => stats.wins[i + "-" + (j + 1)])
              .length +
            "/5 challenges · " +
            (stats.best[i]
              ? "Best " + stats.best[i].toFixed(1) + "s"
              : "No trial yet") +
            "</small></div>",
        )
        .join("") +
      gallery() +
      "<p>The last 16 photos are kept on this device when storage is available. Tap a photo to save a copy.</p>",
  );
}
function gallery(){
  return '<section id="recentShots">'+photoCards()+'</section>';
}
const plain = (text) =>
  text.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
function photoCards() {
  return photos.length
    ? '<h4>Recent photos</h4><div class="photos">' +
        photos
          .map(
            ([src, name]) =>
              '<a href="' +
              src +
              '" download="' +
              plain(name) +
              '.jpg"><img src="' +
              src +
              '" alt="' +
              plain(name) +
              '"></a>',
          )
          .join("") +
        "</div>"
    : "";
}
import {
  instrumentsPanel,
  saveRecords,
  downloadRecord,
} from "./firmware/records.js";
function save(s) {
  if(s.mission?.practice||s.testLine)return;
  if(s.mission){
    const m=s.mission;
    stats.missions??={};
    const r=stats.missions[m.id]??={attempts:0,wins:0,rating:0};
    r.attempts++;
    if(s.win){
       r.wins++;
       r.rating=Math.max(r.rating,m.rating);
       if(!r.best||r.best>s.time){r.best=s.time;r.splits=m.splits}
    }
  }
  saveRecords(o, s.sim, s.firmwareLog);
  if(o.presetMode==="custom")put(coachKey(o),s.observation ? {signature:signature(o),issue:s.observation}:null);
  put("apex.build", o);
  user = settle(user, s);
  put("apex.garage", user);
  if (o.parts) {
    o.wear = installedWear(user);
    o.packCycles = user.cycles?.[user.parts.pack]??0;
    put("apex.build", o);
  }
  let key = id + "-" + mode;
  stats.passes = [...new Set([...(stats.passes || []), ...s.passes])];
  stats.xp += s.score;
  stats.time += s.time;
  stats.travel += s.travel;
  stats.speed = Math.max(s.maxSpeed, stats.speed);
  stats.peak = Math.max(stats.peak, s.maxHeight);
  stats.visits = [
    ...new Set([...stats.visits, ...(venue ? [] : s.discoveries)]),
  ];
  if(s.expanded)stats.expanded=[...new Set([...(stats.expanded||[]),...s.expanded])];
  if(s.win&&s.raceId){
    stats.races??={};
    stats.sectors??={};
    if(s.splits?.length)stats.sectors[s.raceId]=bestSectors(stats.sectors[s.raceId],s.splits);
    stats.races[s.raceId]=Math.min(stats.races[s.raceId]??Infinity,s.time);
    // Compact parks fly Time Trial on their first circuit.
    if(mode===1&&id>=3&&s.raceId===parks[id].races[0].id){
      stats.wins[key]=true;
      stats.best[id]=Math.min(stats.best[id]||Infinity,s.time);
    }
  }else if (s.win&&!s.mission) {
    stats.wins[key] = true;
    if (mode === 1)
      stats.best[id] = Math.min(stats.best[id] || Infinity, s.time);
  }
  put("apex.stats", stats);
}
function practiceNotes(p) {
  if (!p) return "";
  const suggestion = p.clipping > .05*p.seconds
    ? "Try the same line with gentler stick changes. Compare time at the motor limit."
    : p.wash > .1*p.seconds
    ? "Try moving forward through the descent. Compare wake exposure."
    : p.loss > 1
    ? "If you intended a level turn, try a shallower bank and compare height loss."
    : "Repeat a figure eight. Compare left and right turns while keeping height steady.";
  return `<details><summary>Practice review · ${p.seconds.toFixed(1)} s</summary>
  <p>Motor limit ${p.clipping.toFixed(2)} s · Wake exposure above 18% ${p.wash.toFixed(2)} s</p>
  <p>${p.turns} sustained banks${p.turns ? " · Largest drop from entry "+p.loss.toFixed(1)+" m":""}</p><p>${suggestion}</p></details>`;
}
function summary(s) {
  return (
    "<h4>" +
    (venue ? ["", "Indoor gym", "Open field"][venue] : current().name) +
    " / " +
    activityName() +
    '</h4><div class="numbers">' +
    [
      ["Time", s.time.toFixed(1) + " s"],
      ...(s.mission?[["Objectives",s.mission.index+" / "+s.mission.stages],["Line score",s.mission.rating+" pts"],["Distance per 1% pack",s.mission.efficiency.toFixed(1)+" m"]]:[]),
      ["Distance", Math.round(s.travel) + " m"],
      ["Reward", "+" + s.score + " XP"],
      ["Flight credits", unlimited ? "Unlimited" : "+" + earnings(s) + " cr"],
      ["Speed", Math.round(s.maxSpeed * 3.6) + " km/h"],
      ["Peak AGL", s.maxHeight.toFixed(1) + " m"],
      ["Pack", s.volts.toFixed(1) + " V"],
    ]
      .map(([k, v]) => "<div><small>" + k + "</small><b>" + v + "</b></div>")
      .join("") +
    "</div>"
  );
}
function leave(keepPractice = false) {
  flying = false;
  if (!keepPractice) venue = 0;
  onClose = () => {};
  close();
  game?.dispose();
  game = null;
  $("play").hidden = true;
  $("menu").hidden = false;
  render();
}
function savedPins(){
  const p=parks[id],list=read("apex.pins."+p.id+"."+p.revision,[]);
  return Array.isArray(list)?list.filter(a=>Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)&&Math.max(Math.abs(a[0]),Math.abs(a[2]))<=p.half&&a[1]>=0&&a[1]<=p.ceiling).slice(-8):[];
}
function storePins(pins){
  const p=parks[id];
  put("apex.pins."+p.id+"."+p.revision,pins.slice(-8));
}
function openAtlas() {
  flying = true;
  const report=game.info(),data = report.atlas;
  const consumed=data.sim.o.charge/100-data.sim.energy;
  const estimate=dist=>report.travel>100&&consumed>.001?" · ~"+Math.ceil(100*consumed*dist/report.travel)+"% pack":"";
  const free=mode===0&&!data.route;
  if(free)data.saved=savedPins();
  const events=data.events||[];
  const secret=(data.path.secrets||[]).find(s=>!data.visited.has(s.id));
  panel(
    current().name,
    '<div id="atlas"></div><p>Orange shows your position and heading. A green house marks GPS home when available. ' +
      (mode === 0&&!data.route
        ? "Tap a sight or any open spot to place a guide pin. " +
          "Letters mark fly-through gaps."
        : "") +
      "</p>" +
      (free?
       (events.length?'<details open><summary>Sightings · pin a location</summary>'+events.map((e,i)=>
         '<div class="pinRow">'+btn("★ "+e.name+" · "+e.site+" · "+(e.nightOnly?"Night only":(e.active?"Live":"Starts in")+" "+Math.ceil(e.remaining)+" s"),i?"showEvent:"+i:"showEvent")+
         (data.visited.has(e.key)?btn("Replay","replayEvent:"+i):"")+"</div>").join("")+"</details>":"")+
       '<details><summary>Bookmarks &amp; clues · '+data.saved.length+' / 8</summary>'+
       btn(data.waypoint?"Save current pin":"Save my position","savePin")+
       data.saved.map(([x,y,z],i)=>'<div class="pinRow">'+btn("B"+(i+1)+" · "+Math.round(x)+" E / "+Math.round(z)+" S · "+Math.round(y)+" m","viewPin:"+i)+btn("Remove","dropPin:"+i)+'</div>').join("")+
       (secret?btn("Clue · Find "+secret.name,"hintPin"):"")+
       '<p>Oldest replaced after eight saves. Clues mark the district. Search on footpaths near the arch.</p></details>'+
       (estimate(1)?"<p>One-way pack estimate at your average use per metre so far. Wind, climb and detours can change it.</p>":""):"")+
      (mode===0?'<input class="mapSearch" placeholder="Find a sight or gap" aria-label="Find a sight or gap">':"")+
      '<div class="mapList">'+data.sights.map((s,i)=>({s,i,dist:data.sim.p.distanceTo(s.p)}))
        .sort((a,b)=>a.dist-b.dist)
        .map(({s,i,dist})=>{
          const j=data.path.gaps.indexOf(s);
          const code=s.w?(j<3?String.fromCharCode(65+j):"G"+(j+1)):id>=3||i<4?i+1:i-data.path.gaps.length+1;
          const done=data.found.has(s.name)||data.achieved.has(s.name)||data.visited.has(s.id);
          return btn(code+" · "+s.name+(done?" ✓":"")+"<small>"+ Math.round(dist)+" m"+estimate(dist)+
            (s.w?" · "+(2*s.w).toFixed(1)+" × "+(2*s.h).toFixed(1)+" m clear · N / S":"")+"</small>",
            mode===0&&!data.route?"pin:"+i:"close");
        }).join("")+"</div>"+
      btn("Back", "close", "primary"),
    () => openPause(game.info()),
  );
  const search=dialog.querySelector(".mapSearch");
  if(search)search.oninput=()=>{
    for(const b of dialog.querySelectorAll(".mapList button"))
      b.hidden=!b.textContent.toLowerCase().includes(search.value.trim().toLowerCase());
  };
  atlas($("atlas"), data, (i) => {
    game.mark(i);
    onClose = () => game.resume();
    close();
  });
}
const flightStatus = () =>
  flightModes[flightMode(o)] + " · " + game.info().time.toFixed(1) + " s";
// The flight calls this. Start on Quick, where the usual changes are.
function pauseFlight(s, retry, disconnected) {
  if (!retry) optionTab = "quick";
  openPause(s, retry, disconnected);
}
function openPause(s, retry = false, disconnected = false) {
  flying = true;
  if (retry) return confirmFlight("retry");
  const location = venue
    ? ["", "Indoor gym", "Open field"][venue]
    : current().name;
  pauseNotice =
    (disconnected
      ? "<p role=alert>Controller disconnected. Reconnect and center the sticks, or use touch.</p>"
      : "") +
    (s.mission ? '<p class="fieldNote">' + mission().brief + "</p>" : "");
  optionShell(
    "Paused",
    '<div class="flightFoot">' +
      (venue ? "" : btn(icon(MapIcon, 18) + "Map", "atlas", "flightLink")) +
      (s.sim.o.osd?.hud?.motorSwitch === false && (s.armed || !s.time)
        ? btn(s.armed ? "Disarm" : "Arm", "motorSwitch", "flightLink")
        : "") +
      (s.gpsReady
        ? btn(
            icon(House, 18) + (s.returning ? "Cancel RTH" : "RTH"),
            "goHome",
            "flightLink",
          )
        : "") +
      btn(icon(RotateCcw, 18) + "Restart", "confirm:0", "flightLink") +
      btn(icon(LogOut, 18) + "Exit", "confirm:1", "flightLink") +
      "</div>",
    () => game?.resume(),
  );
  dialog.classList.add("pauseHub");
  const resume = dialog.querySelector('.panelHead [data-act="close"]');
  resume.className = "resumeFlight";
  resume.setAttribute("aria-label", "Resume flight");
  resume.innerHTML = icon(Play, 18) + "Resume";
  dialog
    .querySelector("h2")
    .insertAdjacentHTML(
      "afterend",
      '<div class="flightLine"><span>' +
        location +
        " · " +
        activityName() +
        "</span><b>" +
        flightStatus() +
        "</b></div>",
    );
}
function confirmFlight(action) {
  const label = {
    retry: "Restart flight",
    leave: "Exit flight",
    "shop:1": "End flight & shop",
  }[action];
  draftPanel(
    label + "?",
    '<div class="choices">' +
      btn("Cancel", "close") +
      btn(label, action, "primary") +
      "</div>",
    backToHub,
  );
}
function packReport(s){
  const d=s.powertrain,b=d.battery;
  return `<p>Cell volts · ${Array.from(b.cells,x=>x.toFixed(3)).join(" / ")}<br>
  Equivalent cycles ${(b.cycles+b.throughput).toFixed(2)} · Usable capacity ${(100*b.capacity).toFixed(1)}% · Swelling index ${Math.round(100*b.swelling)}%<br>
  RC ${s.rcHz??0} Hz · Telemetry ${s.returnQuality>0?Math.round(s.returnQuality*100)+"%":"lost"} · Power −${(s.rcBackoff??0).toFixed(1)} dB · Antenna ${s.rxAntenna??1}<br>
  ESC dropouts ${d.dropouts} · Barometer error ${d.baroError.toFixed(2)} m · Gyro bias ${(d.gyroBias*180/Math.PI).toFixed(3)}°/s${s.hw?.p.gps.compass?" · Compass error "+d.compassError.toFixed(1)+"°":""}</p>`;
}
function flightData(s) {
  const f = s.sim;
  panel(
    "Flight data",
    summary(s) + practiceNotes(s.practice) +
      overview(f) +
      instrumentsPanel(s, btn) +
      "<p>" +
      objective() +
      "</p><details open><summary>Live physics " +
      icon(ChevronDown) +
      "</summary>" +
      (f.o.heatOn
        ? `<p>Virtual temperatures · °C<br>Motors ${Array.from(f.powertrain.temp, (x) => x.toFixed(1)).join(" / ")}<br>ESC ${f.powertrain.esc.toFixed(1)} · VTX ${f.powertrain.vtx.toFixed(1)} · Pack ${f.powertrain.pack.toFixed(1)}<br>Powered idle ${f.powertrain.idleTime.toFixed(1)} s · ${f.powertrain.thermalLimit ? "Heat limiting active" : "No thermal limits"}</p>`
        : "<p>Thermal model off</p>") +
      `<p>Air ${f.rho.toFixed(3)} kg/m³ · ${f.powertrain.ambient.toFixed(1)} °C<br>Dew point ${Number.isFinite(f.airState.dew)?f.airState.dew.toFixed(1)+" °C":"—"} · Board ${f.powertrain.surface.toFixed(1)} °C<br>Wetness ${Math.round(f.powertrain.wet*100)}% · Rotor film ${Math.round(f.powertrain.film*100)}% · Ice ${Math.round(f.powertrain.ice*100)}%</p>` +
      packReport(f) +
      "<p>Mass " +
      Math.round(f.mass * 1000) +
      " g · Weight " +
      (f.mass * 9.80665).toFixed(2) +
      " N · Rotor thrust " +
      f.thrust.reduce((a, b) => a + b, 0).toFixed(2) +
      " N</p><p>Air density " +
      f.rho.toFixed(3) +
      " kg/m³ · Airspeed " +
      f.air.length().toFixed(1) +
      " m/s · Wind " +
      f.wind.length().toFixed(1) +
      " m/s</p><p>Rotor RPM " +
      Array.from(f.rps, (x) => Math.round(x * 60)).join(" / ") +
      " · Current " +
      f.amps.toFixed(1) +
      " A · Wake disturbance " +
      Math.round((f.fx?.wash || 0) * 100) +
      "%</p><p>Roll " +
      ((-f.w.z * 180) / Math.PI).toFixed(1) +
      " °/s · Pitch " +
      ((-f.w.x * 180) / Math.PI).toFixed(1) +
      " °/s · Yaw " +
      ((-f.w.y * 180) / Math.PI).toFixed(1) +
      " °/s</p><p>Vertical speed " +
      f.v.y.toFixed(2) +
      " m/s · Vertical acceleration " +
      (f.force.y / f.mass).toFixed(2) +
      " m/s² · Shaft power " +
      f.power.toFixed(1) +
      " W</p></details>",
    backToHub,
  );
}
function finish(message, won, s) {
  flying = false;
  const sim = s.sim;
  const practice = s.testLine || s.mission?.practice;
  const worn = o.parts ? quote(user, user.parts).damage.length : 0;
  const fault = faultCard(sim, message, practice);
  const review = summary(s) + practiceNotes(s.practice) + overview(sim) +
    instrumentsPanel(s, btn) +
    (s.splits?.length ? "<details><summary>Gate times</summary><p>" +
      s.splits.map((t,i)=>"G"+(i+1)+" · "+t.toFixed(2)+" s").join("<br>") +
      "</p></details>" : "");
  const damage = sim.incidents.length || sim.damage.some(Boolean) || fault
    ? "<details><summary>Damage & telemetry</summary>" + healthReport(sim) + "</details>"
    : "";
  const repairs = o.parts && worn ? btn("Repairs · " + worn, "shop:1", fault ? "primary" : "btn") : "";
  const shopAction = fault && o.parts ? btn("Shop", "shop", worn ? "btn" : "primary") : "";
  const actions = '<div class="resultActions">' + repairs + shopAction +
    btn("Fly again", "retry", fault && o.parts ? "btn" : "primary") +
    btn("Menu", "leave") + "</div>";
  panel(
    message,
    fault +
      (practice ? "<small>Practice · No XP or wear saved</small>" : "") +
      (fault ? actions + damage + "<details><summary>Flight summary</summary>" + review + "</details>"
        : review + actions + damage) +
      (s.take ? '<button id="movie" class="btn">Watch flight film</button>' : "") +
      gallery(),
    () => {
      game?.dispose();
      venue = 0;
      game = null;
      $("play").hidden = true;
      $("menu").hidden = false;
      render();
    },
  );
  dialog.classList.add("flightResult");
  if(s.take)$("movie").onclick=()=>watch(panel,dialog,game,()=>finish(message,won,s));
}
async function launch() {
  if (
    busy || loadingPark ||
    first ||
    restartAfterInstall ||
    ["installing", "restarting"].includes(updateButton.dataset.state)
  )
    return;
  if (o.sound) startAudio();
  if (!native && !launched && matchMedia("(pointer:coarse)").matches) {
    try {
      document.documentElement
        .requestFullscreen?.()
        .then(() => screen.orientation?.lock?.("landscape"))
        .catch(() => {});
    } catch {}
  }
  launched = true;
  if (game) leave(true);
  flying = false;
  busy = true;
  panel(
    "Preparing flight",
    '<div class="loader"></div><p>' +
      (venue ? ["", "Indoor gym", "Open field"][venue] : current().name) +
      " · " +
      fittedFrame().name +
      "</p><p>" +
      objective() +
      "</p>",
  );
  try {
    const { enterGame } = await import("./game");
    $("play").hidden = false;
    $("menu").hidden = true;
    game = await enterGame({
      o: { ...o },
      id,
      mode,
      openPause: pauseFlight,
      onReset: launch,
      onModeChange(change) {
        Object.assign(o, change);
        put("apex.build", o);
      },
      openAtlas,
      venue,
      light:mode===1&&parks[id].races[raceIndex]?.night?3:light,
      conditions:mode===1&&(myCircuit||raceIndex>=0)?{mode:"off"}:conditions,
      launchIndex,
      custom:myCircuit,testLine,practiceGate:testLine&&!myCircuit?practiceGate:0,raceIndex,missionIndex,rehearsal,parkOptions,records:id>=3?[...(stats.expanded||[]),...(stats.passes||[])]:stats.expanded,
      finish,
      save,
      log: (blob, name) => {
        storePhoto(blob,name);
      },
    });
    busy = false;
    close();
  } catch (e) {
    console.error(e);
    busy = false;
    leave();
    panel(
      "Could not load flight",
      '<p>Check that WebGL 2 is available and your first download completed.</p><p id="errorText"></p>' +
        btn("Back", "close"),
    );
    $("errorText").textContent = e.message;
  }
}
$("fly").onclick = launch;
$("mode").onclick = () => selectMode();
$("gear").onclick = () => {
  optionTab = "controls";
  settings();
};
$("sound").onclick = () => {
  o.sound = !o.sound;
  render();
  if (o.sound) startAudio();
};
// Browsers require a user gesture before starting sound.
function unlock(e) {
  if (!o.sound || e.target?.closest?.("#sound,#toggleMix")) return;
  startAudio();
}
document.addEventListener("pointerdown", unlock, true);
document.addEventListener("keydown", unlock, true);
document.addEventListener(
  "click",
  (e) => {
    if (
      !game &&
      e.target.closest("button:not(#sound):not(#toggleMix):not([data-track])")
    )
      effect("ui");
  },
  true,
);
dialog.oncancel = (e) => {
  e.preventDefault();
  if (!busy) close();
};
dialog.onclick = (e) => {
  if (
    e.target === dialog &&
    !busy &&
    e.clientX < dialog.getBoundingClientRect().left
  )
    close();
};
document.addEventListener("input", (e) => {
  const k = e.target.dataset.key;
  if (!k || e.target.closest(".extField")) return;
  if (basicKeys.includes(k) && o[k] !== +e.target.value) o.presetMode = "custom";
  if(k==="fov"){
    o.autoFov=false;
    for(const button of dialog.querySelectorAll('[data-act^="autoFov:"]'))
      button.classList.toggle("live",button.dataset.act==="autoFov:0");
  }
  o[k] = +e.target.value;
  if (dialog.querySelector('[data-act="defaults"]') && !basicKeys.includes(k)) {
    o = syncTune(o);
    for (const key of basicKeys) {
      const control = dialog.querySelector('[data-key="' + key + '"]');
      if (!control || +control.value === o[key]) continue;
      control.value = o[key];
      const label = control.previousElementSibling;
      label.textContent = label.textContent.replace(/-?\d+/, o[key]);
    }
  }
  if (game && k === "blur") game.setDisplay({ blur: o.blur });
  if (flying && (k === "fov" || k === "tilt")) previewLens();
  let out = e.target.previousElementSibling;
  out.textContent = out.textContent.replace(/-?\d+/, o[k]);
  if (k === "weight")
    $("mass").textContent =
      Math.round((o.weight * fittedFrame().mass) / 100) + " g";
  put("apex.build", o);
});
document.addEventListener("click", async (e) => {
  const tag=e.target.dataset.filtergroup;
  if(tag){
    dialog.querySelectorAll("[data-filtergroup]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.filtergroup===tag)));
    dialog.querySelectorAll(".fieldCard").forEach((b,i)=>b.hidden=tag!=="All"&&activities[id][i].group!==tag);
    return;
  }
  let data = e.target.closest("[data-act]")?.dataset.act;
  if (!data || busy) return;
  let [action, n] = data.split(":");
  const oldScroll = dialog.scrollTop;
  n = +n;
  switch (action) {
    case "confirm":
      confirmFlight(["retry", "leave", "shop:1"][n]);
      break;
    case "exportFrames":{
      const json=JSON.stringify(game.exportFrames());
      if(globalThis.ApexPhotos?.saveTelemetry)globalThis.ApexPhotos.saveTelemetry(json);
      else {
        const a=document.createElement("a");
        a.href=URL.createObjectURL(new Blob([json],{type:"application/json"}));
        a.download="truequad-render-sample.json";a.click();
        setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      }
      break;
    }
    case "film":
      watch(panel,dialog,game,backToHub);
      break;
    case "tab":
      showTab(data.split(":")[1]);
      break;
    case "show":
      showTab(...data.split(":").slice(1));
      break;
    case "findOption":
      showTab("find");
      $("optionSearch").focus();
      break;
    case "openTab":
      optionTab = data.split(":")[1];
      settings();
      break;
    case "hangarTab":
      hangarTab = data.split(":")[1];
      paintHangar();
      break;
    case "resumeFlight":
      // Each panel runs its own cleanup on the way back to the flight.
      for (let i = 0; i < 9 && dialog.open; i++) close();
      break;
    case "flightData":
      flightData(game.info());
      break;
    case "virtualLog":
      downloadRecord(game.info().firmwareLog, n);
      break;
    case "shop":
      shop(!!n);
      break;
    case "nav":
      [
        () => {},
        () => {
          hangarTab = "quad";
          hangar();
        },
        () => selectMode(true),
        pilot,
        shop,
        () =>
          tuneEditor("pid", () => {
            onClose = () => {};
            close();
            render();
          }),
      ][n]();
      break;
    case "trip":
      trip();
      break;
    case "weather":
      editWeather(n);
      break;
    case "damage":
      editDamage();
      break;
    case "sky":
      conditions = directorOptions({ ...conditions, mode: "off" });
      put("apex.weather", conditions);
      light = n;
      trip();
      break;
    case "parkOption": {
      const k=["guidance","wildlife","traffic","events","aurora"][n];
      parkOptions[k]=parkOptions[k]===false;
      put("apex.parkOptions",parkOptions);
      trip();
      break;
    }
    case "studio":
      studio();break;
    case "raceGates":
      parkOptions.gates = parkOptions.gates === 1 ? 0 : 1;
      put("apex.parkOptions", parkOptions);
      selectMode();
      dialog.scrollTop = oldScroll;
      break;
    case "companion":
    case "shadow":
      if(action==="companion")parkOptions.companion=((parkOptions.companion||0)+1)%4;
      else parkOptions.ghost=parkOptions.ghost===false;
      put("apex.parkOptions",parkOptions);selectMode();dialog.scrollTop=oldScroll;break;
    case "brief":
      briefing(n);
      break;
    case "mission":
    case "rehearse":
      myCircuit=null;testLine=false;onClose=()=>{};
      missionIndex=n; rehearsal=action==="rehearse";raceIndex=-1;mode=0;venue=0;launchIndex=0;
      close(); render();launch();
      break;
    case "race":{
      const r=parks[id].races[n];
      panel(r.name,courseCard(r,stats.races?.[r.id],stats.sectors?.[r.id])+
         btn("Select race","setRace:"+n,"primary")+
         '<details><summary>Practice a section</summary><p>Launch from the mat and join at the selected gate. No XP, records or wear.</p><div class="gateSet">'+Array.from({length:10},(_,i)=>btn("G"+(i+1),"practiceGate:"+(n*10+i))).join("")+"</div></details>",()=>selectMode());
      break;
    }
    case "practiceGate":
    case "setRace":
      myCircuit=null;testLine=action==="practiceGate";
      practiceGate=testLine?n%10:0;
      if(testLine)n=Math.floor(n/10);
      onClose=()=>{};venue=0;
      missionIndex=-1;
      mode=1;
      raceIndex=n;
      launchIndex=0;
      close();
      render();if(testLine)launch();
      break;
    case "indoorLoaner":
      o=loaner(3);render();trip();break;
    case "compactSpeed":
      parkOptions.speed=parkOptions.speed===.5?.75:parkOptions.speed===.75?1:.5;
      put("apex.parkOptions",parkOptions);trip();break;
    case "startCompact":
      if(!game&&id>=3){onClose=()=>{};close();launch()}break;
    case "departure":
      launchIndex = n;
      trip();
      break;
    case "challenges":
      selectMode(true);
      break;
    case "library":
      if (!game) await library(panel, (i, model) => {
        onClose = () => {};
        close();
        choosePark(i, model, true);
        trip();
      }, id);
      break;
    case "retryPark":
      close();
      await pickPark(n);
      break;
    case "loc":
      await pickPark(n);
      break;
    case "task":
      myCircuit=null;testLine=false;
      missionIndex=-1;raceIndex=-1;
      if (![0,3].includes(n)) launchIndex = 0;
      mode = n;
      if (mode === 4) Object.assign(o, modeSettings(0));
      close();
      render();
      break;
    case "close":
      close();
      break;
    case "practice":
      myCircuit=null;testLine=false;
      missionIndex=-1;raceIndex=-1;
      venue = n;
      mode = 0;
      close();
      render();
      launch();
      break;
    case "testResponse":
      openLab(null, true);
      break;
    case "packBench":
      if(!game&&custom)packBench({o,pack:custom.p.pack,panel,back:hangar,save(value){
        o.charge=value;
        render();
        hangar();
      }});
      break;
    case "heatLab":
      heatPanel({
        config: game ? { ...o, wear: game.info().sim.ledger ?? o.wear } : o,
        panel,
        back: () => (game ? openPause(game.info()) : hangar()),
      });
      break;
    case "flightFeedback":
      panel(
        "Vibration",
        feedbackMarkup(),
        () => {
          refreshFeedback = null;
          controller.stopFeedback();
          backToHub();
        },
      );
      dialog.classList.add("vibrationSettings");
      const done = dialog.querySelector('.panelHead [data-act="close"]');
      done.innerHTML = icon(Check, 22);
      done.setAttribute("aria-label", "Done");
      refreshFeedback = bindFeedback(dialog);
      break;
    case "motorSwitch":
      game.requestMotorSwitch();
      close();
      break;
    case "goHome":
      game.toggleHome();
      close();
      break;
    case "flightLens":
      cameraPanel({
        game,
        config: o,
        panel: draftPanel,
        back: () => openPause(game.info()),
        save(next) {
          o = next;
          put("apex.build", o);
        },
      });
      break;
    case "lab":
      openLab();
      break;
    case "flightReplay":
      openLab(game.info().recorder.snapshot());
      break;
    case "bench":
      experiment(0);
      break;
    case "controller":
      gamepadSettings(backToHub);
      break;
    case "flightPad":
    case "quadTune":
    case "pidTune":
      tuneEditor(
        { flightPad: "controller", quadTune: "quad", pidTune: "pid" }[action],
        $("optPane") ? backToHub : undefined,
      );
      break;
    case "help":
      controls(backToHub);
      break;
    case "full":
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
      break;
    case "restoreBuild": {
      const restored = parkedBuild();
      if (restored) {
        parkBuild();
        o = restored;
        render();
        hangar();
      }
      break;
    }
    case "defaults":
      o = restoreTune(o);
      rememberTune();
      render();
      hangar();
      break;
    case "frame":
      if (!frames[n]) break;
      o = loaner(n);
      render();
      hangar();
      break;
    case "linkPanel":
      linkPanel();
      break;
    case "videoNoise":
    case "radioNoise":
    case "packetMode":
    case "rcPower":
    case "polarization":
    case "djiRegion":
      o[action]=n;
      game?.configure({[action]:n});
      put("apex.build",o);
      linkPanel();
      dialog.scrollTop=oldScroll;
      break;
    case "band":
      o.band = [2.4, 5.8][n];
      render();
      e.target.parentNode
        .querySelectorAll("button")
        .forEach((b) => b.classList.toggle("live", b === e.target));
      break;
    case "videoFree":
    case "radioFree":
      o[action] = n;
      game?.setSignalLimit?.(action, n);
      put("apex.build", o);
      if ($("optPane")) paintOptions();
      else linkPanel();
      break;
    case "climbLimit":
      o.climbLimit = n;
      game?.setClimbLimit?.(n);
      put("apex.build", o);
      if ($("optPane")) paintOptions();
      break;
    case "response":
    case "controlMode":
    case "setThrottle":
    case "setGrab":
    case "setTravel":
    case "setSticks": {
      if (action === "response") {
        o.response = n;
        game?.setResponse(n);
      } else if (action === "controlMode") {
        Object.assign(o, modeSettings(n));
        game?.changeMode(n);
      } else {
        const key = { setSticks: "stickMode", setThrottle: "throttleCenter",
          setGrab: "stickGrab", setTravel: "stickTravel" }[action];
        o[key] = n;
        game?.configure({ [key]: n });
      }
      put("apex.build", o);
      paintOptions();
      break;
    }
    case "radioHud":
    case "hideSticks":
      game?.setDisplay({ [action]: n });
      if(action==="hideSticks" && n===0 && o.osd?.hud){
        o.osd={...o.osd,hud:{...o.osd.hud,throttle:true,steer:true,centerSteer:true}};
        rememberTune();
      }
      o[action] = n;
      put("apex.build", o);
      paintOptions();
      break;
    case "lens":
    case "picture":
    case "footage":
    case "steady":
    case "resolution":
    case "shadows":
    case "foliage":
    case "effects":
    case "bloom":
    case "contact":
    case "reflections":
    case "night":
    case "refresh":
    case "meter":
    case "color":
    case "quality":
      game?.setDisplay({ [action]: n });
      o[action] = n;
      put("apex.build", o);
      paintOptions();
      break;
    case "autoFov":
    case "view":
      if (flying)
        Object.assign(
          o,
          game.setCamera(action === "view" ? { view: n } : { autoFov: !!n }),
        );
      else if (action === "autoFov") o.autoFov = !!n;
      else o.view = n;
      put("apex.build", o);
      paintOptions();
      break;
    case "atlas":
      openAtlas();
      break;
    case "savePin":
    case "dropPin":{
      const data=game.info().atlas,pins=savedPins();
      if(action==="savePin")pins.push((data.waypoint||data.sim.p).toArray());
      else pins.splice(n,1);
      storePins(pins);openAtlas();
      const box=dialog.querySelector("details");box.open=true;box.scrollIntoView({block:"nearest"});
      break;
    }
    case "viewPin":
    case "hintPin":
    case "replayEvent":
    case "showEvent":{
      const d=game.info().atlas;
      if(action==="hintPin"){
        const h=d.path.secrets.find(s=>!d.visited.has(s.id));
        const p=d.path.destinations.find(p=>p.id+"-find"===h.id);
        game.pinPosition(p.p.toArray());
      }else if(action==="viewPin")game.pinPosition(savedPins()[n]);
      else{
        game.pinPosition(d.events[n||0].anchor.toArray());
        if(action==="replayEvent")game.replayEvent(n);
      }
      onClose=()=>game.resume();close();break;
    }
    case "pin":
      game.mark(n);
      onClose = () => game.resume();
      close();
      break;
    case "leave":
      leave();
      break;
    case "retry":
      launch();
      break;
    case "install":
      if (install) {
        await install.prompt();
        install = null;
        settings();
      }
      break;
  }
});
window.addEventListener("keydown", (e) => {
  if (dialog.open && (e.ctrlKey || e.metaKey) && e.code === "KeyK") {
    // A settings redraw can move focus outside the editor.
    const search = $("tuneEditor")?.querySelector('[data-page="catalog"]');
    if (search) {
      e.preventDefault();
      search.click();
      $("query")?.focus();
    }
  }
  if (game || dialog.open || busy) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    e.preventDefault();
    strip.focusBy(e.key === "ArrowLeft" ? -1 : 1);
  }
  if (e.code === "Space" && e.target.tagName !== "BUTTON") {
    e.preventDefault();
    launch();
  }
});
const resumeMap = catalog.find(m => m.id === restoredWorld);
if (resumeMap && !first) pickPark(resumeMap.n + 2, true);
render();
if (first) shop();
// Also cover test pulses in settings and the last impact on the results screen.
window.addEventListener("blur", () => controller.stopFeedback());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) controller.stopFeedback();
});
let preview, refreshFeedback,
  initPreview = true;
// One consumer at a time preserves button edges in flight and calibration.
const flock = skyFlock($("flock"));
function menuPad(now) {
  const active = !game && !busy && !document.hidden && !dialog.open;
  flock(now, active);
  // The optional preview must never break menu input on limited WebViews.
  try {
    if (initPreview) {
      initPreview = false;
      preview = menuQuad($("menuQuad"));
    }
    preview?.(
      now,
      active ? fittedFrame() : null,
      o,
      active,
      previewRevision,
    );
  } catch (error) {
    console.warn("Quad preview unavailable", error);
    preview = null;
    $("menuQuad").hidden = true;
  }
  if (!document.hidden && !busy && !$("padConfig") && (!game || dialog.open)) {
    const { actions } = controller.poll();
    refreshFeedback?.();
    if (
      dialog.open &&
      game &&
      !$("lab") &&
      !$("tuneEditor") &&
      actions.some((a) => a === "pause" || a === "map")
    ) {
      close();
    } else if (!dialog.open && !game && actions.includes("start")) launch();
  }
  requestAnimationFrame(menuPad);
}
if (typeof requestAnimationFrame !== "undefined")
  requestAnimationFrame(menuPad);
window.addEventListener("beforeinstallprompt", (e) => {
  install = e;
});
window.apexBack = () => {
  if (busy) return true;
  if (dialog.open) {
    close();
    return true;
  }
  if (game) {
    $("pause").click();
    return true;
  }
  return false;
};
if (native) {
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      window.ApexUpdates?.ready();
      updateReady = true;
      checkOnOpen();
    }),
  );
  document.addEventListener("visibilitychange", checkOnOpen);
  ready = "Installed locally · No connection required";
  document.addEventListener("click", async (e) => {
    const a = e.target.closest(".photos a");
    if (!a) return;
    e.preventDefault();
    let file = new FileReader();
    file.onload = () => window.ApexPhotos?.save(file.result);
    file.readAsDataURL(await (await fetch(a.href)).blob());
  });
} else if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register("/sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      ready = "Ready offline";
    })
    .catch(() => {
      ready = "Stay connected to play.";
    })
    .finally(() => {
      if ($("ready")) $("ready").textContent = ready;
    });
}
