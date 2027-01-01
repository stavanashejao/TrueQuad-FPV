// One map of the options, shared by Settings and the pause sheet. Keep the
// order the same in both places so a control is always found under one name.
export const optionTabs = [
  ["quick", "Quick"],
  ["controls", "Controls"],
  ["camera", "Camera"],
  ["graphics", "Graphics"],
  ["sound", "Sound"],
  ["quad", "Quad & air"],
  ["more", "More"],
];
// [name, tab, target, extra search words, where]
// A target is a control on that tab. A leading > opens a panel directly.
// where: 1 only before takeoff, 2 only during a flight.
export const optionIndex = [
  ["Flight mode", "controls", "controlMode", "acro level horizon angle beginner stabilize altitude position hold loiter gps baro"],
  ["Stick response", "controls", "response", "soft balanced direct sensitivity expo"],
  ["Touch sticks", "controls", "hideSticks", "hide show on-screen joystick"],
  ["Gamepad gimbals", "controls", "radioHud", "radio overlay stick display"],
  ["Gamepad setup", "controls", ">controller", "controller calibrate buttons bluetooth radio"],
  ["Vibration", "controls", ">flightFeedback", "rumble haptic phone"],
  ["Advanced input", "controls", ">flightPad", "deadband rates"],
  ["Stick release & throttle center", "controls", ">show:controls:controlMode", "hold spring hover mode"],
  ["View", "camera", "view", "fpv chase third person"],
  ["Field of view", "camera", "fov", "fov zoom wide lens"],
  ["Camera tilt", "camera", "tilt", "angle uptilt"],
  ["Lens", "camera", "lens", "fisheye curved edges flat distortion"],
  ["Video look", "graphics", "footage", "clean hd sharp grain analog blur clear picture"],
  ["Picture shape", "camera", "picture", "4:3 16:9 aspect ratio full screen"],
  ["View in Level modes", "camera", "steady", "horizon fixed camera stabilized"],
  ["Video signal limits", "quad", "videoFree", "vtx signal loss range off disable unlimited static interference picture"],
  ["Radio signal limits", "quad", "radioFree", "rc link signal loss range off disable unlimited failsafe interference receiver"],
  ["Climb limit", "quad", "climbLimit", "altitude ceiling height maximum"],
  ["Video delay & camera vibration", "camera", ">flightLens", "latency lag goggles jello", 2],
  ["Graphics quality", "graphics", "quality", "low medium high ultra detail"],
  ["Frame rate", "graphics", "refresh", "fps 60 120 hz smooth lag battery"],
  ["Frame counter", "graphics", "meter", "fps performance"],
  ["Render resolution", "graphics", "resolution", "sharp blurry lag"],
  ["Shadows", "graphics", "shadows", ""],
  ["Vegetation", "graphics", "foliage", "trees grass"],
  ["Water reflections", "graphics", "reflections", "sea lake"],
  ["Particles & camera effects", "graphics", "effects", "rain dust"],
  ["Bloom", "graphics", "bloom", "glow"],
  ["Contact shading", "graphics", "contact", "ambient occlusion corners depth shadow"],
  ["Motion blur", "graphics", "blur", "speed"],
  ["Night visibility", "graphics", "night", "dark bright moonlight"],
  ["Color grade", "graphics", "color", "colour vivid natural"],
  ["Volume", "sound", "master", "loud quiet mute master"],
  ["Music", "sound", "music", "soundtrack song track"],
  ["Motor, wind & effects volume", "sound", "motors", "noise environment"],
  ["Tune", "quad", ">pidTune", "pid rates filters betaflight inav ardupilot firmware osd gps"],
  ["Quad & physics", "quad", ">quadTune", "weight props battery", 2],
  ["Weather", "quad", ">weather:3", "wind gust rain storm temperature", 1],
  ["Weather", "quad", ">weather:2", "wind gust rain storm temperature", 2],
  ["Video & radio", "quad", ">linkPanel", "interference signal range antenna power"],
  ["Damage & repairs", "quad", ">damage", "crash broken fault impact", 2],
  ["Hangar", "quad", ">nav:1", "loaner drone practice gym", 1],
  ["Parts shop", "quad", ">shop", "buy motors frame battery repair", 1],
  ["Live physics", "more", ">flightData", "telemetry temperature thrust", 2],
  ["Flight guide", "more", ">help", "how to fly keyboard controls"],
  ["Physics Lab", "more", ">lab", "experiment", 1],
];
export function findOptions(query, flying) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return optionIndex.filter(
    ([name, tab, , extra, where]) =>
      (!where || where === (flying ? 2 : 1)) &&
      words.every((w) => (name + " " + tab + " " + extra).toLowerCase().includes(w)),
  );
}
