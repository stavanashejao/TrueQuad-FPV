"""Reproduce altitude sensitivity estimates. Pass a cache directory or download UIUC data."""
from pathlib import Path
import sys
from urllib.request import urlopen
import numpy as np

cache = Path(sys.argv[1]) if len(sys.argv)>1 else Path("build/data")
cache.mkdir(exist_ok=True,parents=True)
data = [(2,"gwsdd_3x2_static_0392rd"),(2,"mi_3.2x2.2_static_0519rd"),
        (2,"mit_5x4_static_0362rd"),(1,"magf_7x4_static_2911cm"),(1,"apce_10x5_static_pg0819")]
print("file,n,low_rpm,high_rpm,ct_slope,cp_slope,ct_r2,cp_r2,used_ct,used_cp")
for v,name in data:
    path=cache/(name+".txt")
    if not path.exists():
        with urlopen(f"https://m-selig.ae.illinois.edu/props/volume-{v}/data/{path.name}",timeout=30) as response:
            path.write_bytes(response.read())
    data=np.loadtxt(path,skiprows=1)
    x=np.log(data)
    slopes=np.polyfit(x[:,0],x[:,1:],1)[0]
    r2=np.corrcoef(x.T)[0,1:]**2
    print(name,len(data),min(data[:,0]),max(data[:,0]),*slopes.round(6),*r2.round(6),
          *np.where(r2>=.7,slopes,0).round(6),sep=",")
