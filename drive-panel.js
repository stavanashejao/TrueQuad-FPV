export function drivePanel(frame, accept) {
  const dialog = document.createElement("dialog");
  dialog.className = "layoutEditor rotorPanel";
  dialog.setAttribute("aria-label", "My real quad");
  dialog.innerHTML = `<header><b>My real quad · ${frame.name}</b><button id="cancelFit">Close</button></header>
  <section><h3>Estimate motor response</h3>
  <p>Choose a decoded Betaflight CSV with time (us), DShot 48–2047 and four eRPM channels in hundreds. Processing stays on this device.</p>
  <label>Blackbox CSV <input type="file" accept=".csv" id="driveFile"></label>
  <div class="studyControls">
  <label>Motor poles<input type="number" min="4" max="40" step="2" id="drivePoles" value="14"></label>
  <label>Cells<input type="number" min="1" max="12" id="driveCells" value="${frame.cells}"></label>
  <label>V/cell if missing<input type="number" min="2.5" max="4.4" step=".05" id="driveVoltage" value="3.7"></label></div>
  <button id="fitDrive">Estimate</button>
  <output id="driveResult" aria-live="polite">The final quarter of intervals checks prediction error.</output>
  <p>Use on B resets KV, lag, braking, prop mass and pitch scales to 100% and turns off other fitted models.</p><button id="useDrive" hidden>Use on B</button></section>`;
  document.body.append(dialog);
  const get = (id) => dialog.querySelector("#" + id);
  let worker, result;
  function clear() {
    worker?.terminate();
    worker = null;
    result = null;
    get("useDrive").hidden = true;
    get("fitDrive").disabled = false;
    get("driveResult").textContent = "";
  }
  function close() {
    clear();
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  dialog.onclose = close;
  get("cancelFit").onclick = close;
  dialog.oninput = clear;
  get("fitDrive").onclick = () => {
    clear();
    const file = get("driveFile").files[0];
    const output = get("driveResult");
    if (!file) {
      output.textContent = "Choose a CSV first.";
      return;
    }
    function fail() {
      clear();
      output.textContent =
        "Unable to run the analysis worker. Try a shorter CSV.";
    }
    try {
      const job = (worker = new Worker(
        new URL("./drive-worker.js", import.meta.url),
        { type: "module" },
      ));
      get("fitDrive").disabled = true;
      output.textContent = "Checking recorded RPM…";
      job.onerror = () => {
        if (job === worker) fail();
      };
      job.onmessage = ({ data }) => {
        if (job !== worker) return;
        clear();
        if (data.error) {
          output.textContent = data.error;
          return;
        }
        result = data.drive;
        const { rpmPerVolt, lag, bend, error, hold, windows } = result;
        output.textContent = `${data.measuredVoltage ? "Logged" : "Estimated"} voltage · ${Math.round(rpmPerVolt)} loaded RPM/V · ${lag} ms lag · curvature ${bend}. Across ${windows} later intervals, RMS error was ${Math.round(error)} RPM. Holding starting RPM gave ${Math.round(hold)} RPM.`;
        const ratio = (rpmPerVolt * 4.2 * frame.cells) / frame.rpm;
        if (
          ratio < 0.45 ||
          ratio > 1.7 ||
          +get("driveCells").value !== frame.cells
        )
          output.textContent +=
            " Choose a closer practice airframe with the same cell count and check motor poles.";
        else if (error >= hold)
          output.textContent +=
            " The fit missed the baseline. Try a log with more throttle changes.";
        else get("useDrive").hidden = false;
      };
      job.postMessage({
        file,
        frame: frame.index,
        poles: +get("drivePoles").value,
        cells: +get("driveCells").value,
        voltage: +get("driveVoltage").value,
      });
    } catch {
      fail();
    }
  };
  get("useDrive").onclick = () => {
    if (result) accept(result);
    close();
  };
  dialog.showModal();
  return close;
}
