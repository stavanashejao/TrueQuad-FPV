import { cameraProfile } from "./parks/film-light.js";
import { BoundaryReturn, impactFailure } from "./flight-outcome.js";
import {models} from "./expansion/plan.js";
import {scenery} from "./expansion/scene.js";
import { selectLens, mountOffset, setParkLimit } from "./envelope.js";
import { lensPass, sourceFov, curveFor, bend, jello, pictureSize } from "./fpv-lens.js";
import { latitudeOf } from "./solar.js";
import { parkEvents } from "./parks/events.js";
import { checkLine } from "./parks/lines.js";
import { PaceLine } from "./parks/pace-line.js";
import { Take } from "./parks/film.js";
import {applyHud,visible} from "./firmware/hud.js";
import {flightTray,flightGauges} from "./flight-tray.js";
import { positionCue } from "./firmware/placement.js";
import { backupView, blankFrame } from "./backup-view.js";
import { PracticeCoach, FlightCoach, signature } from "./intelligence/flight-coach.js";
import { skyMask, policy } from "./navigation.js";
import { gpsPacket } from "./firmware/sensors.js";
import { launchSite, launchScene } from "./launch.js";
import { HomeFlight } from "./home.js";
import { canStart } from "./firmware/flight.js";
import { bufferDelay, PoseBuffer, cameraSettings, videoDelay } from "./flight-camera.js";
import { transmitter } from "./garage/radio.js";
import { Pacer, grade, requestRate } from "./pacing.js";
import {
  flightMode,
  modesFor,
  shortModes,
  flipUpright,
  modeSettings,
  modeLabels,
  autoThrottle,
  stickLayout,
} from "./flight-controls.js";
import { attachSticks } from "./sticks.js";
import { StickMotion } from "./stick-feel.js";
import { outdoorGloss } from "./garage/studio.js";
import { Failsafe, copterLanding } from "./failsafe.js";
import { startFlip, flyFlip } from "./flight-flip.js";
import { resolve as firmwareSettings } from "./firmware/registry.js";
import { enterPass } from "./routes.js";
import { wildlife } from "./wildlife.js";
import {ParkFlow} from "./park-flow.js";
import { windField } from "./air.js";
import { contact, reach } from "./contact.js";
import { openGround, groundType, groundNormal } from "./ground-types.js";
import { practice } from "./practice.js";
import { Recorder, channels } from "./telemetry.js";
import { graph } from "./scope.js";
import { controller } from "./controller.js";
import { flightCue, AirFeedback, BumpFeedback, MotionFeedback } from "./rumble.js";
import * as T from "three";
import { FlightLog, lap, collect } from "./firmware/records.js";
import { link, paint } from "./firmware/display.js";
import { optics } from "./lens-weather.js";
import { decoder } from "./breakup.js";
import { pathSampler, evaluate, ReceiverLink } from "./rf.js";
import { Flight, clamp, rad, dt } from "./physics.js";
import { landscape } from "./landscape.js";
import { landmarks, collisionGrid } from "./landmarks.js";
import { shedLeaves } from "./parks/shed.js";
import {FrameLog, GPUClock} from "./parks/metrics.js";
import {graphics,finishPass,adaptiveDetail} from "./parks/graphics.js";
import {mood} from "./expansion/moods.js";
import {WaterField} from "./parks/water.js";
import {traffic,deckDwell} from "./parks/traffic.js";
import {raceLine,crossed,gateNormal,raceGate,upright} from "./parks/race.js";
import {allFlights as activities, Attempt, departure} from "./parks/activities.js";
import {parkLife} from "./parks/life.js";
import {loadPark} from "./parks/load.js";
import {parks,inside} from "./parks/catalog.js";
import { course, worlds, tasks } from "./world.js";
import { brushTree, requestFault } from "./damage.js";
import {fragmentView} from "./fragments.js";
import { craft, rotorPose } from "./craft.js";
import { scenario, clock, fronts } from "./director.js";
import { precipitation } from "./weather-view.js";
import { updateAudio, effect, audioScene } from "./sound.js";
const $ = (id) => document.getElementById(id);
const V = (...a) => new T.Vector3(...a);
const { abs, hypot, sqrt, min, max, PI } = Math;
const axis = V(0, 1, 0),
  axisX = V(1, 0, 0),
  TAU = PI * 2;
let renderer;
// A warm restart is scoped to the same map and virtual GPS in this session.
const recentFix = new Map();
function buildGates(scene, route, race, real = false) {
  let rings = [];
  // A square tube frame, 1.52 m inside, or the park's large round rings.
  const shape = (tube, n, arc) => real
    ? new T.TorusGeometry(7.4 * Math.SQRT2, tube, 6, 4).rotateZ(Math.PI / 4)
    : new T.TorusGeometry(7, tube, n, arc ? 5 : 48, arc);
  route.forEach((p, i) => {
    let group = new T.Group();
    group.position.copy(p);
    let direction = race?.normals?race.normals[i]:race?gateNormal(route,i,V(race.place.x,race.place.y,race.place.z+58)):(route[i + 1] || p)
      .clone()
      .sub(route[i - 1] || V(0, 19, 240))
      .normalize();
    if (real) upright(direction);
    group.quaternion.setFromUnitVectors(V(0, 0, 1), direction);
    const ring = new T.Mesh(
      shape(0.36, 8),
      new T.MeshBasicMaterial({ color: 0xff690f }),
    );
    group.add(ring);
    for (let j = 0; j < (real ? 0 : 8); j++) {
      let band = new T.Mesh(
        shape(0.385, 6, 0.17),
        new T.MeshBasicMaterial({ color: 0xfff1de }),
      );
      band.rotation.z = (TAU * j) / 8;
      group.add(band);
    }
    if(real)group.scale.setScalar(raceGate/7);
    else if(race)group.scale.setScalar((race.definition?.gates[i][3]??race.radius)/7);
    scene.add(group);
    rings.push({ group, direction, ring });
  });
  return rings;
}
export async function enterGame({
  o,
  id,
  mode,
  save,
  openPause,
  openAtlas,
  venue = 0,
  launchIndex = 0,
  custom=null,testLine=false,practiceGate=0,raceIndex = -1, missionIndex=-1, rehearsal=false,
  parkOptions = {},
  records = [],
  light = id,
  conditions,
  finish,
  log,
  onReset,
  onModeChange = () => {},
  rendererForTest,
}) {
  if (rendererForTest) renderer = rendererForTest;
  if (!renderer)
    try {
      renderer = new T.WebGLRenderer({
        canvas: $("viewport"),
        antialias: false,
        alpha: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      console.warn("3D unavailable, using backup view", error);
    }
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(77, 1, 0.038, 9900);
  const training = venue ? practice(scene, venue === 1) : null;
  const weather = training?.weather || worlds[id],
    land = training?.land || await loadPark(id),
    path = training?.path || course(id, land.ground);
  const compact=venue ? undefined : models.get(id);
  const local=compact?scenery(scene,compact,light,{...parkOptions,renderer,quality:o.quality,tier:graphics(o),speed:missionIndex<0&&mode===0?parkOptions.speed:1,traffic:missionIndex>=0||parkOptions.traffic!==false}):null;
  let race=!venue&&mode===1?custom||parks[id].races[compact?Math.max(0,raceIndex):raceIndex]:null;
  if(race)path.markers=race.gates||raceLine(race);
  if(race&&testLine&&practiceGate>0&&!custom){
    const full=path.markers,start=V(race.place.x,race.place.y,race.place.z+58);
    practiceGate=Math.min(full.length-1,practiceGate);
    race={...race,normals:full.map((_,i)=>gateNormal(full,i,start)).slice(practiceGate)};
    path.markers=full.slice(practiceGate);
  }
  const task=!venue&&mode===0?(compact?[...compact.tasks,...compact.tricks]:activities[id])[missionIndex]:null;
  const startOption = task?.start??(task?departure(task,path):race ? {p:V(race.place.x,race.place.y,race.place.z+58),heading:0} : mode === 0 ? path.launches?.[launchIndex] : null);
  if (startOption) path.start = startOption.p;
  const gaps = mode === 0 && !task ? path.gaps || [] : [],
    achieved = new Set(),
    passStates = new Int8Array(gaps.length);
  const extra=mode===0&&!venue?path.destinations:[];
  const visited=new Set(records);
  const sights = compact?[...extra,...gaps]:[...path.sites, ...gaps,...extra], guides=compact?extra:[...path.sites,...extra];
  const flock = compact || training || parkOptions.wildlife===false ? null : wildlife(scene, id, land, path);
  const { sites, pad, markers } = path;
  let tier=graphics(o);
  let lensDetail=adaptiveDetail(tier);
  const lens=renderer?finishPass(renderer,venue?null:cameraProfile(id),venue?null:mood(id)):null;
  // Low and Medium draw straight to the screen. Give their materials the same
  // film curve as the lens. Render targets ignore this setting.
  if(renderer)renderer.toneMapping=compact?T.CustomToneMapping:T.NoToneMapping;
  let photographing=false;
  const world =
    local?.world || training?.world ||
    (await landscape(scene, id, land, o.quality, path, light, o.color,tier,{...parkOptions,renderer}));
  if(local)await world.ready;
  const stuff = local?.stuff || training?.stuff || landmarks(scene, id, land.ground, path);
  const sea = venue || (compact&&!compact.spec.water) ? null : new WaterField(compact?compact.spec.biome:id, land.ground);
  let displaySea = sea;
  const surfaceAt = (x,z,t) => displaySea.height(x,z,t);
  const fleet=(!compact&&!venue&&mode===0&&(task||parkOptions.traffic!==false))?traffic(scene,id,path,surfaceAt):null;
  const life=local?.life??(fleet?parkLife(scene,id,fleet,land.ground,surfaceAt):null);
  const events=!venue&&mode===0&&!task&&parkOptions.events!==false?
    local?.events??parkEvents(scene,id,land.ground,matchMedia("(prefers-reduced-motion: reduce)").matches,surfaceAt):[];
  const eventInfo=event=>({...event,...event.schedule(sim.t+skyTime,sim.director?.hour??(light===3?23:14))});
  world.prepare?.(stuff);
  const recorder = new Recorder(),
    pace = new Pacer(o.refresh);
  requestRate(o.refresh);
  const timings=new FrameLog(), gpuClock=new GPUClock();
  let lastScale = 1;
  let inputSampleAt = NaN;
  let sampleToSubmit = NaN;
  let videoQuality = 1, extraDelay = 0, delayClock = 0;
  let videoSampleAt = NaN;
  const screen = $("viewport"),
    fpsLabel = $("frameRate");
  fpsLabel.hidden = !o.meter;
  let filter = training || compact ? grade(o.color) : "";
  let oldCamera = -1, oldAnalog = false;
  function color() {
    const analog = !camMode && !o.footage && (sim.hw?.p.vtx.type ?? "Analog") === "Analog";
    if (oldCamera === camMode && oldAnalog === analog) return;
    oldAnalog = analog;
    oldCamera = camMode;
    screen.style.filter =
      (analog ? "blur(0.55px) " : "") +
      filter +
      (analog ? " saturate(calc(.78 - var(--fade,0) * .78)) contrast(.88) brightness(1.05)" : "");
  }
  const live = $("liveGraph"),
    scope = $("scope");
  const channelSelector = $("liveSelect"),
    liveLegend = $("legend");
  const shortNames = {
    tracking: "Tracking", motion: "Body rate", pid: "PID + FF", rpm: "RPM",
    output: "Output", volts: "Voltage", thermal: "Heat", motorsHeat: "Motor °C",
    elevation:"Elevation", altitudeBand:"Climb limit", windProfile:"Wind by height",
    blades:"Blade load", roots:"Arm wear", sea:"Waves", surf:"Breaking", hover:"Hover RPM",
    wind: "Wind", inflow: "Inflow", torque: "Torque", damage: "Damage",
    props: "Props", drives: "Wear", rotorLift: "Thrust", structure: "Frame",
    weather: "Weather", ambient: "Air temp", cg: "Balance", pressure: "Pressure",
    density: "Density", wake: "Wake", accelerometer: "Body acc", accel: "World acc",
    imu: "IMU", force: "Forces", drift: "Travel", vibration: "Vibration", spectrum: "FFT",
  };
  channelSelector.innerHTML = Object.entries(channels)
    .map(([k, v]) => '<option value="' + k + '" title="' + v[0] + '">' + (shortNames[k] ?? v[0]) + "</option>")
    .join("");
  function setGraph(on) {
    scope.setAttribute("aria-pressed", String(on));
    channelSelector.hidden = live.hidden = liveLegend.hidden = !on;
  }
  liveLegend.replaceChildren();
  live.getContext("2d")?.clearRect(0, 0, live.width, live.height);
  setGraph(visible(o,"plotPanel"));
  scope.onclick = () => {
    setGraph(live.hidden);
    hud();
  };
  function syncHud(){
    applyHud($("play"),o);
    fpsLabel.hidden=!o.meter;
  }
  const tray = flightTray($("play"), $("hudMenu"), () => hud());
  let lastTap;
  function skyTap(e){
    if (!running || e.target.closest("button,select,#sticks,.bar,#plotPanel")) return;
    if (tray.open) { tray.set(false); return; }
    if(lastTap && e.timeStamp-lastTap.timeStamp<400 && Math.hypot(lastTap.clientX-e.clientX,lastTap.clientY-e.clientY)<48){
      lastTap=null;
      pauseOpen();
    }else lastTap=e;
  }
  let statsLayout, speedValue, altitudeValue, minor, lastMinor, graphTick = 0,
    contactTime = 0;
  const realGates = mode === 1 && !venue && parkOptions.gates === 1;
  const rings = mode === 1 ? buildGates(scene, markers, race, realGates) : [];
  const detectMap = collisionGrid(stuff.boxes, world, land, pad);
  const site = compact ? {x:path.start.x,z:path.start.z,y:path.start.y+.025,ground:path.start.y,heading:0,
    pilot:V(path.start.x+1.1,path.start.y,path.start.z+1.55)} : launchSite(
    path.start,
    land.ground,
    detectMap,
    startOption?.heading ?? 0,
    weather.indoor,
  );
  if(custom){
    try{checkLine(custom,site,detectMap)}catch(error){
      stuff.updateDistricts?.dispose(); world.dispose();
      scene.traverse(obj=>{obj.geometry?.dispose();obj.material?.dispose();if(obj.isInstancedMesh)obj.dispose()});
      throw error;
    }
  }
  const paceLine=race&&!(testLine&&practiceGate)?new PaceLine(scene,race,markers,site,parkOptions):null;
  const start = V(site.x, site.y, site.z);
  const sim = new Flight(o, start, weather);
  // Every free flight meets its own gusts. Timed runs all get the same air.
  if (mode !== 1 && !task) sim.gustSeed = (Math.random() * 2 ** 32) >>> 0;
  const take=new Take();
  const attempt=task?new Attempt(task,path,land.ground,start,rehearsal):null;
  if(attempt)attempt.updateTarget(life.subjects);
  sim.p.y = sim.origin.y = start.y += sim.d * 0.52;
  const boundary=venue?980:parks[id].ceiling;
  if(!weather.indoor)setParkLimit(sim,boundary);
  // Fixed route gates can be above the selected frame's climb band.
  // Moving targets are not predictable here. Keep the choice with the pilot.
  const highRoute=sim.heightLimit!=null&&(
    attempt?.stages.some(s=>!s.actor&&!s.frame&&!s.deck&&s.p&&
      s.p.y-(s.r??0)*(rehearsal?1.45:1)>sim.heightLimit)||
    mode===1&&markers.some(p=>p.y-(race?.radius??5)>sim.heightLimit));
  const pilot = V(start.x,start.y+1.6,start.z);
  const trace = pathSampler((x,z)=>land.ground(x,z),stuff.boxes,world.items,world.stones);
  const receiver = new ReceiverLink();
  const lensWeather=optics($("lensWeather"));
  if(!venue)sim.parkFlow=new ParkFlow(stuff.boxes);
  sim.parkAir=!venue;sim.coast=id===2;sim.traffic=fleet?.actors??(compact&&!compact.spec.room?local?.life.actors:undefined);
  sim.treesUpwind=venue?null:detectMap.lee;sim.leavesNear=venue?null:detectMap.leaves;
  const shed=venue?null:shedLeaves(scene,land.ground);
  const decode = decoder($("breakup"));
  $("breakup").hidden = true;
  let nextSample = -1, rfPath;
  function sampleLinks(display=false){
    const clock=sim.t+sim.powertrain.idleTime;
    const due=clock>=nextSample;
    if(!due&&!display)return;
    if(due){
      nextSample=clock+.05;
      rfPath=trace(pilot,sim.p);
    }
    const tx=sim.armed?sim.ext?.radio:sim.ext?.standby;
    const {video,rc,recovery,telemetry,rate,antenna,backoff}=evaluate(rfPath,sim,tx);
    sim.returnQuality=telemetry;sim.rcHz=rate;sim.rxAntenna=antenna;sim.rcBackoff=backoff;
    blocked=rfPath.ridge>0;
    const gap=clock-videoSampleAt;
    videoQuality=!recovery||!Number.isFinite(gap)||video<videoQuality
      ?video:videoQuality+(video-videoQuality)*-Math.expm1(-gap/recovery);
    videoSampleAt=clock;
    sim.videoPct=signalPct=Math.round(100*videoQuality);
    if(!due)return;
    sim.rxQuality=rc;
    if(sim.ext)link(sim.ext,rc,.05);
  }
  sim.armed = sim.powered = false;
  sim.rps.fill(0);
  sim.outputs.fill(0);
  sim.powertrain.speeds.fill(0);
  sim.motor = sim.throttle = sim.power = 0;
  sim.thrust.fill(0);
  sim.powertrain.rotorPower.fill(0);
  sim.powertrain.update(sim, 0, 0);
  world.clearLaunch?.(site);
  const launch = launchScene(scene, site, sim.hw);
  const detect = (p, r) => {
    const result = detectMap(p, r);
    if (Math.hypot(p.x - site.x, p.z - site.z) < 0.57)
      result.floor = Math.max(result.floor, site.y);
    if(local)return life.probe(p,r,sim.t+skyTime,result);
    if(!fleet)return result;
    return life.probe(p,r,sim.t+skyTime,fleet.probe(p,r,sim.t+skyTime,result));
  };
  const fixKey = [id, venue, sim.hw?.p.gps.id].join("-");
  const home = new HomeFlight(
    sim,
    land.ground,
    sim.hw?.p.gps.g
      ? skyMask(land.ground, stuff.boxes, world.items)
      : undefined,
    performance.now() - (recentFix.get(fixKey) ?? -Infinity) < 60000,
    stuff.boxes, world.items,
  );
  const failsafe = new Failsafe(sim, home);
  sim.armYaw = sim.heading.y;
  let lifted=false,settled=0,deckAward=false,idleDown=0;
  // down: landed and staying put. resting: on the ground, any way up.
  // wreck: a broken quad tumbling to a stop before the flight ends.
  let down=false,resting=false,wreck=null,tipped=0;
  const baseGround = openGround({ n: compact?.spec.n, venue, id });
  const groundBar = $("groundBar"), turtleButton = $("turtleButton"),
    finishButton = $("finishFlight");
  function setDown(actor) {
    down = sim.landed = true;
    // A moving deck still has to be held before it counts.
    lifted = !!actor;
    flightCueSound("land");
    if (home.phase) {
      home.stop();
      clear();
      powerOff();
      credit(0, "Home · Landed", null);
    } else if (failsafe.active?.kind === "land" || o.hold === 7) {
      failsafe.reset();
      if (o.hold === 7) changeMode(4);
      clear();
      powerOff();
      credit(0, "Landed · Motors off", null);
    } else credit(0, "Landed · Raise throttle to fly on", null);
  }
  function powerOff() {
    sim.armed = sim.powered = false;
    sim.turtle = sim.flip = null;
    sim.outputs.fill(0);
    sim.throttle = 0;
  }
  function powerOn() {
    sim.armed = sim.powered = sim.landed = true;
    sim.crashStopped = false;
    sim.armYaw = sim.heading.y;
    failsafe.reset();
    if (sim.tune) sim.tune.crashSince = null;
    if (sim.ext && "raised" in sim.ext) sim.ext.raised = false;
    sim.I.fill(0);
  }
  function toggleTurtle() {
    if (closing || wreck || !active) return;
    // One tap arms and flips, as with a turtle switch on a radio.
    if (!sim.armed && resting && sim.up.y < 0.5) powerOn();
    const message = flipUpright(sim, detect(sim.p, radius).floor);
    if (message) credit(0, message, "warning");
    else {
      home.stop();
      clear();
      credit(0, "Turtle mode · Push pitch or roll", null);
    }
    uiTime = 0;
  }
  const practiceCoach = new PracticeCoach();
  let coach = new FlightCoach();
  const returnButton = $("returnHome");
  const motorSwitch = $("motorSwitch");
  let requestSwitch = false;
  const stickMotion = new StickMotion(dt);
  // With a full-range throttle the bottom is off, not the center.
  const raised = (input) => o.throttleCenter === 2 && input.throttle !== undefined
    ? input.throttle > 0.04 : input.lift > 0.025;
  function toggleMotors(input) {
    if (sim.armed) {
      home.stop();
      clear();
      powerOff();
      credit(0, "Disarmed");
    } else {
      if (wreck || sim.faultEvent) return;
      if (active && !resting) return credit(0, "Arm again once it is on the ground", "warning");
      if (active && sim.up.y < 0.5) return toggleTurtle();
      if (home.blocked) return credit(0, "Waiting for GPS", "warning");
      if (!canStart(sim)) return credit(0, "Tilt exceeds small_angle", "warning");
      if (raised(input)) return credit(0, "Lower throttle to arm", "warning");
      powerOn();
      credit(0, "Armed · Raise throttle");
      effect("start");
    }
    nextSample = -1;
    uiTime = 0;
    hud();
  }
  function toggleFlip() {
    if (closing || wreck || !active || home.phase || failsafe.active) return;
    if (sim.ext?.f !== "ap" && o.altTune?.family !== "ap")
      return credit(0, "Flip is an ArduPilot mode", "warning");
    const message = startFlip(sim, sticks.peek());
    if (message) credit(0, message, "warning");
  }
  function toggleHome() {
    if (closing) return;
    if (sim.rxQuality===0) return credit(0,"RC link lost","warning");
    if (home.phase) {
      home.stop();
      clear();
      credit(0, "Pilot control");
    } else if (!home.installed || !home.fix) {
      credit(0, home.label(), "warning");
    } else if (!active || !sim.armed) {
      credit(0, "Arm and lift off first");
    } else if (home.start()) {
      clear();
      credit(0, "Returning to launch · Move a stick to cancel");
    } else credit(0, home.reason || "Return unavailable", "warning");
    uiTime = 0;
    hud();
  }
  const firmwareLog = new FlightLog();
  $("firmwareOSD").replaceChildren();
  if (!venue) sim.terrainHeight = (x, z) => Math.max(0,land.ground(x, z));
  const radioRoot = $("flightRadio");
  const radio = transmitter(radioRoot, sim.hw?.p.radio.style ?? 1, true);
  radioRoot.hidden = true;
  const biome = venue ? 3 : compact?.spec.biome??id;
  sim.director = scenario(conditions, biome, weather.indoor, 0, null, latitudeOf(compact?.spec.n ?? id - 2));
  sim.water = sea;
  sea?.update(sim,true);
  if (sim.director) sim.refreshAir();
  let announced = sim.director?.history[0],
    incident = null, hitShown = -Infinity,
    touching = false;
  const rain = precipitation(
    scene,
    Math.min(2,o.quality),
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  let radius = sim.arm * 1.58;
  o = sim.o;
  function resolveDelay() {
    selectLens(o,sim.f,sim.hw);
    const ms = videoDelay(sim.hw?.p.vtx,o.djiGoggles);
    // Older builds stored just the effective delay. Preserve custom values.
    o.autoVideo ??= o.video === ms || (!sim.hw && o.video === 0);
    if (o.autoVideo) o.video = ms;
  }
  resolveDelay();
  sim.q.setFromAxisAngle(axis, startOption?.heading || 0);
  windField(sim, land.ground(start.x, start.z), Infinity, 0, 0);
  let drone = craft({ ...sim.f, liveWear: true, blades: o.blades });
  drone.scale.setScalar(sim.arm / (sim.f.duct ? 0.99 : 1.08));
  for (const rotor of drone.userData.rotors)
    rotor.scale.setScalar(o.diameter / o.span);
  scene.add(drone);
  const gloss = outdoorGloss(renderer, scene);
  gloss(drone);
  const fragments=fragmentView(scene,drone.userData.accent);
  let sticks = attachSticks(sim),
    keys = new Set();
  const look = V(),
    dir = V(),
    point = V(),
    angle = new T.Euler(0, 0, 0, "YXZ"),
    turn = new T.Quaternion().setFromAxisAngle(axis, PI);
  let running = false,
    active = false,
    closing = false,
    frame = 0,
    then = 0,
    acc = 0,
    camMode = o.view;
  const edgeReturn = new BoundaryReturn();
  let travel = 0,
    score = 0,
    step = 0,
    low = 0,
    spins = [0, 0, 0],
    tricks = new Set(),
    found = new Set(),
    toastTime = 0,
    screenTime = 0,
    committed = false;
  let maxSpeed = 0,
    maxHeight = 0,
    signalPct = 100,
    blocked = false,
    lastPosition = start.clone(),
    uiTime = 0;
  let pin =
      !compact && mode === 0 && startOption && launchIndex
        ? launchIndex<=3 ? sites.length + launchIndex - 1 : sights.findIndex(s=>s.name===startOption.name)
        : -1,
    waypoint = null,
    previous = 0,
    firstFrame = true;
  const marker = $("marker");
  const backup = $("backup");
  let mapDraw,
    checkFrame = true;
  function useMap() {
    if (!mapDraw) {
      backup.width = max(1, innerWidth);
      backup.height = max(1, innerHeight);
      mapDraw = backupView(backup, land, world, stuff.boxes, weather.indoor);
    }
    marker.hidden = true;
    screen.hidden = true;
    backup.hidden = false;
    firstFrame = true;
  }
  function contextLost(event) {
    gpuClock.dispose();
    event.preventDefault();
    if(running)pauseOpen();
    useMap();
  }
  function contextRestored() {
    if(!renderer||closing)return;
    // Three recreates WebGL state first. Invalidate generated textures so a
    // restored context cannot sample a stale mirror or shadow attachment.
    gpuClock.dispose();
    world.invalidate?.();
    lens?.dispose();warp.dispose();pace.reset();
    mapDraw=null;
    screen.hidden=false;backup.hidden=true;
    resize();
    checkFrame=firstFrame=true;
    draw();
  }
  screen.hidden = false;
  backup.hidden = true;
  if (!renderer || renderer.getContext?.().isContextLost()) useMap();
  screen.addEventListener("webglcontextlost", contextLost);
  screen.addEventListener("webglcontextrestored", contextRestored);
  function resize() {
    const [x, y] = pictureRect();
    const dpr =
      [1, 0.8, 0.65][o.resolution ?? 0] *
      min(
        window.devicePixelRatio || 1,
        tier.dpr,
        sqrt(tier.pixels / (x * y)),
      );
    // Set dimensions and DPR in one operation to avoid allocating two framebuffers.
    if (mapDraw) {
      backup.width = max(1, x);
      backup.height = max(1, y);
      return projection();
    }
    if (renderer.setDrawingBufferSize)
      renderer.setDrawingBufferSize(x, y, dpr * pace.scale);
    else {
      renderer.setPixelRatio(dpr * pace.scale);
      renderer.setSize(x, y, false);
    }
    projection();
  }
  // The camera's picture can be narrower than the screen. Chase view, film
  // and the Ready screen always fill it.
  let filming = false, curved = 0, drawnPicture = "";
  const warp = lensPass(renderer);
  const inGoggles = () => active && !camMode && !filming;
  const steadyView = () => o.assist && o.steady === 1;
  function pictureRect() {
    return pictureSize(inGoggles() && !mapDraw ? o.picture : 0, innerWidth, innerHeight);
  }
  function projection() {
    const [x, y] = pictureRect();
    cam.aspect = x / y;
    curved = inGoggles() && !mapDraw && o.lens !== 1 && renderer?.copyFramebufferToTexture ? curveFor(o.fov, cam.aspect) : 0;
    cam.fov = curved ? sourceFov(o.fov, cam.aspect, curved) : active ? o.fov : 56;
    cam.updateProjectionMatrix();
  }
  // Resize only when the view or the chosen picture really changed.
  function framePicture() {
    const [x, y] = pictureRect(), now = [x, y, innerWidth, innerHeight].join();
    if (now === drawnPicture) return;
    drawnPicture = now;
    const play = $("play");
    play.classList.toggle("framed", x !== innerWidth || y !== innerHeight);
    play.style.setProperty("--picture-w", x + "px");
    play.style.setProperty("--picture-h", y + "px");
    resize();
  }
  const info = () => ({
    time: sim.t,
    filmMeta:{trafficRate:compact?(missionIndex<0&&mode===0?parkOptions.speed||1:1):undefined,park:parks[id].id,revision:parks[id].revision,seed:parks[id].seed,weatherSeed:sim.director?.options?.seed,venue,mode,mission:task?.id,race:race?.id},
    take:!mapDraw&&take.total>1?take:null,
    performance:o.meter?timings.report():null,
    observation: coach.issue,
    practice: practiceCoach.summary(),
    graphOpen: !live.hidden,
    firmwareLog,
    view: camMode,
    recorder,
    travel,
    score,
    maxSpeed,
    maxHeight,
    volts: sim.volts,
    sim,
    found: found.size,
    raceId:race?.id,testLine,splits:paceLine?.splits,
    mission:attempt?.result(sim,travel),
    expanded:compact?[...visited].filter(k=>!k.endsWith("-main")&&!k.endsWith("-slot")):[...visited],
    step,
    passes: compact?gaps.filter(g=>achieved.has(g.name)).map(g=>g.id):[...achieved],
    returning: home.phase,
    gpsStatus: home.label(),
    armed: sim.armed,
    gpsReady: active && sim.armed && home.ready,
    atlas: {
      home: home.fix ? sim.origin : null,
      land,
      path,
      id,
      sim,
      mode,
      found,
      achieved,
      visited,
      sights,
      event:events.length?eventInfo(events[0]):null,events:events.map(eventInfo),
      waypoint,route:attempt?.stages.map(x=>x.p),
      photo: world.photo,
    },
  });
  function flightCueSound(name,amount=1){
    effect(name,amount);
    take.sound(sim.t,name,amount);
  }
  function credit(amount, msg, tone = amount ? "reward" : null) {
    score += amount;
    toastTime = screenTime + 2.5;
    $("toast").textContent = msg + (amount ? "  +" + amount + " XP" : "");
    if (tone) flightCueSound(tone);
  }
  function commit(win = false) {
    if (committed || (!active && !sim.faultEvent)) return;
    if (home.ready) recentFix.set(fixKey, performance.now());
    committed = true;
    if(win&&paceLine&&!testLine)paceLine.save(race,sim.t);
    save({ ...info(), win, discoveries: [...found] });
  }
  function clear() {
    sticks.clear();
    stickMotion.reset();
    receiver.reset();
    sim.receiver.samples.length = 0;
    sim.receiver.last = {};
    keys.clear();
  }
  const modes = $("flightModes");
  // The last button is shared by the modes real firmware groups together.
  const holdButton = modes.querySelector("#holdButton");
  let holdMode = flightMode(o) > 2 ? flightMode(o) : 3;
  function paintMode() {
    if (flightMode(o) > 2) holdMode = flightMode(o);
    if (holdButton) {
      holdButton.dataset.flyMode = holdMode;
      holdButton.textContent = shortModes[holdMode];
    }
    for (const el of modes.children)
      el.setAttribute(
        "aria-pressed",
        String(+el.dataset.flyMode === flightMode(o)),
      );
  }
  function changeMode(index) {
    if (index === 10) return toggleFlip();
    if (closing || !(index <= 5 || modesFor(o).includes(index))) return;
    if (home.phase) toggleHome();
    if (failsafe.active) failsafe.end();
    sim.flip = null;
    if (flightMode(o) !== index) {
      const change = modeSettings(index);
      // No retune or scene rebuild. Keep PID state, active touches, battery,
      // momentum and recording. Never replay old throttle samples in Level.
      Object.assign(o, change);
      stickMotion.reset();
      receiver.reset();
      sim.receiver.samples.length = 0;
      sim.receiver.last = {};
      sim.aid.resetBlend();
      sim.hold.reset();
      if (index === 9) sim.hold.landing = copterLanding(o);
      sticks.configure();
      spins.fill(0);
      onModeChange(change);
    }
    paintMode();
    if (index >= 5 && index < 9 && !home.ready && !sim.hw?.flow)
      credit(0, home.installed ? "Waiting for GPS · Holding height only"
        : "No GPS fitted · Holding height only", "warning");
    firstFrame = true;
    hud();
  }
  modes.onclick = (e) => {
    const el = e.target.closest("[data-fly-mode]");
    if (!el || !running) return;
    const index = +el.dataset.flyMode, more = modesFor(o).filter((i) => i > 2);
    changeMode(index > 2 && flightMode(o) === index
      ? more[(more.indexOf(index) + 1) % more.length] : index);
  };
  paintMode();
  function pause() {
    timings.last=null;
    motionFeedback.reset();
    if (!closing) controller.stopFeedback();
    running = false;
    requestSwitch = false;
    cancelAnimationFrame(frame);
    audioScene("pause", compact?.spec.biome??id, mode, venue);
    clear();
  }
  function pauseOpen() {
    if (!running || closing) return;
    pause();
    openPause(info());
  }
  function end(message, won = false) {
    if (closing) return;
    closing = true;
    pause();
    if (sim.faultEvent?.smoke) flightCueSound("fuse");
    else if (won) effect("win");
    else if (message === "Water contact") flightCueSound("splash");
    else if (message === "Soft landing") flightCueSound("land");
    else if (message !== "Severe impact") effect("warning");
    if (won&&!testLine) score += attempt ? (rehearsal ? 0 : 150 + attempt.result(sim,travel).rating) : 150;
    commit(won);
    if (wreck) camMode = wreck.view;
    groundBar.hidden = true;
    finish(message, won, info());
  }
  function resume() {
    if (closing || running) return;
    firstFrame = true;
    running = true;
    pace.reset();
    audioScene("flight", compact?.spec.biome??id, mode, venue);
    then = performance.now();
    frame = requestAnimationFrame(loop);
  }
  function dispose() {
    pause();
    if (closing) controller.stopFeedback();
    audioScene("menu", compact?.spec.biome??id, mode);
    motorSwitch.onclick = null;
    modes.onclick = null;
    returnButton.onclick = turtleButton.onclick = finishButton.onclick = null;
    groundBar.hidden = true;
    scope.onclick = null;
    for (const id of ["pause", "cam", "videoWarning", "snap", "restart"])
      $(id).onclick = null;
    sticks.dispose();
    commit();
    $("play").removeEventListener("pointerup",skyTap);
    tray.dispose();
    window.removeEventListener("resize", fit);
    window.removeEventListener("keyup", kbd);
    window.removeEventListener("keydown", kbd);
    window.removeEventListener("blur", pauseOpen);
    document.removeEventListener("visibilitychange", hidden);
    lens?.dispose();
    warp.dispose();
    $("play").classList.remove("framed");
    gpuClock.dispose();
    stuff.updateDistricts?.dispose();
    world.dispose();
    $("viewport").style.removeProperty("--fade");
    $("viewport").style.filter = "";
    live.hidden = true;
    scene.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.map?.dispose();
      if (obj.material?.uniforms)
        for (let val of Object.values(obj.material.uniforms))
          if (val.value?.isTexture) val.value.dispose();
      obj.material?.dispose();
      if (obj.isInstancedMesh) obj.dispose();
    });
    scene.clear();
    renderer?.renderLists.dispose();
    screen.removeEventListener("webglcontextlost", contextLost);
    screen.removeEventListener("webglcontextrestored", contextRestored);
    backup.hidden = true;
    screen.hidden = false;
  }
  function hidden() {
    if (document.hidden) pauseOpen();
  }
  // Interpolate the two most recent integration poses. The render clock can
  // land between ticks on 90 Hz and variable-refresh displays. Never change
  // the physical pose or the telemetry to smooth out that sampling jitter.
  let history = new PoseBuffer(sim, dt);
  const blended = { p: V(), q: new T.Quaternion() };

  // Ease the Level camera offset separately from the physical attitude.
  const mount=V();
  const manualView = new T.Quaternion();
  let levelView = +steadyView(),
    lastViewTime = 0;
  function camera(now) {
    const mix = active ? clamp(acc / dt, 0, 1) : 1;
    const { p, q } = blended;
    const type=sim.hw?.p.vtx.type;
    const extra=o.autoVideo?(type==="DJI"?38:type==="Walksnail"?29:0)*(1-videoQuality)**2:0;
    const clock=sim.t+mix*dt;
    extraDelay=active?bufferDelay(extraDelay,extra,clock-delayClock):extra;
    delayClock=clock;
    const delay=camMode?0:Math.min(150,o.video+(o.autoVideo?extraDelay:0));
    sim.displayDelay=Math.round(delay);
    history.sample(p, q, mix, delay);
    drone.visible = !active || camMode === 1;
    if (!active || camMode) {
      if ((closing || wreck) && sim.detached) {p.copy(sim.p);q.copy(sim.q);}
      drone.position.copy(p);
      drone.quaternion.copy(q).multiply(turn);
      rotorPose(drone, sim);
      drone.userData.lights?.(
        o.ledMode,
        sim.t + skyTime,
        sim.ext?.c,
        sim.armed,
        sim.meter.alert || sim.recoveryBeep,
      );
      if (drone.userData.glow && (sim.detached || sim.ledger?.led?.[0]>=1))
        drone.userData.glow.visible=false;
    }
    const step = clamp((now - lastViewTime) / 180, 0, 1);
    lastViewTime = now;
    levelView += clamp(+steadyView() - levelView, -step, step);
    if (!camMode) {
      cam.position.copy(p).add(mountOffset(mount,q,sim.arm*Math.SQRT2*2));
      cam.quaternion.copy(q);
      if (levelView > 0) {
        // Preserve the old Level sight line at the default 12 degree mount.
        const pose = angle.setFromQuaternion(cam.quaternion, "YXZ");
        const upright = Math.max(
          0,
          Math.min(1, 2 * (1 - 2 * (q.x * q.x + q.z * q.z))),
        );
        cam.quaternion.setFromEuler(
          angle.set(
            pose.x * 0.42 - 0.09,
            history.heading,
            pose.z * 0.56 * upright,
            "YXZ",
          ),
        );
      }
      cam.rotateX((o.tilt - (levelView > 0 ? 12 : 0)) * rad);
      if (levelView > 0 && levelView < 1) {
        manualView.setFromAxisAngle(axisX, o.tilt * rad).premultiply(q);
        cam.quaternion.slerp(manualView, 1 - levelView);
      }
      cam.rotateZ(
        history.vibration *
          (o.cameraVib * 0.01 + (sim.ledger?.camera[0] ?? 0) * 0.08),
      );
      color();
    } else {
      color();
      dir.set(0, 0, -1).applyAxisAngle(axis, history.heading);
      // Stay on the free side of the contact plane during the cutaway.
      if ((closing || wreck) && sim.impactNormal && Math.abs(sim.impactNormal.y)<.8)
        dir.copy(sim.impactNormal).setY(0).normalize().negate();
      cam.position.copy(p).addScaledVector(dir, -0.92);
      cam.position.y += 0.34;
      cam.position.y = max(
        cam.position.y,
        0.15,
        land.ground(cam.position.x, cam.position.z) + 0.13,
      );
      look.copy(p).addScaledVector(dir, (closing || wreck) && sim.detached ? 0 : .56);
      look.y += 0.054;
      cam.lookAt(look);
    }
    // Frame the pilot and equipment from the front on the ready screen.
    // The pilot switches to the selected flight camera on takeoff.
    if (!active) {
      const eye = launch.pilot.position;
      dir
        .set(camMode ? 0.8 : -1.42, 1.28, -1.85)
        .applyAxisAngle(axis, site.heading);
      cam.position.copy(start).add(dir);
      cam.lookAt(look.copy(start).lerp(eye, 0.43).addScaledVector(axis, 0.59));
    }
    cam.updateMatrixWorld();
  }
  function toggleView() {
    camMode = 1 - camMode;
    hud();
    credit(0, camMode ? "Chase camera" : "FPV camera", "camera");
    draw();
  }
  function target() {
    if (attempt) return home.phase ? sim.origin : attempt.current?.p;
    if (home.phase && mode === 0) return sim.origin;
    if (mode === 0) {
      if (waypoint) return waypoint;
      if (pin >= 0) return sights[pin].p;
      if (parkOptions.guidance===false) return null;
      let closest;
      for (let s of guides)
        if (
          !visited.has(s.id)&&!found.has(s.name) &&
          (!closest ||
            s.p.distanceToSquared(sim.p) < closest.distanceToSquared(sim.p))
        )
          closest = s.p;
      return closest;
    }
    if (mode === 1) return markers[step];
    if (mode === 3) return sites[step]?.p;
    if (mode === 5) return pad;
  }
  function photograph(name) {
    effect("shutter");
    const film = mapDraw ? backup : screen;
    film.toBlob(
      (blob) => {
        if (blob) log(blob, name);
      },
      "image/jpeg",
      0.94,
    );
  }
  function shoot() {
    if (!running || venue || edgeReturn.deadline !== null || (mode !== 0 && mode !== 3)) return;
    if (mode === 0) {
      if(attempt&&(!active||home.phase||!attempt.shutter(sim,detectMap))){
        credit(0,attempt.current?.photo?"Hold the subject in frame":"Follow the activity cue");return;
      }
      photographing=true;draw();photographing=false;
      photograph(weather.name + " · " + sim.t.toFixed(1) + " s");
      if(attempt?.won)return end(task.name+" complete",true);
      credit(0, "Photo added to recent photos");
      return;
    }
    if (!active || home.phase) return;
    let p = sites[step].p,
      dist = p.distanceTo(cam.position),
      aim = point.copy(p).project(cam);
    if (curved && aim.z <= 1) bend(aim, o.fov, cam.aspect, curved);
    if (
      dist > 145 ||
      dist < (compact?3:15) ||
      aim.z > 1 ||
      Math.abs(aim.x) > 0.3 ||
      Math.abs(aim.y) > 0.32
    ) {
      credit(0, compact?"Center the marker at 3–145 m":"Center the marker at 15–145 m");
      return;
    }
    const photoName = sites[step].name;
    photographing=true;draw();photographing=false;
    photograph(photoName);
    $("play").animate(
      [{ filter: "brightness(3)" }, { filter: "brightness(1)" }],
      260,
    );
    credit(90, sites[step].name + " captured");
    step++;
    if (step === sites.length) end("Photo run complete", true);
  }
  function kbd(e) {
    if (!running) return;
    let down = e.type === "keydown";
    if (down && !e.repeat) {
      if (["Escape", "KeyP", "Space"].includes(e.code)) {
        e.preventDefault();
        pauseOpen();
        return;
      }
      if (e.code === "KeyM" && openAtlas && !venue) {
        pause();
        openAtlas();
        return;
      }
      if (e.code === "KeyV") toggleFlip();
      if (/^Digit[1-9]$/.test(e.code)) changeMode(+e.code.slice(-1) - 1);
      if (e.code === "KeyB") requestSwitch = true;
      if (e.code === "KeyT") toggleTurtle();
      if (e.code === "Enter" && !groundBar.hidden) finishButton.click();
      if (e.code === "KeyC") toggleView();
      if (e.code === "KeyG") toggleHome();
      if (e.code === "KeyH") sticks.center();
      if (e.code === "KeyR") $("restart").click();
      if (e.code === "KeyF") shoot();
    }
    if (e.code.startsWith("Arrow")) e.preventDefault();
    if (down) keys.add(e.code);
    else keys.delete(e.code);
  }
  function read(elapsed) {
    const key = (...names) => +names.some((n) => keys.has(n));
    const { lost, actions, data, directions } = controller.poll();
    if (lost) {
      if (active) {
        credit(0, "Controller disconnected", "warning");
        pause();
        openPause(info(), false, true);
        return;
      }
    }
    if (actions.includes("pause")) {
      pauseOpen();
      return;
    }
    if (actions.includes("reset") && onReset) {
      pause();
      onReset();
      return;
    }
    if (actions.includes("motorSwitch")) requestSwitch = true;
    if (actions.includes("turtle")) toggleTurtle();
    if (actions.includes("flip")) toggleFlip();
    for (const [index, name] of ["acro", "level", "horizon", "angle", "altitudeHold", "positionHold"].entries())
      if (actions.includes(name)) changeMode(index);
    if (actions.includes("restart")) {
      $("restart").click();
      return;
    }
    if (actions.includes("map") && openAtlas && !venue) {
      pause();
      openAtlas();
      return;
    }
    if (actions.includes("flightMode")) {
      const all = modesFor(o).filter((i) => i < 7);
      changeMode(all[(all.indexOf(flightMode(o)) + 1) % all.length]);
    };
    if (actions.includes("home")) toggleHome();
    if (actions.includes("camera")) toggleView();
    if (actions.includes("photo")) shoot();
    if (actions.includes("center")) sticks.center();
    const held = (axis, keyboard) =>
      clamp(keyboard + (directions?.[axis] || 0), -1, 1);
    const input = sticks.read(
      data,
      {
        lift: held(
          "lift",
          key("KeyE", "ShiftLeft") - key("KeyQ"),
        ),
        pitch: held("pitch", key("KeyW", "ArrowUp") - key("KeyS", "ArrowDown")),
        roll: held(
          "roll",
          key("KeyD", "ArrowRight") - key("KeyA", "ArrowLeft"),
        ),
        yaw: held("yaw", key("KeyX") - key("KeyZ")),
      },
      elapsed,
    );
    const hidden = !o.radioHud || !controller.p;
    if (radioRoot.hidden !== hidden) radioRoot.hidden = hidden;
    if (!radioRoot.hidden) radio(input, controller.previous, data);
    if (
      home.phase && sim.rxQuality>0 &&
      [input.roll, input.pitch, input.lift, input.yaw].some(
        (x) => abs(x) > 0.12,
      )
    ) {
      home.stop();
      credit(0, "Pilot control");
    }
    return input;
  }
  const airFeedback = new AirFeedback(),
    bumpFeedback = new BumpFeedback(),
    motionFeedback = new MotionFeedback(dt);
  // Check only nearby discovery volumes at solver rate. Rebuild the
  // shortlist after 24 m in either direction, well inside its guard ring.
  let nextBeep = 0;
  const nearGaps=[],nearSights=[],nearSecrets=[], lastCell=V(Infinity,0,Infinity);
  function surveyNearby(p){
    if((p.x-lastCell.x)**2+(p.z-lastCell.z)**2<24**2)return;
    lastCell.copy(p);
    nearGaps.length=nearSights.length=nearSecrets.length=0;
    for(let i=0;i<gaps.length;i++){
      const g=gaps[i];
      // A stationary craft or a cell boundary inside a gate never loses its entry.
      if(Math.abs(p.x-g.p.x)<g.w+29&&Math.abs(p.z-g.p.z)<g.d+29)nearGaps.push(i);else passStates[i]=0;
    }
    for(const s of extra)if(Math.abs(p.x-s.p.x)<72&&Math.abs(p.z-s.p.z)<72)nearSights.push(s);
    for(const s of path.secrets||[])if(Math.abs(p.x-s.p.x)<32&&Math.abs(p.z-s.p.z)<32)nearSecrets.push(s);
  }
  // A broken quad falls, slides and sheds its energy before the flight ends.
  function startWreck() {
    wreck = { t: sim.t, still: 0, view: camMode };
    home.stop();
    clear();
    powerOff();
    // Show a break-up from outside. The camera itself may be gone.
    if (sim.detached && !quietMenu && !mapDraw) camMode = 1;
  }
  function check(pointInfo, elapsed) {
    const { p, v, w } = sim,
      speed = v.length(),
      bed = pointInfo.floor,
      tide = sea && bed < .14 ? sea.height(p.x,p.z,sim.t+skyTime,bed) : 0,
      wet = !!sea && tide > bed,
      height = p.y - (wet ? tide : max(bed,0));
    maxSpeed = max(maxSpeed, speed);
    maxHeight = max(maxHeight, height);
    if (height < 0.08 && wet) {
      if(sim.ledger&&o.damageOn){
        const soak=.5*(sim.hw.build.ingress??1);
        for(const k of ["fc","esc","vtx","camera"])sim.onLoss(k,0,soak);
      }
      controller.vibrate(flightCue(speed, null, true));
      return end("Water contact");
    }
    const brush = brushTree(sim, pointInfo, elapsed);
    if (brush !== null) {
      const loss =
        sim.incidents[0] !== incident ? (sim.incidents[0]?.loss ?? 0) : 0;
      controller.vibrate(
        flightCue(
          Math.min(6, brush * (0.1 + pointInfo.density) + 25 * loss),
          null,
        ),
      );
      flightCueSound("brush", Math.min(1, brush / 13));
    }
    const standing = sim.d * 0.52;
    if (height > standing + 0.14) {
      lifted = true;
      down = sim.landed = false;
    }
    // Contact starts at the real outline: feet, blade tips or the battery.
    const lie = pointInfo.floor >= 0 && height < sim.d * 2
      ? groundNormal(land.ground, p.x, p.z, pointInfo.floor) : null;
    const sunk = lie ? reach(sim, lie) - height * lie.y : -1;
    const grounded = sunk > 0;
    const drift = pointInfo.surfaceVelocity ? v.distanceTo(pointInfo.surfaceVelocity) : speed;
    // Copter stops its motors by itself after a while on the ground.
    idleDown = down && sim.armed && !sim.tune && o.altTune?.family === "ap" ? idleDown + elapsed : 0;
    const wait = idleDown && firmwareSettings("ap", o.extensions?.ap).DISARM_DELAY;
    if (wait && idleDown > wait) {
      idleDown = 0;
      clear();
      powerOff();
      credit(0, "Disarmed after " + wait + " s on the ground", null);
    }
    resting = lie !== null && sunk > -0.03 && drift < 0.8 && w.length() < 6;
    // Level looks after you and ArduPilot has a crash check. Elsewhere an
    // overturned quad keeps its motors until you disarm.
    tipped = resting && sim.armed && !sim.turtle && sim.up.y < 0.5 ? tipped + elapsed : 0;
    if (tipped > (o.assist && !(o.hold > 0) ? 0.4 : sim.ext?.f === "ap" ? 2 : Infinity)) {
      tipped = 0;
      home.stop();
      powerOff();
      credit(0, "Overturned · Motors off", "warning");
    }
    if (pointInfo.hit || grounded) {
      const surface=pointInfo.surfaceVelocity;
      const material = pointInfo.actor ? "metal" : pointInfo.trunk ? "wood" : pointInfo.hit ? "solid"
        : groundType(baseGround, pointInfo.floor, land.ground(p.x, p.z), !!sea && !compact);
      const firstRelease=sim.fragments?.length??0;
      if(surface)v.sub(surface);
      const impact = contact(
        sim,
        pointInfo.hit ? pointInfo.normal : lie,
        pointInfo.hit ? pointInfo.depth : sunk,
        material,
      );
      if(surface){
        v.add(surface);
        for(let j=firstRelease;j<(sim.fragments?.length??0);j++) sim.fragments[j].v.add(surface);
      }
      // Judge the contact and its damage together, before a crash can end play.
      const event = sim.incidents[0] !== incident ? sim.incidents[0] : null;
      if (
        (!touching && impact > 0) ||
        impact > 0.4 ||
        event?.kind === "impact" ||
        event?.kind === "fault"
      )
        controller.vibrate(flightCue(impact, event));
      if (sim.hw?.p.buzzer.g > 1 && !sim.ledger?.buzzer?.[0] && event) effect("warning");
      touching = true;
      if (impact > 0.4) {
        const surfaceSound = pointInfo.trunk ? "branch" : pointInfo.actor ? "metal" :
          !pointInfo.hit && impact < 6 && !["asphalt", "concrete", "solid", "rock"].includes(material) ? "gravel" : "impact";
        flightCueSound(surfaceSound, Math.min(1, impact / 14));
      }
      if (impact > 2.5 && (!sim.o.damageOn || incident === sim.incidents[0]))
        credit(0, "Impact · " + impact.toFixed(1) + " m/s");
      if (event?.kind === "impact" && !wreck) {
        sim.crashReason = impactFailure(sim);
        if (sim.crashReason) startWreck();
      }
      if(lifted&&!wreck&&speed<=2.5&&!home.phase&&!pointInfo.hit&&!pointInfo.actor&&attempt?.land(sim)){
        if(attempt.won)return end(task.name+" complete",true);
        lifted=false;down=sim.landed=true;contactTime=0;credit(0,attempt.label,"gate");
      }
      if (lifted && !pointInfo.actor && !pointInfo.hit && sim.ext?.landing(impact, sim)) {
        home.stop();
        powerOff();
        credit(0, "Landed · Motors off");
      }
      if (lifted && !wreck && !pointInfo.hit && drift < 2.5 && sim.up.y > 0.88) {
        if (!home.phase && !pointInfo.actor && mode === 5 && pointInfo.padDist < (compact?1:3))
          return end("Precision landing", true);
        contactTime += elapsed;
        if (contactTime > 0.12 && !down) setDown(pointInfo.actor);
      } else contactTime = 0;
    } else {
      touching = false;
      if (sunk < -0.01) contactTime = 0;
    }
    if (wreck) {
      wreck.still = drift < 0.4 && w.length() < 2 ? wreck.still + elapsed : 0;
      if (wreck.still > 0.35 || sim.t - wreck.t > 3.5) return end("Severe impact");
      lastPosition.copy(p);
      return;
    }
    if(pointInfo.actor&&!home.phase&&lifted){
      settled=deckDwell(settled,pointInfo,sim,elapsed);
      if(settled>=1.5&&!deckAward&&!attempt){
        deckAward=true;
        visited.add("coast-deck-landing");
        credit(250,"Moving deck landing · Hold or lift off","reward");
      }
    }else settled=0;
    if (!touching) {
      const bump = bumpFeedback.sample(
        sim,
        pointInfo.foliage ? pointInfo.density : 0,
      );
      const ride = motionFeedback.sample(sim);
      const cue = airFeedback.sample(sim) || ride || bump;
      if (cue) controller.vibrate(cue);
    } else motionFeedback.reset();
    if (sim.director && sim.director.history[0] !== announced) {
      announced = sim.director.history[0];
      credit(0, "Weather · " + fronts[announced.key][0]);
    }
    if (sim.incidents[0] && sim.incidents[0] !== incident) {
      incident = sim.incidents[0];
      if (!touching && incident.kind === "fault")
        controller.vibrate(flightCue(0, incident));
      // Blades scraping on after a hit must not hide how hard the hit was.
      if (!incident.scrape || sim.t - hitShown > 1.5)
        credit(
          0,
          incident.detail ? incident.what.slice(0, -incident.detail.length - 3) : incident.what,
          "warning",
        );
      if (incident.kind === "impact" && !incident.scrape) hitShown = sim.t;
    }
    const inBounds = venue ? max(abs(p.x),abs(p.z)) <= 1100 && p.y <= 980
      : inside(id,p.x,p.z,p.y);
    const returning = edgeReturn.deadline !== null;
    if (edgeReturn.update(inBounds, sim.t)) return end("Map return timed out");
    if (!inBounds && !returning) flightCueSound("warning");
    if (inBounds && returning) credit(0, "Back in bounds");
    if (sim.energy <= 0) return end("Pack depleted");
    if (!inBounds) {
      // No points or gate crossings outside the park.
      lastPosition.copy(p);
      passStates.fill(0);
      if (mode === 1)
        previous = dir.copy(p).sub(markers[step]).dot(rings[step].direction);
      return;
    }
    travel += p.distanceTo(lastPosition);
    if (home.phase) {
      attempt?.interrupt();
      if(attempt?.failure)return end(attempt.failure);
      // Assisted returns cannot clear a gate or earn a challenge reward.
      lastPosition.copy(p);
      passStates.fill(0);
      if (mode === 1)
        previous = dir.copy(p).sub(markers[step]).dot(rings[step].direction);
      return;
    }
    if(attempt){
      const before=attempt.index;
      if(attempt.motion&&(pointInfo.hit||touching))attempt.motion.clear();
      const key=attempt.current?.actor;
      if(task.clean&&!rehearsal&&lifted&&(pointInfo.hit||(pointInfo.actor&&grounded)))return end("Obstacle contact");
      if(key){
        life.subjects[key].pose(sim.t);
        if(attempt.current.both)life.subjects.tail.pose(sim.t);
        attempt.updateTarget(life.subjects);
      }
      attempt.tick(sim,lastPosition,elapsed,settled,detectMap,flightMode(o)===0);
      if(attempt.failure)return end(attempt.failure);
      if(attempt.won)return end(task.name+" complete",true);
      if(attempt.index!==before){attempt.updateTarget(life.subjects);credit(0,attempt.label,"gate")}
    }else if (mode === 0) {
      for(const event of events)if(!visited.has(event.key)&&event.anchor.distanceToSquared(p)<(compact?Math.min(22,compact.spec.u):180)**2&&event.schedule(sim.t+skyTime,sim.director?.hour??(light===3?23:14)).active){
        visited.add(event.key);
        credit(75,event.name+" spotted","reward");
      }
      if (waypoint && p.distanceTo(waypoint) < 35) {
        waypoint = null;
        credit(0, "Reached your pin", "pin");
      }
      surveyNearby(p);
      for (const i of nearGaps) {
        let gap = gaps[i];
        if (Math.abs(p.z-gap.p.z)>gap.d+2 || Math.abs(p.x-gap.p.x)>gap.w+2){
          passStates[i]=0;
          continue;
        }
        if (achieved.has(gap.name)) continue;
        passStates[i] = enterPass(gap, lastPosition, p, passStates[i],radius);
        if (passStates[i] === 2) {
          achieved.add(gap.name);
          if (sights[pin] === gap) pin = -1;
          if(!compact||!visited.has(gap.id))credit(120, gap.name + " cleared", "gap");
        }
      }
      if(extra.length){
        if(pin>=0 && extra.includes(sights[pin]) && sights[pin].p.distanceToSquared(p)<45**2)pin=-1;
        for(const place of nearSights){
          if(Math.abs(p.x-place.x)>45 || place.p.distanceToSquared(p)>(compact?Math.min(14,compact.spec.u):45)**2 || visited.has(place.id))continue;
          visited.add(place.id);
          credit(75,"Discovered "+place.name);
        }
        for(const secret of nearSecrets){
          if(secret.p.distanceToSquared(p)>(compact?Math.min(2,compact.spec.u*.3):5)**2 || visited.has(secret.id))continue;
          visited.add(secret.id);
          credit(125,"Found "+secret.name);
        }
      }
      for (let place of sites) {
        if (sites[pin] === place && place.p.distanceTo(p) < (venue ? 3 : compact?Math.min(14,compact.spec.u):45))
          pin = -1;
        if (
          !found.has(place.name) &&
          place.p.distanceTo(p) < (venue ? 3 : compact?Math.min(14,compact.spec.u):45)
        ) {
          found.add(place.name);
          if(!compact)credit(75, "Discovered " + place.name);
          if (!compact&&found.size === sites.length) credit(100, "All landmarks found");
        }
      }
    } else if (mode === 1) {
      let pos = markers[step],
        ring = rings[step];
      let side = dir.copy(p).sub(pos).dot(ring.direction);
      if (realGates ? crossed(lastPosition,p,pos,ring.direction,raceGate-sim.arm,true)
        : race ? crossed(lastPosition,p,pos,ring.direction,(race.definition?.gates[step][3]??race.radius)-radius-.4)
        : side >= 0 && previous < 0 && p.distanceTo(pos) < 7) {
        if (sim.ext) lap(sim.ext, sim.t);
        ring.group.visible = false;
        credit(testLine?0:30, "Gate " + (practiceGate+step + 1)+(paceLine?.split(sim.t)??""), "gate");
        step++;
        previous = -1;
        if (step === markers.length) return end("Time trial complete", true);
      } else previous = side;
    } else if (
      mode === 2 &&
      height < 5 &&
      wet &&
      hypot(v.x, v.z) > 5
    ) {
      low += hypot(v.x, v.z) * elapsed;
      if (low >= 350) return end("Water rush complete", true);
    } else if (mode === 4 && !home.phase && flightMode(o) === 0) {
      for (let [i, x] of [w.z, w.x, w.y].entries()) {
        if (abs(x) < 0.6) spins[i] = 0;
        spins[i] += x * elapsed;
        if (abs(spins[i]) > TAU - 0.1) {
          let label = ["Roll", "Flip", "Yaw spin"][i];
          spins[i] = 0;
          if (!tricks.has(label)) {
            tricks.add(label);
            credit(100, label);
          }
        }
      }
      if (tricks.size === 3) return end("Freestyle set complete", true);
    }
    lastPosition.copy(p);
  }
  // Keep the cue locked to the interpolated camera, independent of the
  // lower-frequency battery/radio readouts. Transforms avoid layout work.
  function updateMarker() {
    // The ground buttons sit where the marker would be.
    const sight = $("groundBar").hidden ? target() : null;
    if (marker.hidden === !!sight) marker.hidden = !sight;
    if (!sight) return;
    const m = point.copy(sight).project(cam);
    if (curved && m.z <= 1) bend(m, o.fov, cam.aspect, curved);
    if (!Number.isFinite(m.z) || m.z > 1) {
      m.x = m.x >= 0 ? -2 : 2;
      m.y = 0;
    }
    const [wide, tall] = pictureRect();
    const x = clamp(0.5 * m.x, -0.41, 0.41) * wide;
    const y = (innerHeight - tall) / 2 + clamp(0.5 - 0.5 * m.y, 0.18, 0.78) * tall;
    positionCue($("firmwareOSD"), marker, x, y);
    const label =
      (abs(m.x) > 0.83 ? (m.x > 0 ? "▶ " : "◀ ") : "◇ ") +
      Math.round(sight.distanceTo(blended.p)) +
      " m";
    if (marker.textContent !== label) marker.textContent = label;
  }
  function hud() {
    const { p, t } = sim,
      bed = land.ground(p.x,p.z),
      alt = p.y - (sea && bed<0 ? sea.height(p.x,p.z,t+skyTime,bed) : max(bed,0));
    const sight = target();
    sampleLinks(true);
    const video = sim.hw?.p;
    const tx = sim.armed ? sim.ext?.radio : sim.ext?.standby;
    const canArm = !active || (resting && !wreck);
    const action = sim.armed ? "Disarm" : canArm ? "Arm" : "Off";
    if (motorSwitch.textContent !== action) motorSwitch.textContent = action;
    motorSwitch.disabled = !sim.armed && !canArm;
    const inverted = active && resting && sim.up.y < 0.5 && !wreck;
    groundBar.hidden = !active || closing || !!wreck || !(down || inverted || sim.turtle || (resting && !sim.armed));
    turtleButton.hidden = !inverted && !sim.turtle;
    turtleButton.textContent = sim.turtle ? "Cancel flip" : "Flip over";
    motorSwitch.dataset.armed = String(sim.armed);
    const linkType = video?.vtx.type ?? "Analog";
    sim.homeFix = home.fix;
    sim.groundHeight = sim.p.y - alt;
    sim.pin = waypoint || (pin >= 0 ? sights[pin]?.p : null);

    returnButton.hidden = !home.installed;
    returnButton.disabled = !sim.armed || !active || !home.ready || !visible(o,"returnHome");
    const gps = $("homeStatus");
    const status = home.label();
    if (gps.textContent !== status) gps.textContent = status;
    const caption = home.phase ? "Cancel" : "RTH";
    if ($("homeAction").textContent !== caption)
      $("homeAction").textContent = caption;
    returnButton.setAttribute("aria-pressed", String(!!home.phase));
    const heatLoss = 1 - sim.powertrain.videoScale;
    const linkText =
      (tx ? tx.mhz + " MHz · " : "") +
      "VTX " +
      signalPct +
      "% · RC " + Math.round(sim.rxQuality*100) + "%" +
      (heatLoss > 0 ? " · " + Math.round(sim.powertrain.vtx) + "°C" : "");
    if ($("link").textContent !== linkText) $("link").textContent = linkText;
    let batteryText =
      (sim.meter.absent ? "NO BAT · " : sim.ext?.rejected || sim.rxQuality===0 ? "RX LOST · " : "") +
      (
        (sim.meter.display ?? sim.volts) /
        (sim.ext?.c.report_cell_voltage ? sim.meter.cells : 1)
      ).toFixed(1) +
      "V  " +
      Math.round((sim.meter.percent ?? sim.energy) * 100) +
      "%" +
      ["", " · LOW", " · CRITICAL"][sim.meter.stage] +
      (sim.meter.cut < 1
        ? " · LVC " + Math.round(100 * sim.meter.cut) + "%"
        : "");
    const interference = $("interference");
    const digital = !!video && video.vtx.type !== "Analog";

    const videoView = camMode ? "chase" : digital ? "digital" : "analog";
    const play = $("play");
    if (play.dataset.videoView !== videoView)
      play.dataset.videoView = videoView;
    // Receiver breakup is a video effect only. Never skip physics or HUD updates.
    const mismatch = sim.hw?.build.videoOK === false && !o.videoFree;
    const lost = !camMode && (mismatch || !signalPct);
    const snow = !digital && !mismatch && (tx?.mw!==0 || o.videoFree) && !camMode;
    interference.classList.toggle("videoLost", lost && !snow);
    // Clean HD hides the normal analog grain. A failing link still shows.
    const shown=o.footage?Math.min(1,videoQuality*2.5):videoQuality;
    if(snow){
      const fade=Math.max(0,1-shown*1.4);
      screen.style.setProperty("--fade",fade.toFixed(2));
    }else screen.style.removeProperty("--fade");
    interference.style.opacity = lost ? 1 : snow ? Math.min(.98,(o.footage?0:.09)+(1-shown)**1.6*.89+heatLoss*.32) : 0;
    const warning = $("videoWarning");
    warning.hidden = !lost;
    warning.classList.toggle("hudOff", !mismatch && !visible(o,"videoWarning"));
    if (lost) {
      const reason = mismatch ? (video.camera.type!==linkType ||
        (linkType==="DJI" && +video.vtx.id.at(-1)+1!==+video.camera.id.at(-1))
        ? "Camera / VTX mismatch" : "Incompatible VTX power")
        : sim.ledger?.camera[0]>=1 ? "Camera damaged" : sim.powertrain.videoHold>0?"VTX "+sim.powertrain.videoState+" · "+sim.powertrain.videoVolts.toFixed(1)+" V": tx?.mw===0 ? "VTX off" : linkType+" link lost";
      warning.textContent = "NO SIGNAL · "+reason+" · Tap for chase view";

    }
    if (snow) {
      const frame = Math.floor((t+sim.powertrain.idleTime)*24);
      interference.style.backgroundPosition = (frame*137%317)+"px "+(frame*173%293)+"px";
    }
    if (sim.crashStopped) batteryText += " · MOTORS STOPPED";
    else if (sim.tune?.leveling) batteryText += " · RECOVERY";
    if (sim.powertrain.thermalLimit) {
      const b = sim.powertrain;
      const hot = [];
      if (b.videoScale < 1) hot.push("VTX");
      if (b.escScale < 1) hot.push("ESC");
      if (Math.max(...b.temp) > 70) hot.push("MOTOR");
      batteryText += " · " + hot.join(" + ") + " HOT";
    }
    if ($("bat").textContent !== batteryText) $("bat").textContent = batteryText;
    play.dataset.task = mode || attempt || home.blocked ? "on" : "";
    play.dataset.photo = mode === 3 ? "on" : "";
    play.dataset.flying = sim.armed && active ? "on" : "";
    play.dataset.homing = home.phase ? "on" : "";
    flightGauges($("gauges"), {
      pack: sim.meter.absent ? null : sim.meter.percent ?? sim.energy, stage: sim.meter.stage,
      video: sim.hw ? signalPct/100 : null, radio: sim.rxQuality,
      damage: sim.damage.map((x, i) => Math.max(x, sim.motorDamage[i])),
      hot: sim.powertrain.thermalLimit,
    });
    $("objective").textContent = attempt?task.name+" · "+Math.ceil(attempt.limit-t)+" s":tasks[mode][0] + "  /  " + t.toFixed(1) + " s";
    $("progress").textContent = active
      ? attempt?attempt.label:[
          found.size === sites.length && pin < 0 && !waypoint
            ? "All landmarks found"
            : found.size +
              " / " +
              sites.length +
              "  ·  " +
              (waypoint
                ? "Your pin"
                : sights.find((s) => s.p === sight)?.name || ""),
          (race?race.name+" · ":"")+"Gate " + (practiceGate+min(markers.length, step + 1)) + " / "+(practiceGate+markers.length),
          Math.floor(low) + " / 350 m  ·  Below 5 m, above 18 km/h",
          sites[step]?.name || "Complete",
          flightMode(o) !== 0
            ? "Select Acro to score tricks"
            : ["Roll", "Flip", "Yaw spin"]
                .filter((l) => !tricks.has(l))
                .join(" · "),
          "Land under 2.5 m/s",
        ][mode]
      : home.blocked && sim.hw?.build.gpsOff ? "GPS port unavailable · Shop → Construction" : home.blocked && weather.indoor
        ? "Indoor · Allow without fix in Tune → GPS"
        : home.blocked
          ? "Waiting for GPS · " +
            sim.satCount +
            "/" +
            policy(o).min +
            " sats" +
            (Number.isFinite(sim.hdop) ? " · HDOP " + sim.hdop.toFixed(1) : "")
          : attempt?attempt.label:testLine&&!custom?"Practice · Join gate "+(practiceGate+1):"Ready  ·  " + weather.name;
    $("toast").hidden = screenTime > toastTime || !toastTime;
    const flightStatus = [
      visible(o,"mode") && (home.phase ? "RTH" :
        (o.aid === 2 && o.bf && !o.assist ? "TRAINER" : modeLabels[flightMode(o)]) +
        (o.hold === 3 && o.assist && active && !sim.hold.locked ? " · NO GPS" : "") +
        (autoThrottle(o) ? "" : " " + Math.round(100 * (sim.armed && active ? sim.throttle : 0)) + "%")),
      visible(o,"wind") && sim.wind.length().toFixed(1)+" m/s WIND",
    ].filter(Boolean).join(" · ");
    const lines=[
      flightStatus,
      visible(o,"weather") && sim.director && clock(sim.director.hour)+" · "+fronts[sim.director.key][0],
      visible(o,"weather") && sim.powertrain.wet>.02 &&
        "WET "+Math.round(sim.powertrain.wet*100)+"%"+(sim.powertrain.ice>.01 ? " · ICE "+Math.round(sim.powertrain.ice*100)+"%" : ""),
      visible(o,"damage") && Math.max(...sim.damage,...sim.motorDamage)>.001 &&
        `<b style="color:#ffb775">PROP ${Math.round(100*Math.max(...sim.damage))}% · MOTOR ${Math.round(100*Math.max(...sim.motorDamage))}% LOSS</b>`,
    ].filter(Boolean);
    // Retain HUD nodes while only the numbers are changing.
    const speedOn = visible(o,"speed"), heightOn = visible(o,"altitude");
    const layout = (speedOn ? 1 : 0) | (heightOn ? 2 : 0) | (lines.length ? 4 : 0);
    if (layout !== statsLayout) {
      const panel = $("stats");
      panel.innerHTML = (speedOn ? "<div><strong></strong> km/h</div>" : "") +
        (heightOn ? "<div><strong></strong> m AGL</div>" : "") +
        (lines.length ? '<div class="minor"></div>' : "");
      const values = panel.querySelectorAll("strong");
      speedValue = speedOn && values[0];
      altitudeValue = heightOn && values[speedOn ? 1 : 0];
      minor = panel.querySelector(".minor");
      lastMinor = null;
      statsLayout = layout;
    }
    if (speedValue) {
      const speed = String(Math.round(3.6*sim.v.length()));
      if (speedValue.textContent !== speed) speedValue.textContent = speed;
    }
    if (altitudeValue && altitudeValue.textContent !== alt.toFixed(1))
      altitudeValue.textContent = alt.toFixed(1);
    const text = lines.join("<br>");
    if (minor && text !== lastMinor) minor.innerHTML = lastMinor = text;
    $("sticks").hidden = !!o.hideSticks;
    $("hint").hidden = active || !!o.hideSticks || home.blocked;
    if (!active)
      $("hint").textContent = !sim.armed ? (visible(o,"motorSwitch") ? "Tap Arm to fly" : "Pause → Arm") : matchMedia("(pointer:coarse)").matches
        ? autoThrottle(o)
          ? "Raise throttle to lift off"
          : o.throttleCenter === 1
            ? "Center = 0% · Push up for power"
            : [
                "Right stick holds · Tap Center to release",
                "Throttle stays where you leave it · Push up to take off",
                "Both sticks center",
                "Left stick holds · Tap Center to release",
              ][stickLayout(o)]
        : "WASD fly   •   E / Q throttle   •   Z / X yaw   •   H center   •   P pause";
    const limit=venue?1100:parks[id].half;
    const high=sim.heightLimit==null?p.y>910:
      sim.heightLimit-p.y<Math.min(30,.1*sim.climbLimit)||(sim.braking && sim.v.y>2);
    if (edgeReturn.deadline !== null) {
      const warning = $("toast");
      const hint = edgeReturn.hint(p, limit, boundary, t);
      if (warning.textContent !== hint) warning.textContent = hint;
      warning.hidden = false;
    } else if(!active&&highRoute&&!home.blocked){
      $("toast").textContent="Route above "+Math.floor(sim.climbLimit)+" m limit · Try a larger quad";
      $("toast").hidden=false;
    } else if (max(abs(p.x), abs(p.z)) > limit-(compact?min(limit*.22,max(3,sim.v.length()*2)):max(100,sim.v.length()*4)) || high) {
      const direction = abs(p.x)>abs(p.z) ? p.x>0?"west":"east" : p.z>0?"north":"south";
      $("toast").textContent = high?(sim.climbLimit?"Climb limit · "+Math.floor(sim.climbLimit)+" m above launch":"Ceiling · Descend"):"Map edge · Turn "+direction;
      $("toast").hidden = false;
    } else if (blocked && screenTime > toastTime) {
      $("toast").textContent = "Ridge blocking video";
      $("toast").hidden = false;
    }
    paint($("firmwareOSD"), sim);
  }
  let batteryAlert = false;
  let windRotation = 0,
    skyTime = 0,
    lastIdleFrame = 0;
  const quietMenu = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function draw(now = performance.now()) {
    filming = false;
    framePicture();
    projection();
    camera(now);
    if (!mapDraw) updateMarker();
    if (!mapDraw) {
      try {
        renderWorld(now);
        if (
          checkFrame &&
          renderer.getContext &&
          blankFrame(renderer.getContext())
        )
          useMap();
        checkFrame = false;
      } catch (error) {
        if (rendererForTest) throw error;
        console.warn("3D render failed, using backup view", error);
        renderer?.setRenderTarget(null);
        useMap();
      }
    }
    if (mapDraw)
      mapDraw(
        blended.p,
        history.heading,
        home.fix ? sim.origin : null,
        target(),
      );
    lensWeather(sim,now,camMode||!signalPct||!tier.effects,light===3,sim.covered);
    decode(mapDraw?backup:screen,camMode?"Analog":sim.hw?.p.vtx.type??"Analog",o.footage?min(100,signalPct*2.5):signalPct,now);
  }
  let shakeLevel = 0;
  function renderWorld(now, film=null, shot=null) {
    const state=film||sim, phase=film?.phase??skyTime, gate=film?.step??step;
    displaySea = state.water ?? sea;
    fleet?.draw(state.t+phase,cam.position,tier.effects&&tier.quality>0,state.wind);
    life?.draw(state.t+phase,cam.position);
    paceLine?.draw(state.t,!!film);
    shed?.(film?null:state,tier,state.t);
    flock?.(state.t + phase, state);
    for(const event of events)event.draw(state.t+phase,cam.position,state.director?.hour??(light===3?23:14));
    displaySea = sea;
    stuff.update?.(state);
    stuff.updateDistricts?.(cam.position,o.quality,state.director?.hour??(light===3?23:14));
    stuff.blades.forEach(
      (b) =>
        (b.rotation.z =
          (film?.blade??windRotation) +
          phase * (o.windOn ? weather.speed * o.wind * 0.0016 : 0)),
    );
    rings.forEach(({ group, ring }, i) => {
      group.visible = !film && i >= gate && i < gate + 3;
      ring.material.color.setHex(i === gate ? 0xff6515 : 0x495d68);
    });
    fragments(null);
    drone.visible = false;
    // Keep the near-camera rain volume out of shadow and reflection passes.
    rain(null, state.wind);
    world.reflect(
      renderer,
      cam,
      state.t + phase,
      film?Boolean(tier.water):pace.reflection(now,tier.water),
      state,photographing?1:pace.scale,fleet?.actors,
    );
    if(!film)fragments(sim.fragments, true);
    drone.visible = film ? shot!=="FPV" : !active || camMode === 1;
    rain(tier.effects&&!(id===0&&state.p.y>310&&!venue&&o.quality>0)?state.director:null, state.wind, Math.min(o.quality,2));
    if(!venue&&lensDetail(pace.scale,photographing).post){
      const focus=film?(shot==="FPV"?0:state.p.distanceTo(cam.position)):photographing?Math.min(90,Math.max(4,target()?.distanceTo(cam.position)||20)):0;
      world.linearOutput?.(true);
      try{lens.draw(scene,cam,focus,!film&&!camMode&&active&&!photographing?sim:null,tier)}finally{world.linearOutput?.(false)}
    }else renderer.render(scene, cam);
    if (!film && inGoggles()) {
      // Ease the measured shake so single samples cannot flicker.
      const level = abs(sim.vibration || 0);
      shakeLevel = max(level, shakeLevel + (level - shakeLevel) * 0.12);
      warp.draw(o.fov, cam.aspect, curved, sim.armed && o.vibrationOn ? jello(sim, shakeLevel) : null);
    }
    if (!film && o.meter && Number.isFinite(inputSampleAt))
      sampleToSubmit = performance.now() - inputSampleAt;
  }
  let filmCursor=null;
  function filmAudio(on){
    filmCursor=null;
    if(!running)audioScene(on?"film":"pause",compact?.spec.biome??id,mode,venue);
  }
  const motorsOff = { throttle: 0, lift: -1, pitch: 0, roll: 0, yaw: 0 };
  let idleSeconds = 0;
  function loop(now) {
    if (!running) return;
    let elapsed = clamp((now - then) * 0.001, 0, 0.075);
    then = now;
    // Messages time out before take-off too, when the flight clock is still.
    screenTime += elapsed;
    if (o.meter) inputSampleAt = performance.now();
    let input = read(elapsed);
    if (!running || !input) return;
    if (requestSwitch) {
      requestSwitch = false;
      toggleMotors(input);
    }
    // Wait for deliberate lift even on a self-centering hover throttle.
    if (!active && sim.armed && raised(input) && !home.blocked && canStart(sim)) {
      nextSample=-1;
      active = true;
      framePicture();
      projection();
      previous = -1;
      uiTime = 0;
    }
    if (!active) {
      // Only the Ready screen is powered idle. Pause freezes this too.
      // Batch fixed 50 ms electrical steps without running the flight loop.
      idleSeconds += elapsed;
      while (idleSeconds >= 0.05) {
        const cooling = sim.wind.length();
        sim.powertrain.idle(sim, 0.05, cooling);
        if (sim.faultEvent) return end(sim.faultEvent.what);
        if (sim.ext?.f === "ap") gpsPacket(sim.ext, sim);
        home.sample();
        sim.meter.update(sim, 0.05);
        firmwareLog.push(sim, sim.armed);
        idleSeconds -= 0.05;
        if (sim.energy <= 0) return end("Pack depleted");
      }
    }
    if (active) {
      acc += elapsed;
      let info = acc >= dt ? detect(sim.p, radius) : null;
      stickMotion.aim(input, Math.floor(acc / dt));
      while (acc >= dt && !closing) {
        try {
          sim.covered=info.ceiling-sim.p.y<16;
          sim.wallGap=Math.max(0,info.wall);sim.roofGap=Math.max(0,info.ceiling-sim.p.y);
          const lastPhase = home.phase;
          sim.trafficClock=skyTime;
          sim.dark=!weather.indoor&&(sim.director?.sun??(sim.o.night?-.3:.8))<-.1;
          sampleLinks();
          const command = receiver.read(stickMotion.next(),sim.t,sim.rxQuality,sim.rcHz);
          if (failsafe.step(command, Number.isFinite(receiver.last) ? sim.t - receiver.last : 0, dt) === "drop") {
            home.stop();
            powerOff();
          }
          const notice = failsafe.take();
          if (notice) credit(0, ...notice);
          const fly = (order) => home.step(sim.armed ? order ?? command : motorsOff, info);
          if (sim.flipped) {
            sim.flipped = false;
            credit(0, "Upright · Arm again", null);
          }
          if (sim.flip) flyFlip(sim, fly, dt);
          else failsafe.fly(fly);
          if(sim.faultEvent) {
            recorder.push(sim);
            controller.vibrate(flightCue(0,sim.faultEvent));
            return end(sim.faultEvent.what);
          }
          if (sim.crashStopped && sim.armed) {
            powerOff();
            credit(0, "Crash disarm · Arm again on the ground", "warning");
          }
          if (lastPhase && !home.phase)
            credit(0, "RTH interrupted · Pilot control", "warning");
          else if (lastPhase !== "Home" && home.phase === "Home")
            credit(0, home.route.final ? "Home · Holding" : "Home · Landing");
        } catch (e) {
          return end(e.message);
        }
        if (stuff.blades.length)
          windRotation += dt * 0.16 * Math.hypot(sim.wind.x, sim.wind.z);
        acc -= dt;
        info = detect(sim.p, radius);
        if (sim.recoveryBeep) {
          effect("warning");
          sim.recoveryBeep = false;
        }
        paceLine?.sample(sim);
        take.record(sim,skyTime,step,windRotation);
        check(info, dt);
        recorder.push(sim);
        coach.observe(sim);
        practiceCoach.observe(sim, lifted && !home.phase && !info.hit);
        if (sim.ext && !closing) {
          collect(sim);
          firmwareLog.push(sim, sim.armed);
        }
        history.push(sim);
      }
    }
    if (!closing) {
      if (!active && !quietMenu && !venue && !task) skyTime += elapsed;
      if (
        (active && pace.due(now)) ||
        firstFrame ||
        (!active && !venue && !quietMenu && now - lastIdleFrame > 65)
      ) {
        if (lastScale !== pace.scale) {
          lastScale = pace.scale;
          resize();
        }
        const measure=o.meter&&active&&!mapDraw;
        const before=measure?performance.now():0;
        const info=measure?renderer?.info:null;
        const auto=info?.autoReset;
        if(info){info.autoReset=false;info.reset()}
        if(measure)gpuClock.begin(renderer,timings);
        try{draw(now)}finally{
          if(measure)gpuClock.end();
          if(info)info.autoReset=auto;
        }
        if(measure&&!mapDraw)timings.add(now,performance.now()-before,sampleToSubmit,info,world.detailCount?.(),pace.scale);
        lastIdleFrame = now;
      }
      if (now > uiTime || firstFrame) {
        hud();
        if (o.meter)
          fpsLabel.textContent = pace.fps
            ? pace.fps +
              " FPS  ·  " +
              Math.round(100 * pace.scale) +
              "%" +
              (Number.isFinite(sampleToSubmit)
                ? " · Poll to render " + sampleToSubmit.toFixed(1) + " ms"
                : "")
            : "Measuring FPS";
        uiTime = now + 75;
      }
      if (!live.hidden && recorder.cursor > 4 && now >= graphTick) {
        const arr = recorder.view(960);
        const legend = graph(
          live,
          [arr],
          channelSelector.value,
          arr.length - 1,
          1,
          channelSelector.value==="tracking" ? [visible(o,"setpointTrace"),visible(o,"gyroTrace")] : null,
        );
        liveLegend.innerHTML = legend || "Traces hidden · Choose another channel or enable traces in OSD.";
        graphTick = now + 110;
      }
      if (
        active &&
        sim.hw?.p.buzzer.g && !sim.ledger?.buzzer?.[0] &&
        (sim.meter.c ? sim.meter.alert : sim.energy < 0.14) &&
        sim.t >= nextBeep
      ) {
        effect("warning");
        nextBeep = sim.t + 4;
      }
      if (
        active &&
        (sim.meter.c ? sim.meter.stage > 0 : sim.energy < 0.16) &&
        !batteryAlert
      ) {
        batteryAlert = true;
        credit(0, "Low battery", "warning");
      }
      updateAudio(sim, {
        listener: cam.position,
        right: cam.matrixWorld.elements,
        actors: local?.life.actors??fleet?.actors,
        active,
        chase: camMode === 1,
        id,
        venue,
        floor: land.ground(sim.p.x, sim.p.z),
        distance: camMode ? cam.position.distanceTo(sim.p) : 0,
        occluded:
          camMode &&
          land.ground(
            (cam.position.x + sim.p.x) * 0.5,
            (cam.position.z + sim.p.z) * 0.5,
          ) >
            (cam.position.y + sim.p.y) * 0.5,
      });
      firstFrame = false;
      frame = requestAnimationFrame(loop);
    }
  }
  function fit() {
    resize();
    hud();
    draw();
  }
  resize();
  window.addEventListener("resize", fit);
  window.addEventListener("keydown", kbd);
  window.addEventListener("keyup", kbd);
  window.addEventListener("blur", pauseOpen);
  document.addEventListener("visibilitychange", hidden);
  $("pause").onclick = pauseOpen;
  motorSwitch.onclick = () => { if (running && !closing) requestSwitch = true; };
  returnButton.onclick = toggleHome;
  turtleButton.onclick = toggleTurtle;
  finishButton.onclick = () => { if (running && active && !wreck) end("Soft landing"); };
  $("cam").onclick = $("videoWarning").onclick = toggleView;
  $("snap").hidden = !!venue || (mode !== 3 && mode !== 0);
  $("snap").onclick = shoot;
  syncHud();
  $("play").addEventListener("pointerup",skyTap);
  $("restart").onclick = () => {
    if (running) {
      pause();
      openPause(info(), true);
    }
  };
  $("toast").hidden = true;
  resume();
  return {
    pause,
    resume,
    dispose,
    info,
    toggleHome,
    requestMotorSwitch() { if (!closing) requestSwitch = true; },
    exportFrames(){
      return timings.exportSample({
        park:parks[id].id, revision:parks[id].revision,launchIndex,
        flightSeconds:sim.t,mode,venue,mission:task?.id,race:race?.id,
        width:screen.width,height:screen.height,scale:pace.scale,
        weatherSeed:sim.director?.options?.seed,skyHour:sim.director?.hour,
        preset:tier,requestedRate:["auto",60,120,30][o.refresh]??"auto",
        webView:navigator.userAgent
      });
    },
    filmAudio,
    showFilm(t,shot,fixed,film=take,audible=false) {
      if(running||mapDraw)throw Error("Pause the 3D flight to view a film");
      const state=film.at(t,sim);
      const {p,q}=state;
      drone.position.copy(p);
      drone.quaternion.copy(q).multiply(turn);
      rotorPose(drone,state);
      drone.userData.lights?.(o.ledMode,t+state.phase,sim.ext?.c,true,false);
      screen.style.filter="none";
      filming = true;
      framePicture();
      cam.aspect = innerWidth / innerHeight;
      const curve = shot==="FPV" && o.lens !== 1 && renderer.copyFramebufferToTexture ? curveFor(o.fov, cam.aspect) : 0;
      cam.fov=shot!=="FPV"?48:curve?sourceFov(o.fov,cam.aspect,curve):o.fov;
      cam.updateProjectionMatrix();
      if(shot==="FPV"){
        cam.position.copy(p).add(mountOffset(mount,q,sim.arm*Math.SQRT2*2));
        cam.quaternion.copy(q);
        cam.rotateX(state.tilt*rad);
      }else{
        if(shot==="Chase"){
          const offset=V(0,0,1).applyQuaternion(q);
          offset.y=0;offset.normalize().multiplyScalar(1.75);offset.y=.53;
          cam.position.copy(p).add(offset);
        }else if(fixed)cam.position.copy(fixed);
        else cam.position.set(p.x+2*Math.cos(t),p.y+.56,p.z+2*Math.sin(t));
        cam.position.y=max(cam.position.y,.2,land.ground(cam.position.x,cam.position.z)+.17);
        cam.lookAt(p);
      }
      cam.updateMatrixWorld();
      renderWorld(performance.now(),state,shot);
      if (curve) warp.draw(o.fov, cam.aspect, curve);
      if(audible){
        updateAudio(state,{listener:cam.position,right:cam.matrixWorld.elements,actors:local?.life.actors??fleet?.actors,
          active:true,chase:shot!=="FPV",id,venue,floor:land.ground(p.x,p.z),distance:cam.position.distanceTo(p)});
        // Scrubbing is quiet. A stalled render cannot burst an entire tape of cues.
        const since=Math.max(filmCursor??t-.05,t-.25);
        const until=t>=film.last?t+.05:t;
        for(const [time,name,amount] of film.sounds)if(time>since&&time<=until)effect(name,amount);
        filmCursor=t;
      }
      return {eye:cam.position.clone(),volts:state.volts};
    },
    replayEvent(i){
      const event=events[i];
      if(event&&visited.has(event.key)&&!running)event.replay(sim.t+skyTime);
    },
    endFilm() {
      filmAudio(false);
      oldCamera=-1;projection();pace.mirror=-Infinity;
      draw();
    },
    changeMode,
    setResponse(value) {
      if ([0, 1, 2].includes(value)) o.response = value;
    },
    changeWeather(options, hour, air) {
      if (running || closing) throw new Error("Pause before changing weather.");
      if (air) Object.assign(sim.o, air);
      sim.director = scenario(
        options,
        biome,
        weather.indoor,
        sim.t,
        sim.director,
      );
      if (sim.director && Number.isFinite(hour)) {
        sim.director.initialHour = hour;
        sim.director.update(0);
      }
      sim.refreshAir();
      if(!sim.tick)sea?.update(sim,true);
      announced = sim.director?.history[0];
      const bed=land.ground(sim.p.x,sim.p.z);
      windField(sim, sea?sea.prepare(sim,bed):bed, Infinity, 0, 0);
      firstFrame = true;
    },
    practiceFault(key, corner, delay) {
      if (running || closing)
        throw new Error("Pause before changing components.");
      if (mode !== 0)
        throw new Error("Fault drills are available in Free Flight.");
      requestFault(sim, key, corner, delay);
      firstFrame = true;
    },
    setDisplay(changes) {
      if (running || closing)
        throw new Error("Pause before changing graphics.");
      if(changes.hideSticks===0&&o.osd?.hud){
        o.osd={...o.osd,hud:{...o.osd.hud,throttle:true,steer:true,centerSteer:true}};
      }
      const previous = o.quality,
        priorResolution = o.resolution;
      if (Number.isFinite(changes.blur))
        o.blur = Math.max(0, Math.min(100, changes.blur));
      for (const key of [
        "quality", "effects","bloom","contact","shadows","foliage",
        "resolution",
        "reflections",
        "refresh",
        "night",
        "color",
        "meter",
        "radioHud",
        "hideSticks",
        "steady", "lens", "picture", "footage",
      ]) {
        const value = changes[key];
        if (
          Number.isInteger(value) &&
          value >= 0 &&
          value <=
            (["quality","refresh","shadows","foliage","reflections"].includes(key)?3:key === "hideSticks" ||
            key === "meter" ||
            key === "radioHud" || key === "steady" || key === "lens" || key === "footage" ||
            key === "bloom" || key === "contact" || key === "effects"
              ? 1
              : 2)
        )
          o[key] = value;
      }
      Object.assign(sim.o, {
        resolution: o.resolution,
        reflections: o.reflections,
        blur: o.blur,
        night: o.night,
      });
      tier=graphics(o);
      lensDetail=adaptiveDetail(tier);
      if(!tier.post)lens?.dispose();
      if (pace.mode !== o.refresh) {
        pace.mode = o.refresh;
        requestRate(o.refresh);
      }
      if (previous !== o.quality || o.resolution !== priorResolution) {
        pace.scale = lastScale = 1;
        resize();
      }
      pace.reset();
      syncHud();
      gpuClock.dispose();
      timings.reset();
      if (o.meter) fpsLabel.textContent = "Measuring FPS";
      $("sticks").hidden = !!o.hideSticks;
      if (!o.radioHud) radioRoot.hidden = true;
      filter = training || compact ? grade(o.color) : "";
      oldCamera = -1;
      world.display?.(o.quality, o.color,tier);
      uiTime = 0;
      draw();
    },
    setSignalLimit(key, off) {
      if (key !== "videoFree" && key !== "radioFree") return;
      o[key] = sim.o[key] = off === 1 ? 1 : 0;
      uiTime = 0;
    },
    setClimbLimit(on) {
      o.climbLimit = on === 1 ? 1 : 0;
      if (!weather.indoor) setParkLimit(sim, boundary);
      uiTime = 0;
    },
    setCamera(values) {
      if (running || closing)
        throw new Error("Pause before adjusting the camera.");
      const settings = cameraSettings(values, { ...o, view: camMode });
      settings.autoFov=values.autoFov??(values.fov==null?o.autoFov:false);
      selectLens(settings,sim.f,sim.hw);
      settings.autoVideo =
        values.autoVideo ?? (values.video == null ? o.autoVideo : false);
      settings.djiGoggles = (values.djiGoggles ?? o.djiGoggles)===1?1:0;
      if (settings.autoVideo) settings.video = videoDelay(sim.hw?.p.vtx,settings.djiGoggles);
      Object.assign(o, settings);
      camMode = settings.view;
      projection();
      draw();
      return settings;
    },
    configure(options) {
      if (running || closing)
        throw new Error("Pause before changing the quad.");
      sim.retune(options);
      nextSample=-1;
      if (signature(o) !== signature(sim.o)) coach = new FlightCoach();
      home.next = 0;
      home.sample();
      if (home.phase && !home.fix) home.stop();
      if (o.blades !== sim.o.blades) {
        scene.remove(drone);
        drone.traverse((obj) => {
          obj.geometry?.dispose();
          obj.material?.dispose();
        });
        drone = craft({ ...sim.f, liveWear: true, blades: sim.o.blades });
        scene.add(drone);
        gloss(drone);
      }

      if (options.osd && (options.osd.hud||!visible(sim.o,"scope"))) setGraph(visible(sim.o,"plotPanel"));
      o = sim.o;
      syncHud();
      resolveDelay();
      if(!weather.indoor)setParkLimit(sim,boundary);
      paintMode();
      spins.fill(0);
      radius = sim.arm * 1.58;
      drone.scale.setScalar(sim.arm / (sim.f.duct ? 0.99 : 1.08));
      for (const rotor of drone.userData.rotors)
        rotor.scale.setScalar(o.diameter / o.span);
      sticks.dispose();
      sticks = attachSticks(sim);
      projection();
      hud();
      firstFrame = true;
    },
    pinPosition(values){
      const [x,y,z]=values;
      if(!venue&&mode===0&&!task&&values.every(Number.isFinite)&&inside(id,x,z,y))
        this.mark(V(x,max(.3,land.ground(x,z)+.3,y),z));
    },
    mark(i) {
      waypoint = typeof i === "number" ? null : i;
      pin = waypoint ? -1 : i;
      credit(0, waypoint ? "Map pin set" : sights[i].name + " marked", "pin");
      hud();
    },
  };
}
