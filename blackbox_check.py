"""Aggregate checks on the four external 4.5.2 fixtures in RESPONSE.md.
Usage: python3 blackbox_check.py first.csv second.csv third.csv fourth.csv
Requires numpy. No simulator settings are generated.
"""
import csv
import sys
import numpy as np


def check(path, gain, idle, linear, fit):
    fields = ["time (us)", "setpoint[0]", "gyroADC[0]", "vbatLatest (V)"]
    fields += [f"axis{x}[0]" for x in "PIDF"]
    fields += [f"{x}[{i}]" for x in ("motor", "eRPM") for i in range(4)]
    with open(path, encoding="utf-8-sig") as f:
        keys = [x.strip() for x in next(csv.reader(f))]
        data = np.loadtxt(f, delimiter=",", usecols=[keys.index(x) for x in fields])
    time, target, gyro, volts, p, i, d, ff = data[:, :8].T
    motor = (data[:, 8:12] - idle) / (2047 - idle)
    rpm = data[:, 12:] * (100 / 7)
    valid = (motor.min(1) > 0.01) & (motor.max(1) < 0.99)
    error = target - gyro
    strong = valid & (abs(error) >= 5)
    p_est = 0.032029 * gain * error
    # Invert 4.5.x post-mix thrust linearization with bisection.
    a, b = np.zeros_like(motor), np.ones_like(motor)
    for _ in range(20):
        x = (a + b) / 2
        below = x * (1 + linear * (1 - x)**2) < motor
        a, b = np.where(below, x, a), np.where(below, b, x)
    mix = (x[:, 2] + x[:, 3] - x[:, 0] - x[:, 1]) / 4
    mix_est = np.clip(p + i + d + ff, -500, 500) / 1000
    # Local linear autoregression on consecutive samples only.
    dt = np.diff(time) / 1e6
    ok = valid[:-1] & valid[1:] & (abs(dt - 0.001) < 0.0001)
    ok &= (rpm[:-1].min(1) > 0) & (rpm[1:].min(1) > 0)
    speed = rpm[:-1][ok].ravel()
    next_speed = rpm[1:][ok].ravel()
    drive = (motor * volts[:, None])[:-1][ok].ravel()
    design = np.stack((speed, drive, np.ones_like(speed)), axis=1)
    coef = np.linalg.lstsq(design, next_speed, rcond=None)[0]
    if fit is None:
        fit = coef
    lag = -np.median(dt[ok]) * 1000 / np.log(coef[0])
    def rms(e):
        return np.mean(e**2)**0.5
    print(len(data), strong.sum(), valid.sum(),
          *[round(x, 4) for x in (
              np.mean(abs(p_est - p)[strong]),
              np.mean(abs(mix_est - mix)[valid]) * 100,
              lag, rms(next_speed - speed), rms(next_speed - design @ fit))])
    return fit


if __name__ == "__main__":
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    print("rows P_rows mix_rows P_MAE mix_MAE_pp tau_ms hold_RMSE_rpm first_fit_RMSE_rpm")
    fit = None
    for path, config in zip(sys.argv[1:], [(45, 158, 0)]*3 + [(59, 48, .4)]):
        fit = check(path, *config, fit)
