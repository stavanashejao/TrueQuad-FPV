"""Train a bounded rotor-lag network on recording 1. Usage in AI.md."""
import sys
import numpy as np
from scipy.optimize import minimize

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
import json
from pathlib import Path
# Fit one hidden layer on the existing equilibrium curve. Backpropagate
# both endpoint errors through the 19-step unrolled motor recurrence.
target = 2598.61059*v*u*1.422332904/(1+.422332904*u)/20000
target = target.transpose(1,0,2).reshape(19,-1)
truth = rpm.transpose(1,0,2).reshape(21,-1)/20000
def loss(theta, indices):
    a,b,c,d = theta[:-1].reshape(4,-1)
    state = truth[0,indices]
    history = []
    cost = 0
    for t in range(19):
        delta = target[t,indices]-state
        hidden = np.tanh(delta[:,None]*a+(state[:,None]-.7)*b+c)
        out = np.tanh(hidden@d+theta[-1])
        exponent = -1000/(480*38.0387238)*np.exp(.85*out)
        decay = np.exp(exponent)
        state = state+(1-decay)*delta
        err = state-truth[19 if t==9 else 20,indices] if t in (9,18) else 0
        cost += np.sum(err**2)
        history.append((state,delta,hidden,out,exponent,decay,err))
    grad = np.zeros_like(theta)
    adj = 0
    for t in reversed(range(19)):
        _,delta,hidden,out,exponent,decay,err = history[t]
        prev = history[t-1][0] if t else truth[0,indices]
        adj += 2*err
        dz = -adj*delta*decay*exponent*.85*(1-out**2)
        dh = dz[:,None]*d*(1-hidden**2)
        grad[:-1] += np.concatenate([delta@dh,(prev-.7)@dh,dh.sum(axis=0),dz@hidden])
        grad[-1] += dz.sum()
        adj = adj*decay+dh@(b-a)
    scale=10000/len(indices)
    return cost*scale+.001*(theta@theta),grad*scale+.002*theta

init=np.random.default_rng(31).normal(0,.7,17)
fit=minimize(loss,init,args=(np.arange(0,truth.shape[1],3),),jac=True,method="L-BFGS-B",
             bounds=[(-7,7)]*17,options={"maxiter":85})
print(fit.fun,fit.nit)
Path(__file__).with_name('lag.json').write_text(json.dumps(fit.x.round(8).tolist())+'\n')
