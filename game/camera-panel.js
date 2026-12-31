import { envelope } from "./envelope.js";
import { lensFields, videoDelay } from "./flight-camera.js";

// Camera changes are local to the renderer. Never retune the plant while
// dragging a slider. Coalesce expensive scene previews to one per frame.
export function cameraPanel({ game, config, panel, back, save }) {
  const draft = { ...game.info().sim.o, view: game.info().view };
  const { sim } = game.info();
  const tx = sim.hw?.p.vtx;
  const preset = envelope(sim.f, sim.hw);
  let manualFov = draft.fov;
  let automatic = videoDelay(tx, draft.djiGoggles);
  const before = { ...draft };
  let manual = draft.video;
  const presets = [
    ["Zoomed", 30],
    ["Very narrow", 45],
    ["Narrow", 60],
    ["Standard", 75],
    ["Wide", 95],
    ["Ultra", 115],
  ];
  const sliders = (keys) =>
    keys
      .map((key) => {
        const [, name, unit, , min, max] = lensFields.find((f) => f[0] === key);
        return `<label class="range">${name}<output></output><input type="range" data-lens="${key}" min="${min}" max="${max}" step="1" data-unit="${unit}"></label>`;
      })
      .join("");
  let handle;
  const flush = () => {
    cancelAnimationFrame(handle);
    handle = undefined;
    return game.setCamera(draft);
  };
  const cancel = () => {
    cancelAnimationFrame(handle);
    game.setCamera(before);
    back();
  };
  panel(
    "Camera & view",
    `<section id="cameraAdjust">
   <div class="lensModes"><button data-view="0">FPV</button><button data-view="1">Chase</button></div>
   <div class="lensModes" role="group" aria-label="Lens mode">
     <button data-lens-mode="auto">By size · ${preset.size}″ · ${preset.fov}°</button>
     <button data-lens-mode="manual">Manual FOV</button></div>
   ${sliders(["fov"])}
   <div class="lensModes presets">${presets.map(([label, value]) => `<button data-fov="${value}">${label}</button>`).join("")}</div>
   ${sliders(["tilt"])}
   <h4>Video delay · ${tx?.name ?? "Analog"} · <span id="autoLatency">${automatic} ms</span></h4>
   ${tx?.n3Delay ? '<div class="lensModes" role="group" aria-label="DJI racing mode"><button data-goggles="0">Goggles 3 · Racing</button><button data-goggles="1">Goggles N3 · Racing</button></div>' : ""}
   <div class="lensModes"><button data-delay="auto">Auto</button><button data-delay="manual">Manual</button></div>
   ${sliders(["video"])}
   <details><summary>Camera vibration</summary>${sliders(["cameraVib"])}</details>
   <div class="choices"><button id="lensReset" class="btn">Reset</button><button class="primary" id="lensApply">Apply</button></div>
 </section>`,
    cancel,
  );
  const root = document.getElementById("cameraAdjust");
  root.closest("dialog").classList.add("cameraPanel");
  function sync(render = true) {
    for (const b of root.querySelectorAll("[data-view],[data-fov]")) {
      const field = b.dataset.view == null ? "fov" : "view";
      b.setAttribute(
        "aria-pressed",
        String(
          (field !== "fov" || !draft.autoFov) &&
            draft[field] === +b.dataset[field],
        ),
      );
    }
    for (const b of root.querySelectorAll("[data-lens-mode]"))
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.lensMode === "auto") === draft.autoFov),
      );
    root.querySelector("#autoLatency").textContent =
      automatic + " ms" + (tx?.n3Delay ? " minimum" : "");
    for (const b of root.querySelectorAll("[data-goggles]")) {
      b.disabled = draft.view === 1 || !draft.autoVideo;
      b.setAttribute(
        "aria-pressed",
        String(+b.dataset.goggles === draft.djiGoggles),
      );
    }
    for (const b of root.querySelectorAll("[data-delay]")) {
      b.disabled = draft.view === 1;
      b.setAttribute(
        "aria-pressed",
        String((b.dataset.delay === "auto") === draft.autoVideo),
      );
    }
    for (const input of root.querySelectorAll("[data-lens]")) {
      const key = input.dataset.lens;
      input.value = draft[key];
      input.disabled =
        (key !== "fov" && draft.view === 1) ||
        (key === "video" && draft.autoVideo);
      input.previousElementSibling.textContent =
        draft[key] + input.dataset.unit;
    }
    if (render && handle == null) handle = requestAnimationFrame(flush);
  }
  root.oninput = (e) => {
    if (!e.target.dataset.lens) return;
    draft[e.target.dataset.lens] = +e.target.value;
    if (e.target.dataset.lens === "fov") {
      draft.autoFov = false;
      manualFov = draft.fov;
    }
    if (e.target.dataset.lens === "video") manual = draft.video;
    sync();
  };
  root.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.id === "lensApply") {
      save({ ...config, ...flush() });
      back();
      return;
    }
    if (b.dataset.lensMode) {
      draft.autoFov = b.dataset.lensMode === "auto";
      draft.fov = draft.autoFov ? preset.fov : manualFov;
    }
    if (b.dataset.goggles != null) {
      draft.djiGoggles = +b.dataset.goggles;
      automatic = draft.video = videoDelay(tx, draft.djiGoggles);
    }
    if (b.dataset.delay) {
      draft.autoVideo = b.dataset.delay === "auto";
      draft.video = draft.autoVideo ? automatic : manual;
    }
    if (b.id === "lensReset") {
      draft.autoVideo = true;
      draft.djiGoggles = 0;
      manual = automatic = videoDelay(tx);
      for (const [k, , , v] of lensFields) draft[k] = v;
      draft.autoFov = true;
      draft.fov = preset.fov;
      draft.video = automatic;
      draft.view = 0;
    }
    if (b.dataset.view != null) draft.view = +b.dataset.view;
    if (b.dataset.fov != null) {
      draft.autoFov = false;
      manualFov = draft.fov = +b.dataset.fov;
    }
    sync();
  };
  sync(false);
}
