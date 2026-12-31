"""Estimate effective loaded RPM, curvature and lag on the first log only."""

import sys
import numpy as np
from scipy.optimize import least_squares


def windows(path):
    rows = np.loadtxt(path, delimiter=",", skiprows=1, usecols=[1, *range(38, 46)])
    if np.median(np.diff(rows[:, 0])) < 750:
        rows = rows[::2]
    a = rows[: len(rows) // 41 * 41].reshape(-1, 41, 9)
    span = np.diff(a[:, :, 0])
    a = a[
        ((span > 900) & (span < 1100)).all(axis=1)
        & (a[:, :, 1:5] > 140).all(axis=(1, 2))
    ]
    assert len(a) > 100
    return (
        (a[:, :40, 1:5] - 48) / 1999,
        a[:, :, 5:] * 100 / 7,
        np.diff(a[:, :, 0]) / 1000,
    )


def errors(params, data):
    rpm, bend, lag = params
    x, y, intervals = data
    pred = y[:, 0]
    target = rpm * x * (1 + bend) / (1 + bend * x)
    for step in range(40):
        pred = pred + (target[:, step] - pred) * (
            -np.expm1(-intervals[:, step, None] / lag)
        )
    return (pred - y[:, -1]).ravel()


data = windows(sys.argv[1])
fit = least_squares(
    errors, [18000, 1, 20], args=(data,), bounds=([8000, 0, 2], [40000, 5, 100])
)
print(fit.x)
for path in sys.argv[1:]:
    data = windows(path)
    print(
        path,
        len(data[0]),
        *[
            np.sqrt(np.mean(errors(p, data) ** 2))
            for p in ([24700 * 3.7 / 4.2, 0, 15], fit.x)
        ],
    )
