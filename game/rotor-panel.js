import { motorPoint } from "./motor-reference.js";

function paint(canvas, field, n, solid) {
  const ctx = canvas.getContext("2d");
  canvas.width = canvas.height = n;
  const bitmap = ctx.createImageData(n, n);
  for (let i = 0; i < field.length; i++) {
    const v = field[i];
    const t = Math.min(1, Math.abs(v) * (solid ? 1 : 4));
    const rgb = solid
      ? [255, 213, 132]
      : v < 0
        ? [38, 214, 248]
        : [255, 128, 64];
    bitmap.data.set(
      [
        10 + t * (rgb[0] - 10),
        23 + t * (rgb[1] - 23),
        36 + t * (rgb[2] - 36),
        255,
      ],
      4 * ((n - 1 - Math.floor(i / n)) * n + (i % n)),
    );
  }
  ctx.putImageData(bitmap, 0, 0);
}

export function rotorPanel({ blades, diameter, pitch }) {
  const dlg = document.createElement("dialog");
  dlg.className = "layoutEditor rotorPanel";
  dlg.setAttribute("aria-labelledby", "rotorTitle");
  dlg.innerHTML = `<header><b id="rotorTitle">Rotor studies</b><button id="closeStudy">Close</button></header>
  <section>
  <h3>Moving blades · Experiment B</h3>
  <p>${diameter.toFixed(2)}″ diameter · ${pitch.toFixed(2)}″ pitch · ${blades} blades</p>
  <div class="studyControls">
    <label>Grid <select id="flowGrid"><option value="24">24³ · Quick</option><option value="36">36³</option><option value="48">48³ · Slow</option></select></label>
    <label>Pitch <select id="flowPitch"><option value="1">As fitted</option><option value="0">Flat</option><option value="-1">Reversed</option></select></label>
    <button id="flowRun">Run one turn</button>
  </div>
  <progress max="1" value="0" aria-label="Rotor revolution"></progress>
  <div class="studies">
    <figure><canvas aria-label="Top view of simulated blades"></canvas><figcaption>Blade geometry · top</figcaption></figure>
    <figure><canvas aria-label="Vertical velocity in the centre plane"></canvas><figcaption><span>↓ Down</span> · <em>↑ Up</em> · side</figcaption></figure>
  </div>
  <output id="flowResult" aria-live="polite">Run the solver to see the air move.</output>
  <p>Mean flow 0.2 radii below the rotor, in percent of tip speed. Colours saturate at ±25%. Closed box, Re 160, coarse slip surfaces. For comparison only. Flight uses a faster model.</p>
  </section>
  <section><h3>Bitcraze · static motor stand</h3>
  <p>Crazyflie 2.x · four brushed motors · 2015. Separate from your build.</p>
  <label>Duty <output id="dutyLabel"></output>
    <input aria-label="Motor duty percent" type="range" id="benchDuty" min="0" max="93.75" step="0.25" value="50">
  </label>
  <output id="motorResult"></output>
  </section>`;
  document.body.append(dlg);
  const get = (id) => dlg.querySelector("#" + id);
  const run = get("flowRun"),
    status = get("flowResult"),
    progress = dlg.querySelector("progress");
  const duty = get("benchDuty");
  duty.oninput = () => {
    const data = motorPoint(+duty.value);
    get("dutyLabel").textContent =
      duty.value + "% · " + (data.measured ? "Measured point" : "Interpolated");
    get("motorResult").textContent =
      `${data.volts.toFixed(2)} V · ${data.amps.toFixed(2)} A · ${data.watts.toFixed(2)} W · ${Math.round(data.rpm)} RPM · ${data.thrust.toFixed(3)} N`;
  };
  duty.oninput();
  let worker;
  function stop() {
    worker?.terminate();
    worker = null;
    run.textContent = "Run one turn";
    get("flowGrid").disabled = get("flowPitch").disabled = false;
  }
  const [top, plane] = dlg.querySelectorAll("canvas");
  function reset() {
    top.width = plane.width = 24;
    progress.value = 0;
    status.textContent = "Run the solver to see the air move.";
  }
  get("flowGrid").onchange = get("flowPitch").onchange = reset;
  run.onclick = () => {
    if (worker) {
      stop();
      status.textContent = "Stopped · last computed frame";
      return;
    }
    reset();
    try {
      const job = (worker = new Worker(
        new URL("./rotor-worker.js", import.meta.url),
        { type: "module" },
      ));
      run.textContent = "Stop";
      get("flowGrid").disabled = get("flowPitch").disabled = true;
      status.textContent = "Solving 3D flow…";
      job.onmessage = ({ data: r }) => {
        if (worker !== job) return;
        if (r.error) {
          status.textContent = r.error;
          stop();
          return;
        }
        paint(top, r.top, r.n, true);
        paint(plane, r.plane, r.n, false);
        progress.value = r.tick / r.steps;
        const done = r.tick === r.steps;
        status.textContent = `${Math.round(progress.value * 360)}° · ${done ? "Second half mean" : "Instantaneous"} ${(100 * (done ? r.average : r.mean)).toFixed(2)}% · RMS divergence ${r.after.toExponential(1)}`;
        if (done) stop();
      };
      job.onerror = () => {
        if (worker !== job) return;
        stop();
        status.textContent =
          "Flow worker failed. Reopen the lab and try Quick.";
      };
      job.postMessage({
        blades,
        size: +get("flowGrid").value,
        pitchRatio: (pitch / diameter) * +get("flowPitch").value,
      });
    } catch {
      stop();
      status.textContent =
        "Worker unavailable. Static motor measurements still work.";
    }
  };
  function close() {
    stop();
    if (dlg.open) dlg.close();
    dlg.remove();
  }
  dlg.onclose = close;
  get("closeStudy").onclick = close;
  dlg.showModal();
  return close;
}
