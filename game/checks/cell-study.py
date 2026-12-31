"""Use the four NASA .mat files from EVIDENCE.md. Validate the JS game curve."""

import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.io import loadmat

digests = {
    "B0005": "0eae4585baf3f200c09fe24c5ab884f1889679fc75206ca1aa19da704104f0b0",
    "B0006": "fa818ab4db5db8ab21e910b6dd6c3e20d3761bb9672089e1a4de8f96074616c5",
    "B0007": "d022afa086efaf54ab5b63f05220f5be178c8027e2fa8d68589db0e85a441a3b",
    "B0018": "d1e6c923a43ea1c9666b3a90bbb521757a067fd60b4d17dbfaa49c50b179da69",
}


def data(p):
    assert hashlib.sha256(p.read_bytes()).hexdigest() == digests[p.stem]
    for a in loadmat(p, simplify_cells=True)[p.stem]["cycle"]:
        if a["type"] != "discharge":
            continue
        d = a["data"]
        t, v, i = [d[k] for k in ("Time", "Voltage_measured", "Current_measured")]
        m = i < -1.5
        if m.sum() < 45 or np.max(np.diff(t[m])) > 60:
            continue
        elapsed = t[m] - t[m][0]
        yield 1 - elapsed / elapsed[-1], v[m], -i[m], d["Capacity"] / 2


root = Path(sys.argv[1])
cells = {name: list(data(root / (name + ".mat"))) for name in digests}
train = cells["B0005"][:20]
# Equivalent voltage at a reference combined load resistance of 100 mΩ.
# Only interior knots are fitted. Endpoints are game constraints.
fit = np.median(
    [
        np.interp(np.linspace(0, 1, 21), s[::-1], (v + i * 0.1)[::-1])
        for s, v, i, _ in train
    ],
    axis=0,
)
fit[0], fit[-1] = 3.0, 4.2
js = """import {ionVoltage, ionResistanceFactor} from './service-life.js';
import fs from 'node:fs';
console.log(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(process.argv[1]==="age"?ionResistanceFactor:ionVoltage)))"""


def predict(x, curve="voltage"):
    return np.array(
        json.loads(
            subprocess.check_output(
                ["node", "--input-type=module", "-e", js, curve],
                input=json.dumps(x.tolist()),
                text=True,
            )
        )
    )


np.testing.assert_allclose(predict(np.linspace(0, 1, 21)), fit.round(4), atol=1e-7)


# Calibrate resistance drift on B0005 discharges 21-80 only.
def samples(name, start, stop=None):
    rows = cells[name]
    age = np.r_[0, np.cumsum([r[-1] for r in rows])]
    cut = rows[start:stop]
    age = np.repeat(age[start : start + len(cut)], [len(r[0]) for r in cut])
    return age, *(np.concatenate(x) for x in list(zip(*cut))[:3])


age, s, v, i = samples("B0005", 20, 80)
x = i * 0.1 * age
slope = x @ (np.interp(s, np.linspace(0, 1, 21), fit) - i * 0.1 - v) / (x @ x)
print("age coefficient", slope)
assert abs(slope - 0.0015936484) < 1e-9
print("cell,cycles,samples,old_rmse_mV,new_rmse_mV")
for name, rows in cells.items():
    start = 80 if name == "B0005" else 0
    age, s, v, i = samples(name, start)
    scale = predict(age, "age")
    source = predict(s)

    def rmse(y):
        return round(1000 * np.sqrt(np.mean((y - v) ** 2)), 3)

    old = rmse(3.05 + 0.65 * np.sqrt(s) + 0.5 * s**3 - i * 0.1 * (1 + 0.001 * age))
    new = rmse(source - i * 0.1 * scale)
    print(name, len(rows) - start, len(s), old, new, sep=",")
    assert new < old
