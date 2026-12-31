import { previousSettings } from "./personal-drive.js";
import { airframe } from "./airframe.js";
import {drivePanel} from "./drive-panel.js";
import {rotorPanel} from "./rotor-panel.js";
import { workshopPair } from "./garage/comparison.js";
import { byId } from "./garage/parts.js";
import { assistant } from "./intelligence/panel.js";
import { coach } from "./intelligence/coach.js";
import { profile } from "./tuning/profile.js";
import { alternate, firmware } from "./garage/firmware.js";
import { recommended } from "./guidance.js";
import { factory, frames, clamp, dt } from "./physics.js";
import { controls, switches, validated } from "./settings.js";
import { record, channels, scenarios, summary } from "./telemetry.js";
import { lessons, explain } from "./tutor.js";
import { graph, drawPose } from "./scope.js";
const options = (names, current = 0) =>
  names
    .map(
      (s, i) =>
        "<option " +
        (i === current ? "selected" : "") +
        ' value="' +
        i +
        '">' +
        s +
        "</option>",
    )
    .join("");
const button = (k, title) =>
  '<button id="' + k + '" class="btn">' + title + "</button>";
const memory = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k)) || [];
  } catch {
    return [];
  }
};
const store = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const basic = ["weight", "lag", "P", "wind", "gust", "temp", "area"];
const medium = basic.concat([
  "cg",
  "spread",
  "diameter",
  "pitch",
  "D",
  "I",
  "feed",
  "filter",
  "noise",
  "rate",
  "expo",
  "flex",
  "resistance",
  "charge",
  "heading",
  "draft",
]);
export function laboratory(
  root,
  config,
  apply,
  flightLog = null,
  compare = false,
  equipped = null,
) {
  let pairMode = "practice";
  const scenarioName = i => pairMode === "stock"
    ? scenarios[i].replace("B only", "both").replace("B at", "both at")
    : scenarios[i];
  const craftName = o => byId.get(o.parts?.frame)?.name ?? frames[o.frame].name;
  const archived = !!flightLog;
  let baseline = { ...config },
    test = { ...config, lag: config.lag === 155 ? 100 : 155 },
    scenario = 0,
    key = "tracking",
    level = 0,
    lesson = -1,
    index = 0,
    playing = false,
    last = 0,
    worker,
    handle,
    runs = null,
    disposed = false,
    memoryTime = 0,
    scale = 1,
    request = 0;
  let closeStudies, closeDrive;
  let stopAssistant = () => {};
  let amplitude = 0.48;
  if (compare) {
    test = { ...config, assist: false, aid: 0, banks: undefined };
    baseline = {
      ...test,
      extensions: undefined,
      bf: profile({ v: config.bf?.v }),
      altTune: alternate(config.altTune?.family),
    };
  }
  const $ = (id) => root.querySelector("#" + id);
  const saved = memory("apex.experiments"),
    completed = memory("apex.lessons");
  root.innerHTML =
    '<p class="fine">Synthetic · model estimates · 480 Hz · ' +
    (archived
      ? "Latest flight · Roll"
      : "Same pilot inputs · Weather trials use Level") +
    "</p>" +
    (compare
      ? '<div class="labTools"><label>Axis<select id="scenario">' +
        options(scenarios.slice(0, 3)) +
        '</select></label><label>Stick input<select id="amplitude">' +
        [15, 30, 48, 75]
          .map(
            (n) =>
              '<option value="' +
              n +
              '" ' +
              (n === 48 ? "selected" : "") +
              ">" +
              n +
              "%</option>",
          )
          .join("") +
        "</select></label></div>"
      : !archived
        ? '<div class="labTools"><label>View<select id="level">' +
          options(["Beginner", "Intermediate", "Advanced"]) +
          '</select></label><label>Scenario<select id="scenario">' +
          options(scenarios) +
          '</select></label>' +
          (equipped?.parts ? '<label>Aircraft<select id="labPair"><option value="practice">Practice models</option><option value="weather">My build · A / B conditions</option><option value="stock">Stock vs my build · same conditions</option></select></label>' : "") +
          button("rotorStudies","Rotor studies") +
          '</div><details id="setup"><summary>Experiment B · Adjust physics</summary><div id="controls"></div><div class="choices">' +
          button("restore", "Restore A") +
          button("capture", "Set B as A") +
          button("run", "Run A / B") +
          "</div></details>"
        : "") +
    '<div id="labMsg" role="status"></div><div id="viewRun" hidden><div class="twin"><canvas width="440" height="302" aria-label="Baseline 3D pose"></canvas>' +
    (archived
      ? ""
      : '<canvas width="440" height="302" aria-label="Experiment 3D pose"></canvas>') +
    "</div>" +
    '<div class="labKey"><span style="color:#59e6b5">Thrust</span><span style="color:#ff707c">Weight</span><span style="color:#c895ff">Drag</span><span style="color:#ffcb5a">Wind</span> · Orange marks component loss · body-centered · arrows capped</div>' +
    '<div class="labTools"><label>Channel<select id="channel">' +
    options(Object.values(channels).map((x) => x[0])) +
    '</select></label><label>Window<select id="window">' +
    options(["Full", "½", "¼", "⅛"]) +
    "</select></label></div>" +
    '<canvas id="trace" width="930" height="324" aria-label="Synthetic time series"></canvas><div id="readout" class="labKey"></div>' +
    '<div class="player">' +
    button("playback", "Play") +
    '<input type="range" id="seek" aria-label="Replay time" min="0" step="1"><output id="elapsed"></output><select aria-label="Playback speed" id="slow">' +
    options(["1×", "½×", "¼×", "⅛×"], 1) +
    "</select></div>" +
    '<div id="metrics"></div><details open><summary>Instructor · Evidence</summary><p id="diagnosis"></p><section id="coach" aria-live="polite" hidden></section></details></div>' +
    (!archived && !compare
      ? '<details id="school"><summary>Guided experiments <span id="badges"></span></summary><select aria-label="Lesson" id="lesson"><option value="-1">Choose a lesson</option>' +
        options(
          lessons.map((l) => l[1]),
          -1,
        ) +
        '</select><div id="quiz"></div></details>' +
        '<details><summary>Saved experiments</summary><p>Stores the virtual inputs for both runs on this device.</p><div class="choices"><input id="name" maxlength="36" placeholder="Name this experiment" aria-label="Experiment name">' +
        button("saveExp", "Save pair") +
        '</div><div id="library"></div></details>' +
        '<div class="choices">' +
        button("factory", "Reset both") +
        button("apply", "Use B in Hangar") +
        "</div>"
      : "");
  const msg = (t) => {
    $("labMsg").textContent = t;
  };
  function edit() {
    if ($("labPair")) $("labPair").value = pairMode;
    const practice = pairMode === "practice";
    for (const id of ["setup", "apply", "saveExp", "name"]) $(id).hidden = !practice;
    if (!practice) return;
    const allowed = (k) => level === 2 || [basic, medium][level].includes(k);
    $("controls").innerHTML =
      '<p>TrueQuad controller exercises. Use B in Hangar selects TrueQuad and keeps stored Betaflight profiles. Only the B run changes. Choose Advanced for every effect. Camera settings apply when you fly.</p><label>Airframe<select id="model">' +
      options(
        frames.map((f) => f.name + " · " + f.class),
        test.frame,
      ) +
      "</select></label>" +
      (test.personalDrive
        ? button("removeDrive", "Remove Digital Twin · " + test.personalDrive.lag + " ms")
        : button("importDrive","Digital Twin · Import CSV")) +
      (test.frame === 5 && !test.parts && !test.personalDrive
        ? '<label><input type="checkbox" id="fawkesDrive" ' +
          (test.fawkesDrive ? "checked" : "") +
          '> Fawkes motor response</label><p>Estimated from a flight log. Assumes a 5″ airframe and 3.7 V per cell. Compare RPM after a throttle change.</p>'
        : "") +
      (test.frame === 1 && !test.parts && !test.personalDrive
        ? '<button type="button" class="btn" id="vxReference">Try VX3.5 log-fit motor response</button><label><input type="checkbox" id="vxDrive" ' +
          (test.vxDrive ? "checked" : "") +
          "> VX3.5 motor response</label><label><input type=checkbox id=neuralLag " +
          (test.neuralLag ? "checked " : "") +
          (test.vxDrive ? "" : "disabled") +
          "> Learned motor lag</label><label><input type=checkbox id=learnedFlow " +
          (test.learnedFlow ? "checked" : "") +
          "> Learned crossflow drag</label><p>Crossflow adds up to 12% extra body drag in oblique airflow. Synthetic training cases. </p><p>VX3.5 uses a flight log fit. Learned lag adapts spool time to speed and demand. Compare RPM after a throttle change. Experimental · one craft.</p>"
        : "") +
      controls
        .map(([label, fields]) => {
          const shown = fields.filter(([k]) => allowed(k));
          return shown.length
            ? "<details><summary>" +
                label +
                "</summary>" +
                shown
                  .map(
                    ([k, title, u, def, lo, hi, desc]) =>
                      '<label class="range">' +
                      title +
                      " <output>" +
                      test[k] +
                      " " +
                      u +
                      '</output><input type="range" data-field="' +
                      k +
                      '" step="' + (["weight","diameter","resistance"].includes(k) ? "0.01" : "1") + '" min="' +
                      lo +
                      '" max="' +
                      hi +
                      '" value="' +
                      test[k] +
                      '"><small>' +
                      desc +
                      " " +
                      recommended(k)[1] +
                      "</small></label>",
                  )
                  .join("") +
                "</details>"
            : "";
        })
        .join("") +
      (level === 2
        ? '<details><summary>Isolate effects</summary><div class="effectList">' +
          Object.entries(switches)
            .map(
              ([k, label]) =>
                '<label><input data-field="' +
                k +
                '" type="checkbox" ' +
                (test[k] ? "checked" : "") +
                ">" +
                label +
                "</label>",
            )
            .join("") +
          "</div></details>"
        : "");
    if ($("importDrive")) $("importDrive").onclick = () => {
      closeDrive?.();
      const reference=airframe({...test,personalDrive:null,pitch:100});
      closeDrive = drivePanel({...frames[test.frame],index:test.frame,ct:reference.ct,resistance:test.resistance}, ({drive,weight,diameter}) => {
        drive.restore = previousSettings(test);
        test.weight = +weight.toFixed(2);
        test.diameter = +diameter.toFixed(2);
        if (drive.sag) {test.resistance=+drive.sag.toFixed(2);test.sagOn=true;}
        test.personalDrive = drive;
        test.learnedFlow = test.fawkesDrive = test.vxDrive = test.neuralLag = false;
        test.kv = test.lag = test.brake = test.propMass = test.pitch = 100;
        key = "rpm";
        $("channel").value = Object.keys(channels).indexOf(key);
        edit();
        execute();
      });
    };
    function undoTwin() {
      if (test.personalDrive?.restore) {
        const restored = validated({...test,...previousSettings(test.personalDrive.restore),personalDrive:null}, frames.length);
        Object.assign(test,previousSettings(restored));
      }
      test.personalDrive = null;
    }
    if ($("removeDrive")) $("removeDrive").onclick = () => {
      undoTwin();
      edit();
      execute();
    };
    $("model").onchange = (e) => {
      undoTwin();
      test.frame = +e.target.value;
      test.fawkesDrive = false;
      test.learnedFlow = test.vxDrive = test.neuralLag = false;
      edit();
      changed();
    };
    if ($("fawkesDrive"))
      $("fawkesDrive").onchange = (e) => {
        test.fawkesDrive = e.target.checked;
        key = "rpm";
        $("channel").value = Object.keys(channels).indexOf(key);
        changed();
      };
    if ($("vxReference"))
      $("vxReference").onclick = () => {
        test.vxDrive = $("vxDrive").checked = true;
        test.neuralLag = $("neuralLag").checked = true;
        $("neuralLag").disabled = false;
        key = "rpm";
        $("channel").value = Object.keys(channels).indexOf(key);
        changed();
      };
    if ($("vxDrive"))
      $("vxDrive").onchange = (e) => {
        test.vxDrive = e.target.checked;
        $("neuralLag").disabled = !test.vxDrive;
        if (!test.vxDrive) test.neuralLag = $("neuralLag").checked = false;
        key = "rpm";
        $("channel").value = Object.keys(channels).indexOf(key);
        changed();
      };
    if ($("learnedFlow"))
      $("learnedFlow").onchange = (e) => {
        test.learnedFlow = e.target.checked;
        changed();
      };
    if ($("neuralLag"))
      $("neuralLag").onchange = (e) => {
        test.neuralLag = e.target.checked;
        key = "rpm";
        $("channel").value = Object.keys(channels).indexOf(key);
        changed();
      };
    $("controls").oninput = (e) => {
      const k = e.target.dataset.field;
      if (!k) return;
      test[k] =
        e.target.type === "checkbox" ? e.target.checked : +e.target.value;
      if (e.target.type !== "checkbox") {
        const out = e.target.previousElementSibling;
        out.textContent = out.textContent.replace(/^-?\d+(?:\.\d+)?/, test[k]);
      }
      const [metric, tip] = recommended(k);
      if (metric) {
        key = metric;
        $("channel").value = Object.keys(channels).indexOf(key);
      }
      changed();
      msg(tip + " Tap Run A / B to update the measurements.");
    };
  }
  function changed() {
    msg("Adjustments pending. Tap Run A / B to update the measurements.");
    playing = false;
    request++;
    stopAssistant();
    worker?.terminate();
    $("viewRun").hidden = true;
  }
  function draw() {
    if (!runs) return;
    index = clamp(Math.floor(index), 0, runs[0].length - 1);
    $("playback").textContent = playing
      ? "Pause"
      : index === runs[0].length - 1
        ? "Replay"
        : "Play";
    $("seek").value = index;
    $("elapsed").textContent = runs[0][index].t.toFixed(3) + " s";
    root
      .querySelectorAll(".twin canvas")
      .forEach((el, i) => drawPose(el, runs[i][index], i, runs[i], index));
    $("readout").innerHTML = graph($("trace"), runs, key, index, scale);
  }
  function animate(now) {
    if (!playing || disposed) return;
    memoryTime += ((now - last) * 0.001) / 2 ** +$("slow").value;
    last = now;
    index = Math.round(memoryTime / dt);
    if (index >= runs[0].length - 1) playing = false;
    draw();
    if (playing) handle = requestAnimationFrame(animate);
  }
  function show(result) {
    if (disposed) return;
    if (result.error) {
      msg(result.error);
      return;
    }
    runs = result.runs;
    $("viewRun").hidden = false;
    index = archived
      ? runs[0].length - 1
      : Math.round((scenario === 15 || scenario === 16 ? 0.68 : 0.275) / dt) -
        1;
    $("seek").max = runs[0].length - 1;
    const interruptions = runs.flatMap((rows, i) => {
      const fault = rows.find(r => r.stopped);
      return fault ? [(i ? "B" : "A") + " · " + fault.stopReason +
        " at " + fault.t.toFixed(3) + " s"] : [];
    });
    const failed = interruptions.length > 0;
    $("metrics").hidden = failed;
    $("coach").hidden = true;
    if (failed) {
      msg(interruptions.join(" · "));
      $("diagnosis").textContent = "Traces freeze at a fault. Check the build before comparing tunes. Lab runs do not damage saved parts.";
      draw();
      return;
    }
    const m = runs.map((r) => summary(r, !archived && scenario < 3));
    const fmt = (x) => (x === null ? "—" : x.toFixed(2));
    $("metrics").innerHTML =
      "<table><thead><tr><th>Measurement</th><th>A</th>" +
      (archived ? "" : "<th>B</th><th>Δ</th>") +
      "</tr></thead><tbody>" +
      [
        ["rms", "RMS error °/s"],
        ...(compare
          ? [
              ["rise", "Rise 10–90% ms"],
              ["residual", "Last 400 ms RMS °/s"],
            ]
          : []),
        ["overshoot", "Step overshoot %"],
        ["settling", "Settle ±5% ms"],
        ["clip", "Limited %"],
        ["wake", "Peak wake %"],
        ["maxWind", "Peak wind m/s"],
        ["travel", "End drift m"],
        ["peakAmps", "Peak draw A"],
        ["peakWet", "Peak wetness %"],
        ["peakIce", "Peak ice %"],
        ["propLoss", "Peak prop loss %"],
        ["motorLoss", "Peak motor wear %"],
      ]
        .map(([k, n]) => {
          const a = m[0][k],
            b = m[1]?.[k];
          return (
            "<tr><td>" +
            n +
            "</td><td>" +
            fmt(a) +
            "</td>" +
            (archived
              ? ""
              : "<td>" +
                fmt(b) +
                "</td><td>" +
                (a && b != null
                  ? (((b - a) / a) * 100).toFixed(1) + "%"
                  : "—") +
                "</td>") +
            "</tr>"
          );
        })
        .join("") +
      "</tbody></table><small>— No qualifying step, sustained settling or nonzero reference.</small>";
    $("diagnosis").textContent =
      (archived ? "Flight · " : "Run B · ") + explain(m.at(-1));
    if (!archived && scenario >= 21) {
      const a = runs[0].at(-1), b = runs[1].at(-1);
      const notes = [
        "Wind moves the quad even with level sticks. Compare horizontal travel with wind and motor effort.",
        "Thinner air changes lift at a given RPM. Compare density, RPM and current together.",
        "Warmer air reduces cooling and changes density. Check ambient and motor temperature together.",
        "Relative humidity affects density and dew point. A cooler surface can collect moisture. The dry trace uses a −100 °C display floor.",
        "A cold pack can sag more under load. Check current alongside voltage before blaming the battery.",
        "Ice adds rotor load and uneven lift. Compare individual RPM and lift with the ice trace.",
        "A squall changes wind, rain and temperature together. Repeat with steady wind to isolate drift.",
        "An imposed wake crosses at 0.4 m/s. Compare vertical acceleration and altitude. The load follows a fit to a 32 g pair, applied here as a fraction of weight. This is separate from self-wake.",
      ];
      $("diagnosis").textContent = "Drift A " + a.drift.toFixed(2) + " m · B " + b.drift.toFixed(2) +
        " m. " + notes[scenario - 21];
    }
    if (compare || archived) {
      const box = $("coach");
      box.hidden = false;
      box.replaceChildren();
      const title = document.createElement("strong");
      title.textContent = "Tuning coach · advice only";
      box.append(title);
      const notes = compare
        ? coach(
            m[1],
            m[0],
            test,
            scenario,
            amplitude,
            runs[1][355].target,
            runs[0][355].target,
            baseline,
          )
        : [
            m[0].propLoss || m[0].motorLoss
              ? "Repair worn parts first. Repeat the flight before changing gains."
              : "This flight includes changing commands and disturbances. Run a controlled roll pulse in Response test with a firmware profile before adjusting gains.",
          ];
      for (const text of notes) {
        const line = document.createElement("p");
        line.textContent = text;
        box.append(line);
      }
      if (compare) {
        const signature = JSON.stringify([
          test.frame,
          test.parts,
          test.wear,
          test.bf?.v ?? test.altTune.family,
          scenario,
          amplitude,
        ]);
        const saved = memory("apex.coachMark");
        const note = document.createElement("p"),
          pin = document.createElement("button");
        pin.className = "btn";
        pin.textContent = "Remember B measurements";
        if (saved?.signature === signature && Number.isFinite(saved.rms)) {
          const delta = (x, y) =>
            Number.isFinite(x) && Number.isFinite(y)
              ? (x - y > 0 ? "+" : "") + (x - y).toFixed(2)
              : "—";
          note.textContent =
            "Since your saved B · RMS error " +
            delta(m[1].rms, saved.rms) +
            " °/s · overshoot " +
            delta(m[1].overshoot, saved.overshoot) +
            " points · settling " +
            delta(m[1].settling, saved.settling) +
            " ms. Other changes may affect these numbers.";
        }
        pin.onclick = () => {
          note.textContent = store("apex.coachMark", { signature, ...m[1] })
            ? "Measurements saved. Change one setting manually in Tune, then repeat this test."
            : "Storage unavailable. Note the readings before editing.";
        };
        box.append(pin, note);
      }
    }
    if (compare || archived) {
      stopAssistant();
      stopAssistant = assistant(
        $("coach"),
        m.at(-1),
        $("coach").textContent.slice(0, 420),
        (k) => {
          if (Object.hasOwn(channels, k)) {
            key = k;
            $("channel").value = Object.keys(channels).indexOf(k);
            draw();
          }
        },
      );
    }
    if (compare) {
      const name = test.bf
        ? "Betaflight " + test.bf.v
        : firmware[test.altTune.family];
      const a = baseline.bf || baseline.altTune.values,
        b = test.bf || test.altTune.values;
      const changed = Object.keys(a).filter(
        (k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]),
      );
      msg(
        name +
          " · " +
          craftName(test) +
          " · A reference defaults / B your tune · " +
          (changed.length
            ? changed.slice(0, 4).join(", ") +
              (changed.length > 4 ? " +" + (changed.length - 4) : "")
            : "Identical settings. Edit your tune and rerun to compare."),
      );
      draw();
      return;
    }
    const changes = controls
      .flatMap((x) => x[1])
      .filter(([k]) => baseline[k] !== test[k])
      .map(
        ([k, label, u]) =>
          label + " " + baseline[k] + " → " + test[k] + " " + u,
      );
    if (!!test.learnedFlow !== !!baseline.learnedFlow)
      changes.push(
        test.learnedFlow ? "Learned crossflow" : "Standard crossflow",
      );
    if (!!test.neuralLag !== !!baseline.neuralLag)
      changes.push(test.neuralLag ? "Learned lag" : "Fixed lag");
    if (JSON.stringify(test.personalDrive ?? null) !== JSON.stringify(baseline.personalDrive ?? null))
      changes.push(test.personalDrive ? "Digital Twin" : "Stock drive");
    if (!!test.fawkesDrive !== !!baseline.fawkesDrive)
      changes.push(test.fawkesDrive ? "Fawkes drive" : "Stock drive");
    if (!!test.vxDrive !== !!baseline.vxDrive)
      changes.push(test.vxDrive ? "VX3.5 drive" : "Stock drive");
    for (const [k, title] of Object.entries(switches))
      if (test[k] !== baseline[k])
        changes.push(title + (test[k] ? " on" : " off"));
    if (pairMode === "weather") changes.push("Equipped hardware and tune in both runs");
    if (pairMode === "stock") changes.push("A stock kit and preset · B fitted parts, wear and tune · Same conditions");
    msg(
      archived
        ? "Flight history · latest four seconds"
        : craftName(baseline) +
            " / " +
            craftName(test) +
            " · " +
            scenarioName(scenario) +
            " · " +
            (changes.join(" · ") || "Matched controls"),
    );
    draw();
  }
  function execute() {
    playing = false;
    stopAssistant();
    worker?.terminate();
    const r = ++request;
    $("viewRun").hidden = true;
    msg("Simulating both aircraft…");
    const payload = { scenario, amplitude, options: [baseline, test], both: pairMode === "stock" };
    const fallback = () =>
      setTimeout(() => {
        if (r !== request || disposed) return;
        try {
          show({
            runs: payload.options.map((o, i) =>
              record(o, payload.scenario, payload.both || i === 1, payload.amplitude),
            ),
          });
        } catch (e) {
          msg(e.message);
        }
      }, 10);
    try {
      worker = new Worker(new URL("./lab-worker.js", import.meta.url), {
        type: "module",
      });
      worker.onmessage = (e) => {
        if (r === request) {
          worker.terminate();
          show(e.data);
        }
      };
      worker.onerror = (e) => {
        e.preventDefault();
        if (r === request) {
          worker.terminate();
          fallback();
        }
      };
      worker.postMessage(payload);
    } catch {
      fallback();
    }
  }
  $("channel").onchange = (e) => {
    key = Object.keys(channels)[+e.target.value];
    draw();
  };
  $("window").onchange = (e) => {
    scale = 1 / 2 ** +e.target.value;
    draw();
  };
  $("seek").oninput = (e) => {
    playing = false;
    index = +e.target.value;
    draw();
  };
  $("trace").onpointerdown = (e) => {
    if (key === "spectrum") return;
    const r = e.target.getBoundingClientRect(),
      n = runs[0].length,
      length = Math.round(n * scale);
    index =
      clamp(index - Math.round(length / 2), 0, n - length) +
      Math.round(
        clamp((((e.clientX - r.left) / r.width) * 930 - 85) / 820) *
          (length - 1),
      );
    playing = false;
    draw();
  };
  $("playback").onclick = () => {
    cancelAnimationFrame(handle);
    playing = !playing;
    if (playing) {
      if (index === runs[0].length - 1) index = 0;
      memoryTime = index * dt;
      last = performance.now();
      handle = requestAnimationFrame(animate);
    }
    draw();
  };
  if (archived) {
    show({ runs: [flightLog] });
  } else if (compare) {
    $("scenario").onchange = (e) => {
      scenario = +e.target.value;
      execute();
    };
    $("amplitude").onchange = (e) => {
      amplitude = +e.target.value / 100;
      execute();
    };
    execute();
  } else {
    $("rotorStudies").onclick=()=>{
      const prop=byId.get(test.parts?.prop);
      const frame=frames[test.frame];
      closeStudies?.();
      closeStudies=rotorPanel({
        diameter:(prop?.diam??frame.diam)*test.diameter/100,
        pitch:(prop?.nominalPitch??frame.pitch)*test.pitch/100,
        blades:test.blades,
      });
    };
    function selectPair(mode) {
      pairMode = mode;
      if (mode === "practice") {
        baseline = { ...config };
        test = { ...config };
      } else {
        [baseline, test] = workshopPair(equipped, mode);
      }
      for (let i = 0; i < scenarios.length; i++) {
        $("scenario").options[i].textContent = scenarioName(i);
      }
    }
    if ($("labPair")) $("labPair").onchange = e => {
      selectPair(e.target.value);
      if (scenario < 15 && pairMode !== "practice") scenario = 21;
      $("scenario").value = scenario;
      edit();
      $("scenario").onchange({ target: $("scenario") });
    };
    $("level").onchange = (e) => {
      level = +e.target.value;
      edit();
    };
    $("scenario").onchange = (e) => {
      scenario = +e.target.value;
      if (scenario >= 15) {
        key = {
          15: "rotorLift",
          16: "rpm",
          17: "wind",
          18: "rotorLift",
          19: "rotorLift",
          20: "motion",
          21:"drift",22:"density",23:"atmosphere",24:"atmosphere",
          25:"volts",26:"moisture",27:"wind",28:"passingWake",
        }[scenario];
        $("channel").value = Object.keys(channels).indexOf(key);
      }
      execute();
    };
    $("run").onclick = () => {
      $("setup").open = false;
      execute();
    };
    $("capture").onclick = () => {
      baseline = { ...test };
      execute();
    };
    $("restore").onclick = () => {
      test = { ...baseline };
      edit();
      execute();
    };
    $("factory").onclick = () => {
      selectPair("practice");
      baseline = factory();
      test = { ...baseline };
      edit();
      execute();
    };
    $("apply").onclick = () => {
      try {
        checkGeometry(test);
        apply({ ...test });
      } catch (e) {
        msg(e.message);
      }
    };
    function list() {
      const el = $("library");
      el.replaceChildren();
      saved.forEach((s, i) => {
        const b = document.createElement("button");
        b.className = "btn";
        b.textContent = "Load · " + s.name;
        b.onclick = () => {
          selectPair("practice");
          baseline = validated(s.a, frames.length);
          test = validated(s.b, frames.length);
          scenario = s.scenario;
          $("scenario").value = scenario;
          edit();
          execute();
        };
        el.appendChild(b);
      });
    }
    $("saveExp").onclick = () => {
      const name =
        $("name").value.trim() ||
        scenarios[scenario] + " " + (saved.length + 1);
      saved.unshift({ name, a: { ...baseline }, b: { ...test }, scenario });
      msg(
        store("apex.experiments", saved)
          ? "Saved on this device."
          : "Storage unavailable. Kept until you close the lab.",
      );
      list();
    };
    const badges = () => {
      $("badges").textContent = completed.length + " / " + lessons.length;
    };
    $("lesson").onchange = (e) => {
      lesson = +e.target.value;
      const l = lessons[lesson],
        body = $("quiz");
      if (!l) {
        body.innerHTML = "";
        return;
      }
      const [
        ,
        ,
        id,
        field,
        value,
        channel,
        instruction,
        question,
        answers,
        correct,
        reason,
      ] = l;
      body.innerHTML =
        "<p>" +
        instruction +
        "</p><b>" +
        question +
        '</b><div class="choices">' +
        answers.map((a, i) => button("answer" + i, a)).join("") +
        '</div><p role="status"></p>' +
        button("lessonRun", "Run controlled pair");
      answers.forEach(
        (_, i) =>
          ($("answer" + i).onclick = () => {
            body.querySelector("[role=status]").textContent =
              (i === correct ? "Correct. " : "Try again. ") + reason;
            if (i === correct && !completed.includes(lesson)) {
              completed.push(lesson);
              store("apex.lessons", completed);
              badges();
            }
          }),
      );
      $("lessonRun").onclick = () => {
        if (pairMode !== "practice") selectPair("practice");
        scenario = id;
        baseline = { ...factory(), frame: test.frame };
        test = field ? { ...baseline, [field]: value } : { ...baseline };
        key = channel;
        $("channel").value = Object.keys(channels).indexOf(key);
        $("scenario").value = id;
        $("setup").open = false;
        edit();
        execute();
        root.scrollIntoView?.();
      };
    };
    edit();
    badges();
    list();
    execute();
  }
  return () => {
    disposed = true;
    closeDrive?.();
    closeStudies?.();
    stopAssistant();
    worker?.terminate();
    cancelAnimationFrame(handle);
  };
}
function checkGeometry(o) {
  const frame = frames[o.frame];
  if (
    frame.diam * 0.0254 * o.diameter >=
    (frame.span * 0.001 * o.span) / Math.SQRT2
  )
    throw Error(
      "The disks would intersect. Reduce diameter or extend the arms.",
    );
}
