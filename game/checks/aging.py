"""NASA B0005 held-out comparison. Supply B0005.mat from the source listed in REALITY-UPDATE.md."""
import sys, hashlib, subprocess
from pathlib import Path
import numpy as np
from scipy.io import loadmat
p=Path(sys.argv[1])
assert hashlib.sha256(p.read_bytes()).hexdigest()=="0eae4585baf3f200c09fe24c5ab884f1889679fc75206ca1aa19da704104f0b0"
c=np.array([a["data"]["Capacity"] for a in loadmat(p,simplify_cells=True)["B0005"]["cycle"] if a["type"]=="discharge"])
x=np.r_[0,np.cumsum(c[:-1]/2)]
y=1-c/c[0]
print("Slope, first 80",x[:80]@y[:80]/(x[:80]@x[:80]))
js="""import {retained} from './service-life.js';
for(const n of process.argv.slice(1))console.log(retained(+n,true));"""
prediction=np.fromstring(subprocess.check_output(["node","--input-type=module","-e",js,*map(str,x)],text=True),sep=" ")
print("Final equivalent cycles, measured and predicted retention",x[-1],1-y[-1],prediction[-1])
for name,pred in [("Previous synthetic estimate",1-x*.21/600),("B0005 fit",prediction)]:
 print(name,"held-out 88 RMSE in percentage points",100*np.sqrt(np.mean((y[80:]+pred[80:]-1)**2)))
