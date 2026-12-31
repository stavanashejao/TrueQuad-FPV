"""Check external downwash using the public Neural-Swarm flight data.
Use a working directory outside the repo for the eight downloaded recordings.
"""

from pathlib import Path
import sys, hashlib, subprocess, json
import numpy as np
from scipy.interpolate import interp1d
from scipy.optimize import least_squares

folder = Path(sys.argv[1])
folder.mkdir(exist_ok=True, parents=True)
base = "https://raw.githubusercontent.com/aerorobotics/neural-swarm/48b185118edde247f46ab76ee821ec23fc1b98ed/data/training/datacollection19_12_11_2019/"
digest = {
    "random_walk_small_small_cf50_04.csv": "63a548f8f87067693f816ee60f6e3cf880ab106637c9f9c2ab9aeeebcdffc12e",
    "random_walk_small_small_cf50_05.csv": "d0ea7741d4ca3e2006284c66bb1ae872faad19a2fa18fda0c18d73933ce570f4",
    "random_walk_small_small_cf51_04.csv": "91acd517ba146082faf2d6d319f2e5afa1b6770e49e31b6776ccbd3eee151984",
    "random_walk_small_small_cf51_05.csv": "cfd23b7033d286c2169701748bf13d223819b2fe444fc2c912160f7c568d39f9",
    "swap_large_large_cf101_02.csv": "63da8b057c8e9ba3f7cf64df423df76e6d016165787b00a9725584c582553049",
    "swap_large_large_cf102_02.csv": "66b908d7c91fcf5d203eb1c75d7ce9664f74a85941ca76946a118f0da386ded0",
    "swap_small_small_cf50_02.csv": "6b12ec8230a731238ba563aa569bf06d1379d0a0ec506e464281f333d4657e1a",
    "swap_small_small_cf51_02.csv": "ce1fe2f1f08e66d07983d90a77219d536e1d3d1d5e7c890b400e6bd9845fd7c3",
}
out = []
# Follow learning/utils.py and training.py for masses, force models, time
# units and the discrete motor delay. Interpolate linearly so bounded data
# stay bounded. Ignore telemetry gaps plus 400 ms of subsequent recovery.
for case, run, duration in [
    ("swap_small_small", "02", 59.92),
    ("random_walk_small_small", "04", 63.62),
    ("random_walk_small_small", "05", 63.83),
    ("swap_large_large", "02", 59.77),
]:
    large = "large" in case
    t = np.arange(0, duration, 0.01)
    craft = []
    good = t >= 0.4
    names = [101, 102] if large else [50, 51]
    for name in names:
        f = Path(f"{case}_cf{name}_{run}.csv")
        path = folder / f
        if not path.exists():
            url = base + case + "/" + f.name[len(case) + 1 :]
            path.write_bytes(
                subprocess.check_output(["curl", "--retry", "2", "-fsSL", url])
            )
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest[f.name]:
            raise ValueError("Unexpected recording " + str(path))
        raw = np.loadtxt(path, delimiter=",")
        v = (raw[:, 0] - raw[0, 0]) * 1e-6
        assert v[-1] >= t[-1] and np.all(np.diff(v) > 0)
        for k in np.flatnonzero(np.diff(v) > 0.03):
            good &= (t < v[k]) | (t > v[k + 1] + 0.4)
        craft.append(interp1d(v, raw, axis=0)(t))
    for receiver, (a, b) in zip(names, (craft, craft[::-1])):
        m = 67 if large else 32
        c, x, y, xx, xy = (
            (
                44.10386631845999,
                -122.51151800146272,
                -36.18484254283743,
                53.10772568607133,
                107.6819263349139,
            )
            if large
            else (
                11.093358483549203,
                -39.08104165843915,
                -9.525647087583181,
                20.573302305476638,
                38.42885066644033,
            )
        )
        p = a[:, 18:22]
        u = a[:, 22:23] / 4.2
        thrust = (c + x * p + y * u + xx * p * p + xy * u * p).sum(axis=1)
        delayed = thrust.copy()
        for i in range(1, len(t)):
            delayed[i] = 0.84 * delayed[i - 1] + 0.16 * thrust[i - 1]
        z = 1 - 2 * (a[:, 10] ** 2 + a[:, 11] ** 2)
        miss = delayed * z / m - a[:, 9] / 9.81
        sep = np.linalg.norm(a[:, 1:3] - b[:, 1:3], axis=1)
        dz = b[:, 3] - a[:, 3]
        use = good & (dz > 0.2) & (dz < 0.7)
        if use.any():
            out.append((case + run, receiver, sep[use], miss[use]))
# Separate offsets absorb the two vehicles' different mean residuals.
train = [(x, y) for case, _, x, y in out if case.endswith("04")]


def residual(v):
    a, w, *bias = v
    return np.concatenate(
        [y - c - a * np.exp(-((x / w) ** 2)) for (x, y), c in zip(train, bias)]
    )


fit = least_squares(
    residual, [0.2, 0.1, 0, 0], bounds=([0, 0.01, -1, -1], [1, 0.4, 1, 1])
).x
print("Fit (peak in g, radius in m, nuisance intercepts in g)", fit)
print(
    "split,flight,receiver,n,near_n,observed_contrast_g,predicted_contrast_g,baseline_rmse_g,model_rmse_g"
)
for case, receiver, x, y in out:
    # Evaluate the shipped JS law, never refit a test flight. Compare
    # the additional disturbance against remote samples from that receiver.
    values = subprocess.run(
        [
            "node",
            "--input-type=module",
            "-e",
            """import {downwashDeficit} from './wake.js';
      import {readFileSync} from 'node:fs';
      console.log(JSON.stringify(JSON.parse(readFileSync(0)).map(d=>downwashDeficit(d))));""",
        ],
        input=json.dumps(x.tolist()),
        text=True,
        capture_output=True,
        check=True,
        cwd=Path(__file__).resolve().parent.parent,
    )
    pred = np.array(json.loads(values.stdout))
    assert np.allclose(pred, fit[0] * np.exp(-((x / fit[1]) ** 2)), atol=1e-6)
    near = x < 0.05
    assert near.any() and (x > 0.30).any()
    y = y - y[x > 0.30].mean()
    pred = pred - pred[x > 0.30].mean()
    assert np.mean((y - pred) ** 2) < np.mean(y**2)
    print(
        "fit" if case.endswith("04") else "test",
        case,
        receiver,
        len(y),
        near.sum(),
        *(
            round(i, 6)
            for i in [
                y[near].mean(),
                pred[near].mean(),
                np.sqrt(np.mean(y**2)),
                np.sqrt(np.mean((y - pred) ** 2)),
            ]
        ),
        sep=",",
    )
