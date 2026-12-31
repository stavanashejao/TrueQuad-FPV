export function drivePanel(frame, accept) {
  const dialog = document.createElement("dialog");
  dialog.className = "layoutEditor rotorPanel";
  dialog.setAttribute("aria-label", "Digital Twin");
  dialog.innerHTML = `<header><b>Digital Twin · ${frame.name}</b><button id="cancelFit">Close</button></header>
  <section><h3>Match your flight recordings</h3>
  <p>Choose a decoded Betaflight CSV with time (us), DShot 48–2047 and four eRPM channels in hundreds. Processing stays on this device.</p>
  <label>Training CSV <input type="file" accept=".csv" id="driveFile"></label>
  <label>Separate validation flight (optional) <input type="file" accept=".csv" id="driveCheck"></label>
  <p>Use the same quad, props, battery type and log units. Without a second flight the last quarter checks the model.</p>
  <div class="studyControls">
  <label>Motor poles<input type="number" min="4" max="40" step="2" id="drivePoles" value="14"></label>
  <label>Cells<input type="number" min="1" max="12" id="driveCells" value="${frame.cells}"></label>
  <label>V/cell if missing<input type="number" min="2.5" max="4.4" step=".05" id="driveVoltage" value="3.7"></label></div>
  <label>Flying mass (g)<input id="driveMass" type="number" value="${frame.mass}" min="1"></label>
  <label>Prop diameter (in)<input id="driveDiam" type="number" value="${frame.diam}" step=".1"></label>
  <label>Air density (kg/m³)<input id="driveDensity" type="number" value="1.225" step=".001"></label>
  <label>ACC counts per g<input id="driveG" value="2048" type="number"></label>
  <label><input id="driveHigh" type="checkbox"> 10× gyro and setpoint units</label>
  <button id="fitDrive">Estimate</button>
  <output id="driveResult" aria-live="polite"></output><div id="driveEvidence"></div>
  <p>Use on B applies mass and diameter, resets KV, lag, braking, prop mass and pitch scales to 100% and turns off other fitted models.</p><button id="useDrive" hidden>Use on B</button></section>`;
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
    get("driveEvidence").replaceChildren();
  }
  function close() {
    clear();
    if (dialog.open) dialog.close();
    dialog.remove();
  }
  dialog.onclose = close;
  get("cancelFit").onclick = close;
  dialog.oninput = (e) => {
    if (!e.target.closest("#driveEvidence")) clear();
  };
  get("fitDrive").onclick = () => {
    clear();
    const file = get("driveFile").files[0];
    const output = get("driveResult");
    if (!file) {
      output.textContent = "Choose a CSV first.";
      return;
    }
    const mass = +get("driveMass").value,
      diameter = +get("driveDiam").value,
      density = +get("driveDensity").value,
      oneG = +get("driveG").value;
    if (
      mass < frame.mass * 0.75 ||
      mass > frame.mass * 1.35 ||
      diameter < frame.diam * 0.9 ||
      diameter > frame.diam * 1.1 ||
      density < 0.5 ||
      density > 1.5 ||
      oneG < 128 ||
      oneG > 32768
    ) {
      output.textContent =
        "Use a closer frame. Mass range " +
        (frame.mass * 0.75).toFixed(1) +
        "–" +
        (frame.mass * 1.35).toFixed(1) +
        " g, prop diameter within 10%, density 0.5–1.5 kg/m³ and 128–32768 counts/g.";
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
        const { lift, sag, tracking, external } = data.metrics;
        const detail = get("driveEvidence");
        const note = (text) => {
          const el = document.createElement("p");
          el.textContent = text;
          detail.append(el);
        };
        note(
          "Stock motor model RMS error " + Math.round(data.reference) + " RPM.",
        );
        note(
          external
            ? "Checked against a separate CSV."
            : "Checked against the last quarter of this flight.",
        );
        for (const [id, label, score, unit] of [
          ["takeLift", "Lift estimate", lift, "g"],
          ["takeSag", "Battery sag", sag, "mV/cell"],
        ]) {
          if (!score) {
            note(label + " · insufficient samples");
            continue;
          }
          note(
            label +
              " · " +
              (id === "takeLift"
                ? (score.factor * 100).toFixed(1) + "% of reference"
                : score.value.toFixed(2) + " mΩ/cell") +
              " · " +
              score.n +
              " intervals · RMS error " +
              score.stock.toFixed(3) +
              " → " +
              score.rmse.toFixed(3) +
              " " +
              unit,
          );
          if (score.accepted) {
            const toggle = document.createElement("label");
            toggle.innerHTML =
              '<input type="checkbox" id="' +
              id +
              '"> Include ' +
              label.toLowerCase();
            detail.append(toggle);
          } else
            note("Keep baseline · outside range or less than 5% improvement.");
        }
        if (tracking)
          note(
            "Recorded tracking RMS · roll / pitch / yaw " +
              tracking.map((x) => x.toFixed(1)).join(" / ") +
              " °/s",
          );
        if (lift)
          note(
            "Lift is a proxy from vertical specific force and rotor speed. Check mass, prop size, density and accelerometer scale before including it.",
          );
        result = {
          drive: data.drive,
          weight: (mass / frame.mass) * 100,
          diameter: (diameter / frame.diam) * 100,
          lift,
          sag,
        };
        const ratio = (rpmPerVolt * 4.2 * frame.cells) / frame.rpm;
        if (
          ratio < 0.45 ||
          ratio > 1.7 ||
          +get("driveCells").value !== frame.cells
        )
          output.textContent +=
            " Choose a closer practice airframe with the same cell count and check motor poles.";
        else if (error >= Math.min(data.reference, hold))
          output.textContent +=
            " The fit missed the baseline. Try a log with more throttle changes.";
        else get("useDrive").hidden = false;
      };
      job.postMessage({
        stock: frame,
        file,
        check: get("driveCheck").files[0],
        mass,
        diameter,
        density,
        oneG,
        high: get("driveHigh").checked,
        ct: frame.ct,
        resistance: frame.resistance,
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
    if (result && !get("useDrive").hidden) {
      if (get("takeLift")?.checked)
        result.drive.liftFactor = result.lift.factor;
      if (get("takeSag")?.checked) result.drive.sag = result.sag.value;
      accept(result);
    }
    close();
  };
  dialog.showModal();
  return close;
}
