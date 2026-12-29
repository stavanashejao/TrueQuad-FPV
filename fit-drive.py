"""Fit the optional VX3.5 response using only the first decoded Blackbox log."""
import sys
import numpy as np
from scipy.optimize import least_squares

with open(sys.argv[1],encoding="utf-8-sig") as f:
    names = [key.strip() for key in next(f).split(",")]
    keys = ["time (us)", "vbatLatest (V)"] + [
        f"{key}[{i}]" for key in ["motor","eRPM"] for i in range(4)
    ]
    data = np.loadtxt(f, delimiter=",", usecols=[names.index(k) for k in keys])
windows = []
rows = []
for row in data:
    if rows and abs(row[0]-rows[-1][0]-1000)>100:
        rows = []
    if not (np.isfinite(row).all() and 10<=row[1]<=18 and
            (row[2:6]>158).all() and (row[2:6]<2047).all() and (row[6:]>0).all()):
        rows = []
        continue
    rows.append(row)
    if row[0]-rows[0][0]>=40000:
        time = np.array([r[0]-rows[0][0] for r in rows])
        samples = list(np.searchsorted(time,np.arange(19)*1e6/480,side='right')-1)
        samples += [np.argmin(abs(time-i*1e6/480)) for i in [10,19]]
        windows.append(np.array(rows)[samples])
        rows = []

w = np.array(windows)
v = w[:,:19,1:2]
u = (w[:,:19,2:6]-48)/1999
rpm = w[:,:,6:]*100/7
def residual(params):
    speed, bend, lag_ms = params
    alpha = np.exp(-1000/(480*lag_ms))
    command = speed*v*u*(1+bend)/(1+bend*u)
    predicted = rpm[:,0]
    errors = []
    for i in range(19):
        predicted = predicted*alpha + command[:,i]*(1-alpha)
        if i in (9,18):
            errors.append(predicted-rpm[:,19 if i==9 else 20])
    return np.array(errors).ravel()

result = least_squares(residual,[2700,.5,25],bounds=([1000,0,2],[5000,4,100]))
print("Windows",len(w),"Loaded rpm/V, curvature, lag ms",result.x)
print("Drive range",u.min(),u.max())
