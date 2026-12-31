import * as T from "three";
import { parks, inside } from "./catalog.js";
import { raceLine, gateNormal, crossed } from "./race.js";

// Editor files carry explicit SI coordinates. Start pads are the ten
// surveyed race starts in each park. A finish is the final one-way gate.
export function template(id, base = 0) {
  const { revision, races } = parks[id],
    r = races[base];
  return {
    v: 1,
    park: parks[id].id,
    revision,
    units: "m",
    pad: r.id,
    heading: 0,
    gates: raceLine(r).map((p) => [p.x, p.y, p.z, r.radius, 0]),
  };
}
export function parseLine(id, text) {
  if (typeof text !== "string" || text.length > 4096)
    throw Error("Use a route code under 4 KB.");
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw Error("Incomplete route code.");
  }
  const park = parks[id];
  if (
    obj?.v !== 1 ||
    obj.park !== park.id ||
    obj.revision !== park.revision ||
    obj.units !== "m" ||
    obj.heading !== 0
  )
    throw Error(
      "Choose the matching park and map revision. Only metre routes are supported.",
    );
  const index = park.races.findIndex((x) => x.id === obj.pad);
  if (
    index < 0 ||
    !Array.isArray(obj.gates) ||
    obj.gates.length < 2 ||
    obj.gates.length > 24
  )
    throw Error("Choose a launch pad and 2–24 gates.");
  const result = template(id, index),
    anchor = park.races[index].place;
  let prior = new T.Vector3(anchor.x, anchor.y, anchor.z + 58);
  result.gates = obj.gates.map((g, i) => {
    if (!Array.isArray(g) || g.length !== 5 || !g.every(Number.isFinite))
      throw Error("Check the numbers at gate " + (i + 1));
    const [x, y, z, r, angle] = g;
    if (
      !inside(id, x, z, y) ||
      Math.max(Math.abs(x), Math.abs(z)) > park.half - r - 2 ||
      y < r ||
      y + r > park.ceiling ||
      r < (park.schema ? 1 : 2) ||
      r > 12 ||
      Math.abs(angle) > 70
    )
      throw Error(
        "Check gate " +
          (i + 1) +
          " position, radius (2–12 m) or rotation (±70°).",
      );
    const p = new T.Vector3(x, y, z);
    if (prior.distanceTo(p) < (park.schema ? 2 : 5) || prior.distanceTo(p) > (park.schema ? park.half*2.85 : 450))
      throw Error("Use 5–450 m spacing at gate " + (i + 1));
    prior = p;
    return g.slice();
  });
  return result;
}
export function customRace(id, obj) {
  const def = parseLine(id, JSON.stringify(obj));
  const source = parks[id].races.find((x) => x.id === def.pad);
  const gates = def.gates.map((g) => new T.Vector3().fromArray(g));
  const { x, y, z } = source.place;
  const start = new T.Vector3(x, y, z + 58);
  const normals = gates.map((p, i) => {
    const n = gateNormal(gates, i, start).applyAxisAngle(
      new T.Vector3(0, 1, 0),
      (def.gates[i][4] * Math.PI) / 180,
    );
    if (
      n.dot(
        p
          .clone()
          .sub(gates[i - 1] || start)
          .normalize(),
      ) < 0.04 ||
      (gates[i + 1] && n.dot(gates[i + 1].clone().sub(p).normalize()) < 0.04)
    )
      throw Error("Gate " + (i + 1) + " faces away from the line.");
    return n;
  });
  return {
    ...source,
    id: parkKey(id),
    name: "My circuit",
    night: false,
    gates,
    normals,
    definition: def,
  };
}
export const parkKey = (id) => "custom-" + parks[id].id;
export function checkLine(race, site, detect) {
  let prev = new T.Vector3(site.x, site.y + 0.45, site.z);
  for (const [i, p] of race.gates.entries()) {
    const count = Math.ceil(prev.distanceTo(p) / 0.4);
    let a = prev,
      valid = false;
    for (let j = 1; j <= count; j++) {
      const b = prev.clone().lerp(p, j / count),
        info = detect(b, 0.34);
      if (info.hit || info.floor > b.y - 0.34)
        throw Error(
          "Blocked approach to gate " + (i + 1) + ". Move or raise it.",
        );
      valid ||= crossed(
        a,
        b,
        p,
        race.normals[i],
        race.definition.gates[i][3] - 0.74,
      );
      a = b;
    }
    if (!valid) throw Error("Change gate " + (i + 1) + " orientation.");
    prev = p;
  }
}
export function editor(id, initial, panel, back, save) {
  let line = initial ? structuredClone(initial) : template(id),
    undo = [],
    selected = 0;
  function draw() {
    const g = line.gates[selected],
      park = parks[id];
    panel(
      "Circuit studio",
      `<div class="lineLab"><canvas width="760" height="260"></canvas>
   <label>Start pad · facing north<select id="linePad">${park.races.map((r) => '<option value="' + r.id + '" ' + (r.id === line.pad ? "selected" : "") + ">" + r.place.name + "</option>").join("")}</select></label>
   <label>Gate<select id="lineGate">${line.gates.map((_, i) => "<option " + (selected === i ? "selected" : "") + ' value="' + i + '">' + (i + 1) + (i === line.gates.length - 1 ? " · Finish" : "") + "</option>").join("")}</select></label>
   <div class="lineFields">${["East m", "Altitude m", "South m", "Radius m", "Yaw offset °"].map((t, i) => "<label>" + t + '<input type="number" step="any" value="' + g[i] + '"></label>').join("")}</div>
   <div class="lineActions"><button id="insert">Insert</button><button id="cut">Remove</button><button id="duplicate">Duplicate</button><button id="earlier">Move earlier</button><button id="later">Move later</button><button id="undo">Undo</button></div>
   <p role="alert"></p>
   <button class="primary" id="lineTest">Test flight</button><button class="btn" id="lineSave">Save circuit</button>
   <details><summary>Local route code</summary><p>Copy to share. Paste another route here and import to edit it. Saving replaces this park’s circuit.</p><textarea maxlength="4096" aria-label="Route code" rows="4"></textarea><button class="btn" id="importLine">Import</button></details></div>`,
      back,
    );
    const root = document.querySelector(".lineLab"),
      el = (k) => root.querySelector("#" + k),
      text = root.querySelector("textarea");
    const canvas = root.querySelector("canvas"),
      ctx = canvas.getContext("2d");
    const note = root.querySelector("[role=alert]");
    function preview() {
      const { place } = park.races.find((r) => r.id === line.pad),
        pts = [[place.x, place.y, place.z + 58], ...line.gates];
      ctx.clearRect(0, 0, 760, 260);
      const xs = pts.map((p) => p[0]),
        zs = pts.map((p) => p[2]),
        left = Math.min(...xs),
        top = Math.min(...zs);
      const dx = Math.max(...xs) - left,
        dz = Math.max(...zs) - top,
        scale = Math.min(675 / Math.max(1, dx), 200 / Math.max(1, dz));
      ctx.strokeStyle = "#678692";
      ctx.lineWidth = 3;
      ctx.beginPath();
      const dots = pts.map(([x, , z]) => [
        380 + (x - left - dx / 2) * scale,
        130 + (z - top - dz / 2) * scale,
      ]);
      for (const [x, z] of dots) ctx.lineTo(x, z);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.font = "bold 18px sans-serif";
      dots.forEach(([x, z], i) => {
        ctx.fillStyle =
          i === selected + 1 ? "#ff852d" : i ? "#dde9ee" : "#52ead0";
        ctx.beginPath();
        ctx.arc(x, z, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#05131b";
        ctx.fillText(i || "S", x, z + 6);
      });
      text.value = JSON.stringify(line);
    }
    const checkpoint = () => {
      undo.push([structuredClone(line), selected]);
      if (undo.length > 48) undo.shift();
    };
    root.querySelectorAll("input").forEach((input, i) => {
      input.onfocus = checkpoint;
      input.oninput = () => {
        g[i] = input.valueAsNumber;
        note.textContent = "";
        if (g.every(Number.isFinite)) preview();
      };
    });
    function verify(fn) {
      try {
        fn();
      } catch (e) {
        note.textContent = e.message;
        note.scrollIntoView({ block: "nearest" });
      }
    }
    el("lineGate").onchange = (e) => {
      selected = +e.target.value;
      draw();
    };
    el("linePad").onchange = (e) => {
      checkpoint();
      line = template(id, e.target.selectedIndex);
      selected = 0;
      draw();
    };
    el("undo").disabled = !undo.length;
    el("undo").onclick = () => {
      [line, selected] = undo.pop();
      draw();
    };
    el("cut").disabled = line.gates.length <= 2;
    el("cut").onclick = () => {
      checkpoint();
      line.gates.splice(selected, 1);
      selected = Math.min(selected, line.gates.length - 1);
      draw();
    };
    el("duplicate").disabled = line.gates.length >= 24;
    el("duplicate").onclick = () => {
      checkpoint();
      line.gates.splice(++selected, 0, g.slice());
      draw();
    };
    for (const [key, delta] of [["earlier", -1], ["later", 1]]) {
      const target = selected + delta;
      el(key).disabled = !line.gates[target];
      el(key).onclick = () => {
        checkpoint();
        [line.gates[target], line.gates[selected]] = [g, line.gates[target]];
        selected = target;
        draw();
      };
    }
    el("insert").disabled = line.gates.length >= 24;
    el("insert").onclick = () => {
      checkpoint();
      const next = line.gates[selected + 1];
      const h = g.slice();
      for (let k = 0; k < 3; k++)
        h[k] = next
          ? (g[k] + next[k]) / 2
          : g[k] + (g[k] - line.gates[selected - 1][k]);
      line.gates.splice(++selected, 0, h);
      draw();
    };
    el("importLine").onclick = () =>
      verify(() => {
        const f = parseLine(id, text.value);
        customRace(id, f);
        checkpoint();
        line = f;
        selected = 0;
        draw();
      });
    for (const [key, test] of [
      ["lineTest", true],
      ["lineSave", false],
    ])
      el(key).onclick = () => verify(() => save(customRace(id, line), test));
    preview();
  }
  draw();
}
