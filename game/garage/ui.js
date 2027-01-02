import {effect} from "../sound.js";
import { cleanBuild, construction } from "./construction.js";
import { report, mismatches, staticBench, endurance } from "./bench.js";
import { facts, orders, arrange } from "./facts.js";
import { bindHud } from "../firmware/hud.js";
import {
  sections,
  catalog,
  groups,
  fit,
  hardware,
  options,
  suits,
  byId,
} from "./parts.js";
import {
  quote,
  checkout,
  purchase,
  needsSetup,
  installedWear,
  unlimited,
} from "./store.js";
import { bindCoach, coachMarkup } from "../intelligence/flight-coach.js";
import { motorEditor } from "./rotors.js";
import { gpsEditor } from "../navigation.js";
import { editOSD } from "../firmware/layout.js";
import { firmwareMenu, featureTools } from "../tuning/chooser.js";
import {
  controller,
  restoreTune,
  tuneLabel,
  tuneKey,
  tuningExtension,
} from "../tuning/presets.js";
import { firmware, alternate, specs } from "./firmware.js";
import { flightMode, modeSettings, flightModes, modeHints } from "../flight-controls.js";
import { frames } from "../physics.js";
import { turntable } from "./preview.js";

import names from "./names.json" with { type: "json" };

const button = (key, text, selected = false, cls = "") =>
  `<button type="button" class="${cls}" data-step="${key}" aria-pressed="${selected}">${text}</button>`;
const money = (x) => x.toLocaleString("en-US") + " cr";
const picture = (id) =>
  id.endsWith("-off")
    ? '<div class="noPart" aria-hidden="true">∅</div>'
    : `<img src="/parts/${id}.webp" width="560" height="400" decoding="async" loading="lazy" alt="">`;
const required = [
  "frame",
  "motor",
  "prop",
  "pack",
  "fc",
  "esc",
  "vtx",
  "camera",
  "rx",
  "radio",
];
const keys = Object.keys(sections).filter(k => k !== "power");
const powerLabel = (x) => x.auto ? "Auto" : x.mw >= 1000 ? x.mw / 1000 + " W" : x.mw + " mW";
function card(id, name, detail, price, on, bars = [], warn = "") {
  return `<div class="partPhoto">${picture(id)}${on ? "<em>✓</em>" : ""}${warn ? "<i>" + warn + "</i>" : ""}</div><div class="partText"><strong>${name}</strong><span>${detail}</span>${
    bars.length ? '<dl>' + bars.map(([label, value, share]) =>
      `<div><dt>${label}</dt><dd>${value}</dd><u style="--share:${share.toFixed(3)}"></u></div>`).join("") + "</dl>" : ""
  }<small>${price}</small></div>`;
}
const notes = {
  Airframe: "The frame sets the prop size and the weight. Set materials in Construction.",
  Powertrain:
    "KV changes motor speed. More blades increase loading. Larger packs add mass.",
  Stack: "A stack fits both boards. Check both voltage ranges.",
  Video:
    "Match the camera to the transmitter for a clear picture. An action camera adds weight and drag.",
  Control:
    "Match receiver and radio protocols. Bluetooth mapping is independent.",
  Repairs: "Tap a damaged part to repair it immediately.",
};
// What the build does, next to the one you fly now.
const ability = new Map();
function measure(hw) {
  const key = Object.values(hw.p).map((x) => x.id).join() + JSON.stringify(hw.build.cfg);
  if (!ability.has(key)) {
    const bench = staticBench(hw), hover = endurance(hw);
    if (ability.size > 60) ability.clear();
    ability.set(key, [bench.blocked ? 0 : bench.ratio, hover?.minutes ?? 0, 100 * (0.5 * 1.225 * bench.drag * 144) / bench.weight]);
  }
  return ability.get(key);
}
function effectStrip(hw, before, unfinished) {
  if (unfinished) return "";
  const now = measure(hw), old = before ? measure(before) : now;
  return `<div class="effects">${[["Thrust to weight", "×", 1, 1], ["Hover time", " min", 1, 1], ["Wind push at 12 m/s", " %", 0, -1]]
    .map(([name, unit, digits, good], i) => {
      const gap = +(now[i] - old[i]).toFixed(digits);
      return `<div><small>${name}</small><b>${now[i].toFixed(digits)}${unit}</b>${gap ? `<em class="${gap * good > 0 ? "up" : "down"}">${gap > 0 ? "+" : ""}${gap}</em>` : ""}</div>`;
    }).join("")}</div>`;
}
// Shown above the last button, so it is read before the build is confirmed.
function fitWarning(hw) {
  const { parts, faults } = mismatches(hw);
  if (!parts.length && !faults.length) return "";
  const names = parts.map((x) => sections[x.k]);
  const which = names.length ? names.slice(0, 4).join(", ") + (names.length > 4 ? " +" + (names.length - 4) : "") : faults[0];
  return `<div class="fitWarning" role="alert"><b>⚠ Please check the specifications of the items for compatibility.</b><span>${which}</span></div>`;
}
const families = Object.keys(firmware);
export function garage({
  user,
  config,
  first,
  panel,
  save,
  initialFrame,
  repair = false,
}) {
  let preview,
    ledMode = config.ledMode ?? 0;
  function dispose() {
    preview?.dispose();
    preview = undefined;
  }
  function buy() {
    const { next, equipped } = purchase(user, { ...config, construction: build, ledMode }, parts);
    // Persist both records before showing the firmware chooser. An
    // interrupted first setup resumes at that chooser on the next launch.
    save(next, equipped, true);
    effect("reward");
    user = next;
    config = equipped;
    first = user.pending;
    resetFirmware();
    phase = first ? 2 : 3;
  }
  function resetFirmware() {
    family = config.altTune?.family || "bf";
    flashed = false;
    controlMode = flightMode(config);
  }
  function finishSetup() {
    const fitted =
      controller(config) === family ? config : restoreTune(config, family);
    save(
      { ...user, pending: false },
      {
        ...fitted,
        ...(controlMode === flightMode(config) && family === "bf"
          ? {}
          : modeSettings(controlMode)),
      },
    );
    dispose();
  }
  let group = repair ? "Repairs" : "Airframe",
    category = repair ? "repair" : "frame",
    phase = user.pending ? 2 : 0;
  const selection = (frame) =>
    user.parts?.frame === frame
      ? user.parts
      : user.models?.[frame] || { frame };
  let parts = fit(
      initialFrame
        ? selection(initialFrame)
        : user.parts || { frame: "frame-" + config.frame },
    ),
    picked = !!user.parts || !first;
  // A compatible suggestion is not a fitted component. Only the review
  // shortcut can fill the missing slots, and the receipt names those parts.
  const known = () =>
    user.parts?.frame === parts.frame || !!user.models?.[parts.frame];
  const initialSlots = () => new Set(known() ? keys : picked ? ["frame"] : []);
  let fittedSlots = initialSlots(),
    inspect = null;
  let matched=false, order="fit", build=cleanBuild(user.builds?.[parts.frame]);
  const drafts = new Map();
  let family, flashed, controlMode;
  resetFirmware();
  let message = "";
  const label = (k) => firmware[k];
  function draw(fittedKind = null) {
    const repairing = phase === 0 && group === "Repairs";
    const fitted = repairing && user.parts ? user.parts : parts;
    const hw = hardware(fitted,repairing?user.builds?.[fitted.frame]:build),
      { p } = hw,
      { cost, cart } = quote(user, parts),
      damage = user.parts ? quote(user, user.parts).damage : [];
    const pending = needsSetup(user);
    const groupsList = [
      ...Object.keys(groups),
      ...(user.parts ? ["Repairs"] : []),
    ];
    const editing = phase === 0 && !repairing;
    const slots = editing ? fittedSlots : new Set(keys);
    const missing = required.filter((k) => !fittedSlots.has(k));
    const grams = (editing && missing.length ? 0 : hw.build.extra) + keys.reduce((n, k) => n + (slots.has(k) ? p[k].g : 0), 0);
    const costNow = editing
      ? cart.reduce((n, x) => n + (slots.has(x.k) ? x.price : 0), 0)
      : cost;
    const currentItem = parts[category];
    const selected = byId.get(currentItem);
    const firstText = repairing
      ? "Repair bench"
      : !picked
        ? "Start with a frame"
        : "Build your quad";
    const compatible = (k) => {
      const recommended = options(k, parts);
      const list = matched ? recommended : [...recommended,...catalog[k].filter(x=>!recommended.includes(x))];
      // Board pairs always share their suffix, even with a nonstandard mount.
      if (k === "frame")
        list.sort(
          (a, b) =>
            a.diam - b.diam || a.design - b.design,
        );
      return list;
    };
    const original = user.parts && hardware(user.parts,user.builds?.[user.parts.frame]);
    const stat = (name, value, unit, previous) => {
      const delta = Math.round((value - previous) * 10) / 10;
      return `<div><small>${name}</small><b>${value} ${unit}</b>${delta ? `<em>${delta > 0 ? "+" : ""}${delta}</em>` : ""}</div>`;
    };
    const item =
      category === "stack"
        ? (() => {
            const index = compatible("fc").findIndex((x) => x.id === parts.fc);
            if (
              !slots.has("fc") ||
              !slots.has("esc") ||
              index < 0 || parts.fc.replace("fc-", "esc-") !== parts.esc
            )
              return null;
            return {
              id: "stack-" + catalog.fc.indexOf(p.fc),
              k: "stack",
              index: catalog.fc.indexOf(p.fc),
              name: p.fc.name + " · " + p.esc.current + " A",
            };
          })()
        : selected &&
            slots.has(category) &&
            !currentItem.endsWith("-off") &&
            !["frame", "shape", "paint", "power"].includes(category)
          ? selected
          : null;
    if (repairing) {
      if (!damage.some(d => d.item.id === inspect?.id)) inspect = null;
    } else if (!editing || !item) inspect = null;
    else if (inspect) inspect = item;
    const label3D = inspect?.name || p.frame.name;
    const side = !picked
      ? `<aside class="emptyBench"><div class="modelSlot"></div><div class="buildSummary"><h3>Choose a frame</h3><span>Your build starts here</span></div></aside>`
      : `<aside>
      <div class="previewRig"><div class="modelSlot"><div class="staticKit">${picture(inspect?.id || p.frame.id)}${
        inspect
          ? ""
          : keys
              .filter(
                (k) =>
                  slots.has(k) && k !== "frame" && !p[k].id.endsWith("-off"),
              )
              .map((k) => picture(p[k].id))
              .join("")
      }</div></div><i class="modelRuler" aria-hidden="true"></i>
      <div class="inspectInfo">${label3D}<small>Drag to rotate · Pinch to zoom</small></div>
      <div class="modelBar"><button class="resetModel" title="Fit to view" aria-label="Fit to view">↺</button><button class="scaleModel" title="Toggle same scale across sizes">Scale</button>${item && editing ? button("inspect", inspect ? "Quad" : "Part", !!inspect) : "<small>Drag to rotate</small>"}<button class="expandModel">Inspect</button></div></div>
      <div class="buildSummary"><h3>${label3D}</h3><span>${inspect ? inspect.details || "Stack" : p.frame.details + " · " + p.frame.span + " mm"}</span>
      ${effectStrip(hw, original, editing && missing.length)}
      <div class="shopStats">${stat(inspect ? "Quad mass" : "Mass", +grams.toFixed(1), "g", original ? +original.mass.toFixed(1) : undefined)}${editing && missing.length ? stat("Build", required.length - missing.length, "/ " + required.length) : stat("Motor", p.motor.kv, "KV", original?.p.motor.kv)}${slots.has("pack") ? stat(p.pack.cells + "S " + p.pack.chemistry, p.pack.capacity, "mAh", original?.p.pack.capacity) + stat("Cell resistance", p.pack.resistance, "mΩ", original?.p.pack.resistance) : ""}</div></div></aside>`;
    let stage = "",
      next = "",
      back = "";
    if (phase === 0) {
      const cat = repairing ? [] : [...groups[group], ...(group==="Airframe"?["build"]:[])];
      const tabs = groupsList
        .map((k) =>
          button(
            "group-" + k,
            k + (k === "Repairs" && damage.length ? " · " + damage.length : ""),
            group === k,
          ),
        )
        .join("");
      const sub = cat
        .map((k) =>
          button("category-" + k, sections[k] || (k==="build"?"Construction":"Stacks"), category === k),
        )
        .join("");
      let cards;
      if (group === "Repairs") {
        cards =
          damage
            .map(
              ({ item, price, wear }) =>
                '<div class="repairCard">' +
                button(
                  "repair-" + item.id,
                  `<div class="partPhoto">${picture(item.id)}</div><strong>${item.name}</strong><b>${money(price)}</b><span>${sections[item.k]} · ${Math.ceil(Math.max(...wear) * 100)}% damage</span><small>Repair ↗</small>`,
                  false,
                  "sku worn",
                ) +
                button(
                  "view-" + item.id,
                  inspect?.id === item.id ? "View quad" : "Inspect damage",
                  inspect?.id === item.id,
                  "inspectDamage",
                ) +
                "</div>",
            )
            .join("") || "<p>All fitted parts are healthy.</p>";
      } else if (category === "build") {
        cards = '<div class="buildOptions">'+Object.entries(construction).filter(([k])=>k!=="rings"||hw.base===4).map(([k,[label,...values]]) =>
          '<label>'+label+'<select data-build="'+k+'">'+values.map((name,i)=>
            '<option value="'+i+'" '+(build[k]===i?'selected':'')+'>'+name+'</option>').join("")+
          '</select></label>').join("")+'</div>';
      } else if (category === "stack") {
        cards = compatible("fc")
          .map((s, i) => {
            const pair = [s,byId.get(s.id.replace("fc-","esc-"))];
            return button(
              "stack-" + i,
              card(
                "stack-" + catalog.fc.indexOf(s),
                s.name + " · " + pair[1].current + " A",
                pair[1].details,
                money(
                  pair.reduce(
                    (a, x) => a + (user.owned.includes(x.id) ? 0 : x.price),
                    0,
                  ),
                ),
                pair.every((x) => slots.has(x.k) && parts[x.k] === x.id),
              ),
              pair.every((x) => slots.has(x.k) && parts[x.k] === x.id),
              "sku",
            );
          })
          .join("");
      } else {
        const shown = compatible(category).filter(
          (x) => category !== "pack" || x.chemistry === p.pack.chemistry);
        const suited = new Set(shown.filter((x) => suits(x, parts)));
        const peers = shown.filter((x) => suited.has(x));
        cards = arrange(shown, order, category)
          .map((x) => {
            const on = x === selected && slots.has(category);
            const detail =
              x.k === "frame" && !x.details.includes(x.cells + "S")
                ? x.cells + "S · " + x.details
                : x.details;
            const specs = x.k === "prop" ? detail.replace("polycarbonate", construction.blade[build.blade+1]) :
              x.k === "motor" ? detail + " · " + x.diam + "″ class" : detail;
            const price = user.owned.includes(x.id)
              ? "Owned"
              : x.price
                ? money(x.price)
                : "Free";
            return button(
              "pick-" + x.id,
              card(x.id, x.name, specs, price, on,
                x.id.endsWith("-off") ? [] : facts(x, suited.has(x) ? peers : shown),
                suited.has(x) ? "" : x.cells && x.base === hw.base ? "Other voltage" : "Other class"),
              on,
              suited.has(x) ? "sku" : "sku foreign",
            );
          })
          .join("");
      }
      const power = category === "vtx" && slots.has("vtx") && p.vtx.powers
        ? `<fieldset class="txSteps"><legend>What power should this VTX use?</legend>
           <div>${[byId.get("power-auto"), ...p.vtx.powers.map(mw => byId.get("power-" + mw))]
             .map(x => button("output-" + x.id, powerLabel(x), x.id === parts.power)).join("")}</div>
           <small>${p.vtx.name} · Auto uses ${Math.min(...p.vtx.powers)} mW${config.extensions?.[family]?.video ? " · Firmware controls output in flight" : ""}</small></fieldset>` : "";
      const effects =
        category === "led" && p.led.color
          ? `<h3>Light pattern</h3><div class="shopSub">${["Static", "Flash", "Sequence", "Rainbow"].map((name, i) => button("pattern-" + i, name, ledMode === i)).join("")}</div>`
          : "";
      const packs =
        category === "pack"
          ? `<div class="shopSub chemistry">${["LiPo", "LiHV", "Li-ion"].map((k) => button("chem-" + k, k, p.pack.chemistry === k)).join("")}</div>`
          : "";
      const filter = !repairing && category !== "frame" && category !== "build"
        ? button("filter",matched ? "Only what fits ✓" : "Only what fits",matched,"matchFilter") : "";
      const sorter = repairing || ["build", "stack", "fc", "esc", "shape", "paint", "led", "radio"].includes(category) ? "" :
        `<label class="sorter"><span>Sort</span><select data-order>${Object.entries(orders).map(([k, [name]]) =>
          `<option value="${k}" ${order === k ? "selected" : ""}>${name}</option>`).join("")}</select></label>`;
      stage = `<div class="shopTabs">${tabs}</div><div class="shopRow"><div class="shopSub">${sub}</div><div class="shopTools">${filter}${sorter}</div></div>${packs}${effects}${power}<p>${packs ? (p.pack.chemistry === "LiHV" ? "Charged to 4.35 V per cell. More punch at the start." : p.pack.chemistry === "Li-ion" ? "Extra capacity, more voltage sag under load." : "Lower resistance for stronger throttle bursts.") : notes[group]}</p><div class="skuGrid">${cards}</div>`;
      if(editing && picked && !missing.length) stage += report(hw);
      next = repairing
        ? repair
          ? "Done"
          : "Back to parts"
        : picked && missing.length
          ? "Fill & review →"
          : "Review build →";
      if (editing && picked && missing.length)
        stage += `<div class="pendingSlots">${missing.map((k) => button("category-" + k, "+ " + sections[k])).join("")}</div>`;
    } else if (phase === 1) {
      stage = report(hw) + `<h3>Fitted parts</h3><p>${cart.length} new items. ${missing.length ? "Matched " + missing.length + " remaining slots. " : ""}Tap a part to change it.</p><div class="receipt">${Object.entries(
        p,
      )
        .filter(([k]) => k !== "power")
        .map(([k, x]) =>
          button(
            "category-" + k,
            `<small>${sections[k]}${missing.includes(k) ? " · Auto" : ""}</small><span>${x.name}${k === "vtx" && x.powers ? " · " + powerLabel(p.power) : ""}</span><b>${user.owned.includes(x.id) ? "Owned" : money(x.price)}</b>`,
          ),
        )
        .join("")}</div>`;
      if (damage.length)
        stage += button("group-Repairs", "Review repairs · " + damage.length);
      stage += `<p>${pending ? "Next up · Set up your new flight controller." : "Your current controller settings will be preserved."}</p>`;
      next = cart.length ? "Buy & equip" : "Equip";
      back = "Edit parts";
    } else if (phase === 2) {
      stage = `<h3>Virtual firmware</h3><p>Select the flight controller model for your ${p.fc.name}. This only changes the simulation. No hardware connection.</p><div class="fwList">${families.map((k, i) => button("fw-" + k, `<strong>${label(k)}</strong><span>${["Rate profiles, PID Tuning, gyro filters and mixer", "Multicopter PID gains, control derivative and rates", "Rate loops, Acro response and Stabilize"][i]}</span>`, k === family, "sku")).join("")}</div><p>${flashed ? "✓ Virtual flash complete · " + label(family) : "Game approximations · You can change firmware later."}</p>`;
      stage += `<div class="shopSub">${flightModes.map((name, i) => button("mode-" + i, name, controlMode === i)).join("")}</div><p>${modeHints[controlMode]} · ${damage.length ? "Damaged parts on board" : "No outstanding repairs"}</p>`;
      if (family === "ap")
        stage +=
          "<p>New Copter builds use a game preset for compact frames. Response test compares it with stock gains.</p>";
      next = flashed ? "Equip & finish" : "Flash virtually";
      back = first ? "" : "Cancel";
    } else if (phase === 3) {
      stage = `<h3>Parts equipped</h3><p>${p.fc.name} · ${config.altTune || config.bf ? label(family) : "TrueQuad"}</p><p>Ready to fly. Your controller settings are saved.</p>`;
      next = "Done";
    }
    const title = [
      (repairing ? "Warehouse  /  " : "01  /  ") + firstText,
      "02  /  Parts review",
      "03  /  Firmware",
      "Workshop  /  Ready",
    ][phase];
    panel(
      title,
      `<section id="shop"><div class="shopHeader"><span>TRUEQUAD  /  WORKSHOP</span><b>${unlimited ? "∞ Unlimited credits" : money(user.credits)}</b></div><div class="shopGrid">${side}<div class="shopBody">${stage}</div></div>${phase === 1 ? fitWarning(hw) : ""}<footer><div><b>${repairing ? damage.length + " damaged" : phase >= 2 ? "✓ Equipped" : money(costNow)}</b><small>${unlimited ? "Free during development" : cost > user.credits ? "Over budget" : money(user.credits - cost) + " left"}</small></div>${back ? button("back", back) : ""}${button("next", next, false, "buy")}</footer><output role="status">${message || "Virtual parts · Mismatches affect flight"}</output></section>`,
      () => {
        if (first) draw();
        else dispose();
      },
      true,
    );
    const root = document.getElementById("shop"),
      dialog = root.closest("dialog");
    dialog.classList.add("workshop");
    try {
      if (!picked) {
        for (const n of root.querySelectorAll("[data-step]"))
          if (
            !n.dataset.step.startsWith("pick-frame-") &&
            !["group-Airframe", "category-frame"].includes(n.dataset.step)
          )
            n.disabled = true;
      }
      if (picked && preview === undefined) preview = turntable();
      const wear = installedWear({ parts: fitted, wear: user.wear });
      if (picked)
        preview?.mount(
          root.querySelector(".previewRig"),
          hw,
          wear,
          ledMode,
          slots,
          inspect, repairing ? damage : [], fittedKind, config,
        );
    } catch (err) {
      console.warn("3D shop preview unavailable", err);
      dispose();
      preview = null;
    }

    if (first) dialog.querySelector('[data-act="close"]').hidden = true;
    root.querySelector('[data-step="next"]').disabled =
      !picked || (!unlimited && cost > user.credits);
    root.onchange=e=>{
      if (e.target.matches("[data-order]")) {
        order = orders[e.target.value] ? e.target.value : "fit";
        return draw();
      }
      const key=e.target.dataset.build;
      if(!Object.hasOwn(construction,key))return;
      build=cleanBuild({...build,[key]:+e.target.value});
      const offset=root.querySelector(".shopBody").scrollTop;
      draw();
      document.querySelector("#shop .shopBody").scrollTop=offset;
      document.querySelector('#shop [data-build="'+key+'"]')?.focus({preventScroll:true});
    };
    root.onclick = (e) => {
      const btn = e.target.closest("[data-step]");
      if (!btn) return;
      const scroll = root.querySelector(".shopBody").scrollTop;
      const tabOffset = root.querySelector(".shopTabs")?.scrollLeft ?? 0;
      const subOffset = root.querySelector(".shopSub")?.scrollLeft ?? 0;
      message = "";
      const [act, ...rest] = btn.dataset.step.split("-"),
        key = rest.join("-");
      if (act === "view" && repairing) {
        inspect = inspect?.id === key ? null : damage.find(d => d.item.id === key)?.item;
      } else if (act === "inspect") inspect = inspect ? null : item;
      else if (!["pick", "chem", "stack", "pattern", "output"].includes(act))
        inspect = null;
      if (act === "filter") matched=!matched;
      if (act === "group") {
        phase = 0;
        group = key;
        category = groups[group]?.[0] || "repair";
      }
      if (act === "category") {
        phase = 0;
        category = key;
        group = key==="build" ? "Airframe" : groupsList.find((k) => groups[k]?.includes(key));
      }
      if (act === "output" && category === "vtx" && p.vtx.powers) {
        parts = fit({...parts, power: key});
      }
      if (act === "pick") {
        const before = parts;
        if (category === "frame") {
          if (picked) drafts.set(before.frame, { parts, slots: fittedSlots, build });
          picked = true;
          const old = drafts.get(key);
          parts = old?.parts ?? fit(selection(key));
          build = old?.build ?? cleanBuild(user.builds?.[key]);
          fittedSlots = old?.slots ?? initialSlots();
        } else {
          const draft = { ...parts, [category]: key };
          // Refresh suggestions only. Preserve already installed components.
          for(const k of ["camera","radio"])
            if(k!==category && !fittedSlots.has(k)) delete draft[k];
          if (category === "vtx" && key !== before.vtx) draft.power = "power-auto";
          parts = fit(draft);
          fittedSlots.add(category);
          if (category === "radio") inspect = byId.get(key);
          const also = keys.filter(
            (k) =>
              k !== category && before[k] !== parts[k] && fittedSlots.has(k),
          );
          if (also.length)
            message = "Matched " + also.map((k) => sections[k]).join(", ");
        }
        effect(category === "pack" ? "power" : "socket");
        if (before.fc !== parts.fc) flashed = false;
      }

      if (act === "chem" && p.pack.chemistry !== key) {
        fittedSlots.add("pack");
        parts = fit({
          ...parts,
          pack: (options("pack",parts).find(x=>x.chemistry===key) ?? catalog.pack.find(x=>x.chemistry===key)).id,
        });
      }
      if (act === "pattern") ledMode = Number(key);
      if (act === "stack") {
        fittedSlots.add("fc").add("esc");
        parts = fit({
          ...parts,
          fc: compatible("fc")[key].id,
          esc: compatible("fc")[key].id.replace("fc-", "esc-"),
        });
        flashed = false;
      }
      if (
        act === "repair" &&
        repairing &&
        damage.some((d) => d.item.id === key)
      ) {
        try {
          // Only the equipped aircraft is repaired. Never buy the unsaved draft.
          const next = checkout(user, user.parts, [key]);
          const restored = { ...config, wear: installedWear(next) };
          save(next, restored, true);
          effect("repair");
          user = next;
          config = restored;
          message = "✓ Repaired · " + byId.get(key).name;
        } catch (err) {
          root.querySelector("output").textContent = err.message;
          return;
        }
      }
      if (act === "fw" && family !== key) {
        family = key;
        flashed = false;
      }
      if (act === "mode") controlMode = +key;
      if (act === "back") {
        if (phase === 2) {
          resetFirmware();
          phase = 3;
        } else phase--;
      }
      if (act === "next") {
        try {
          if (repairing) {
            if (repair) {
              root
                .closest("dialog")
                .querySelector('[data-act="close"]')
                .click();
              return;
            }
            group = "Airframe";
            category = "frame";
          } else if (phase === 1) buy();
          else if (phase === 0) phase = 1;
          else if (phase === 3) {
            dispose();
            root.closest("dialog").querySelector('[data-act="close"]').click();
            return;
          } else if (!flashed) {
            flashed = true;
            effect("power");
            message = "✓ Virtual flash complete · " + label(family);
          } else {
            finishSetup();
            return;
          }
        } catch (err) {
          root.querySelector("output").textContent = err.message;
          return;
        }
      }
      const motion = act === "pick" ? category : act === "stack" ? "stack" :
        act === "chem" ? "pack" : act === "pattern" ? "led" : null;
      draw(motion && !parts[motion]?.endsWith("-off") ? motion : null);
      if ((act === "pick" && category === "vtx") || act === "output") {
        const prompt = document.querySelector("#shop .txSteps");
        if (prompt) {
          prompt.scrollIntoView?.({block:"nearest"});
          prompt.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
          return;
        }
      }
      if (phase === 0) {
        const tabs = document.querySelector("#shop .shopTabs"),
          sub = document.querySelector("#shop .shopSub");
        tabs.scrollLeft = tabOffset;
        sub.scrollLeft = subOffset;
        for (const row of [tabs, sub]) {
          const active = row.querySelector('[aria-pressed="true"]');
          if (active && row.scrollWidth > row.clientWidth)
            row.scrollLeft =
              active.offsetLeft -
              row.offsetLeft -
              (row.clientWidth - active.offsetWidth) / 2;
        }
      }
      if (
        ["pick", "view", "inspect", "stack", "repair", "level", "acro", "fw"].includes(
          act,
        ) ||
        (act === "next" && phase === 2 && flashed)
      )
        document.querySelector("#shop .shopBody").scrollTop = scroll;
    };
  }
  draw();
}
function numeric(k, v, { min, max, step, unit = "", options }) {
  if (options)
    return `<label>${k}<select aria-label="${k}" data-gain="${k}">${options.map((label, i) => `<option value="${i}" ${i === v ? "selected" : ""}>${label}</option>`).join("")}</select></label>`;
  return `<label>${k}<input type="number" required value="${v}" min="${min}" max="${max}" step="${step}" data-gain="${k}"><small>${unit}</small></label>`;
}
import { panelFor } from "../firmware/panel.js";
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
    editableOnly = true;
  let selectedMode = flightMode(config);
  const pages = ap
    ? ["Extended Tuning", "Acro", "Filters", "Full Parameter List"]
    : ["PID gains", "Rates & Expo", "Filters", "Settings"];
  pages.splice(3, 0, "GPS", "OSD");
  pages.push("Motors","Virtual systems");
  function matrix() {
    const axes = ["Roll", "Pitch", "Yaw"];
    const headers = ["P", "I", "D", "CD"];
    return `<fieldset class="inavGains"><legend>Multirotor PID gains</legend><table><thead><tr><th>Axis</th>${headers.map((k) => `<th>${k}</th>`).join("")}</tr></thead><tbody>${axes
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
      )}</tbody></table><small>P corrects error, I accumulates it, D damps motion and CD responds to changes in the command.</small></fieldset>`;
  }
  function draw() {
    const search = group === pages[5];
    const items = Object.values(registry).filter((x) =>
      group === pages[0] ? !pages.includes(x.group) : x.group === group,
    );
    const groups = [...new Set(items.map((x) => x.group))];
    panel(
      (byId.get(config.parts?.frame)?.name ?? frames[config.frame].name) +
        " · " +
        firmware[family],
      `<section id="altSettings" class="${family}"><header>${firmwareMenu(family)}</header>${coachMarkup(draft, issue)}<nav class="shopTabs" aria-label="Firmware settings">${pages.map((k) => button(k, k, group === k)).join("")}</nav><main>${
        group === "GPS" || group === "OSD"
          ? featureTools(group, draft) + ext.markup([group])
          : group === "Virtual systems"
            ? ext.markup("other")
            : search
              ? '<input id="firmwareSearch" type="search" placeholder="Find parameter" aria-label="Find parameter"><label>Simulated settings only<input id="editableOnly" type="checkbox"></label><div id="indexResults"></div>'
              : (group === "Motors" ? featureTools(group, draft) + ext.markup([group]) : "") +
                (!ap && group === pages[0]
                  ? matrix() +
                    `<label>Flight mode<select id="inavMode">${flightModes.map((name, i) => `<option value="${i}" ${selectedMode === i ? "selected" : ""}>${name}</option>`).join("")}</select></label>`
                  : "") +
                groups
                  .filter((g) => ap || !["Roll", "Pitch", "Yaw"].includes(g))
                  .map(
                    (g) =>
                      `<fieldset><legend>${g}</legend>${items
                        .filter((x) => x.group === g)
                        .map((x) => numeric(x.k, values[x.k], x))
                        .join("")}</fieldset>`,
                  )
                  .join("")
      }</main><footer><span id="presetState">${tuneLabel(draft)}</span>${button("restoreTune", "Reset tune")}${button("save", onboarding ? "Save & equip" : ap ? "Write Params" : "Save and Reboot", false, "buy")}</footer><output role="status">Virtual tune · ${Object.keys(registry).length + Object.keys(ext.fields).length - Number(ap)} approximated controls</output></section>`,
      back,
      true,
    );
    const root = document.getElementById("altSettings");
    const activeTab = root.querySelector("nav [aria-pressed=true]");
    activeTab?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    root.closest("dialog").classList.add("workshop");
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
          draw();
        });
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
        `<p>${rows.length} matches · showing up to 60</p>` +
        rows
          .slice(0, 60)
          .map((k) =>
            registry[k]
              ? numeric(k, values[k], registry[k])
              : ext.fields[k]
                ? ext.field(k)
                : `<div>${k}<small>Reference only</small></div>`,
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
      const k = el.dataset.gain;
      if (Object.hasOwn(registry, k) && el.validity.valid) {
        if (values[k] !== +el.value && tuneKey(family, k)) manual();
        values[k] = +el.value;
      }
    };
    root.onclick = (e) => {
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
