import {
  sections,
  groups,
  fit,
  hardware,
  options,
  stacks,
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
import { gpsEditor } from "../navigation.js";
import { editOSD } from "../firmware/layout.js";
import { firmwareMenu } from "../tuning/chooser.js";
import {
  controller,
  restoreTune,
  tuneLabel,
  tuneKey,
  tuningExtension,
} from "../tuning/presets.js";
import { firmware, alternate, specs } from "./firmware.js";
import { flightMode, modeSettings, flightModes } from "../flight-controls.js";
import { frames } from "../physics.js";
import { turntable } from "./preview.js";

import names from "./names.json" with { type: "json" };

const button = (key, text, selected = false, cls = "") =>
  `<button type="button" class="${cls}" data-step="${key}" aria-pressed="${selected}">${text}</button>`;
const money = (x) => x.toLocaleString("en-US") + " cr";
function paint(c) {
  return "#" + c.toString(16).padStart(6, "0");
}
function drawing({ p, frame }) {
  const a = frame.aspect,
    z = Math.sqrt(2 - a ** 2),
    arms = [];
  const color = paint(frame.accent),
    led = frame.led ? paint(frame.led) : "#3f5066";
  for (const x of [-1, 1])
    for (const y of [-1, 1]) {
      const X = x * 62 * (a - frame.sweep * y),
        Y = y * 62 * z;
      const blades = Array.from(
        { length: p.prop.blades },
        (_, j) =>
          `<path transform="rotate(${(j * 360) / p.prop.blades})" d="M0 0Q-17 -38 4 -52L11 -49Q13 -26 0 0" fill="${color}" stroke="#ffffff88" />`,
      ).join("");
      arms.push(
        `<path d="M0 0L${X} ${Y}" stroke="#667589" stroke-width="17"/><path d="M0 0L${X} ${Y}" stroke="#202936" stroke-width="13"/><g transform="translate(${X} ${Y})"><circle r="55" fill="none" stroke="#7998ab" stroke-width="${[1, 3].includes(p.frame.base) ? 6 : 0}" opacity=".75"/><circle r="15" fill="#111821" stroke="${led}" stroke-width="3"/>${blades}<circle r="6" fill="#9eacb8" stroke="#10171e" stroke-width="3"/></g>`,
      );
    }
  return `<svg class="drawing" viewBox="-132 -132 264 264" role="img" aria-label="Assembled quad from above"><g transform="rotate(12) scale(.94)">${arms.join("")}<rect x="-24" y="-53" width="48" height="109" rx="11" fill="#3e4854" stroke="#87949f"/><rect x="-19" y="-35" width="38" height="72" rx="6" fill="#11171f" stroke="#7a8b99"/><path d="M-22 -24H22M-22 24H22" stroke="${color}" stroke-width="9"/><path d="M-8 6L0 -8L8 6" fill="none" stroke="#f5faff" stroke-width="4"/><rect x="-11" y="-63" width="22" height="12" rx="3" fill="#68c8ef" stroke="#111" stroke-width="4"/>${p.gps.g ? '<rect x="-10" y="44" width="20" height="20" rx="3" fill="#f9d281"/>' : ""}</g></svg>`;
}
const notes = {
  Airframe: "Choose a frame to fit compatible sizes. Ducts require True X.",
  Powertrain:
    "KV changes motor speed. More blades increase loading. Larger packs add mass.",
  Stack: "A stack fits both boards. Mix compatible controllers and ESCs below.",
  Video:
    "Choosing a link fits its camera family. Higher analog power costs battery life.",
  Control:
    "Changing receivers matches the simulated radio link. Your Bluetooth mapping stays intact.",
  Repairs: "Tap a damaged part to repair it immediately.",
};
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
    const { next, equipped } = purchase(user, { ...config, ledMode }, parts);
    // Persist both records before showing the firmware chooser. An
    // interrupted first setup resumes at that chooser on the next launch.
    save(next, equipped, true);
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
  let family, flashed, controlMode;
  resetFirmware();
  let message = "";
  const label = (k) => firmware[k];
  function draw() {
    const repairing = phase === 0 && group === "Repairs";
    const fitted = repairing && user.parts ? user.parts : parts;
    const hw = hardware(fitted),
      { p } = hw,
      { cost, cart } = quote(user, parts),
      damage = user.parts ? quote(user, user.parts).damage : [];
    const pending = needsSetup(user);
    const groupsList = [
      ...Object.keys(groups),
      ...(user.parts ? ["Repairs"] : []),
    ];
    const currentItem = parts[category];
    const selected = byId.get(currentItem);
    const firstText = repairing
      ? "Repair bench"
      : first && !picked
        ? "Start with a frame"
        : "Build your quad";
    const compatible = (k) => options(k, parts);
    const original = user.parts && hardware(user.parts);
    const stat = (name, value, unit, previous) => {
      const delta = Math.round((value - previous) * 10) / 10;
      return `<div><small>${name}</small><b>${value} ${unit}</b>${delta ? `<em>${delta > 0 ? "+" : ""}${delta}</em>` : ""}</div>`;
    };
    const side = `<aside>
      <div class="previewRig"><div class="modelSlot">${drawing(hw)}</div><i class="modelRuler" aria-hidden="true"></i>
      <div class="inspectInfo">${p.frame.name} · ${frames[hw.base].span} mm wheelbase<small>Drag to rotate · Pinch to zoom</small></div>
      <div class="modelBar"><button class="resetModel" title="Fit to view" aria-label="Fit to view">↺</button><button class="scaleModel" title="Toggle same scale across sizes">Scale</button><small>Drag to rotate</small><button class="expandModel">Inspect</button></div></div>
      <div class="buildSummary"><h3>${p.frame.name}</h3><span>${p.frame.details} · ${frames[hw.base].span} mm</span>
      <div class="shopStats">${stat("All-up", +hw.mass.toFixed(1), "g", original ? +original.mass.toFixed(1) : undefined)}${stat("Motor", p.motor.kv, "KV", original?.p.motor.kv)}${stat(p.pack.chemistry, p.pack.capacity, "mAh", original?.p.pack.capacity)}${stat("Cell resistance", p.pack.resistance, "mΩ", original?.p.pack.resistance)}</div></div></aside>`;
    let stage = "",
      next = "",
      back = "";
    if (phase === 0) {
      const cat = group === "Repairs" ? [] : groups[group];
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
          button("category-" + k, sections[k] || "Stacks", category === k),
        )
        .join("");
      let cards;
      if (group === "Repairs") {
        cards =
          damage
            .map(({ item, price, wear }) =>
              button(
                "repair-" + item.id,
                `<strong>${item.name}</strong><b>${money(price)}</b><span>${sections[item.k]} · ${Math.ceil(Math.max(...wear) * 100)}% damage</span><small>Repair ↗</small>`,
                false,
                "sku worn",
              ),
            )
            .join("") || "<p>All fitted parts are healthy.</p>";
      } else if (category === "stack") {
        cards = stacks
          .map((s, i) => {
            const pair = ["fc", "esc"].map((k) => compatible(k)[i]);
            return button(
              "stack-" + i,
              `<strong>${s}</strong><b>${money(pair.reduce((a, x) => a + (user.owned.includes(x.id) ? 0 : x.price), 0))}</b><span>${pair[0].name} + ${pair[1].name}</span>`,
              pair.every((x) => parts[x.k] === x.id),
              "sku",
            );
          })
          .join("");
      } else {
        cards = compatible(category)
          .filter(
            (x) => category !== "pack" || x.chemistry === p.pack.chemistry,
          )
          .map((x) => {
            const on = x === selected && (category !== "frame" || picked);
            const swatch = x.color
              ? `<i style="background:${paint(x.color)}"></i>`
              : "";
            return button(
              "pick-" + x.id,
              `<strong>${swatch}${x.name}</strong><b>${user.owned.includes(x.id) ? "Owned" : x.price ? money(x.price) : "Free"}</b><span>${x.details}</span><small>${x.g ? +x.g.toFixed(1) + " g · " : ""}${on ? "✓ Fitted" : "Select"}</small>`,
              on,
              "sku",
            );
          })
          .join("");
      }
      const effects =
        category === "led" && p.led.color
          ? `<h3>Light pattern</h3><div class="shopSub">${["Static", "Flash", "Sequence", "Rainbow"].map((name, i) => button("pattern-" + i, name, ledMode === i)).join("")}</div>`
          : "";
      const packs =
        category === "pack"
          ? `<div class="shopSub chemistry">${["LiPo", "Li-ion"].map((k) => button("chem-" + k, k, p.pack.chemistry === k)).join("")}</div>`
          : "";
      stage = `<div class="shopTabs">${tabs}</div><div class="shopSub">${sub}</div>${packs}${effects}<p>${packs ? (p.pack.chemistry === "Li-ion" ? "Extra capacity, more voltage sag under load." : "Lower resistance for stronger throttle bursts.") : notes[group]}</p><div class="skuGrid">${cards}</div>`;
      next = repairing ? (repair ? "Done" : "Back to parts") : "Review build →";
    } else if (phase === 1) {
      stage = `<h3>Fitted parts</h3><p>${cart.length} new items. Tap a part to change it.</p><div class="receipt">${Object.entries(
        p,
      )
        .map(([k, x]) =>
          button(
            "category-" + k,
            `<small>${sections[k]}</small><span>${x.name}</span><b>${user.owned.includes(x.id) ? "Owned" : money(x.price)}</b>`,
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
      stage += `<div class="shopSub">${flightModes.map((name, i) => button(name.toLowerCase(), name, controlMode === i)).join("")}</div><p>${["Rate commands with manual throttle", "Self-leveling with climb assistance", "Level near center, manual throttle"][controlMode]} · ${damage.length ? "Damaged parts on board" : "No outstanding repairs"}</p>`;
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
      `<section id="shop"><div class="shopHeader"><span>TRUEQUAD  /  WORKSHOP</span><b>${unlimited ? "∞ Unlimited credits" : money(user.credits)}</b></div><div class="shopGrid">${side}<div class="shopBody">${stage}</div></div><footer><div><b>${repairing ? damage.length + " damaged" : phase >= 2 ? "✓ Equipped" : money(cost)}</b><small>${unlimited ? "Free during development" : cost > user.credits ? "Over budget" : money(user.credits - cost) + " left"}</small></div>${back ? button("back", back) : ""}${button("next", next, false, "buy")}</footer><output role="status">${message || "Virtual parts and prices · Compatible options only"}</output></section>`,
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
      if (preview === undefined) preview = turntable();
      const wear = installedWear({ parts: fitted, wear: user.wear });
      preview?.mount(root.querySelector(".previewRig"), hw, wear, ledMode);
    } catch (err) {
      console.warn("3D shop preview unavailable", err);
      dispose();
      preview = null;
    }

    if (first) dialog.querySelector('[data-act="close"]').hidden = true;
    root.querySelector('[data-step="next"]').disabled =
      !picked || (!unlimited && cost > user.credits);
    root.onclick = (e) => {
      const btn = e.target.closest("[data-step]");
      if (!btn) return;
      const scroll = root.querySelector(".shopBody").scrollTop;
      message = "";
      const [act, ...rest] = btn.dataset.step.split("-"),
        key = rest.join("-");
      if (act === "group") {
        phase = 0;
        group = key;
        category = groups[group]?.[0] || "repair";
      }
      if (act === "category") {
        phase = 0;
        category = key;
        group = groupsList.find((k) => groups[k]?.includes(key));
      }
      if (act === "pick") {
        const before = parts;
        parts = fit(
          category === "frame" && before.frame !== key
            ? selection(key)
            : { ...parts, [category]: key },
        );
        if (category === "frame") picked = true;
        const also = Object.keys(parts).filter(
          (k) => k !== category && before[k] !== parts[k],
        );
        if (also.length)
          message = "Matched " + also.map((k) => sections[k]).join(", ");
        if (before.fc !== parts.fc) flashed = false;
      }
      if (act === "chem" && p.pack.chemistry !== key)
        parts = fit({
          ...parts,
          pack: compatible("pack").find((x) => x.chemistry === key).id,
        });
      if (act === "pattern") ledMode = Number(key);
      if (act === "stack") {
        parts = fit({
          ...parts,
          fc: compatible("fc")[key].id,
          esc: compatible("esc")[key].id,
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
      if (["acro", "level", "horizon"].includes(act))
        controlMode = ["acro", "level", "horizon"].indexOf(act);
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
      draw();
      if (
        ["pick", "stack", "repair", "level", "acro", "fw"].includes(act) ||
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
  let draft = config;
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
  pages.push("Virtual systems");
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
    const search = group === pages[3];
    const items = Object.values(registry).filter((x) =>
      group === pages[0] ? !pages.includes(x.group) : x.group === group,
    );
    const groups = [...new Set(items.map((x) => x.group))];
    panel(
      frames[config.frame].name + " · " + firmware[family],
      `<section id="altSettings" class="${family}"><header>${firmwareMenu(family)}<button id="gpsSetup">GPS</button><button id="editOSD">OSD</button></header>${coachMarkup(draft, issue)}<nav class="shopTabs" aria-label="Firmware settings">${pages.map((k) => button(k, k, group === k)).join("")}</nav><main>${
        group === pages[4]
          ? ext.markup()
          : search
            ? '<input id="firmwareSearch" type="search" placeholder="Find parameter" aria-label="Find parameter"><label>Simulated settings only<input id="editableOnly" type="checkbox"></label><div id="indexResults"></div>'
            : (!ap && group === pages[0]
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
    root.closest("dialog").classList.add("workshop");
    bindCoach(root, draft, issue);
    root.querySelector("#modelTune").onchange = (e) =>
      changeFirmware(e.target.value === "0" ? "basic" : e.target.value, {
        ...draft,
        ...modeSettings(selectedMode),
        altTune: alternate(family, values),
        extensions: ext.draft,
      });
    root.querySelector("#gpsSetup").onclick = () =>
      gpsEditor(draft, (navigation) => (draft = { ...draft, navigation }));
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
