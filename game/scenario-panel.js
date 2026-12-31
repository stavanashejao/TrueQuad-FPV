import {
  createElement,
  Sun,
  CloudFog,
  Waves,
  CloudRain,
  Wind,
  CloudLightning,
  RefreshCw,
  ArrowUp,
  Wrench,
} from "lucide";
import { fronts, directorOptions, clock, sunAt, Director } from "./director.js";
import { corners, short, faults } from "./damage.js";
import { siteLoad } from "./garage/site.js";
import { controls } from "./settings.js";
import "./scenario-panel.css";
const icon = (name, size = 20) =>
  createElement(name, { width: size, height: size, "stroke-width": 1.8 })
    .outerHTML;
const icons = {
  breeze: Sun,
  cross: Wind,
  mist: CloudFog,
  thermal: Waves,
  shower: CloudRain,
  squall: CloudLightning,
};
const modes = {
  off: "Map settings",
  adaptive: "Adaptive AI",
  sequence: "Seeded sequence",
  fixed: "Fixed weather",
};
const descriptions = {
  off: "Use the original map lighting and wind settings.",
  adaptive:
    "Local rules choose the next front from terrain, daylight and recent flight conditions. Weather eases near the ground, under heavy load or after serious damage.",
  fixed: "Hold one weather pattern. Wind still varies in space and time.",
  sequence:
    "Replay the same fronts in the same order with the same seed and interval. The pilot’s inputs do not change the schedule.",
};
const pct = (n) => Math.round(100 * n) + "%";
function select(id, label, items, value) {
  return `<label>${label}<select id="${id}">${Object.entries(items)
    .map(
      ([key, text]) =>
        `<option value="${key}" ${String(value) === key ? "selected" : ""}>${text}</option>`,
    )
    .join("")}</select></label>`;
}
function timeline(events, weather = false) {
  if (!events.length) return "";
  return `<details><summary>${weather ? "Director decisions" : "Incident log"} · ${events.length}</summary><ol class="wxLog">${events.map((e) => `<li><b>${e.t.toFixed(1)} s</b><span>${weather ? fronts[e.key][0] + " · " + e.reason : e.what}</span></li>`).join("")}</ol></details>`;
}
export function overview(s) {
  const sky = s.director;
  if (!sky) return "";
  const heading = Math.round(
    ((Math.atan2(s.wind.x, -s.wind.z) * 180) / Math.PI + 360) % 360,
  );
  return `<div class="wxLive"><strong>${icon(icons[sky.key])} ${fronts[sky.key][0]} · ${clock(sky.hour)}</strong>
 <span>${s.wind.length().toFixed(1)} m/s ${Math.hypot(s.wind.x, s.wind.z) > 0.01 ? "toward " + heading + "°" : ""} · ${(s.airState.T - 273.15).toFixed(1)} °C · ${(s.airState.p / 100).toFixed(0)} hPa</span>
 <span>${sky.reason}${sky.options.mode === "fixed" ? "" : " · Next in " + Math.max(0, Math.ceil(sky.decideAt - s.t)) + " s"}</span></div>`;
}
function dayPath(hour) {
  const y = (h) => (31 - 23 * sunAt(h)).toFixed(2);
  const d = Array.from({ length: 97 }, (_, i) =>
    [i ? "L" : "M", i * 4, y(i / 4)].join(" "),
  ).join(" ");
  return `<svg aria-hidden="true" viewBox="-6 0 396 67"><defs><linearGradient id="wxGrad"><stop stop-color="#889ac5"/><stop offset=".25" stop-color="#ff9453"/><stop offset=".5" stop-color="#ffdf8b"/><stop offset=".75" stop-color="#ff9453"/><stop offset="1" stop-color="#889ac5"/></linearGradient></defs>
 <path d="M0 31 H384" stroke="#5d6d82" stroke-dasharray="3 4"/>
 <path d="${d}" stroke="url(#wxGrad)" stroke-width="2" fill="none"/>
 <path d="M${hour * 16} 1 V56" stroke="white" opacity=".5"/>
 <circle cx="${hour * 16}" cy="${y(hour)}" r="4" fill="white"/>
 <g fill="#ccdae8" font-size="10" text-anchor="middle"><text x="96" y="64">06</text><text x="192" y="64">12</text><text x="288" y="64">18</text></g></svg>`;
}
function columnPreview(load, sim){
  const peak=Math.max(.1,...load.levels.map(r=>r.wind));
  const rows=load.levels.map(r=>`<tr>
    <th scope="row">${r.height} m</th>
    <td><i aria-hidden="true" style="width:${(r.wind*100/peak).toFixed(1)}%"></i><b>${r.wind.toFixed(1)}</b></td>
    <td>${r.density.toFixed(3)}</td><td>${Math.round(r.hover).toLocaleString("en-US")}</td></tr>`).join("");
  return `<div class="wxColumn"><strong>${icon(Wind,17)} Wind by height</strong>
    <table aria-label="Virtual wind and hover by height">
     <thead><tr><th>AGL</th><th>m/s</th><th>kg/m³</th><th>Hover RPM</th></tr></thead>
     <tbody>${rows}</tbody>
    </table>
    <small>${sim?.ext?.c?.wind?"The firmware wind override takes priority in flight. ":""}Heights are above the local surface. Wind is the horizontal mean before gusts and shelter. Hover assumes intact rotors in still air.</small></div>`;
}
export function weatherEditor({
  panel,
  close,
  back,
  save,
  config,
  sim,
  base,
  options,
}) {
  const fields = controls[0][1];
  const c = directorOptions(config);
  const from = sim?.director;
  const startHour = from?.hour;
  if (from) c.start = from.key;
  const elapsed = from ? Math.floor(startHour) : c.hour;
  const card = (key) =>
    `<button type="button" data-front="${key}" aria-pressed="false">${icon(icons[key], 21)}${fronts[key][0]}</button>`;
  panel(
    "Weather director",
    `<section id="wxPanel" class="fieldKit">
 ${sim ? overview(sim) : ""}
 ${select("wxMode", "Scenario", modes, c.mode)}
 <p id="wxAdvice"></p>
 <div id="wxOptions">
 <div class="wxGrid">${Object.keys(fronts).map(card).join("")}</div>
 <div class="wxPreview" aria-live="polite" id="wxPreview"></div>
 <div class="wxClock"><label for="wxHour">${sim ? "Local time" : "Start time"} <output id="wxTime"></output></label>
 <div id="wxPath"></div><input id="wxHour" type="range" min="0" max="23" step="1" value="${elapsed}"></div>
 <div class="wxForm">${select("wxScale", "Time speed", { 0: "Frozen", 1: "Real time", 60: "60×", 300: "300×" }, c.scale)}
 <label id="wxSpan">Change every<input type="number" id="wxInterval" min="10" max="120" step="1" value="${c.interval}" aria-label="Change interval in seconds"><small>10–120 seconds</small></label>
 <label>Weather strength <output id="wxPct"></output><input type="range" min="10" max="100" id="wxStrength" value="${c.strength}"></label>
 <label>Scenario seed<span class="wxSeed"><input id="wxSeed" type="number" min="1" max="999999" value="${c.seed}"><button type="button" id="wxNew" aria-label="New seed">${icon(RefreshCw, 17)}</button></span></label></div>
 <small>Virtual weather · Indoor air stays still.</small>
 </div>
 <details><summary>Wind and air</summary>
 <div class="wxForm">${fields.map(([key,label,unit,,min,max,description]) =>
   '<label>'+label+' <output id="airRead-'+key+'"></output><input type="range" data-air="'+key+
   '" min="'+min+'" max="'+max+'" step="1" value="'+options[key]+'"><small>'+description+'</small></label>').join("")}</div>
 <button type="button" id="wxDefaults">Reset wind and air</button></details>
 <div class="wxLive" id="wxLoad" aria-live="polite"></div>
 ${from ? timeline(from.history, true) : ""}
 <output role="alert" id="wxError"></output>
 <button class="primary" id="wxApply">${sim ? "Apply & return to pause" : "Save conditions"}</button>
 </section>`,
    back,
    true,
  );
  const root = document.getElementById("wxPanel");
  const $ = (k) => root.querySelector("#wx" + k);
  const next = () =>
    directorOptions({
      ...c,
      mode: $("Mode").value,
      hour: +$("Hour").value,
      scale: +$("Scale").value,
      strength: +$("Strength").value,
      seed: +$("Seed").value,
      interval: +$("Interval").value,
    });
  const sliders = [...root.querySelectorAll("[data-air]")];
  function values() {
    return Object.fromEntries(sliders.map(el => [el.dataset.air, Number(el.value)]));
  }
  $("Defaults").onclick = () => {
    sliders.forEach((el, i) => { el.value = fields[i][3]; });
    preview();
  };
  function preview() {
    const n = next(),
      sky = new Director(n);
    $("Advice").textContent = descriptions[n.mode];
    $("Options").hidden = n.mode === "off";
    $("Span").hidden = n.mode === "fixed";
    $("Time").value = clock(n.hour);
    $("Path").innerHTML = dayPath(n.hour);
    $("Pct").value = n.strength + "%";
    for (const b of root.querySelectorAll("[data-front]"))
      b.setAttribute("aria-pressed", String(b.dataset.front === c.start));
    const params = values();
    for (const [key,,unit] of fields)
      root.querySelector("#airRead-" + key).value = params[key] + " " + unit;
    const agl=sim?Math.max(0,sim.clearance??sim.p.y-(sim.groundHeight??0)):10;
    const load = siteLoad({...options,...params},base,n.mode==="off"?null:sky,sim?.p.y??agl,agl,
      sim?.localRoughness ?? base.roughness);
    const { speed, temperature, rho, weight, drag, tilt } = load;
    $("Load").innerHTML = "<strong>Virtual airframe · " + Math.round(load.mass*1000) +
      " g</strong><span>" + temperature.toFixed(1) + " °C · " + rho.toFixed(3) + " kg/m³ · " +
      speed.toFixed(1) + " m/s mean</span><span>Body drag " + drag.toFixed(2) + " N · " +
      Math.round(100*drag/weight) + "% of weight · " + tilt.toFixed(1) + "° equivalent tilt</span>" +
      "<span>"+Math.round(load.msl)+" m above sea level · "+(sim?load.agl.toFixed(1)+" m AGL":"10 m above map datum")+"</span>"+
      "<span>Still hover · "+Math.round(load.rpm).toLocaleString("en-US")+" RPM · "+load.power.toFixed(1)+" W shaft power</span>"+
      (base.indoor?"":'<span>'+load.size+'″ frame · Game climb limit '+Math.floor(sim?.climbLimit??load.climb)+' m above launch</span>')+
      columnPreview(load,sim) +
      (load.wet ? "<span>" + (temperature < 0 ? "Ice can build up unevenly on the rotors." :
        "Rain can load the blades and reach exposed boards.") + "</span>" : "");
    $("Preview").textContent =
      [
        speed.toFixed(1) + " m/s mean",
        pct(sky.mist) + " mist",
        pct(sky.rain) + " rain",
        ...(sky.thermal && options.windOn
          ? [sky.thermal.toFixed(1) + " m/s lift"]
          : []),
      ].join(" · ") + (!options.windOn ? " · Wind disabled" : "");
    $("Error").textContent = "";
  }
  root.oninput = preview;
  for (const b of root.querySelectorAll("[data-front]"))
    b.onclick = () => {
      c.start = b.dataset.front;
      preview();
    };
  $("New").onclick = () => {
    $("Seed").value = 1 + Math.floor(Math.random() * 999999);
    preview();
  };
  $("Apply").onclick = () => {
    const n = next();
    if (n.mode !== "off")
      for (const k of n.mode === "fixed" ? ["Seed"] : ["Seed", "Interval"]) {
        const el = $(k);
        if (!el.value || !el.validity.valid) {
          $("Error").textContent =
            "Choose a whole number between " + el.min + " and " + el.max + ".";
          el.focus();
          return;
        }
      }
    // Preserve the current clock when only the weather changes.
    save(n, from && n.hour === elapsed ? startHour : undefined, values());
    close();
  };
  preview();
}
export function healthReport(s) {
  const warnings = [];
  const d = s.powertrain;
  if (d.ice > .01) warnings.push("Ice adds torque demand and uneven lift. Repeat in dry cold air.");
  if (d.wet > .1) warnings.push("Moisture has reached the board. Compare a coated build in the same weather.");
  if (s.faultEvent) {
    const cause = s.faultEvent.reason;
    warnings.push(/overvoltage|starting voltage/.test(cause)
      ? "Compare the fitted pack and board cell ranges. An adapter changes mounting only."
      : /connector|overload|burnout/.test(cause)
        ? "Compare the load traces in Physics Lab. Try a different combination before replacing the same part."
        : /prop|duct|Hub/.test(cause)
          ? "Check the rotor clearance and hub choice in Shop."
          : s.faultEvent.loss ? "Open Repairs to replace failed parts." : "Check the fitted equipment in Shop.");
  }
  if (Math.max(...s.damage) > 0)
    warnings.push(
      "Blade loss reduces lift and torque on the affected side. Compare individual thrust with RPM.",
    );
  if (Math.max(...s.motorDamage) > 0)
    warnings.push(
      "Damaged motors respond more slowly and may reach a lower peak speed.",
    );
  if (s.frameDamage)
    warnings.push("Frame wear shifts the vibration resonance.");
  if (s.ledger)
    for (const [id, description] of Object.entries({
      pack: "Battery wear increases voltage sag",
      esc: "ESC wear limits shaft power",
      fc: "Controller wear adds gyro noise",
      camera: "A loose camera amplifies vibration",
      vtx: "Transmitter wear degrades video",
    })) {
      const wear = s.ledger[id][0];
      if (wear)
        warnings.push(
          description + " (" + pct(wear) + " wear). Replace in Shop.",
        );
    }
  const guarded = s.f.duct && s.o.guardOn;
  return `<div class="healthReport">
 <div class="wxNose">${icon(ArrowUp, 14)} Nose</div>
 <div class="healthGrid">${[0, 1, 3, 2]
   .map((i) => {
     const p = s.damage[i],
       m = s.motorDamage[i];
     return `<div class="rotorHealth ${p || m ? "damaged" : ""}">
 <b>${short[i]} · ${corners[i]}</b>
 <span>${s.tick ? Math.round(s.rps[i] * 60) + " RPM · " + s.thrust[i].toFixed(2) + " N" : "Ready"}</span>
 <span>Prop loss ${pct(p)}</span><span>Motor wear ${pct(m)}</span>
 <meter aria-label="${corners[i]} propeller loss" min="0" max="1" value="${p}"></meter>
 ${guarded ? `<span>Guard wear ${pct(s.guardDamage[i])}</span>` : ""}</div>`;
   })
   .join("")}</div>
 <small>RPM and thrust show the last simulated step. Changes take effect on resume.</small>
 <small>ESC protection ${d.derated?"active":"normal"} · Motor overload ${pct(Math.max(...d.saturation))} · Loose fragments ${s.fragments?.length??0}</small>
 <small>Frame wear ${pct(s.frameDamage)} · ${s.o.damageOn ? "Damage on" : "New damage off"}</small>
 <small>Wetness ${pct(d.wet)} · Ice ${pct(d.ice)} · ESC ${Math.round(d.esc)} °C · VTX ${Math.round(d.vtx)} °C</small>
 ${warnings.length ? "<p>" + warnings.join(" ") + "</p>" : ""}
 ${s.o.fault ? "<small>Includes the configured front-left fault of " + s.o.fault + "%.</small>" : ""}
 ${timeline(s.incidents)}
 </div>`;
}
export function damageEditor({
  panel,
  back,
  sim: s,
  drills,
  change,
  setImpacts,
}) {
  const pending = s.pending;
  const wear =
    s.frameDamage || s.practice?.loose || s.practice?.overload || s.practice?.drift || s.practice?.shaft.some(Boolean) || s.practice?.debris.some(Boolean) || s.powertrain?.desync?.some(Boolean) ||
    Math.max(...s.propWear, ...s.motorDamage, ...s.guardDamage);
  panel(
    "Damage & repairs",
    `<section id="damagePanel" class="fieldKit">
 ${healthReport(s)}
 <label class="impactChoice"><input type="checkbox" id="impactToggle" ${s.o.damageOn ? "checked" : ""}> Save new impact and fault damage</label>
 ${
   drills
     ? `
 <h4>Free Flight · fault drill</h4>
 ${
   pending
     ? `<p role="status">${corners[pending.i]} · ${faults[pending.key][0]} in ${Math.ceil(pending.due - s.t)} s</p><button class="btn" id="cancelFault">Cancel scheduled fault</button>`
     : `
 <div class="wxForm">${select("faultRotor", "Rotor", corners, 0)}${select("faultType", "Fault", Object.fromEntries(Object.entries(faults).map(([k, [name]]) => [k, name])), "chip")}</div>
 ${select("faultDelay", "When", { 0: "Immediately", 3: "In 3 seconds", 10: "In 10 seconds", 30: "In 30 seconds" }, 3)}
 <button class="btn" id="injectFault">Apply practice fault</button>`
 }
 ${wear || pending ? `<button class="btn" id="repairFault">${icon(Wrench, 18)} Clear drills and repair flight wear</button>` : ""}
 <p>Drills can cause loss of control. Repairs preserve your flight state and the configured starting fault. ${s.hw ? "Shop parts keep collision wear after the flight. Buy replacements in Repairs for a lasting fix." : "Restart clears in-flight damage."}</p>`
     : "<p>Use Free Flight to schedule faults or repair components.</p>"
 }
 <button class="primary" data-act="close">Back to pause</button></section>`,
    back,
    true,
  );
  const get = (id) => document.getElementById(id);
  get("impactToggle").onchange = (e) => setImpacts(e.target.checked);
  if (get("injectFault"))
    get("injectFault").onclick = () =>
      change(
        get("faultType").value,
        +get("faultRotor").value,
        +get("faultDelay").value,
      );
  if (get("cancelFault")) get("cancelFault").onclick = () => change("cancel");
  if (get("repairFault")) get("repairFault").onclick = () => change("repair");
}
