import {
  flightMode,
  flightModes,
  modeSettings,
  stickLayout,
} from "../flight-controls.js";
import {
  createElement,
  Gauge,
  Radio,
  Fan,
  Settings,
  Cpu,
  ShieldAlert,
  Battery,
  Monitor,
  RadioTower,
  ToggleRight,
  MapPin,
  Database,
  ChartLine,
  FileText,
  Search,
  SlidersHorizontal,
  Terminal,
  Gamepad2,
  Drone,
  Funnel,
} from "lucide";
import "@fontsource-variable/open-sans";
import "./editor.css";
import { controls, fields, switches } from "../settings.js";
import { layouts, curves, layoutDescription } from "../sticks.js";
import {
  current,
  versions,
  reference,
  slots,
  profile,
  selected,
  writeBank,
  update,
  basicKeys,
} from "./profile.js";
import {
  esc,
  t,
  box,
  options,
  help,
  field,
  factor,
  pid,
  rates,
  filters,
  receiver,
  previews,
  title,
} from "./fields.js";
import modern from "./2026.12.2-catalog.json" with { type: "json" };
import app from "./app.json" with { type: "json" };
const appTabs = {
  auxiliary: "tabAuxiliary",
  configuration: "tabConfiguration",
  failsafe: "tabFailsafe",
  gps: "tabGPS",
  logging: "tabLogging",
  motors: "tabMotorTesting",
  onboard_logging: "tabOnboardLogging",
  osd: "tabOsd",
  pid_tuning: "tabPidTuning",
  power: "tabPower",
  receiver: "tabReceiver",
  sensors: "tabSensorConfig",
  vtx: "tabVtx",
  firmware_flasher: "tabFirmwareFlasher",
  Options: "tabOptions",
  "Blackbox viewer": "tabBlackboxViewer",
};
const catalogs = { [current]: modern };
import { panelFor } from "../firmware/panel.js";
const tabs = {
  systems: "Virtual systems",
  controller: "Controller settings",
  quad: "Quad tuning",
  sensors: t("tabSensorConfig"),
  configuration: t("tabConfiguration"),
  power: t("tabPower"),
  failsafe: t("tabFailsafe"),
  pid: t("tabPidTuning"),
  receiver: t("tabReceiver"),
  auxiliary: t("tabAuxiliary"),
  gps: t("tabGPS"),
  motors: t("tabMotorTesting"),
  osd: t("tabOsd"),
  vtx: t("tabVtx"),
  logging: t("tabLogging"),
  onboard_logging: t("tabOnboardLogging"),
  "Blackbox viewer": t("tabBlackboxViewer"),
  cli: t("tabCLI"),
  Options: t("tabOptions"),
  catalog: "Search settings",
};
const simulatedPanels = {
  sensors: [
    "acc_lpf_hz",
    "acc_trim_roll",
    "acc_trim_pitch",
    "align_board_roll",
    "align_board_pitch",
    "align_board_yaw",
  ],
  configuration: ["pid_process_denom", "airmode_start_throttle_percent"],
  motors: ["dshot_bidir", "motor_poles", "motor_kv", "dyn_idle_min_rpm"],
  power: [
    "use_cbat_alerts",
    "cbat_alert_percent",
    "bat_capacity",
    "force_battery_cell_count",
    "vbat_scale",
    "vbat_divider",
    "vbat_multiplier",
    "vbat_max_cell_voltage",
    "vbat_warning_cell_voltage",
    "vbat_min_cell_voltage",
    "use_vbat_alerts",
    "vbat_cutoff_percent",
  ],
};
const icons = {
  controller: Gamepad2,
  quad: Drone,
  systems: Settings,
  sensors: Cpu,
  configuration: Settings,
  power: Battery,
  failsafe: ShieldAlert,
  pid: Gauge,
  receiver: Radio,
  auxiliary: ToggleRight,
  gps: MapPin,
  motors: Fan,
  osd: Monitor,
  vtx: RadioTower,
  logging: FileText,
  onboard_logging: Database,
  "Blackbox viewer": ChartLine,
  cli: Terminal,
  Options: SlidersHorizontal,
  catalog: Search,
  rates: Gauge,
  filter: Funnel,
};
const escButton = (id, name, active = false) =>
  '<button data-page="' +
  id +
  '" aria-pressed="' +
  active +
  '">' +
  createElement(icons[id], { width: 16, height: 16, "stroke-width": 1.8 })
    .outerHTML +
  esc(name) +
  "</button>";
const list = (id, label, items, val) =>
  "<label>" +
  esc(label) +
  ' <select id="' +
  id +
  '">' +
  options(items, val) +
  "</select></label>";
const inputSel = (id, label, items, val) =>
  list(
    id,
    label,
    items.map((x, i) => [i, x.join(" · ")]),
    val,
  );
const localRow = (o, [key, name, unit, , min, max, desc]) =>
  '<div class="localRow"><label>' +
  esc(name) +
  " <small>" +
  esc(unit) +
  '</small><input type="number" min="' +
  min +
  '" max="' +
  max +
  '" aria-label="' +
  key +
  '" data-local="' +
  key +
  '" value="' +
  o[key] +
  '"></label><input type="range" aria-label="' +
  esc(name) +
  '" data-local="' +
  key +
  '" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  o[key] +
  '"><small>' +
  esc(desc) +
  "</small></div>";
function controller(o) {
  const selected = fields.filter(
    ([k]) =>
      ["rate", "expo", "deadband", "rcLag", "jitter"].includes(k) &&
      !((o.bf || o.altTune) && basicKeys.includes(k)),
  );
  return (
    '<div class="bfColumns"><div>' +
    box(
      "Flight control",
      '<button id="mapPad">Gamepad · Vibration, calibration & buttons</button><div class="bfNote">Gamepad settings save separately as you edit.</div>' +
        list(
          "assist",
          "Flight control",
          flightModes.map((m, i) => [i, m]),
          flightMode(o),
        ) +
        (o.bf && flightMode(o) === 0
          ? list(
              "aid",
              "Acro assistance",
              [
                [0, "Off"],
                [2, "Acro Trainer"],
              ],
              o.aid || 0,
            )
          : "") +
        (!o.assist
          ? list(
              "stickMode",
              "Stick release",
              layouts
                .map((x, i) => [i, x.join(" · ")])
                .slice(flightMode(o) === 2 ? 1 : 0),
              stickLayout(o),
            ) +
            inputSel(
              "throttleCenter",
              "Throttle at center",
              curves,
              o.throttleCenter,
            )
          : "") +
        "<p>" +
        layoutDescription(stickLayout(o), o.assist, o.throttleCenter) +
        "</p>",
    ) +
    "</div><div>" +
    box(
      "Stick response",
      (o.altTune
        ? '<div class="bfNote">Open your firmware editor from Hangar or Pause for rates and gains.</div>'
        : o.bf
          ? '<div class="bfNote">Use Rate Profile Settings for rates and Receiver for deadband.</div>'
          : "") + selected.map((row) => localRow(o, row)).join(""),
    ) +
    "</div></div>"
  );
}
function quad(o) {
  return (
    (o.bf
      ? '<div class="bfNote">PID Tuning and Receiver control gains, rates, gyro filters and deadband.</div>'
      : "") +
    '<div class="bfColumns">' +
    [0, 1]
      .map(
        (side) =>
          "<div>" +
          controls
            .filter((_, i) => [3, 4, 1, 2, 0][i] % 2 === side)
            .map(([heading, all]) =>
              box(
                heading,
                all
                  .filter(
                    ([k]) => !((o.bf || o.altTune) && basicKeys.includes(k)),
                  )
                  .map((row) => localRow(o, row))
                  .join(""),
                heading === "Radio, sensors and PID" ||
                  heading === "Frame and props",
              ),
            )
            .join("") +
          (side
            ? box(
                "Physical effects",
                Object.entries(switches)
                  .map(
                    ([k, name]) =>
                      '<label class="bfRow"><span>' +
                      name +
                      '</span><input type="checkbox" role="switch" data-local="' +
                      k +
                      '" ' +
                      (o[k] ? "checked" : "") +
                      "></label>",
                  )
                  .join(""),
                false,
              )
            : "") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
function source(c, [key, g, bounds, scope, n, guard], ext) {
  const meta = versions[c.v][key],
    active = ext.fields[key] || (meta && !reference(key));
  const file = g === "CLI" ? "cli" : "settings";
  const url =
    "https://github.com/betaflight/betaflight/blob/" +
    c.v +
    "/src/main/cli/" +
    file +
    ".c#L" +
    n;
  return (
    '<div class="bfEntry">' +
    (ext.fields[key]
      ? ext.field(key)
      : active
        ? field(c, key)
        : "<strong>" + esc(key) + "</strong>") +
    "<div>" +
    esc(key) +
    " · " +
    (active ? "Simulated approximation" : "Reference only") +
    " · " +
    esc(g) +
    " · " +
    esc(scope) +
    "</div><small>" +
    esc(
      meta
        ? (Array.isArray(meta[1])
            ? meta[1].join(" / ")
            : meta[1] + " – " + meta[2]) +
            " · Default " +
            meta[0]
        : bounds,
    ) +
    " " +
    esc(guard) +
    '</small><a href="' +
    url +
    '" target="_blank" rel="noopener noreferrer">' +
    file +
    ".c L" +
    n +
    "</a></div>"
  );
}
const clean = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
export function editor({
  config,
  start,
  show,
  gamepad,
  save,
  cancel,
  onboarding = false,
}) {
  let root,
    o,
    banks,
    c,
    page = start,
    showAll = false,
    expert,
    offset = 0,
    q = "",
    kind = "All",
    ver = current,
    msg = "",
    area = "";
  let ext;
  function reset() {
    ext = panelFor("bf", config);
    o = { ...config, bf: profile(config.bf) };
    ver = o.bf?.v ?? current;
    banks = Object.fromEntries(
      Object.keys(versions).map((v) => [v, slots(o.banks, v)]),
    );
    if (o.bf) writeBank(banks, o.bf);
    c = selected(banks, ver);
    if (o.bf) syncSlot();
    expert = config.expert !== false;
  }
  function syncSlot() {
    const bank = banks[ver],
      data = ext.draft.bf;
    for (const [id, value] of [
      ["profile_name", bank.names.PID[bank.PID]],
      ["rateprofile_name", bank.names.Rates[bank.Rates]],
      ["auto_profile_cell_count", bank.cellProfiles[bank.PID]],
    ]) {
      if (value || Object.hasOwn(data, id))
        data[id] =
          typeof value === "string" ? value.replace(/[^\w .+-]/g, "") : value;
    }
  }
  function extensionInput(e) {
    if (!o.bf || !ext.change(e)) return false;
    const bank = banks[ver],
      d = ext.draft.bf;
    if (e.dataset.option === "auto_profile_cell_count")
      bank.cellProfiles[bank.PID] = d.auto_profile_cell_count;
    if (e.dataset.option === "profile_name")
      bank.names.PID[bank.PID] = d.profile_name;
    if (e.dataset.option === "rateprofile_name")
      bank.names.Rates[bank.Rates] = d.rateprofile_name;
    return true;
  }
  reset();
  const get = (id) => root.querySelector("#" + id);
  const use = () => {
    writeBank(banks, c);
    if (o.bf) o.bf = c;
  };
  const pageName = () => (["rates", "filter"].includes(page) ? "pid" : page);
  const scope = () => (page === "rates" ? "Rates" : "PID");
  const sectionTitle = () => tabs[pageName()];
  function search() {
    const match = (x) => clean(x).includes(clean(q));
    const result = [];
    if (kind !== "App")
      for (const row of catalogs[ver]) {
        const [k, g, , scope] = row,
          active = ext.fields[k] || (versions[ver][k] && !reference(k));
        if (
          (kind === "Editable" && !active) ||
          (kind === "Reference" && active) ||
          (kind === "CLI" && g !== "CLI") ||
          (kind === "Firmware" && g === "CLI")
        )
          continue;
        if (match([k, g, scope, title(k)].join(" ")))
          result.push(() => source(c, row, ext));
      }
    if (["All", "App", "Reference"].includes(kind))
      for (const [name, tab, sub, section, advanced, key] of app) {
        if (kind === "App" && area && tab !== area) continue;
        if (match([name, t(appTabs[tab]), sub, section, key].join(" ")))
          result.push(
            () =>
              '<div class="bfEntry"><strong>' +
              esc(name) +
              "</strong><div>App " +
              current +
              " · " +
              esc([t(appTabs[tab]), sub, section].filter(Boolean).join(" / ")) +
              " · Reference only</div><small>" +
              esc(key) +
              (advanced ? " · Expert" : "") +
              "</small></div>",
          );
      }
    const pageSize = 24;
    get("hits").innerHTML =
      '<div class="bfLine"><span>' +
      (result.length ? offset + 1 : 0) +
      "–" +
      Math.min(offset + pageSize, result.length) +
      " of " +
      result.length +
      '</span><button id="prev" ' +
      (!offset ? "disabled" : "") +
      '>Previous</button><button id="next" ' +
      (offset + pageSize >= result.length ? "disabled" : "") +
      ">Next</button></div>" +
      result
        .slice(offset, offset + pageSize)
        .map((make) => make())
        .join("");
    if (!o.bf)
      for (const el of get("hits").querySelectorAll(
        "[data-bf], [data-weight], [data-option], [data-coord]",
      ))
        el.disabled = true;
  }
  function header() {
    const s = scope(),
      b = banks[ver],
      rate = s === "Rates",
      name = rate ? "RateProfile" : "Profile";
    const items = b.data[s].map((_, i) => [
      i,
      t(name + "Option").replace("$1", i + 1),
    ]);
    return (
      '<div class="bfLine">' +
      list("slot", t(name), items, b[s]) +
      "<label>" +
      t(rate ? "rateProfileName" : "pidProfileName") +
      ' <input type="text" id="slotName" maxlength="8" value="' +
      esc(b.names[s][b[s]]) +
      '"></label>' +
      (page === "filter"
        ? ""
        : '<button id="copySlot">' +
          t("Copy" + name) +
          "</button>" +
          (rate
            ? ""
            : '<button id="resetSlot">' + t("ResetPidProfile") + "</button>")) +
      (page === "pid"
        ? '<button id="showAll">' +
          t(showAll ? "HideUnusedPids" : "ShowAllPids") +
          "</button>"
        : "") +
      '</div><div id="copyTo" hidden>' +
      list(
        "dest",
        "Copy to",
        items.filter(([i]) => i !== b[s]),
        -1,
      ) +
      ' <button id="confirmCopy">Copy</button></div><div role="navigation" class="bfSub">' +
      [
        ["pid", "SubTabPid"],
        ["rates", "SubTabRates"],
        ["filter", "SubTabFilter"],
      ]
        .map(([p, k]) => escButton(p, t(k), page === p))
        .join("") +
      "</div>"
    );
  }
  function render(keep = false) {
    const navX = root.querySelector("aside")?.scrollLeft || 0;
    const navY = root.querySelector("aside")?.scrollTop || 0;
    const scroll = keep ? get("bfBody")?.scrollTop || 0 : 0;
    const closed = keep
      ? new Set(
          Array.from(
            root.querySelectorAll("details:not([open]) summary"),
            (e) => e.textContent,
          ),
        )
      : new Set();
    const bfPage = ["pid", "receiver", "catalog"].includes(pageName());
    const model = list(
      "modelTune",
      "Controller",
      [
        [
          0,
          o.altTune
            ? o.altTune.family === "ap"
              ? "ArduPilot"
              : "INAV"
            : "TrueQuad",
        ],
        ...Object.keys(versions).map((v) => [v, "Betaflight " + v]),
      ],
      o.bf ? ver : 0,
    );
    let body = "";
    if (page === "controller") body = controller(o);
    if (page === "quad") body = quad(o);
    if (!bfPage && page !== "controller" && page !== "quad") {
      const groups = new Map();
      for (const [name, tab, , section, , key] of app) {
        if (tab !== page) continue;
        const label = section || tabs[page];
        if (!groups.has(label)) groups.set(label, []);
        groups
          .get(label)
          .push(
            '<div class="bfEntry"><strong>' +
              esc(name) +
              "</strong><small>Reference only · " +
              esc(key) +
              "</small></div>",
          );
      }
      const supported = (simulatedPanels[page] ?? [])
        .filter((key) => o.bf && Object.hasOwn(versions[ver], key))
        .map((key) => field(c, key))
        .join("");
      const section = {
        osd: "OSD",
        logging: "Logging",
        vtx: "Video",
        sensors: "Sensors",
        power: "Power",
        motors: "Flight",
        configuration: "Flight records",
        auxiliary: "LED strip",
        failsafe: "Receiver",
      }[page];
      body =
        page === "systems"
          ? o.bf
            ? ext.markup()
            : "Select Betaflight to edit these systems."
          : (section && o.bf ? ext.markup([section]) : "") +
            (supported ? box("Simulated settings", supported) : "") +
            '<div class="bfNote">Betaflight App ' +
            current +
            " · Upstream reference entries below. Search settings for firmware names, source lines and availability.</div>" +
            Array.from(groups, ([heading, entries]) =>
              box(heading, entries.join("")),
            ).join("");
    }
    if (bfPage) {
      const view =
        page === "catalog"
          ? '<div class="bfLine"><input id="query" type="search" aria-label="Search settings" placeholder="Name, CLI identifier or group" value="' +
            esc(q) +
            '">' +
            list(
              "kind",
              "Show",
              ["All", "Editable", "Reference", "Firmware", "CLI", "App"].map(
                (x) => [x, x],
              ),
              kind,
            ) +
            (kind === "App"
              ? list(
                  "appTab",
                  "Tab",
                  [
                    ["", "All"],
                    ...Object.entries(appTabs).map(([id, key]) => [id, t(key)]),
                  ],
                  area,
                )
              : "") +
            '</div><div class="bfNote">Firmware ' +
            ver +
            " · All build targets. App labels from " +
            current +
            '. Hardware, other vehicle types and commands are reference only. Feature guards and unresolved constants are shown as declared.</div><div id="hits"></div>'
          : page === "receiver"
            ? receiver(c)
            : page === "filter"
              ? filters(c)
              : page === "rates"
                ? rates(c)
                : pid(c, expert, showAll);
      body =
        (pageName() === "pid" ? header() : "") +
        (!o.bf
          ? '<div class="bfNotice">Preview · Select Betaflight in Controller to use these settings. <button id="activate">Use ' +
            ver +
            "</button></div>"
          : o.assist && page === "rates"
            ? '<div class="bfNotice">Level uses assisted pitch, roll and climb. Choose Acro for full rate and throttle control.</div>'
            : "") +
        "<fieldset " +
        (!o.bf && page !== "catalog" ? "disabled" : "") +
        ">" +
        view +
        "</fieldset>";
    }
    root.innerHTML =
      '<div class="bfShell"><aside>' +
      Object.entries(tabs)
        .map(([p, n]) => escButton(p, n, pageName() === p))
        .join("") +
      '</aside><div id="bfBody"><div class="bfTitle">' +
      sectionTitle() +
      '</div><div class="bfLine">' +
      (onboarding ? "" : model) +
      (page === "pid"
        ? '<label class="bfExpert"><input type="checkbox" id="bfExpert" ' +
          (expert ? "checked" : "") +
          ">" +
          t("expertMode") +
          "</label>"
        : "") +
      "</div>" +
      body +
      '</div></div><div class="bfFoot"><output id="bfStatus" role="status"></output><button id="bfRefresh">' +
      t("refresh") +
      '</button><button id="bfSave">' +
      (onboarding ? "Save & equip" : t("save")) +
      "</button></div>";
    if (page === "catalog") search();
    for (const d of root.querySelectorAll("details"))
      if (closed.has(d.querySelector("summary").textContent)) d.open = false;
    get("bfStatus").textContent =
      msg ||
      "Virtual only · " +
        (o.bf ? "Betaflight " + ver + " · Approximation" : "TrueQuad");
    const aside = root.querySelector("aside");
    aside.scrollLeft = navX;
    aside.scrollTop = navY;
    const active = aside.querySelector('[aria-pressed="true"]');
    if (
      active &&
      (active.offsetLeft < aside.scrollLeft ||
        active.offsetLeft + active.offsetWidth >
          aside.scrollLeft + aside.clientWidth)
    )
      aside.scrollLeft = active.offsetLeft - 8;
    if (
      active &&
      aside.scrollHeight > aside.clientHeight &&
      (active.offsetTop < aside.scrollTop ||
        active.offsetTop + active.offsetHeight >
          aside.scrollTop + aside.clientHeight)
    )
      aside.scrollTop = active.offsetTop - 8;
    get("bfBody").scrollTop = scroll;
    previews(root, c);
  }
  function edit(k, value) {
    c = profile(update(c, k, value));
    use();
    for (const node of root.querySelectorAll("[data-bf]")) {
      const key = node.dataset.bf;
      if (node.type === "checkbox") node.checked = c[key] === "ON";
      else if (node.type === "number")
        node.value = (c[key] * factor(c, key)).toFixed(
          factor(c, key) === 0.01 ? 2 : factor(c, key) === 0.1 ? 1 : 0,
        );
      else node.value = c[key];
    }
    for (const node of root.querySelectorAll("[data-move]"))
      node.value = c[node.dataset.move];
    previews(root, c);
  }
  function local(el) {
    const key = el.dataset.local;
    if (el.type === "checkbox") {
      o[key] = el.checked;
      return;
    }
    if (el.value === "") return;
    o[key] = Math.max(+el.min, Math.min(+el.max, Math.round(+el.value)));
    for (const node of root.querySelectorAll('[data-local="' + key + '"]'))
      if (node !== el) node.value = o[key];
  }
  function mount() {
    root = show(cancel);
    render();
    root.oninput = ({ target: e }) => {
      if (extensionInput(e)) return;
      if (e.id === "query") {
        q = e.value;
        offset = 0;
        search();
      }
      if (e.id === "slotName") {
        banks[ver].names[scope()][banks[ver][scope()]] = e.value.slice(0, 8);
        syncSlot();
      }
      if (e.dataset.local) local(e);
      if (e.dataset.move) edit(e.dataset.move, +e.value);
    };
    root.onchange = ({ target: e }) => {
      if (extensionInput(e)) return;
      const id = e.id,
        k = e.dataset.bf;
      msg = "";
      if (e.dataset.local) {
        local(e);
        if (e.type !== "checkbox") e.value = o[e.dataset.local];
        return;
      }
      if (e.dataset.weight != null && o.bf) {
        const i = +e.dataset.weight;
        const weights = c.rpm_filter_weights.slice();
        if (e.value !== "") weights[i] = +e.value;
        edit("rpm_filter_weights", weights);
        e.value = c.rpm_filter_weights[i];
        return;
      }
      if (k) {
        if (!o.bf) return;
        if (e.type === "number" && e.value === "") {
          e.value = c[k] * factor(c, k);
          return;
        }
        edit(
          k,
          e.type === "checkbox"
            ? e.checked
              ? "ON"
              : "OFF"
            : e.type === "number"
              ? Math.round(+e.value / factor(c, k))
              : e.value,
        );
        if (
          !/^(rates_type|rpm_filter_harmonics|simplified_.*(mode|filter)$|.*_dyn_min_hz)$/.test(
            k,
          )
        )
          return;
      } else if (e.dataset.dyn) {
        const key = e.dataset.dyn + "_lpf1_dyn_min_hz";
        edit(key, +e.value ? versions[ver][key][0] : 0);
      } else if (id === "kind") {
        kind = e.value;
        offset = 0;
      } else if (id === "appTab") {
        area = e.value;
        offset = 0;
      } else if (id === "modelTune") {
        use();
        ver = e.value === "0" ? ver : e.value;
        c = selected(banks, ver);
        o.bf = e.value === "0" ? null : c;
        offset = 0;
      } else if (id === "slot") {
        use();
        banks[ver][scope()] = +e.value;
        syncSlot();
        c = selected(banks, ver);
        use();
      } else if (id === "bfExpert") expert = e.checked;
      else if (["assist", "stickMode", "throttleCenter", "aid"].includes(id)) {
        if (id === "assist") Object.assign(o, modeSettings(+e.value));
        else o[id] = +e.value;
      } else return;
      render(true);
    };
    root.onclick = ({ target }) => {
      const el = target.closest("button");
      if (!el) return;
      const id = el.id,
        b = banks[ver],
        s = scope();
      msg = "";
      if (id === "showAll") showAll = !showAll;
      if (el.dataset.page) {
        page = el.dataset.page;
        if (page === "cli") {
          kind = "CLI";
          q = "";
          offset = 0;
          page = "catalog";
        } else if (page === "catalog") {
          kind = "All";
          area = "";
          offset = 0;
        }
        render();
        return;
      }
      if (el.dataset.help) {
        const row = el.closest(".bfRow");
        if (row.nextElementSibling?.classList.contains("bfHelp"))
          row.nextElementSibling.remove();
        else row.insertAdjacentHTML("afterend", help(c, el.dataset.help));
        return;
      }
      if (id === "mapPad") {
        gamepad(mount);
        return;
      }
      if (id === "bfSave") {
        for (const n of root.querySelectorAll(".extField input"))
          if (!n.reportValidity()) return;
        use();
        try {
          save({ ...o, banks, expert, extensions: ext.draft });
        } catch (err) {
          get("bfStatus").textContent = err.message;
        }
        return;
      }
      if (id === "bfRefresh") {
        reset();
        offset = 0;
        render();
        return;
      }
      if (id === "activate") o.bf = c;
      if (id === "copySlot") {
        get("copyTo").hidden = !get("copyTo").hidden;
        return;
      }
      if (id === "confirmCopy") {
        use();
        const dst = +get("dest").value;
        b.data[s][dst] = { ...b.data[s][b[s]] };
        b.names[s][dst] = b.names[s][b[s]];
        if (s === "PID") b.cellProfiles[dst] = b.cellProfiles[b.PID];
        msg = "Copied to slot " + (dst + 1) + " · Save to keep";
      }
      if (id === "resetSlot") {
        const defaults = slots(null, ver);
        b.data[s][b[s]] = defaults.data[s][0];
        b.names[s][b[s]] = "";
        if (s === "PID") b.cellProfiles[b.PID] = 0;
        syncSlot();
        c = selected(banks, ver);
        use();
      }
      if (id === "prev" || id === "next") {
        offset += id === "prev" ? -24 : 24;
        render();
        return;
      }
      render(true);
    };
  }
  mount();
}
