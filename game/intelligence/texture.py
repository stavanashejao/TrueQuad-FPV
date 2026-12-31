"""Fit a tiny local luminance reconstructor on samples of existing game textures."""
from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter
from pathlib import Path
rng=np.random.default_rng(81)
def samples(name):
    y=np.asarray(Image.open('public/terrain/'+name+'.jpg').convert('L'),dtype=float)/255
    low=gaussian_filter(y,.85)
    detail=low-gaussian_filter(low,1.45)
    take=rng.integers(0,y.size,50000)
    d=detail.flat[take]
    X=np.stack([d,np.clip(d,-.035,.035),np.clip(d,-.09,.09)],axis=1)
    return np.c_[X,(y-low).flat[take]]
rows=np.concatenate([samples(n) for n in ['rock_face_03','leafy_grass','fir_tree_01_bark_diff']])
weights=np.linalg.lstsq(rows[:,:3],rows[:,3],rcond=None)[0]
test=samples('cliff_side')
print(weights, 'held-out luminance RMS before and after', np.mean(test[:,3]**2)**.5,np.mean((test[:,3]-test[:,:3]@weights)**2)**.5)
Path('intelligence/detail.json').write_text(str(weights.round(6).tolist())+'\n')
