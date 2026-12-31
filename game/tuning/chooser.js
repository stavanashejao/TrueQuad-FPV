import { hudOptions } from "../firmware/hud.js";
import { firmware } from "../garage/firmware.js";
export function firmwareMenu(active) {
  return `<label class="firmwareChoice">Firmware <select id="modelTune">${Object.entries(
    { ...firmware, basic: "TrueQuad" },
  )
    .map(
      ([key, name]) =>
        `<option value="${key === "basic" ? "0" : key}" ${key === active ? "selected" : ""}>${name}</option>`,
    )
    .join("")}</select></label>`;
}

// Keep each editor action in one feature tab across all controller families.
export function featureTools(tab, config) {
  if (tab.toLowerCase() === "motors")
    return '<div class="featureTools"><button id="rotorSetup">Motor order · Spin · Propellers</button></div>';
  if (tab.toLowerCase() === "gps")
    return '<div class="featureTools"><button id="gpsSetup">GPS · Launch &amp; return</button></div>';
  if (tab.toLowerCase() === "osd")
    return (
      '<div class="featureTools"><button id="editOSD">Arrange OSD elements</button></div>' +
      hudOptions(config)
    );
  return "";
}
