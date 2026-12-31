"""Compare fixed camera captures before and after culling changes."""
from pathlib import Path
import sys
from PIL import Image
import numpy as np

a,b = map(Path,sys.argv[1:3])
for name in ("waterfall","train","glacier","industrial","rally","ferry","cave"):
    def data(folder):
        return np.asarray(Image.open(folder/(name+".png")).convert("RGB"),dtype=np.int16)
    delta = np.abs(data(a)-data(b))
    print(name, "pixels changed", np.any(delta!=0,axis=2).sum(), "max channel delta", delta.max(), "mean", round(float(delta.mean()),5))
