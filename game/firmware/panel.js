import {
  registry,
  navFields,
  group,
  gates,
  clean,
  resolve,
  unpack,
  pack,
  value,
} from "./registry.js";
import { wording } from "../tuning/visuals.js";
const titles = {
  overlay: "Show firmware OSD",
  video: "Use virtual VTX table",
  strip: "Use firmware LED effects",
  reversible: "Bidirectional ESC · Acro",
  reverse: "Reverse switch",
  launch: "Launch mode · Acro",
  meter: "Current source",
  pit: "Pit mode",
  prior: "Previous consumption · mAh",
  pwm: "Screen selector · µs",
  wind: "Use simulated wind outdoors",
  spool: "Model spin-up from idle",
};
const tips = {
  "Altitude hold":
    "Climb speed, dead band and gains for the modes that hold height. Terrain following needs a rangefinder.",
  "Position hold":
    "Speed, lean limits, braking and gains for the modes that hold place. They need a GPS with six satellites, or an optical flow camera near the ground.",
  Heading:
    "Headfree and Simple make the stick point the way the quad faced when you armed it.",
  Failsafe:
    "What happens when the radio link dies. The delay counts from the last good packet. Move the right stick after the link returns to take over.",
  Fence: "Limits for height and distance from launch. Distance needs GPS.",
  "Turtle mode": "How fast the motors may turn the quad back over, and whether it arms again by itself.",
  Flight:
    "Acro uses manual throttle. Reversible drive uses a centre dead band. Launch practice uses the trigger threshold. Copter spool and trainer are optional.",
  GPS: "The installed receiver caps the update rate. 3D speed includes climbs and dives. Use GPS fix & launch settings to set launch requirements.",
  Sensors:
    "Sensor offsets affect measurements. GPS and barometer faults appear in the flight instruments. Calibration and range limits use a synthetic sensor.",
  Power:
    "Check measured voltage and consumption in Pause. Zero limits disable protection. Burst settings need a continuous limit.",
  Receiver:
    "Virtual channel order is roll, pitch, throttle, yaw. Unassigned channels stay neutral. Pulse limits reject frames outside the window.",
  Filters:
    "Copter target (NTF) and error (NEF) filters select a FILT slot, 0 bypasses. Enable the slot and keep frequencies below 240 Hz.",
  OSD: "Enable the overlay to see instruments in flight. Set a position and visibility for each item. Coordinates start at the top left. Bit masks use decimal integers.",
  Video:
    "Virtual transmitter only. Power affects heat and reception. Betaflight uses manual MHz with band 0. Pit mode reduces power.",
  "LED strip":
    "Fit LEDs first. RACE selects a colour, BEACON flashes, STATUS cycles the hue. Visual beeper overrides on an alert.",
  Logging:
    "Download the synthetic flight log from Pause. Sampling is limited to the 480 Hz solver. Motor test mode suppresses flight logging. INAV post-flight samples use stationary, powered idle at up to 20 Hz.",
  "Flight records":
    "Visible in the flight report. Totals update when a qualifying flight ends.",
  Wind: "Overrides the mean outdoor wind with a height profile. Enable wind in Physics. Direction is in degrees and speed in m/s.",
};
export function panelFor(f, config) {
  const draft = clean(config.extensions),
    data = (draft[f] ??= {}),
    fields = { ...navFields[f], ...registry[f] };
  const active = () => resolve(f, data);
  function field(k, c = active()) {
    const [d, l, h, step = 1, unit] = fields[k] ?? gates[f][k],
      v = c[k],
      a = 'data-option="' + k + '" aria-label="' + k + '"';
    const control =
      k === "VTX_FREQ"
        ? "<output data-freq>" + v + " MHz · derived</output>"
        : Array.isArray(l)
          ? "<select " +
            a +
            ">" +
            l
              .map(
                (x, i) =>
                  '<option value="' +
                  i +
                  '" ' +
                  (v === i ? "selected" : "") +
                  ">" +
                  x +
                  "</option>",
              )
              .join("") +
            "</select>"
          : typeof d === "string"
            ? '<input type="text" maxlength="' +
              l +
              '" ' +
              a +
              ' value="' +
              v +
              '">'
            : '<input required type="number" ' +
              a +
              ' min="' +
              l +
              '" max="' +
              h +
              '" step="' +
              step +
              '" value="' +
              v +
              '">';
    let extra = "";
    if (k.endsWith("_pos")) {
      const [x, y, b] = unpack(v);
      extra =
        '<div class="osdCoords">' +
        ["X", "Y", "P1", "P2", "P3"]
          .map(
            (n, i) =>
              "<label>" +
              n +
              '<input data-coord="' +
              i +
              '" data-key="' +
              k +
              '" ' +
              (i < 2
                ? 'type="number" required min="0" max="' +
                  (i ? 31 : 63) +
                  '" value="' +
                  (i ? y : x) +
                  '"'
                : 'type="checkbox" ' + (b & (1 << (i - 2)) ? "checked" : "")) +
              "></label>",
          )
          .join("") +
        "</div>";
    }
    return (
      '<div class="extField"><label title="' + k + '"><span>' +
      (titles[k] ?? (f === "ap" ? k : wording(k))) +
      (unit ? " <small>" + unit + "</small>" : "") +
      "</span>" +
      control +
      "</label>" +
      extra +
      "</div>"
    );
  }
  const groups = [...new Set(Object.keys(fields).map(group))].sort();
  function markup(which) {
    const c = active();
    const show = (name) => {
      const tab = name.startsWith("Screen ") ? "OSD" : name;
      if (!which) return true;
      return which === "other"
        ? !["GPS", "OSD"].includes(tab)
        : which.includes(tab);
    };
    const switchTabs = {
      overlay: "OSD",
      pwm: "OSD",
      video: "Video",
      pit: "Video",
      strip: "LED strip",
      meter: "Power",
      prior: "Power",
      wind: "Wind",
    };
    const switches = Object.keys(gates[f]).filter((k) =>
      show(switchTabs[k] ?? "Flight"),
    );
    const sections = groups.filter(show);
    if (!sections.length && !switches.length) return "";
    return (
      '<section class="extPanel">' +
      (switches.length
        ? "<details open><summary>Switches</summary>" +
          switches.map((k) => field(k, c)).join("") +
          "</details>"
        : "") +
      sections
        .map(
          (g) =>
            "<details " + (Array.isArray(which) && sections.length < 5 ? "open" : "") + "><summary>" +
            g +
            "</summary><p>" +
            (tips[g] ??
              "Enable the screen and set the selector inside its channel range. The last matching screen wins. X spans 0–59 and Y spans 0–21.") +
            "</p>" +
            Object.keys(fields)
              .filter((k) => group(k) === g)
              .map((k) => field(k, c))
              .join("") +
            "</details>",
        )
        .join("") +
      "</section>"
    );
  }
  function change(el) {
    const { option: k, key, coord } = el.dataset;
    if (!el.closest(".extField")) return false;
    if (!k && !key) return false;
    if (!el.validity.valid) return true;
    const root = el.closest(".extField");
    if (key) {
      const p = unpack(active()[key]),
        i = +coord;
      if (i < 2) p[i] = +el.value;
      else p[2] = el.checked ? p[2] | (1 << (i - 2)) : p[2] & ~(1 << (i - 2));
      root.querySelector("[data-option]").value = data[key] = pack(...p);
    } else {
      data[k] = value(
        fields[k] ?? gates[f][k],
        el.type === "text" ? el.value : +el.value,
      );
      if (k.endsWith("_pos")) {
        const p = unpack(data[k]);
        root.querySelectorAll("[data-coord]").forEach((n, i) => {
          if (i < 2) n.value = p[i];
          else n.checked = !!(p[2] & (1 << (i - 2)));
        });
      }
      if (k === "VTX_BAND" || k === "VTX_CHANNEL")
        for (const n of root.closest("section").querySelectorAll("[data-freq]"))
          n.textContent = active().VTX_FREQ + " MHz · derived";
    }
    return true;
  }
  return { draft, field, markup, change, fields };
}
