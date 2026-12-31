// Run with node checks/run-flight-study.mjs from the project root.
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import {
  controlHeader, csv, fitHeader, fitTrials, investigations, selectionPairs,
  transients, weatherHeader, weatherTrials,
} from "./flight-study.js";

const pairs = selectionPairs();
const frames = fitTrials();
const short = transients();
const all = frames.map((row,i) => {
  assert.deepEqual(short[i].slice(0,2), row.slice(0,2));
  assert.equal(short[i][3], row[8]);
  return [...row, short[i][2], short[i][3]];
});
const weather = weatherTrials();
const trials = investigations();
const obstruction = frames.filter(row => row[8]).length;
const weak = frames.filter(row => !row[8] && row[5] < 1).length;
console.table({ pairs, combinations: frames.length, obstruction, weak,
  liftMargin: frames.length - obstruction - weak, weather: weather.length, trials: trials.length });
for (const [name,header,rows] of [
  ["fit", fitHeader + ",transient_height_change_m,first_fault", all],
  ["weather", weatherHeader, weather],
  ["controls", controlHeader, trials],
]) writeFileSync(new URL("../docs/study-" + name + ".csv", import.meta.url), csv(header, rows));
