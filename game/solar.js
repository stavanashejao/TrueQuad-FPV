// Where the sun stands. Latitudes follow the real places each park is
// modelled on. Fictional sites use a typical value for their country.
const latitudes = {
  "-2": 46.6, "-1": 38.6, 0: 47,
  1: 35.7, 2: 40.7, 3: 25.2, 4: 19.1, 5: -22.9, 6: 42.3, 7: 52.5, 8: 51.5, 9: 51.4,
  10: 13.8, 11: 31, 12: -8.4, 13: 37.6, 14: 26.5, 15: 34, 16: 43.7, 17: 36.5, 18: 51,
  19: 46.6, 20: 33.5, 21: 11.2, 22: -3.5, 23: 35.2, 24: 64.5, 25: 1.35, 26: 34.1,
  27: 18.5, 28: 41.4, 29: 18.5, 30: 51.9, 31: 36, 32: 24, 36: 22,
};
export const seasons = ["Spring & autumn", "Summer", "Winter"];
export function latitudeOf(park) {
  return latitudes[park] ?? 40;
}
const rad = Math.PI / 180;
// Solar time. +x is east, +y up, -z north. y is the sine of its altitude.
// Season is local: southern parks have their summer in December.
export function solar(hour, latitude = 0, season = 0) {
  const tilt = [0, 23.44, -23.44][season] * (latitude < 0 ? -1 : 1) * rad;
  const turn = ((hour - 12) * Math.PI) / 12, lat = latitude * rad;
  return {
    x: -Math.cos(tilt) * Math.sin(turn),
    y: Math.sin(lat) * Math.sin(tilt) + Math.cos(lat) * Math.cos(tilt) * Math.cos(turn),
    z: Math.cos(tilt) * Math.sin(lat) * Math.cos(turn) - Math.sin(tilt) * Math.cos(lat),
  };
}
// Hours of daylight, for the weather panel.
export function daylight(latitude, season) {
  const tilt = [0, 23.44, -23.44][season] * (latitude < 0 ? -1 : 1) * rad;
  const x = -Math.tan(latitude * rad) * Math.tan(tilt);
  return (24 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, x)));
}
