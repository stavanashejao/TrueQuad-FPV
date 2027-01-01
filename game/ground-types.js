// What a park's open ground is made of, for bounce, grip and damage.
import { Vector3 } from "three";
import { design } from "./expansion/places.js";
const floors = {
  grass: "soil", soil: "dirt", sand: "sand", asphalt: "asphalt", wood: "floor",
  tile: "concrete", carpet: "wood",
};
// Stone floors drawn as concrete slabs. See expansion/finish.js.
const paved = new Set([6, 8, 10, 28, 31]);
export function openGround({ n, venue = 0, id = 0 }) {
  if (venue) return venue === 1 ? "floor" : "soil";
  if (n) {
    if (n === 19) return "snow";
    const floor = design(n).floor;
    return floor === "stone" ? (paved.has(n) ? "concrete" : "rock") : floors[floor] ?? "soil";
  }
  return id === 1 ? "dirt" : "soil";
}
// Open terrain, or a built floor standing above it.
export function groundType(base, floor, terrain, coast = false) {
  if (Math.abs(floor - terrain) > 0.02) return "solid";
  return coast && floor < 1.1 ? "shore" : base;
}
const slope = new Vector3(), flat = new Vector3(0, 1, 0);
// The terrain leans. Built floors and indoor floors are level.
export function groundNormal(ground, x, z, floor, e = 0.25) {
  if (Math.abs(ground(x, z) - floor) > 0.02) return flat;
  return slope.set(
    ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e),
  ).normalize();
}
