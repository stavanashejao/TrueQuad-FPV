import { controller, tuningExtension } from "../tuning/presets.js";
import { basicKeys } from "../tuning/profile.js";

// Body X/Y/Z = pitch/yaw/roll. Observations span an uninterrupted run
// with the same tune. No storage, inference or allocations per frame.
const degree = 180 / Math.PI;
const names = ["pitch", "yaw", "roll"];
const labels = {
  wash: "Propwash? Let’s check",
  ring: "Wobble? Let’s check",
  peak: "Overshoot? Let’s check",
};
const state = () => ({
  center: 0,
  span: 0,
  target: 0,
  held: 0,
  peak: 0,
  sign: 0,
  cross: 0,
  window: 0,
  exposure: 0,
});
export class FlightCoach {
  constructor() {
    this.axes = names.map(state);
    this.issue = null;
  }
  observe(s) {
    if (s.o.presetMode !== "custom" || s.tick % 4) return;
    if (s.crashStopped || !s.powered) {
      if (!this.idle) this.reset();
      this.idle = true;
      return;
    }
    this.idle = false;
    for (let i = 0; i < 3; i++) {
      const a = this.axes[i],
        goal = s.setpoint[i] * degree,
        rate = s.sensor[i] * degree;
      const delta = rate - goal,
        err = Math.abs(delta),
        wake = s.fx?.wash ?? 0;
      a.exposure =
        wake > 0.18 && err > 12 ? a.exposure + 1 : Math.max(0, a.exposure - 1);
      if (a.exposure >= 10) this.note(s, i, "wash", wake * 100);
      // A rate overshoot needs a near-neutral entry followed by a held step.
      if (Math.abs(goal) < 12 && Math.abs(rate) < 18) {
        a.center++;
        a.span = 0;
      } else a.span++;
      if (a.center >= 8 && a.span > 0 && a.span <= 7 && Math.abs(goal) >= 45) {
        a.target = goal;
        a.held = 1;
        a.peak = 0;
        a.center = 0;
      }
      if (a.span > 7) a.center = 0;
      if (a.held) {
        if (
          Math.abs(goal - a.target) > Math.abs(a.target) * 0.06 ||
          wake > 0.15
        )
          a.held = 0;
        else {
          a.peak = Math.max(a.peak, rate / a.target - 1);
          if (++a.held === 24 && a.peak > 0.18)
            this.note(s, i, "peak", a.peak * 100);
        }
      }
      // Require repeated alternating excursions around a steady command,
      // with hysteresis to reject receiver noise and a slow pilot reversal.
      if (++a.window > 54 || Math.abs(goal) > 10 || wake > 0.12) {
        a.sign = a.cross = a.window = 0;
      } else if (err > 16) {
        const sign = Math.sign(delta);
        if (a.sign && a.sign !== sign) a.cross++;
        a.sign = sign;
        if (a.cross >= 5) this.note(s, i, "ring", a.cross);
      }
    }
  }
  reset() {
    this.axes = names.map(state);
  }
  note(s, axis, kind, value) {
    const priority = { peak: 1, ring: 2, wash: 3 };
    if (
      this.issue &&
      (priority[this.issue.kind] > priority[kind] ||
        (this.issue.kind === kind && this.issue.value >= value))
    )
      return;
    this.issue = {
      axis,
      kind,
      value: Math.round(value),
      time: Math.round(s.t * 10) / 10,
      limited: !!s.clipped,
    };
  }
}
export const coachKey = (o) =>
  "truequad.hint." + (o.parts?.fc ?? "loaner-" + o.frame) + "." + controller(o);
export const signature = (o) =>
  JSON.stringify([
    o.frame,
    o.parts,
    o.bf ?? o.altTune ?? basicKeys.map((k) => o[k]),
    Object.entries(o.extensions?.[controller(o)] ?? {})
      .filter(([k]) => tuningExtension(k))
      .sort(),
  ]);
export function advice(o, issue) {
  if (
    o.presetMode !== "custom" ||
    !issue ||
    !Object.hasOwn(labels, issue.kind) ||
    !Number.isInteger(issue.axis) ||
    !names[issue.axis] ||
    ![issue.time, issue.value].every(Number.isFinite)
  )
    return null;
  const { axis, kind, time, value } = issue;
  const f = controller(o),
    axisName = names[axis];
  const field = (k) =>
    f === "ap"
      ? "ATC_RAT_" + ["PIT", "YAW", "RLL"][axis] + "_" + k.toUpperCase()
      : f === "inav"
        ? "mc_" + k + "_" + axisName
        : f === "bf"
          ? k + "_" + axisName
          : k.toUpperCase();
  const slider = o.bf?.simplified_pids_mode?.includes(["P", "Y", "R"][axis]);
  const damping = slider ? "Damping" : field("d"),
    p = slider ? "Tracking" : field("p");
  const evidence =
    kind === "peak"
      ? value + "% above the held command"
      : kind === "wash"
        ? value + "% wake exposure during a tracking error"
        : value + " error reversals near neutral";
  const worn = Object.values(o.wear ?? {}).some((a) => a.some((v) => v > 0.01));
  const test = worn
    ? "Inspect damaged parts in Shop first. Repair and repeat the manoeuvre before editing gains."
    : issue.limited
      ? "Output hit its limit. Repeat with a smaller input and check battery sag before editing gains."
      : kind === "wash"
        ? "Try the same descent with forward speed. If the wobble fades, wake re-entry is likely. If it persists in clean air, try slightly more " +
          damping +
          " and watch motor heat."
        : kind === "ring"
          ? "Try lowering " +
            p +
            " slightly. Repeat in calm air. If the wobble stays, inspect gyro noise and delay."
          : "Try lowering " +
            p +
            " slightly and repeat the same stick step. If the peak stays, check feedforward and gyro delay.";
  return {
    label: labels[kind],
    evidence: axisName + " · " + time + " s · " + evidence,
    test,
  };
}
export function coachMarkup(o, issue) {
  const a = advice(o, issue);
  return a
    ? `<details class="flightCoach"><summary>${a.label}</summary><b>${a.evidence}</b><p>${a.test} Change one thing at a time.</p><small></small></details>`
    : "";
}
// Validate a suspected roll problem against the offline model's training
// domain in a separate, controlled synthetic experiment, never in the loop.
export function bindCoach(root, o, issue) {
  const el = root.querySelector(".flightCoach");
  if (!el || !o.bf || issue.axis !== 2 || typeof Worker === "undefined") return;
  el.addEventListener("toggle", () => {
    if (!el.open || el.dataset.checked) return;
    el.dataset.checked = "1";
    let worker;
    try {
      worker = new Worker(new URL("../lab-worker.js", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => {
        worker.terminate();
        if (data.pattern)
          el.querySelector("small").textContent =
            "Separate roll test · The offline model suggests checking " +
            data.pattern +
            ". Other causes are possible.";
      };
      worker.onerror = () => worker.terminate();
      worker.postMessage({
        options: [{ ...o, aid: 0 }],
        scenario: 0,
        amplitude: 0.48,
        coach: true,
      });
    } catch {
      worker?.terminate();
    }
  });
}

// 60 samples/s from the fixed 480 Hz clock. Count continuous upright banks
// separately so an inverted trick or an automatic return can't span two turns.
export class PracticeCoach {
  samples = 0;
  clipped = 0;
  wash = 0;
  bank = 0;
  turns = 0;
  loss = 0;
  observe(s, manual) {
    if (!manual) {
      this.bank = 0;
      return;
    }
    if (s.tick % 8) return;
    this.samples++;
    if (s.clipped) this.clipped++;
    if (s.fx?.wash > 0.18) this.wash++;
    const { x, y, z, w } = s.q;
    const tilt = 2 * (x * y + z * w);
    if (Math.abs(tilt) < 0.3 || s.up.y < 0.5) {
      this.bank = 0;
      return;
    }
    if (!this.bank || tilt * this.side < 0) {
      this.start = s.p.y;
      this.side = tilt;
      this.bank = 0;
    }
    if (++this.bank === 30) this.turns++;
    if (this.bank >= 30) this.loss = Math.max(this.loss, this.start - s.p.y);
  }
  summary() {
    if (this.samples < 60) return null;
    return {
      seconds: this.samples / 60,
      clipping: this.clipped / 60,
      wash: this.wash / 60,
      turns: this.turns,
      loss: this.loss,
    };
  }
}
