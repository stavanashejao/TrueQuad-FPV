import labels from "./labels.json" with { type: "json" };
import {
  axes,
  current,
  rate,
  throttleCurve,
  limits,
  versions,
} from "./profile.js";
import { explain, metadata } from "./help.js";
export const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const t = (k) => labels["pidTuning" + k] ?? labels[k] ?? k;
export const options = (rows, v) =>
  rows
    .map(
      ([id, name]) =>
        '<option value="' +
        esc(id) +
        '" ' +
        (id === v ? "selected" : "") +
        ">" +
        esc(name) +
        "</option>",
    )
    .join("");
export const box = (title, content, open = true) =>
  '<details class="bfBox" ' +
  (open ? "open" : "") +
  "><summary>" +
  esc(t(title)) +
  "</summary><div>" +
  content +
  "</div></details>";
export const group = (title, content) =>
  '<div class="bfGroup"><strong>' +
  esc(t(title)) +
  "</strong>" +
  content +
  "</div>";
export const sliderFields = [
  ["simplified_d_gain", "DGainSlider"],
  ["simplified_pi_gain", "PIGainSlider"],
  ["simplified_feedforward_gain", "ResponseSlider"],
  ["simplified_d_max_gain", "DMaxGainSlider"],
  ["simplified_dmax_gain", "DMaxGainSlider"],
  ["simplified_i_gain", "IGainSlider"],
  ["simplified_pitch_d_gain", "RollPitchRatioSlider"],
  ["simplified_pitch_pi_gain", "PitchPIGainSlider"],
  ["simplified_master_multiplier", "MasterSlider"],
];
const labelsByKey = Object.fromEntries([
  ...sliderFields,
  ...Object.entries({
    motor_idle: "configurationMotorIdle",
    dshot_idle_value: "configurationMotorIdle",
    simplified_pids_mode: "SliderPidsMode",
    simplified_gyro_filter_multiplier: "GyroFilterSlider",
    simplified_dterm_filter_multiplier: "DTermFilterSlider",
    rates_type: "RatesType",
    thr_mid: "receiverThrottleMid",
    thr_hover: "receiverThrottleHover",
    thr_expo: "receiverThrottleExpo",
    throttle_limit_type: "ThrottleLimitType",
    throttle_limit_percent: "ThrottleLimitPercent",
    feedforward_jitter_factor: "FeedforwardJitter",
    feedforward_smooth_factor: "FeedforwardSmoothFactor",
    feedforward_averaging: "FeedforwardAveraging",
    feedforward_boost: "FeedforwardBoost",
    feedforward_max_rate_limit: "FeedforwardMaxRateLimit",
    feedforward_transition: "FeedforwardTransition",
    tpa_mode: "TPAMode",
    tpa_rate: "TPARate",
    tpa_breakpoint: "TPABreakPoint",
    iterm_relax: "ItermRelaxAxes",
    iterm_relax_type: "ItermRelaxType",
    iterm_relax_cutoff: "ItermRelaxCutoff",
    iterm_rotation: "ItermRotation",
    anti_gravity_gain: "AntiGravityGain",
    d_max_gain: "DMaxGain",
    d_max_advance: "DMaxAdvance",
    angle_p_gain: "Strength",
    angle_limit: "LevelAngleLimit",
    throttle_boost: "ThrottleBoost",
    motor_output_limit: "MotorOutputLimit",
    dyn_idle_min_rpm: "IdleMinRpm",
    vbat_sag_compensation: "VbatSagCompensation",
    thrust_linear: "ThrustLinearization",
    rpm_filter_harmonics: "RpmHarmonics",
    rpm_filter_min_hz: "RpmMinHz",
    rpm_filter_q: "RpmQ",
    rpm_filter_fade_range_hz: "RpmFadeRangeHz",
    dyn_notch_count: "DynamicNotchCount",
    dyn_notch_q: "DynamicNotchQ",
    dyn_notch_min_hz: "DynamicNotchMinHz",
    dyn_notch_max_hz: "DynamicNotchMaxHz",
    yaw_lowpass_hz: "StaticCutoffFrequency",
    rc_smoothing: "receiverRcSmoothing",
    rc_smoothing_setpoint_cutoff: "receiverRcSmoothingSetpointHz",
    rc_smoothing_auto_factor: "receiverRcSmoothingAutoFactor",
    rc_smoothing_throttle_cutoff: "receiverRcSmoothingThrottleCutoffHz",
    rc_smoothing_auto_factor_throttle: "receiverRcSmoothingAutoFactorThrottle",
    rc_smoothing_feedforward_cutoff: "receiverRcSmoothingFeedforwardCutoff",
    deadband: "receiverDeadband",
    yaw_deadband: "receiverYawDeadband",
  }),
]);
for (const prefix of ["gyro", "dterm"]) {
  for (const [k, v] of Object.entries({
    lpf1_type: "LowpassFilterType",
    lpf1_dyn_min_hz: "MinCutoffFrequency",
    lpf1_dyn_max_hz: "MaxCutoffFrequency",
    lpf1_static_hz: "StaticCutoffFrequency",
    lpf2_static_hz: "StaticCutoffFrequency",
    lpf2_type: "LowpassFilterType",
    lpf1_dyn_expo: "DTermLowpassDynExpo",
  }))
    labelsByKey[prefix + "_" + k] = v;
  for (const id of prefix === "gyro" ? ["1", "2"] : [""]) {
    labelsByKey[prefix + "_notch" + id + "_hz"] = "CenterFrequency";
    labelsByKey[prefix + "_notch" + id + "_cutoff"] = "CutoffFrequency";
  }
}
export const title = (k) => t(labelsByKey[k] || k);
const choice = {
  BETAFLIGHT: "Betaflight",
  ACTUAL: "Actual",
  QUICK: "Quick",
  RACEFLIGHT: "Raceflight",
  "2_POINT": "2 Point",
  "3_POINT": "3 Point",
  "4_POINT": "4 Point",
  RP_INC: "RP (increment only)",
  RPY_INC: "RPY (increment only)",
  SETPOINT: "Setpoint",
  GYRO: "Gyro",
};
export function help(c, k) {
  const [d, a, b, n, scope] = versions[c.v][k],
    meta = metadata(k);
  return (
    '<div class="bfHelp"><b>' +
    k +
    "</b> · " +
    scope +
    " · " +
    meta.axis +
    " · " +
    (Array.isArray(a) ? a.join(" / ") : a + " – " + b + " " + meta.unit) +
    " · Default " +
    d +
    "<br>" +
    esc(explain(k)) +
    " " +
    esc(meta.depends) +
    ".<br>Betaflight " +
    c.v +
    " · cli/settings.c L" +
    n +
    "</div>"
  );
}
export function factor(c, k) {
  if (k === "anti_gravity_gain") return 0.1;
  if (/^(motor_idle|dshot_idle_value|feedforward_transition)$/.test(k))
    return 0.01;
  if (/^simplified_|^thr_(mid|hover|expo)$/.test(k)) return 0.01;
  if (/_rc_rate$/.test(k))
    return ["ACTUAL", "RACEFLIGHT"].includes(c.rates_type) ? 10 : 0.01;
  if (/_srate$/.test(k))
    return ["ACTUAL", "QUICK"].includes(c.rates_type)
      ? 10
      : c.rates_type === "RACEFLIGHT"
        ? 1
        : 0.01;
  if (/^(yaw|pitch|roll)_expo$/.test(k))
    return c.rates_type === "RACEFLIGHT" ? 1 : 0.01;
  return 1;
}
function number(c, k, extra = "") {
  const [, min, max] = limits(c, k),
    f = factor(c, k),
    fix = (x) => (x * f).toFixed(f === 0.01 ? 2 : f === 0.1 ? 1 : 0);
  return (
    '<input type="number" inputmode="' +
    (f < 1 ? "decimal" : "numeric") +
    '" data-bf="' +
    k +
    '" aria-label="' +
    k +
    '" min="' +
    fix(min) +
    '" max="' +
    fix(max) +
    '" step="' +
    f +
    '" value="' +
    fix(c[k]) +
    '" ' +
    extra +
    ">"
  );
}
const question = (k) =>
  '<button class="bfQ" data-help="' +
  k +
  '" aria-label="Help for ' +
  k +
  '">?</button>';
export function field(c, k, slider = false) {
  if (!(k in c)) return "";
  if (k === "rpm_filter_weights")
    return (
      '<div data-bf="rpm_filter_weights">' +
      c[k]
        .map(
          (weight, i) =>
            '<label class="bfRow"><span>' +
            t("RpmWeight").replace("{{index}}", i + 1) +
            '</span><input type="number" data-weight="' +
            i +
            '" min="0" max="100" aria-label="Weight ' +
            (i + 1) +
            '" value="' +
            weight +
            '" ' +
            (i >= c.rpm_filter_harmonics ? "disabled" : "") +
            "></label>",
        )
        .join("") +
      "</div>"
    );
  const [, a, b] = limits(c, k),
    val = c[k];
  const select = Array.isArray(a);
  const master = k.includes("filter_multiplier")
    ? k.replace("_multiplier", "")
    : null;
  const disabled =
    slider && (master ? c[master] === "OFF" : c.simplified_pids_mode === "OFF");
  const attr = disabled ? "disabled" : "";
  const name = title(k).split("\n");
  let ctrl = select
    ? '<select aria-label="' +
      k +
      '" data-bf="' +
      k +
      '">' +
      options(
        a.map((v) => [v, choice[v] || v]),
        val,
      ) +
      "</select>"
    : number(c, k, attr);
  if (slider)
    ctrl +=
      '<input aria-label="' +
      k +
      ' slider" type="range" data-move="' +
      k +
      '" min="' +
      a +
      '" max="' +
      b +
      '" step="5" value="' +
      val +
      '" ' +
      attr +
      ">";
  return (
    '<div class="bfRow ' +
    (slider ? "bfRange" : "") +
    '">' +
    (master ? toggle(master, c[master] === "ON") : "") +
    "<span>" +
    esc(name[0]) +
    (name[1] ? "<i>" + esc(name[1]) + "</i>" : "") +
    "</span>" +
    ctrl +
    question(k) +
    "</div>"
  );
}
function toggle(k, on) {
  return (
    '<input type="checkbox" role="switch" aria-label="' +
    k +
    '" data-bf="' +
    k +
    '" ' +
    (on ? "checked" : "") +
    ">"
  );
}
export const rows = (c, keys) =>
  keys
    .split(" ")
    .map((k) => field(c, k))
    .join("");
const colors = ["#e24761", "#49c747", "#477ac7"];
function matrix(headers, rows) {
  return (
    '<div class="bfTable"><table><thead><tr><th></th>' +
    headers.map((x) => "<th>" + t(x) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows +
    "</tbody></table></div>"
  );
}
const axisCell = (x, i, rc = false) =>
  '<th><span style="background:' +
  colors[i] +
  '">' +
  (rc ? t("controlAxis" + x[0].toUpperCase() + x.slice(1)) : x.toUpperCase()) +
  "</span></th>";
// App 2026.12.2 PidPhysicalUnits.ts conversions. These are reference
// values from the displayed gains, not torque measurements from Flight.
export function physicalUnits(c) {
  return matrix(
    [
      "PhysicalUnitP",
      "PhysicalUnitI",
      "PhysicalUnitD",
      "PhysicalUnitD",
      "PhysicalUnitF",
    ],
    axes
      .map((x, i) => {
        const p = c["p_" + x] * 0.032029,
          ki = c["i_" + x] * 0.244381 * (i === 2 ? 2.5 : 1);
        const lead = (k) =>
          p ? ((0.529 * c[k + "_" + x]) / p).toFixed(1) : "—";
        const values = [
          (10 * p).toFixed(1),
          p && ki ? ((1000 * p) / ki).toFixed(0) : "—",
          lead("d"),
          lead(c.v === current ? "d_max" : "d_min"),
          p ? ((0.13754 * c["f_" + x]) / p).toFixed(1) : "—",
        ];
        return (
          "<tr>" +
          axisCell(x, i) +
          values.map((v) => "<td>" + v + "</td>").join("") +
          "</tr>"
        );
      })
      .join(""),
  );
}
export function pid(c, expert, showAll = false) {
  const modern = c.v === current;
  const sliders =
    field(c, "simplified_pids_mode") +
    '<div class="bfScale">' +
    ["SliderLow", "SliderDefault", "SliderHigh"]
      .map((k) => "<span>" + t(k) + "</span>")
      .join("") +
    "</div>" +
    sliderFields
      .map(([k], i) =>
        expert || i < 3 || c[k] !== 100 ? field(c, k, true) : "",
      )
      .join("");
  const d = modern ? ["Derivative", "DMax"] : ["DMax", "Derivative"];
  const table = matrix(
    ["Proportional", "Integral", ...d, "Feedforward"],
    axes
      .map(
        (x, i) =>
          "<tr>" +
          axisCell(x, i) +
          ["p", "i", "d", modern ? "d_max" : "d_min", "f"]
            .map((prefix) => {
              const k = prefix + "_" + x;
              return (
                "<td>" +
                number(
                  c,
                  k,
                  c.simplified_pids_mode !== "OFF" &&
                    i < c.simplified_pids_mode.length
                    ? "disabled"
                    : "",
                ) +
                "</td>"
              );
            })
            .join("") +
          "</tr>",
      )
      .join(""),
  );
  return (
    '<div class="bfColumns"><div>' +
    box("Sliders", sliders) +
    box(
      "Basic",
      table +
        '<div class="bfNote">' +
        t("PhysicalUnits") +
        ' · Firmware reference</div><div id="bfUnits">' +
        physicalUnits(c) +
        "</div>" +
        '<div class="bfNote">Select OFF to edit gains directly. RP leaves yaw editable. Sliders recalculate the covered axes.</div>',
    ) +
    (showAll
      ? box(
          "MiscSettings",
          ["Altitude", "Mag", "Gps"]
            .map(
              (k) =>
                '<div class="bfRow"><span>' +
                t(k) +
                "</span>Reference only</div>",
            )
            .join("") +
            '<div class="bfNote">These modes have no flight controller in TrueQuad. Search settings for their firmware entries.</div>',
        )
      : "") +
    box(
      "Angle",
      rows(
        c,
        "level_race_mode angle_p_gain angle_limit angle_feedforward angle_feedforward_smoothing_ms angle_earth_ref",
      ) + '<div class="bfNote">Level mode only</div>',
    ) +
    box(
      "Horizon",
      rows(
        c,
        "horizon_level_strength horizon_limit_sticks horizon_limit_degrees horizon_ignore_sticks horizon_delay_ms",
      ) +
        '<div class="bfNote">Choose Horizon under Controller settings in Acro.</div>',
    ) +
    box(
      "Acro Trainer",
      rows(
        c,
        "acro_trainer_angle_limit acro_trainer_lookahead_ms acro_trainer_gain",
      ),
    ) +
    box(
      "Crash recovery",
      rows(
        c,
        "crash_recovery crash_dthreshold crash_gthreshold crash_setpoint_threshold crash_delay crash_time crash_recovery_angle crash_recovery_rate crash_limit_yaw",
      ) +
        '<div class="bfNote">Virtual recovery needs a saturated mixer and a sudden rate error. DISARM stops the virtual motors for this run.</div>',
    ) +
    box(
      "EZ Landing",
      rows(
        c,
        "mixer_type ez_landing_threshold ez_landing_limit ez_landing_speed",
      ) +
        '<div class="bfNote">Select EZLANDING for the landing controls. Speed needs a shop GPS.</div>',
    ) +
    box(
      "MotorSettings",
      rows(
        c,
        "yaw_motors_reversed throttle_boost motor_output_limit dyn_idle_min_rpm vbat_sag_compensation thrust_linear",
      ),
    ) +
    "</div><div>" +
    box(
      "PidSettings",
      group(
        "FeedforwardGroup",
        rows(
          c,
          "feedforward_jitter_factor feedforward_smooth_factor feedforward_averaging feedforward_boost feedforward_max_rate_limit feedforward_transition",
        ),
      ) +
        group("TpaGroup", rows(c, "tpa_mode tpa_rate tpa_breakpoint")) +
        group(
          "ItermRelax",
          rows(c, "iterm_relax iterm_relax_type iterm_relax_cutoff"),
        ) +
        group("AntiGravity", field(c, "anti_gravity_gain")) +
        field(c, "iterm_rotation") +
        group("DMaxSettingTitle", rows(c, "d_max_gain d_max_advance")),
    ) +
    box(
      "CLI",
      rows(
        c,
        "tpa_low_rate tpa_low_breakpoint tpa_low_always anti_gravity_cutoff_hz anti_gravity_p_gain pid_at_min_throttle acc_limit acc_limit_yaw pidsum_limit pidsum_limit_yaw iterm_windup iterm_limit throttle_boost_cutoff feedforward_yaw_hold_gain feedforward_yaw_hold_time dyn_idle_p_gain dyn_idle_i_gain dyn_idle_d_gain dyn_idle_max_increase dyn_idle_start_increase motor_idle dshot_idle_value",
      ),
      false,
    ) +
    "</div></div>"
  );
}
export function rates(c) {
  const m = c.rates_type,
    actual = m === "ACTUAL",
    race = m === "RACEFLIGHT",
    quick = m === "QUICK",
    bf = m === "BETAFLIGHT";
  const head = [
    actual ? "RcRateActual" : race ? "RcRateRaceflight" : "RcRate",
    race ? "RateRaceflight" : actual || quick ? "RateQuickRates" : "Rate",
    bf ? "RcExpo" : m === "KISS" ? "RcExpoKISS" : "RcExpoRaceflight",
    bf ? "RcRateActual" : "MaxVel",
  ];
  const table = matrix(
    head,
    axes
      .map(
        (x, i) =>
          "<tr>" +
          axisCell(x, i, true) +
          ["rc_rate", "srate", "expo"]
            .map((k) => "<td>" + number(c, x + "_" + k) + "</td>")
            .join("") +
          '<td data-speed="' +
          x +
          '"></td></tr>',
      )
      .join(""),
  );
  return (
    '<div class="bfColumns"><div>' +
    field(c, "rates_type") +
    box("RateSetup", table) +
    box(
      "ThrottleCurvePreview",
      rows(
        c,
        "throttle_limit_type throttle_limit_percent thr_mid thr_hover thr_expo",
      ) + '<div id="bfThrottle"></div>',
    ) +
    "</div><div>" +
    box(
      "RatesCurve",
      '<div id="bfCurve"></div><div class="bfNote">Stick travel · °/s · Acro</div>',
    ) +
    box(
      "CLI",
      rows(
        c,
        "roll_rate_limit pitch_rate_limit yaw_rate_limit quickrates_rc_expo",
      ),
    ) +
    "</div></div>"
  );
}
export function previews(root, c) {
  const units = root.querySelector("#bfUnits");
  if (units) units.innerHTML = physicalUnits(c);
  if (!root.querySelector("#bfCurve")) return;
  const svg = (paths) =>
    '<svg viewBox="0 0 320 150" role="img" aria-label="Response curve"><path stroke="#737373" stroke-width=".6" d="M0 75H320 M160 0V150 M0 0H320V150H0Z" fill="none"/>' +
    paths.join("") +
    "</svg>";
  const line = (fn, color, i) =>
    '<polyline stroke-width="2.4" stroke="' +
    color +
    '" stroke-dasharray="' +
    ["none", "9 4", "2 5"][i] +
    '" fill="none" points="' +
    Array.from(
      { length: 101 },
      (_, j) => 3.2 * j + "," + fn(j / 100).toFixed(2),
    ).join(" ") +
    '"/>';
  const max = Math.max(1, ...axes.map((x) => rate(c, x, 1)));
  root.querySelector("#bfCurve").innerHTML = svg(
    axes.map((x, i) => {
      root.querySelector('[data-speed="' + x + '"]').textContent = Math.round(
        c.rates_type === "BETAFLIGHT"
          ? rate(c, x, 0.0001) * 10000
          : rate(c, x, 1),
      );
      return line((u) => 75 - (72 * rate(c, x, 2 * u - 1)) / max, colors[i], i);
    }),
  );
  root.querySelector("#bfThrottle").innerHTML = svg([
    line((x) => 148 - 146 * throttleCurve(c, x), "#f5a623", 0),
  ]);
}
export function filters(c) {
  const lpf = (p, n) => {
    const prefix = p + "_lpf" + n + "_";
    const dyn = c[prefix + "dyn_min_hz"] > 0;
    const mode =
      n === 1
        ? '<label class="bfRow"><span>' +
          t("GyroLowpassMode") +
          '</span><select data-dyn="' +
          p +
          '">' +
          options(
            [
              [0, t("LowpassStatic")],
              [1, t("LowpassDynamic")],
            ],
            +dyn,
          ) +
          "</select></label>"
        : "";
    return group(
      (p === "gyro" ? "Gyro" : "DTerm") + "Lowpass" + (n === 2 ? "2" : ""),
      mode +
        (dyn ? ["dyn_min_hz", "dyn_max_hz", "dyn_expo"] : ["static_hz"])
          .concat("type")
          .map((k) => field(c, prefix + k))
          .join(""),
    );
  };
  const notch = (id, name) =>
    group(name, rows(c, id + "_hz " + id + "_cutoff"));
  return (
    '<div class="bfScale">' +
    ["SliderHighFiltering", "SliderDefaultFiltering", "SliderLowFiltering"]
      .map((k) => "<span>" + t(k) + "</span>")
      .join("") +
    "</div>" +
    field(c, "simplified_gyro_filter_multiplier", true) +
    field(c, "simplified_dterm_filter_multiplier", true) +
    rows(
      c,
      "pid_process_denom gyro_offset_yaw yaw_spin_recovery yaw_spin_threshold",
    ) +
    '<div class="bfNote">pid_process_denom divides an 8 kHz gyro clock. The simulator runs up to 1.9 kHz and repeats the fastest settings. Notches above half the PID rate are bypassed. Dynamic and RPM filters follow the modeled motors.</div><div class="bfColumns"><div>' +
    box(
      "NonProfileFilterSettings",
      lpf("gyro", 1) +
        lpf("gyro", 2) +
        notch("gyro_notch1", "GyroNotchFilter") +
        notch("gyro_notch2", "GyroNotchFilter2") +
        group(
          "RpmFilterGroup",
          rows(
            c,
            "rpm_filter_harmonics rpm_filter_min_hz rpm_filter_q rpm_filter_weights rpm_filter_fade_range_hz rpm_filter_lpf_hz",
          ),
        ) +
        group(
          "DynamicNotchFilterGroup",
          rows(
            c,
            "dyn_notch_count dyn_notch_q dyn_notch_min_hz dyn_notch_max_hz",
          ),
        ),
    ) +
    "</div><div>" +
    box(
      "FilterSettings",
      lpf("dterm", 1) +
        lpf("dterm", 2) +
        notch("dterm_notch", "DTermNotchFiltersGroup") +
        group("YawLowpassFiltersGroup", field(c, "yaw_lowpass_hz")),
    ) +
    "</div></div>"
  );
}
export function receiver(c) {
  return (
    box(
      "receiverDeadband",
      rows(
        c,
        "mid_rc min_check max_check deadband yaw_deadband yaw_control_reversed fpv_mix_degrees",
      ),
    ) +
    box(
      "Board alignment and trim",
      rows(
        c,
        "align_board_roll align_board_pitch align_board_yaw acc_trim_roll acc_trim_pitch acc_lpf_hz",
      ),
      false,
    ) +
    box(
      "Motor telemetry and RPM limit",
      rows(
        c,
        "dshot_bidir motor_poles motor_kv airmode_start_throttle_percent rpm_limit rpm_limit_value rpm_limit_p rpm_limit_i rpm_limit_d",
      ) +
        '<div class="bfNote">Turn on dshot_bidir for virtual ESC telemetry, dynamic idle, RPM filters and the RPM limiter. The virtual motor has 14 poles. Changing motor_kv here changes only the limiter estimate.</div>',
      false,
    ) +
    box(
      "Voltage meter and protection",
      rows(
        c,
        "use_cbat_alerts cbat_alert_percent bat_capacity force_battery_cell_count vbat_scale vbat_divider vbat_multiplier vbat_display_lpf_period vbat_sag_lpf_period vbat_max_cell_voltage vbat_warning_cell_voltage vbat_min_cell_voltage vbat_hysteresis vbat_duration_for_warning vbat_duration_for_critical use_vbat_alerts vbat_cutoff_percent",
      ) +
        '<div class="bfNote">One active pack per build. Meter calibration affects reported voltage. Critical cutoff reduces manual throttle over ten seconds. Restart the run to reset the latch.</div>',
      false,
    ) +
    box(
      "receiverRcSmoothing",
      rows(
        c,
        "rc_smoothing rc_smoothing_setpoint_cutoff rc_smoothing_auto_factor rc_smoothing_throttle_cutoff rc_smoothing_auto_factor_throttle rc_smoothing_feedforward_cutoff",
      ) + '<div class="bfNote">Set the cutoff to zero for Auto.</div>',
    )
  );
}
