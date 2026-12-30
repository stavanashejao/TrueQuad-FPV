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
