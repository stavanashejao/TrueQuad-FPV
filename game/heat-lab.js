import { Vector3 } from "three";
import { Flight, frames } from "./physics.js";
import { graph } from "./scope.js";

// A restrained, steady-load comparison with the same electrical and
// thermal equations as flight. Rotor speed represents each condition's
// operating point. No trajectory, PID, or aerodynamic wake is integrated.
export function heatTrial(options, mode, air = 0, offset = 0, seconds = 180) {
  const s = new Flight(
    { ...options, temp: offset, heatOn: true },
    new Vector3(0, 0, 0),
    { speed: 0, alt: 0, az: 0 },
  );
  const b = s.powertrain;
  const rows = [];
  if (
    !["idle", "hover", "high"].includes(mode) ||
    ![seconds, air, offset].every(Number.isFinite) ||
    air < 0
  )
    throw new RangeError("Invalid thermal trial");
  const h = 0.05;
  let firstLimit = null,
    maxMotor = -Infinity,
    maxEsc = -Infinity,
    maxVtx = -Infinity;
  const step = () => {
    if (mode === "idle") b.idle(s, h, air);
    else {
      s.air.set(air, 0, 0);
      s.outputs.fill(0.78);
      b.solve(s, h, s.maxSpin / (4.2 * s.f.cells), mode);
      s.rps.set(b.nextSpeed);
      b.update(s, h);
    }
  };

  const stop = Math.round(Math.min(600, Math.max(1, seconds)) / h);
  for (let j = 0; j <= stop; j++) {
    if (j) step();
    const motor = Math.max(...b.temp);
    maxMotor = Math.max(maxMotor, motor);
    maxEsc = Math.max(maxEsc, b.esc);
    maxVtx = Math.max(maxVtx, b.vtx);
    if (b.thermalLimit && firstLimit === null) firstLimit = j * h;
    if (j % 10 === 0 || j === stop || !s.energy)
      rows.push({
        t: j * h,
        hotMotor: motor,
        escTemp: b.esc,
        vtxTemp: b.vtx,
        batteryTemp: b.pack,
        charge: s.energy,
        video: b.videoScale,
        esc: b.escScale,
      });
    if (!s.energy) break;
  }
  return { rows, firstLimit, maxMotor, maxEsc, maxVtx, ambient: b.ambient };
}
export function heatPanel({ config, panel, back }) {
  panel(
    "Thermal test",
    `<p>Virtual bench · ${frames[config.frame].name} · 3 minutes or until the pack runs out. Your flight stays paused.</p>
 <div class="labTools heatTools"><label>Load<select id="heatLoad"><option value="idle">Powered idle · props stopped</option><option value="hover">Hover RPM</option><option value="high">High load · 78% drive</option></select></label>
 <label>Airflow<select id="heatFlow"><option value="0">Still air</option><option value="3">3 m/s</option><option value="10">10 m/s</option></select></label>
 <label>Ambient<select id="heatAir"><option value="0">15 °C</option><option value="15">30 °C</option><option value="25">40 °C</option></select></label></div>
 <canvas id="heatPlot" width="880" height="300" style="width:100%" aria-label="Estimated temperatures by time"></canvas>
 <label class="range">Inspect <output id="heatTime"></output><input id="heatSeek" type="range" min="0" step="1"></label>
 <div id="heatLegend" class="heatLegend"></div><p id="heatReport" role="status"></p>
 <p>Airflow helps the electronics shed heat. A stationary quad can lose video power even with stopped motors. The bench uses the selected parts at sea level with thermal effects on, a fresh simulation and steady rotor loads. It excludes controller corrections and aircraft motion. All temperatures and limits are game estimates.</p>`,
    back,
    true,
  );
  const get = (k) => document.getElementById("heat" + k);
  const slider = get("Seek");
  let trial;
  function show() {
    const i = +slider.value,
      row = trial.rows[i];
    get("Time").textContent = row.t.toFixed(1) + " s";
    get("Legend").innerHTML = graph(get("Plot"), [trial.rows], "thermal", i);
    get("Report").textContent =
      `Pack ${Math.round(100 * row.charge)}% · ESC ceiling ${Math.round(100 * row.esc)}% · Video power ${Math.round(100 * row.video)}% · ${trial.firstLimit !== null ? "Heat limiting began at " + trial.firstLimit.toFixed(1) + " s" : "No heat limiting during this run"}${trial.rows.at(-1).charge === 0 ? " · Pack depleted" : ""}`;
  }
  function run() {
    trial = heatTrial(
      config,
      get("Load").value,
      +get("Flow").value,
      +get("Air").value,
    );
    slider.value = slider.max = trial.rows.length - 1;
    show();
  }
  for (const k of ["Air", "Flow", "Load"]) get(k).onchange = run;
  slider.oninput = show;
  run();
}
