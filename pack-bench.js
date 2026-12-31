import { retained } from "./service-life.js";
// Accelerated virtual experiment, deliberately independent from physical chargers.
export function bench(pack, cycles, from, target, ambient) {
  const health = retained(cycles, pack.chemistry === "Li-ion");
  const total = pack.capacity * health;
  const rate = 1 / 3600;
  let soc = from,
    t = 0,
    temp = ambient;
  const rows = [];
  while (t <= 10800) {
    if (t % 300 === 0 || soc === target) rows.push([t / 60, soc, temp]);
    if (soc === target) break;
    const current =
      target > soc ? Math.min(1, Math.max(0.085, (1 - soc) * 6)) : -0.5;
    const amps = total * 0.001 * current;
    const heat = amps ** 2 * pack.cells * pack.resistance * 0.001;
    temp +=
      (ambient + heat / 0.12 - temp) *
      -Math.expm1((-0.12 * 10) / (pack.g * 0.9));
    soc +=
      Math.sign(current) *
      Math.min(Math.abs(target - soc), Math.abs(current) * rate * 10);
    t += 10;
  }
  return { rows, total };
}
export function packBench({ o, pack, panel, back, save }) {
  let target = 1,
    ambient = 22;
  function show() {
    const from = o.charge / 100;
    const { rows, total } = bench(
      pack,
      o.packCycles || 0,
      from,
      target,
      ambient,
    );
    const end = rows.at(-1);
    const x = (t) => 12 + (294 * t) / Math.max(1, end[0]);
    const line = rows.map(([t, v]) => x(t) + "," + (103 - 94 * v)).join(" ");
    panel(
      "Virtual battery bench",
      `<p>${pack.cells}S · ${pack.chemistry} · ${pack.capacity} mAh · ${(o.packCycles || 0).toFixed(2)} equivalent cycles</p>
 <div class="choices"><button class="choice ${target === 1 ? "live" : ""}" id="fullPack">Full</button><button class="choice ${target === 0.5 ? "live" : ""}" id="storePack">Storage</button></div>
 <h4>Charge · ${Math.round(from * 100)}% → ${Math.round(target * 100)}%</h4>
 <svg viewBox="0 0 320 110" role="img" aria-label="Simulated state of charge over time" style="width:100%;max-height:165px"><path d="M12 8V103H306 M12 56H306" stroke="#8999a9" fill="none"/><polyline points="${line}" stroke="#f78432" fill="none" stroke-width="3"/><circle cx="${x(end[0])}" cy="${103 - end[1] * 94}" r="4" fill="#f78432"/></svg>
 <p>${end[0].toFixed(1)} virtual minutes · ${Math.round(total * target)} mAh stored<br>Pack ${end[2].toFixed(1)} °C · Room ${ambient} °C</p>
 <button class="btn" id="packClimate">Switch to ${ambient === 22 ? "warm" : "cool"} room</button>
 <button class="primary" id="packApply">Use ${target * 100}% at launch</button><p>Simulated time and temperature. Changes starting charge only. Wear and repairs stay with the pack.</p>`,
      back,
    );
    document.getElementById("fullPack").onclick = () => {
      target = 1;
      show();
    };
    document.getElementById("storePack").onclick = () => {
      target = 0.5;
      show();
    };
    document.getElementById("packClimate").onclick = () => {
      ambient = ambient === 22 ? 38 : 22;
      show();
    };
    document.getElementById("packApply").onclick = () => save(target * 100);
  }
  show();
}
