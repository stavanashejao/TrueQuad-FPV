"""Recreate nominal isolated propeller fits using UIUC PDB data. Python 3 + NumPy."""
import sys
from pathlib import Path
from urllib.request import urlopen
import numpy as np

sets = [
    (2,"mit_5x4",     "static_0362rd", "0366rd_6057", "0365rd_5053"),
    (2,"mi_3.2x2.2",  "static_0519rd", "0544rd_20051","0542rd_16025"),
    (1,"magf_7x4",    "static_2911cm", "2915cm_6998", "2914cm_6020"),
]
cache = Path(sys.argv[1]) if len(sys.argv)>1 else Path("build/data")
cache.mkdir(parents=True,exist_ok=True)
for volume,name,*files in sets:
    tables=[]
    for label in files:
        path = cache / f"{name}_{label}.txt"
        if not path.exists():
            src = f"https://m-selig.ae.illinois.edu/props/volume-{volume}/data/{path.name}"
            with urlopen(src,timeout=30) as f:
                path.write_bytes(f.read())
        tables.append(np.loadtxt(path,skiprows=1))
    static,train,held = tables
    base = static[-1,1:3]
    def select(data):
        data = data[(data[:,0]>0) & (data[:,0]<=.45)]
        return np.stack([data[:,0], data[:,0]**2],axis=1), data[:,1:3]
    x,y=select(train)
    fit=np.linalg.lstsq(x,y-base,rcond=None)[0]
    x,y=select(held)
    errors=base+x@fit-y
    print(name,"CT and CP by row",np.vstack([base,fit]).T.round(7).tolist())
    print("held-out points",len(x),"RMSE",np.sqrt(np.mean(errors**2,axis=0)).round(6))
