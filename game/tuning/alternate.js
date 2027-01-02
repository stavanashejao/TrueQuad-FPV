// INAV Configurator and Mission Planner style editors for the other firmware.
import names from "../garage/names.json" with { type: "json" };
import { bindHud } from "../firmware/hud.js";
import { byId } from "../garage/parts.js";
import { bindCoach, coachMarkup } from "../intelligence/flight-coach.js";
import { motorEditor } from "../garage/rotors.js";
import { gpsEditor } from "../navigation.js";
import { editOSD } from "../firmware/layout.js";
import { firmwareMenu, featureTools } from "./chooser.js";
import { restoreTune, tuneLabel, tuneKey, tuningExtension } from "./presets.js";
import { firmware, alternate, specs } from "../garage/firmware.js";
import { flightMode, modeSettings, flightModes } from "../flight-controls.js";
import { frames } from "../physics.js";
import { panelFor } from "../firmware/panel.js";
import { resolve } from "../firmware/registry.js";
import { visualize, slot, pieces, sticks, wording } from "./visuals.js";
import { Wrench, Fan, Settings, Battery, ShieldAlert, Gauge, SlidersVertical, Radio, ToggleRight, MapPin, Monitor, RadioTower, Cpu, Database, Terminal, Orbit, Plane, SlidersHorizontal, Unplug, Activity, Compass, Thermometer, Satellite, createElement } from "lucide";
const button = (key, text, selected = false, cls = "") =>
  `<button type="button" class="${cls}" data-step="${key}" aria-pressed="${selected}">${text}</button>`;
// INAV shows words, Mission Planner shows the parameter itself.
function numeric(k, v, { min, max, step, unit = "", options }, name = k) {
  if (options)
    return `<label title="${k}"><span>${name}</span><select aria-label="${k}" data-gain="${k}">${options.map((label, i) => `<option value="${i}" ${i === v ? "selected" : ""}>${label}</option>`).join("")}</select></label>`;
  return `<label title="${k}"><span>${name}</span><input type="number" required value="${v}" min="${min}" max="${max}" step="${step}" data-gain="${k}"><small>${unit}</small></label>`;
}
const glyph = (x, size = 16) => createElement(x, { width: size, height: size, "stroke-width": 1.8 }).outerHTML;
// Pages in the order of the real application. Each row is the page, its
// label, its picture, the tuning groups and the virtual systems it holds.
const inavPages = [
  ["Setup", "Setup", Wrench, [], []],
  ["Sensors", "Sensors", Cpu, ["Alignment"], ["Sensors"]],
  ["Motors", "Outputs", Fan, ["Motors"], ["Flight"]],
  ["Configuration", "Configuration", Settings, ["Battery"], ["Power", "Flight records"]],
  ["Failsafe", "Failsafe", ShieldAlert, [], ["Failsafe"]],
  ["PID gains", "PID tuning", Gauge, ["Level"], []],
  ["Advanced", "Advanced Tuning", SlidersVertical, [], ["Position hold", "Altitude hold", "Heading", "Fence"]],
  ["Receiver", "Receiver", Radio, [], ["Receiver"]],
  ["Modes", "Modes", ToggleRight, [], []],
  ["GPS", "GPS", MapPin, [], ["GPS"]],
  ["OSD", "OSD", Monitor, [], ["OSD"]],
  ["Video", "VTX", RadioTower, [], ["Video"]],
  ["Blackbox", "Blackbox", Database, [], ["Logging"]],
  ["Settings", "CLI", Terminal, [], []],
  ["Virtual systems", "All systems", Orbit, [], "other"],
];
const inavSub = [
  ["PID gains", "PID gains", , ["Level"], []],
  ["Rates & Expo", "Rates & Expo", , ["Rates & Expo", "Rate dynamics"], []],
  ["Filters", "Filters", , ["Filters"], ["Filters"]],
  ["Mechanics", "Mechanics", , ["I-term", "D boost", "TPA"], []],
];
const apPages = {
  DATA: [["DATA", "DATA", , [], []]],
  SETUP: [
    ["Radio", "Radio Calibration", , ["Radio calibration"], ["Receiver"]],
    ["Battery", "Battery Monitor", , ["Battery"], ["Power"]],
    ["Motors", "Motor Test", , ["Motors"], ["Flight"]],
    ["FailSafe", "FailSafe", , [], ["Failsafe"]],
    ["GPS", "GPS", , [], ["GPS"]],
    ["Video", "Video Transmitter", , [], ["Video"]],
    ["Logging", "Logging", , [], ["Logging"]],
  ],
  CONFIG: [
    ["Flight Modes", "Flight Modes", , [], ["Heading"]],
    ["GeoFence", "GeoFence", , [], ["Fence"]],
    ["Basic Tuning", "Basic Tuning", , [], []],
    ["Extended Tuning", "Extended Tuning", , ["Rate Roll", "Rate Pitch", "Rate Yaw", "Stabilize"], []],
    ["Acro", "Acro Tuning", , ["Acro"], []],
    ["Filters", "Filters", , ["Filters"], ["Filters"]],
    ["Loiter", "Position Control", , [], ["Position hold", "Altitude hold"]],
    ["OSD", "Onboard OSD", , [], ["OSD"]],
    ["Full Parameter List", "Full Parameter List", , [], []],
  ],
  SIMULATION: [["Virtual systems", "All systems", , [], "other"]],
};
const apTop = { DATA: Plane, SETUP: Settings, CONFIG: SlidersHorizontal, SIMULATION: Orbit };
const card = (title, html, cls = "") => `<figure class="vizCard ${cls}">${title ? `<figcaption>${title}</figcaption>` : ""}${html}</figure>`;
const shelf = (...cards) => `<div class="vizGrid">${cards.join("")}</div>`;
const choices = (key, rows) => `<div class="vizChoice">${rows.map(([name, v, d]) => `<button type="button" data-set='{"${key}":${v}}' data-pick="${key}:${v}"><svg viewBox="0 0 16 25" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>${name}</button>`).join("")}</div>`;
const paths = { land: "M8 4v14M3 13l5 6 5-6M1 23h14", drop: "M8 2v9M8 11l-5 8M8 11l5 8M1 23h14", home: "M1 12 8 4l7 8M4 10v11h8V10", none: "M2 6l12 12M14 6 2 18" };
function pictures(page, family, config) {
  const fitted = (k) => byId.get(config.parts?.[k])?.name ?? "—";
  switch (page) {
    case "Setup":
      return shelf(card("", pieces.model + sticks, "tall"), card("Instruments", pieces.instruments),
        card("Info", `<dl class="vizInfo">${[["Firmware", firmware[family]], ["Mode", flightModes[flightMode(config)]], ["Motors", fitted("motor")], ["Battery", fitted("pack")], ["GPS", fitted("gps")]].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>`));
    case "DATA":
      return shelf(card("", pieces.hud, "tall"), card("", pieces.model), card("", pieces.instruments), card("Battery", slot("battery")), card("Sticks", sticks));
    case "Sensors":
      return shelf(card("Gyroscope", pieces.gyro), card("Attitude", pieces.instruments));
    case "Motors":
      return shelf(card("Quad X", pieces.motors), card("Gyro", pieces.gyro), card("Motors", pieces.sliders, "wide"));
    case "Configuration":
    case "Battery":
      return shelf(card("Battery", slot("battery")));
    case "Failsafe":
      return shelf(card("Stage 2", slot("failsafe")), card("Procedure", choices("failsafe_procedure", [["Land", 0, paths.land], ["Drop", 1, paths.drop], ["RTH", 2, paths.home], ["None", 3, paths.none]])));
    case "FailSafe":
      return shelf(card("Radio failsafe", slot("failsafe")), card("Action", choices("FS_THR_ENABLE", [["Off", 0, paths.none], ["RTL", 1, paths.home], ["Land", 3, paths.land]])));
    case "Advanced":
    case "GeoFence":
      return shelf(card("Fence", slot("fence")));
    case "Receiver":
    case "Radio":
      return shelf(card("Channels", pieces.channels, "tall"), card("Preview", pieces.model), card("Move the sticks", sticks), card("RC graph", pieces.trace, "wide"));
    case "Modes":
    case "Flight Modes":
      return slot("modes");
    case "GPS":
      return shelf(card("Satellites", slot("gps")));
    case "OSD":
      return slot("osd");
    case "Video":
      return shelf(card("Channels · MHz", slot("vtx"), "wide"));
    case "PID gains":
    case "Extended Tuning":
      return shelf(card("Gains", slot("pid")), card("Stick test", pieces.model + sticks));
    case "Rates & Expo":
    case "Acro":
      return shelf(card("Rates", slot("rates")), card("Throttle", slot("throttle")), card("Try it", pieces.model + sticks));
    case "Filters":
      return shelf(card("Filter response", slot("filters"), "wide"));
  }
  return "";
}
// Mission Planner's four big sliders. Each one moves the parameters below it.
const basic = [
  ["Roll / Pitch Sensitivity", "Sluggish", "Twitchy", ["ATC_RAT_RLL_P", "ATC_RAT_RLL_I", "ATC_RAT_PIT_P", "ATC_RAT_PIT_I"]],
  ["RC Feel", "Crisp", "Soft", ["ATC_INPUT_TC"]],
  ["Throttle Hover", "Light", "Heavy", ["MOT_THST_HOVER"]],
  ["Climb Sensitivity", "Gentle", "Firm", ["PSC_VELZ_P"]],
];
export function tuneAlternate({
  config,
  panel,
  back,
  save,
  changeFirmware,
  issue,
  onboarding = false,
}) {
  const { family, values } = alternate(
    config.altTune.family,
    config.altTune.values,
  );
  let draft = { ...config };
  let ext = panelFor(family, draft);
  function manual() {
    draft = { ...draft, presetMode: "custom" };
    document.getElementById("presetState").textContent = tuneLabel(draft);
  }
  const ap = family === "ap",
    registry = specs[family];
  let group = ap ? "Extended Tuning" : "PID gains",
    query = "",
    editableOnly = true,
    showHelp = false,
    pictured;
  let selectedMode = flightMode(config);
  const label = (k) => (ap ? k : wording(k));
  function matrix() {
    const axes = ["Roll", "Pitch", "Yaw"];
    const headers = ["P", "I", "D", "CD"];
    return `<fieldset class="inavGains"><legend>PID gains</legend><table><thead><tr><th></th>${["Proportional", "Integral", "Derivative", "Control Derivative"].map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${axes
      .map(
        (axis) =>
          `<tr><th>${axis}</th>${headers
            .map((h) => {
              const k = "mc_" + h.toLowerCase() + "_" + axis.toLowerCase(),
                x = registry[k];
              return `<td><input type="number" required title="${k}" aria-label="${k}" data-gain="${k}" value="${values[k]}" min="${x.min}" max="${x.max}" step="${x.step}"></td>`;
            })
            .join("")}</tr>`,
      )
      .join(
        "",
      )}</tbody></table></fieldset>`;
  }
  const spec = (k) => registry[k] ?? (() => { const [v, min, max, step] = ext.fields[k]; return { v, min, max, step }; })();
  const read = (k) => (registry[k] ? values[k] : resolve(family, ext.draft[family])[k]);
  function sliders() {
    return `<div class="apSliders">${basic.map(([name, low, high, keys], i) => {
      const x = spec(keys[0]);
      return `<div class="apSlide"><b>${name}</b><small>${keys.join(" · ")}</small><div><input type="range" data-basic="${i}" aria-label="${name}" min="${x.min}" max="${x.max}" step="${x.step}" value="${read(keys[0])}"><output>${read(keys[0])}</output></div><i><span>${low}</span><span>${high}</span></i></div>`;
    }).join("")}</div>`;
  }
  function draw(keep = false) {
    const old = document.getElementById("altSettings");
    const navY = old?.querySelector("nav.side")?.scrollTop ?? 0;
    const mainY = keep ? (old?.querySelector("main")?.scrollTop ?? 0) : 0;
    pictured?.stop();
    const search = group === (ap ? "Full Parameter List" : "Settings");
    const top = ap ? Object.keys(apPages).find((k) => apPages[k].some((x) => x[0] === group)) : null;
    const sub = ap ? null : inavSub.find((x) => x[0] === group);
    const side = ap ? apPages[top] : inavPages;
    const row = sub ?? side.find((x) => x[0] === group);
    const current = sub ? "PID gains" : group;
    const items = Object.values(registry).filter((x) => row[3].includes(x.group));
    const fitted = (k) => !!byId.get(draft.parts?.[k]) && !draft.parts[k].endsWith("-off");
    const sensors = [["Gyro", Activity, true], ["Accel", Orbit, true], ["Baro", Thermometer, true], ["Mag", Compass, fitted("gps")], ["GPS", Satellite, fitted("gps")]];
    const leave = `<button type="button" class="fwLeave" data-act="close" aria-label="Close settings">${glyph(Unplug, 17)}<span>${ap ? "DISCONNECT" : "Disconnect"}</span></button>`;
    const head = ap
      ? `<div class="apTop">${Object.entries(apTop).map(([k, x]) => `<button type="button" data-step="${apPages[k][k === "CONFIG" ? 3 : 0][0]}" data-top="${k}" aria-pressed="${k === top}">${glyph(x, 21)}<span>${k}</span></button>`).join("")}</div>`
      : `<strong class="fwName">INAV<small>Virtual configurator</small></strong><div class="inavSensors">${sensors.map(([k, x, on]) => `<span class="${on ? "on" : ""}">${glyph(x, 17)}${k}</span>`).join("")}</div>`;
    panel(
      (byId.get(config.parts?.frame)?.name ?? frames[config.frame].name) +
        " · " +
        firmware[family],
      `<section id="altSettings" class="${family} ${showHelp ? "help" : ""}"><header>${head}${firmwareMenu(family)}${leave}</header><div class="fwBody"><nav class="side" aria-label="Firmware settings">${side.map(([k, name, x]) => button(k, (x ? glyph(x, 15) : "") + `<span>${name}</span>`, current === k)).join("")}</nav><main><div class="fwTitle"><h3>${ap || !sub ? row[1] : "PID tuning"}</h3><button type="button" class="fwHelp" data-help aria-pressed="${showHelp}">${ap ? "Help" : "DOCUMENTATION"}</button></div>${coachMarkup(draft, issue)}${
        sub ? `<nav class="sub" aria-label="PID tuning pages">${inavSub.map(([k, name]) => button(k, name, group === k)).join("")}</nav>` : ""
      }${pictures(group, family, draft)}${
        group === "Basic Tuning" ? sliders() : ""
      }${
        search
          ? `<div class="fwFind"><input id="firmwareSearch" type="search" placeholder="Search" aria-label="Find parameter"><label>Simulated only<input id="editableOnly" type="checkbox" role="switch"></label></div><div class="fwTable" id="indexResults"></div>`
          : (!ap && group === "PID gains"
              ? matrix() +
                `<fieldset><legend>Start mode</legend><label><span>Flight mode</span><select id="inavMode">${flightModes.map((name, i) => `<option value="${i}" ${selectedMode === i ? "selected" : ""}>${name}</option>`).join("")}</select></label></fieldset>`
              : "") +
            `<div class="fwGroups">${row[3]
              .map(
                (g) =>
                  `<fieldset><legend>${g}</legend>${items
                    .filter((x) => x.group === g)
                    .map((x) => numeric(x.k, values[x.k], x, label(x.k)))
                    .join("")}</fieldset>`,
              )
              .join("")}</div>` +
            featureTools(group, draft) +
            (row[4].length ? ext.markup(row[4]) : "")
      }</main></div><footer><span id="presetState">${tuneLabel(draft)}</span><output role="status"></output>${button("restoreTune", "Reset tune")}${button("save", onboarding ? "Save & equip" : ap ? "Write Params" : "Save and Reboot", false, "buy")}</footer></section>`,
      back,
      true,
    );
    const root = document.getElementById("altSettings");
    const nav = root.querySelector("nav.side");
    nav.scrollTop = navY;
    const activeTab = nav.querySelector("[aria-pressed=true]");
    if (activeTab && (activeTab.offsetTop < nav.scrollTop || activeTab.offsetTop + activeTab.offsetHeight > nav.scrollTop + nav.clientHeight))
      nav.scrollTop = activeTab.offsetTop - 40;
    root.querySelector("main").scrollTop = mainY;
    root.closest("dialog").classList.add("workshop", "fwPanel");
    bindHud(root, draft);
    bindCoach(root, draft, issue);
    root.querySelector("#modelTune").onchange = (e) =>
      changeFirmware(e.target.value === "0" ? "basic" : e.target.value, {
        ...draft,
        ...modeSettings(selectedMode),
        altTune: alternate(family, values),
        extensions: ext.draft,
      });
    if (group === "Motors") root.querySelector("#rotorSetup").onclick = () =>
      motorEditor({...draft, altTune:alternate(family, values)}, navigation => (draft.navigation = navigation));
    if (group === "GPS")
      root.querySelector("#gpsSetup").onclick = () =>
        gpsEditor(draft, (navigation) => Object.assign(draft, { navigation }));
    if (group === "OSD")
      root.querySelector("#editOSD").onclick = () =>
        editOSD({ ...draft, extensions: ext.draft }, (osd, extensions) => {
          draft = { ...draft, osd, extensions };
          ext = panelFor(family, draft);
          draw(true);
        });
    pictured = visualize(
      root,
      () => ({
        family, o: draft, mode: selectedMode,
        c: { ...resolve(family, ext.draft[family]), ...values },
        draft: { ...draft, extensions: ext.draft },
      }),
      {
        mode(i) {
          selectedMode = i;
        },
        osd(osd, extensions) {
          draft = { ...draft, osd, extensions };
          ext = panelFor(family, draft);
        },
      },
    );
    function filter() {
      const entries = editableOnly
        ? [
            ...Object.keys(registry),
            ...Object.keys(ext.fields).filter((k) => k !== "VTX_FREQ"),
          ]
        : [...new Set([...Object.keys(registry), ...names[family]])];
      const term = query.trim().toLowerCase();
      const rows = entries.filter((k) => k.toLowerCase().includes(term));
      root.querySelector("#indexResults").innerHTML =
        `<div class="fwHead"><b>${ap ? "Command" : "Name"}</b><b>Value</b><b>Units</b></div>` +
        rows
          .slice(0, 60)
          .map((k) =>
            registry[k]
              ? numeric(k, values[k], registry[k])
              : ext.fields[k]
                ? ext.field(k)
                : `<div class="fwRef">${k}</div>`,
          )
          .join("");
    }
    if (search) {
      root.querySelector("#firmwareSearch").value = query;
      root.querySelector("#editableOnly").checked = editableOnly;
      filter();
    }
    root.oninput = (e) => {
      const el = e.target;
      if (ext.change(el)) {
        if (tuningExtension(el.dataset.option)) manual();
        return;
      }
      if (el.id === "firmwareSearch") {
        query = el.value;
        filter();
        return;
      }
      if (el.id === "editableOnly") {
        editableOnly = el.checked;
        filter();
        return;
      }
      if (el.id === "inavMode") {
        selectedMode = +el.value;
        return;
      }
      if (el.dataset.basic) {
        const keys = basic[+el.dataset.basic][3];
        for (const key of keys)
          if (registry[key]) values[key] = +Math.max(registry[key].min, Math.min(registry[key].max, +el.value)).toFixed(6);
          else (ext.draft[family] ??= {})[key] = +el.value;
        el.nextElementSibling.textContent = el.value;
        manual();
        return;
      }
      const k = el.dataset.gain;
      if (Object.hasOwn(registry, k) && el.validity.valid) {
        if (values[k] !== +el.value && tuneKey(family, k)) manual();
        values[k] = +el.value;
      }
    };
    root.onclick = (e) => {
      const help = e.target.closest("[data-help]");
      if (help) {
        showHelp = !showHelp;
        root.classList.toggle("help", showHelp);
        help.setAttribute("aria-pressed", String(showHelp));
        return;
      }
      const key = e.target.closest("[data-step]")?.dataset.step;
      if (!key) return;
      if (key === "restoreTune") {
        draft = restoreTune({
          ...draft,
          altTune: { family, values },
          extensions: ext.draft,
        });
        Object.assign(values, draft.altTune.values);
        ext = panelFor(family, draft);
        draw();
        return;
      }
      for (const n of root.querySelectorAll("input"))
        if (!n.reportValidity()) return;
      if (key === "save") {
        try {
          if (ap)
            for (const n of [1, 2, 3, 4]) {
              const pre = "RC" + n + "_",
                min = values[pre + "MIN"],
                max = values[pre + "MAX"],
                dz = values[pre + "DZ"],
                trim = n === 3 ? (min + max) / 2 : values[pre + "TRIM"];
              if (trim - dz <= min || trim + dz >= max)
                throw Error(
                  "RC" +
                    n +
                    " needs room between the endpoints for trim and dead zone.",
                );
            }
          save({
            ...draft,
            ...modeSettings(selectedMode),
            extensions: ext.draft,
            bf: null,
            altTune: alternate(family, values),
          });
        } catch (e) {
          root.querySelector("output").textContent = e.message;
        }
        return;
      }
      group = key;
      draw();
    };
  }
  draw();
}
