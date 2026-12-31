// Explanations for simulator trips only. Use the measured channel that tripped,
// never infer a short circuit from the smoke animation or a damaged part.
const labels = {
  fc: "Flight controller",
  esc: "ESC",
  vtx: "Video transmitter",
  pack: "Battery",
  rx: "Receiver",
  prop: "Propellers",
  motor: "Motor",
};
const positions = ["Front left", "Front right", "Rear right", "Rear left"];
const watts = (x) => x.toFixed(2) + " W";
const limit = (value, max, unit) =>
  value.toFixed(1) +
  " " +
  unit +
  " / " +
  max.toFixed(1) +
  " " +
  unit +
  " limit";
export function diagnoseFault(s, { part, reason, corner: i }) {
  const { p, build: b } = s.hw;
  const d = s.powertrain;
  const label = labels[part];
  const result = (cause, reading, fix) => ({
    component: label + " · " + p[part].name,
    cause,
    reading,
    fix,
  });
  if (reason.startsWith("Repair "))
    return result(
      "Existing damage blocked startup.",
      "100% wear",
      "Replace the failed part in Repairs.",
    );
  if (
    reason.endsWith("overvoltage") ||
    reason.endsWith("below starting voltage")
  ) {
    const board = p[part];
    const min = Math.max(p.fc.minCells, p.esc.minCells),
      max = Math.min(p.fc.maxCells, p.esc.maxCells);
    return result(
      "Battery cell count is " +
        (p.pack.cells > board.maxCells ? "too high" : "too low") +
        " for this board.",
      p.pack.cells +
        "S fitted · " +
        board.minCells +
        "–" +
        board.maxCells +
        "S supported",
      max < min
        ? "Choose an FC and ESC with matching input ranges."
        : "Match the pack to both boards (" +
            (min === max ? min : min + "–" + max) +
            "S).",
    );
  }
  if (reason.endsWith("motor burnout")) {
    const motor = p.motor;
    const drive = s.outputs[s.rotors?.channel[i] ?? i] * s.volts,
      nominal = 4.2 * motor.cells;
    const load = (Math.abs(d.torque[i]) * motor.kv * Math.PI) / 30,
      max = Math.max(2.5, motor.g * 0.28) * 2.8;
    const side = positions[i] + " motor";
    if (d.temp[i] > 142)
      return result(
        side + " overheated.",
        limit(d.temp[i], 142, "°C"),
        "Try lighter props and shorter throttle bursts.",
      );
    if (drive / nominal >= load / max)
      return result(
        side + " exceeded its drive voltage.",
        limit(drive, nominal, "V"),
        "Match motor voltage to the " + p.pack.cells + "S pack.",
      );
    return result(
      side + " drew too much current.",
      limit(load, max, "A"),
      "Reduce prop pitch or choose a stronger motor.",
    );
  }
  switch (reason) {
    case "Regulator overload": {
      const video = d.railWatts - b.accessories;
      const lights = p.led.watts;
      const fix =
        lights && d.railWatts - lights <= b.rail
          ? "Remove the LED strip to save " + watts(lights) + "."
          : "Choose an FC rated above " +
            watts(d.railWatts) +
            " or reduce accessory load.";
      return result(
        "Accessories exceeded the FC power budget.",
        watts(d.railWatts) +
          " / " +
          watts(b.rail) +
          " limit" +
          (video > 0 ? " · VTX " + watts(video) : ""),
        fix,
      );
    }
    case "Wet flight controller":
      return result(
        "Moisture caused electrical leakage on the flight controller.",
        Math.round(d.wet * 100) + "% wet · 68% threshold",
        "Try dry weather or coated electronics.",
      );
    case "Video transmitter overheated":
      return result(
        "The VTX exceeded its thermal limit.",
        limit(d.vtx, 110, "°C"),
        p.vtx.powers && d.rf * 1000 > p.vtx.powers[0]
          ? "Lower VTX power and reduce powered idle time."
          : "Reduce powered idle time and improve airflow.",
      );
    case "Power connector failure":
      return result(
        "Current exceeded the harness rating.",
        limit(s.amps, b.leadLimit, "A"),
        "Select a higher-rated power harness.",
      );
    case "Pack overheated":
      return result(
        "Battery temperature exceeded its limit.",
        limit(d.pack, 85, "°C"),
        "Use a higher-current pack and shorter throttle bursts.",
      );
    case "Battery overload":
      return result(
        "Current demand exceeded the battery rating.",
        limit(s.amps, (b.packLimit * s.o.capacity) / 100, "A"),
        "Choose a higher-current pack or reduce prop load.",
      );
    case "ESC overload":
      return d.esc > 128
        ? result(
            "The ESC overheated.",
            limit(d.esc, 128, "°C"),
            "Improve airflow or reduce motor load.",
          )
        : result(
            positions[i] + " motor exceeded the ESC channel rating.",
            limit(d.rotorPower[i] / s.volts, p.esc.current, "A"),
            "Choose a higher-current ESC or reduce prop pitch.",
          );
    case "GPS and receiver share a port":
      return result(
        "GPS and receiver need separate ports.",
        "GPS + RX shared",
        "Set Serial ports to Auto in the shop.",
      );
    case "Receiver and radio mismatch":
      return result(
        "Control protocols differ.",
        p.rx.link + " / " + p.radio.link,
        "Choose a radio using " + p.rx.link + ".",
      );
    case "Overlapping propellers":
    case "Prop hits duct":
      return result(
        reason === "Prop hits duct"
          ? "The blades strike the duct."
          : "Adjacent blades intersect.",
        (s.d / 0.0254).toFixed(2) + "″ props · " + p.frame.name,
        "Fit smaller props and check clearance in the shop.",
      );
    case "Hub does not fit":
      return result(
        "Prop and motor hub sizes differ.",
        p.motor.name,
        "Select Fit adapter or match the prop hub.",
      );
    default:
      return result(reason, "", "Inspect the fitted part in the shop.");
  }
}
