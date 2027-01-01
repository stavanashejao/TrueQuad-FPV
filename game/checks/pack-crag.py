# Pack scanned cliff relief: RG tangent normal, B crack and grain shading.
import sys,numpy as np
from PIL import Image,ImageFilter
src,out=sys.argv[1:]
n=1024;L=lambda m:Image.open(f'{src}_{m}.2k.jpg')
def wrapblur(a,r):
    p=int(r*3);b=np.pad(a,p,mode='wrap');i=Image.fromarray(np.clip(b*255,0,255).astype('uint8')).filter(ImageFilter.GaussianBlur(r));return np.asarray(i,float)[p:-p,p:-p]/255
nor=np.asarray(L('nor_gl').convert('RGB').resize((n,n),Image.LANCZOS),float)/255
lum=np.asarray(L('diff').convert('L').resize((n,n),Image.LANCZOS),float)/255
ao=np.asarray(L('ao').convert('L').resize((n,n),Image.LANCZOS),float)/255
broad=wrapblur(lum,90);v=lum/np.maximum(.08,broad)*(.35+.65*ao/ao.mean())
v=v/v.mean()*.5;print(out,'mean',v.mean(),'std',v.std(),np.percentile(v,[1,50,99]),'nor std',nor[...,:2].std())
r=np.dstack([nor[...,0],nor[...,1],np.clip(v,0,1)])
Image.fromarray((r*255).round().astype('uint8')).save(out,quality=82,subsampling=0,optimize=True)
