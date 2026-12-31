import { slantFactor } from "../range-delay.js";
// Offline check using the two GSI station fixtures in RTKLIB. Only the
// 2005 RINEX 2.10 GPS layout in those exact fixtures is supported here.
// Coordinates and clocks follow ESA Navipedia, see RESEARCH.md.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { geometryDop, solveRanges } from "../navigation.js";
const hashes = {
  "07590920.05n":
    "eb26dce205b59269147035be49db481d38dc51bb8601dac6e84c0c868bb8094a",
  "07590920.05o":
    "8474af556633e9c03293a8fb1e2c1f55180b42336b17574a84fda06eb6a02f9e",
  "30400920.05n":
    "ff1e2a3190c99a77b1b8bf2cd37d813a536bcd27498998c40a50fcca2f806d77",
  "30400920.05o":
    "732ba88d70412b6a70c145494a8030f79b844e99bd5225d0e7b7d982d2e2b540",
};
function load(name) {
  const path = join(process.argv[2], name);
  if (!existsSync(path))
    writeFileSync(
      path,
      execFileSync("curl", [
        "-fsSL",
        "https://raw.githubusercontent.com/tomojitakasu/RTKLIB/71db0ffa0d9735697c6adfd06fdf766d0e5ce807/test/data/rinex/" +
          name,
      ]),
    );
  const bytes = readFileSync(path);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), hashes[name]);
  const rows = bytes.toString().trimEnd().split("\n");
  return [rows, rows.findIndex((r) => r.includes("END OF HEADER")) + 1];
}
const { sin, cos, sqrt, atan2, hypot, abs } = Math;
const c = 299792458,
  omega = 7.2921151467e-5;
function gpsTime(row) {
  const [, , day, h, m, s] = row.trim().split(/\s+/).map(Number);
  return (day + 4) * 86400 + h * 3600 + m * 60 + s;
}
function ephemerides(name) {
  const [rows, start] = load(name + "n"),
    catalog = [];
  for (let i = start; i + 7 < rows.length; i += 8) {
    const num = +rows[i].slice(0, 2);
    const toc = gpsTime(rows[i].slice(2, 22));
    const values = [];
    for (let k = 0; k <= 6; k++)
      for (let j = k === 0 ? 1 : 0; j < 4; j++) {
        const at = 3 + 19 * j;
        values.push(Number(rows[i + k].slice(at, at + 19).replace("D", "E")));
      }
    (catalog[num] ??= []).push({ toc, values });
  }
  return catalog;
}
function position(record, t) {
  const {
    toc,
    values: [
      a0,
      a1,
      a2,
      ,
      crs,
      dn,
      m0,
      cuc,
      e,
      cus,
      sa,
      toe,
      cic,
      node,
      cis,
      i0,
      crc,
      w,
      rate,
      idot,
      ,
      ,
      ,
      ,
      ,
      tgd,
    ],
  } = record;
  const dt = t - toe,
    A = sa * sa,
    M = m0 + (sqrt(3.986005e14 / A ** 3) + dn) * dt;
  let E = M;
  for (let i = 0; i < 7; i++) E = M + e * sin(E);
  const phase = atan2(sqrt(1 - e * e) * sin(E), cos(E) - e) + w;
  const s = sin(2 * phase),
    z = cos(2 * phase);
  const u = phase + cuc * z + cus * s,
    r = A * (1 - e * cos(E)) + crc * z + crs * s;
  const inc = i0 + idot * dt + cic * z + cis * s,
    asc = node + (rate - omega) * dt - omega * toe;
  const x = r * cos(u),
    y = r * sin(u);
  const clock =
    a0 +
    (t - toc) * (a1 + (t - toc) * a2) -
    4.442807633e-10 * e * sa * sin(E) -
    tgd;
  return {
    x: x * cos(asc) - y * cos(inc) * sin(asc),
    y: x * sin(asc) + y * cos(inc) * cos(asc),
    z: y * sin(inc),
    clock,
  };
}
// ESA Navipedia Klobuchar L1 correction. Latitude, longitude and
// elevation use semicircles in the broadcast polynomial.
function delay(time, p, x, y, z, d) {
  const pi = Math.PI,
    longitude = atan2(p[1], p[0]);
  const xy = hypot(p[0], p[1]),
    e2 = 0.00669437999014;
  let latitude = atan2(p[2], xy);
  for (let i = 0; i < 5; i++) {
    const n = 6378137 / sqrt(1 - e2 * sin(latitude) ** 2);
    latitude = atan2(p[2] + e2 * n * sin(latitude), xy);
  }
  const horiz = x * cos(longitude) + y * sin(longitude);
  const east = -x * sin(longitude) + y * cos(longitude);
  const north = -horiz * sin(latitude) + z * cos(latitude);
  const az = atan2(east, north);
  const up = (horiz * cos(latitude) + z * sin(latitude)) / d;
  const el = Math.asin(Math.max(0, Math.min(1, up))) / pi;
  const psi = 0.0137 / (el + 0.11) - 0.022;
  const phi = Math.max(-0.416, Math.min(0.416, latitude / pi + psi * cos(az)));
  const lambda = longitude / pi + (psi * sin(az)) / cos(phi * pi);
  const geo = phi + 0.064 * cos((lambda - 1.617) * pi);
  const local = (time + 43200 * lambda) % 86400;
  // Identical broadcast alpha and beta in both pinned headers.
  const amp = Math.max(
    0,
    1.118e-8 + geo * (1.49e-8 + geo * (-5.96e-8 - 5.96e-8 * geo)),
  );
  const period = Math.max(
    72000,
    88060 + geo * (16380 + geo * (-196600 - 131100 * geo)),
  );
  const phase = (2 * pi * (local - 50400)) / period;
  const iono =
    (1 + 16 * (0.53 - el) ** 3) *
    (5e-9 +
      (abs(phase) < 1.57 ? amp * (1 - phase ** 2 / 2 + phase ** 4 / 24) : 0));
  return c * iono + 2.4 * slantFactor(up);
}
function epoch(catalog, obs, time, seed, correct) {
  const rows = [],
    residuals = [];
  for (const [id, range] of obs) {
    if (!range) continue;
    const record = catalog[id]
      ?.filter((r) => r.values[24] === 0 && abs(time - r.values[11]) <= 7200)
      .sort((a, b) => abs(time - a.values[11]) - abs(time - b.values[11]))[0];
    if (!record) continue;
    const t = time - range / c,
      sv = position(record, t - position(record, t).clock);
    const angle =
      (omega * hypot(sv.x - seed[0], sv.y - seed[1], sv.z - seed[2])) / c;
    const x = cos(angle) * sv.x + sin(angle) * sv.y - seed[0];
    const y = -sin(angle) * sv.x + cos(angle) * sv.y - seed[1],
      z = sv.z - seed[2];
    const distance = hypot(x, y, z);
    rows.push([x / distance, y / distance, z / distance, 1]);
    residuals.push(
      range +
        c * sv.clock -
        distance -
        (correct ? delay(time, seed, x, y, z, distance) : 0),
    );
  }
  const matrix = [];
  geometryDop(rows, matrix);
  assert(matrix.length >= 4);
  const result = solveRanges(matrix, residuals);
  return seed.map((v, i) => v + result[i]);
}
console.log(
  "station,corrected,epochs,mean_offset_m,rmse_position_m,rmse_repeatability_m",
);
for (const id of ["0759", "3040"])
  for (const correct of [false, true]) {
    const name = id + "0920.05",
      catalog = ephemerides(name),
      [rows, start] = load(name + "o");
    const ref = rows
      .find((r) => r.includes("APPROX POSITION XYZ"))
      .trim()
      .split(/\s+/)
      .slice(0, 3)
      .map(Number);
    const positions = [];
    for (let i = start; i < rows.length;) {
      const header = rows[i++];
      if (!header.startsWith(" 05")) continue;
      const time = gpsTime(header.slice(0, 26));
      const obs = header
        .slice(32)
        .split("G")
        .slice(1)
        .map((k) => [Number(k), Number(rows[i++].slice(16, 30))]);
      let point = ref.map((x, j) => x + [1000, -500, 750][j]);
      for (let k = 0; k < 4; k++)
        point = epoch(catalog, obs, time, point, correct);
      positions.push(point.map((p, j) => p - ref[j]));
    }
    const n = positions.length;
    assert.equal(n, 120);
    const avg = ref.map((_, j) => positions.reduce((v, p) => v + p[j] / n, 0));
    const rms = (origin) =>
      sqrt(
        positions.reduce(
          (s, p) => s + hypot(...p.map((v, j) => v - origin[j])) ** 2 / n,
          0,
        ),
      );
    assert(Number.isFinite(rms(avg)));
    assert(rms([0, 0, 0]) < (correct ? 3 : 23));
    console.log(
      [id, correct, n, hypot(...avg), rms([0, 0, 0]), rms(avg)].join(","),
    );
  }
