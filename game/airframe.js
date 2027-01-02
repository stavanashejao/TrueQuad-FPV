import { materials } from "./impact-materials.js";
import { loadedFraction, rotorArea, levelSpeeds } from "./flight-loading.js";
import { sensitivity } from "./altitude.js";
import { bladeTable } from "./blade-sections.js";
import { principalInertia } from "./dynamics.js";
import { advanceScale, curves, smallProp } from "./propellers.js";
import { loss, packOhms } from "./motor-losses.js";
import { zs as zdir } from "./damage.js";
const sq = (x) => x * x;
// Loaners carry the same stock motor and battery class as the matching shop
// frame. RPM is the loaded speed at full command on a full pack.
export const frames = [
  {
    name: "Vortex 5″",
    class: "Freestyle",
    mass: 590,
    span: 222,
    diam: 5,
    pitch: 4,
    prop: 4.1,
    rpm: 33520,
    motor: 32,
    lag: 19,
    duct: false,
    cells: 6,
    capacity: 1300,
    drag: 0.0115,
    res: 195,
  },
  {
    name: "Halo 3.5″",
    class: "Cinewhoop",
    mass: 315,
    span: 155,
    diam: 3.5,
    pitch: 2.5,
    prop: 2.2,
    rpm: 39580,
    motor: 18,
    lag: 25,
    duct: true,
    cells: 4,
    capacity: 950,
    drag: 0.022,
    res: 172,
  },
  {
    name: "Kestrel 7″",
    class: "Long range",
    mass: 880,
    span: 315,
    diam: 7,
    pitch: 4,
    prop: 8.6,
    rpm: 23940,
    motor: 46,
    lag: 36,
    duct: false,
    cells: 6,
    capacity: 2500,
    drag: 0.022,
    res: 126,
  },
  {
    name: "Midge 1.6″",
    class: "Tiny whoop",
    mass: 42,
    span: 75,
    diam: 1.6,
    pitch: 1.2,
    prop: 0.3,
    rpm: 67030,
    motor: 2.5,
    lag: 15,
    duct: true,
    cells: 2,
    capacity: 450,
    drag: 0.0045,
    res: 214,
  },
  {
    name: "Quill 3″",
    class: "Toothpick",
    mass: 116,
    span: 135,
    diam: 3,
    pitch: 2.1,
    prop: 1.1,
    rpm: 38580,
    motor: 7,
    lag: 17,
    duct: false,
    cells: 3,
    capacity: 550,
    drag: 0.006,
    res: 178,
  },
  {
    name: "TrueQuad 5″",
    class: "Recreational race",
    mass: 465,
    span: 210,
    diam: 5,
    pitch: 4,
    prop: 3.6,
    rpm: 37350,
    motor: 28,
    lag: 15,
    duct: false,
    cells: 6,
    capacity: 1150,
    drag: 0.011,
    res: 205,
  },
  {
    name: "Atlas 10″",
    class: "Large cruiser",
    mass: 1880,
    span: 418,
    diam: 10,
    pitch: 5,
    prop: 18,
    rpm: 17240,
    motor: 96,
    lag: 40,
    duct: false,
    cells: 6,
    capacity: 6000,
    drag: 0.037,
    res: 98,
  },
];

// The solver and the preset scheduler use the same geometry, static
// propeller coefficients and unloaded actuator model. All in SI except KV.
export function airframe(opt, hw) {
  const model = {};
  model.f = hw ? { ...frames[opt.frame], ...hw.frame } : frames[opt.frame];
  model.materials = hw?.materials ?? materials(opt.frame);
  const loaded = hw
    ? loadedFraction(hw.p.motor)
    : loadedFraction({ base: opt.frame, statorWidth: 14 });
  if (hw) {
    model.f.rpm = hw.p.motor.kv * 4.2 * model.f.cells * loaded;
  }
  const f = model.f;
  model.mass = (f.mass * opt.weight) / 1e5;
  model.d = (f.diam * 0.0254 * opt.diameter) / 100;
  model.sections = bladeTable((hw?.p.prop.nominalPitch ?? f.pitch)*.0254*opt.pitch*.01/model.d);
  model.arm = (f.span * 0.001 * opt.span) / 100 / Math.sqrt(8);
  const aspect = f.aspect ?? 1;
  model.armZ = model.arm * Math.sqrt(2 - aspect ** 2);
  model.armX = zdir.map((z) => model.arm * (aspect - z * (f.sweep || 0)));
  // Battery and camera placement are in mm. Use the mass of the installed
  // parts for their parallel-axis contribution, and preserve loaner defaults.
  const shift = opt.batteryShift + (hw?.build.shift ?? 0);
  const battery = hw ? hw.p.pack.g / f.mass : 0.29;
  const camera = hw ? hw.p.camera.g / f.mass : 0.09;
  // An action camera hangs over the front plate and pulls the balance point
  // forward until the pack is moved back.
  const action = hw ? hw.p.action.g / f.mass : 0;
  const nose = 500 * model.arm;
  model.cgZ = -0.001 * (battery * shift + camera * opt.cameraShift + action * nose);
  model.J = principalInertia(model.mass, model.arm, opt.spread / 100);
  if (hw) {
    // Resolve changes from the frame's reference mass distribution. The
    // four motors/props sit at the hubs, electronics near the center and
    // the pack along the pitch axis. Diagonal covariance in arm² units.
    const hub =
      hw.p.motor.g + hw.p.prop.g - hw.p.frame.motorSet - hw.p.frame.propSet;
    const pack = hw.p.pack.g - hw.p.frame.packMass;
    const center = f.mass - hw.referenceMass - hub - pack;
    const r2 = ((model.arm * opt.spread) / 100) ** 2;
    const factor = (model.mass * r2) / f.mass;
    const xx =
      (0.68 * hw.referenceMass + hub + 0.08 * pack + 0.14 * center) *
      factor *
      (aspect ** 2 + (f.sweep || 0) ** 2);
    const zz =
      (0.82 * hw.referenceMass + hub + 0.32 * pack + 0.36 * center) *
      factor *
      (2 - aspect ** 2);
    const yy = 0.04 * model.mass * r2;
    model.J = [zz + yy, zz + xx, xx + yy];
  }
  model.controlJ = principalInertia(
    f.mass * 0.001,
    (f.span * 0.001) / Math.sqrt(8),
  );
  const shifted =
    model.mass *
    (battery * sq(shift * 0.001) +
      camera * sq(opt.cameraShift * 0.001) +
      action * sq(nose * 0.001) -
      sq(model.cgZ));
  model.J[0] += shifted;
  model.J[1] += shifted;
  const size = hw?.p.prop.diam;
  const curve = size ? (size <= 4 ? 1 : size < 6 ? 0 : 2) : [0,1,2,1,1,0,2][opt.frame];
  model.curve = curves[curve];
  model.advanceScale = advanceScale(
    model.curve,
    (hw?.p.prop.nominalPitch ?? f.pitch) * opt.pitch * 0.01,
    (model.d / 0.0254),
  );
  model.ct =
    model.curve.ct[0] *
    (1 + 0.003 * (opt.pitch - 100)) *
    (f.duct && opt.guardOn ? 1.035 : 1) *
    (1 + 0.12 * (opt.blades - 3)) *
    (hw?.build.efficiency ?? 1) * opt.profile *
    0.01;
  model.cp =
    model.curve.cp[0] *
    smallProp(model.d) *
    (1 + 0.006 * (opt.pitch - 100)) *
    (1 + 0.17 * (opt.blades - 3)) *
    sq(opt.profile * 0.01);
  model.staticCT=model.ct;
  model.staticCP=model.cp;
  model.reSlope=sensitivity(model.d);
  // Similar pack shapes scale in frontal area as volume^(2/3). Treat
  // the exposed battery as one fifth of the baseline CdA (synthetic).
  const packArea = hw ? (hw.p.pack.g / hw.p.frame.packMass) ** (2 / 3) : 1;
  model.dragArea = ((f.drag * opt.area) / 100) * (0.8 + 0.2 * packArea);
  model.dragArea += hw?.cda ?? 0;
  model.diskDragArea = rotorArea(
    model.d, opt.blades, f.duct && opt.guardOn,
    (hw?.p.frame.diam ?? f.diam) * 0.0254, f.drag,
  );
  // Arms, motors and frame sit below a top-mounted pack. Tiny whoops carry
  // the pack underneath, which puts the centre of drag above the balance point.
  model.dragLever = model.arm * Math.sqrt(8) * (f.diam <= 2 ? -0.05 : 0.05);
  // A camera on top catches the wind above the balance point.
  if (hw?.cda) model.dragLever += model.arm * 0.5 * hw.cda / model.dragArea;
  model.levelSpeeds = levelSpeeds(model.mass, model.dragArea, 4 * model.diskDragArea, model.d);
  model.kv = ((f.rpm / (4.2 * f.cells * loaded)) * opt.kv) / 100;
  model.maxSpin =
    ((model.kv * f.cells * 4.2 * loaded) / 60) * (1 - 0.002 * (opt.pitch - 100));
  // Copper, iron and bearing losses follow motor mass and the fitted KV.
  model.loss = loss(hw ? hw.p.motor.g / 4 : f.motor, model.kv);
  model.packOhms = hw ? 1 : packOhms(1, f.capacity);
  if (hw) {
    // Mismatched rotors can draw more shaft power than the winding supports.
    // Class proxy scaled by mass and nominal voltage. This is not a motor rating.
    const motor = hw.p.motor;
    model.nominalRps = motor.kv * motor.cells * 4.2 * loaded / 60;
    model.shaftBudget = 1.225 * model.nominalRps ** 3 *
      (motor.diam*.0254) ** 5 * curves[motor.diam<=4?1:motor.diam<6?0:2].cp[0] * smallProp(motor.diam*.0254);
    const demand = 1.225 * model.cp * model.maxSpin ** 3 * model.d ** 5;
    const load = demand / model.shaftBudget;
    // Larger rotors slow the loaded operating point. Retain overload headroom.
    if (load > 1) model.maxSpin *= (1+.42*(load-1)) ** (-1/3);
  }
  model.propInertia =
    (((f.prop * 0.001 * opt.propMass) / 100) * model.d ** 2) / 12;
  model.propInertia +=
    (hw?.referenceMass ?? f.mass) * 0.000015 * sq(model.d * 0.055);
  model.tau =
    ((f.lag * 0.001 * opt.lag) / 100) *
    (0.55 +
      ((0.45 * opt.propMass) / 100) *
        (hw ? hw.build.bladeMass * hw.p.prop.g / hw.p.frame.propSet : 1)) *
    (0.7 + (0.3 * opt.pitch) / 100);
  if (hw) model.tau = Math.max(.002,Math.min(.45,model.tau));
  // RPM rises faster than command at low throttle because a lightly loaded
  // motor loses less voltage. Two decoded flight logs fit 0.42 and 0.63.
  model.bend = 0.5;
  // One craft's measured response is opt-in and never used for a custom build.
  if (opt.personalDrive && !hw && opt.personalDrive.frame === opt.frame && opt.personalDrive.error < opt.personalDrive.hold && opt.personalDrive.rpmPerVolt * 4.2 * f.cells / f.rpm >= .45 && opt.personalDrive.rpmPerVolt * 4.2 * f.cells / f.rpm <= 1.7) {
    const drive = opt.personalDrive;
    model.maxSpin *= drive.rpmPerVolt * 4.2 * f.cells / f.rpm;
    model.tau *= drive.lag / f.lag;
    model.bend = drive.bend;
    // Scale specific thrust separately from the unobserved torque coefficient.
    model.staticCT = model.ct *= drive.liftFactor ?? 1;
  } else if (opt.fawkesDrive && !hw && opt.frame === 5) {
    // Fawkes 122732. Effective loaded RPM at an assumed 3.7 V/cell.
    // The log omits pack voltage, so speed scale and sag are confounded.
    model.maxSpin *= (19970.658 * 4.2) / (3.7 * f.rpm);
    model.tau *= 52.828464 / f.lag;
    model.bend = 0.629291;
  }
  else if (opt.vxDrive && !hw && opt.frame === 1) {
    model.bend = 0.422332904;
    model.maxSpin *= 2598.61059 / (f.rpm / (4.2 * f.cells));
    model.tau *= 38.0387238 / f.lag;
  }

  return model;
}
