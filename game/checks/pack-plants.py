# Compose public/terrain/plants from CC0 Poly Haven scans: 4x4 cells of 512 px.
# Usage: pack-plants.py SCANS SPRITES public/terrain
# SCANS holds the unpacked models. SPRITES holds transparent pictures of single
# plants rendered from the same models with checks/plant-bake.js.
# Needs Pillow, numpy, scipy and etcpak 0.9.15.
import sys,random,math,struct,numpy as np
from PIL import Image,ImageFilter,ImageEnhance
from scipy import ndimage as nd
P,C,OUT=sys.argv[1:4];random.seed(5)
def rgba(d,a):
    i=Image.open(d).convert('RGB').resize((1024,1024));m=Image.open(a).convert('L').resize((1024,1024));i.putalpha(m);return i
def sprites(img,lo,hi,box=None):
    a=np.asarray(img)[...,3]>110
    lab,n=nd.label(a);out=[]
    for s in nd.find_objects(lab):
        h=s[0].stop-s[0].start;w=s[1].stop-s[1].start;A=(lab[s]>0).sum()
        if lo<A<hi and (not box or (s[1].start>=box[0] and s[1].stop<=box[2] and s[0].start>=box[1] and s[0].stop<=box[3])):out.append(img.crop((s[1].start,s[0].start,s[1].stop,s[0].stop)))
    return out
def tone(i,k,warm=0):
    r,g,b,a=i.split();f=lambda c,m:c.point(lambda v:min(255,int(v*m)));return Image.merge('RGBA',(f(r,k*(1+warm)),f(g,k),f(b,k*(1-warm)),a))
def cluster(leaves,count,size,gain,spread=205,twigs=True,down=0,mix=None):
    N=1024;im=Image.new('RGBA',(N,N))
    # lumpy silhouette
    lobes=[(random.gauss(0,.42),random.gauss(0,.42)) for _ in range(9)]
    pts=[]
    for i in range(count):
        l=random.choice(lobes);r=abs(random.gauss(0,.3));t=random.random()*6.283
        x=l[0]+r*math.cos(t);y=l[1]+r*math.sin(t);d=math.hypot(x,y)
        if d>.93:x*=.93/d;y*=.93/d
        pts.append((x,y))
    for i,(x,y) in enumerate(pts):
        f=i/count;src=random.choice(mix) if mix and random.random()<.28 else random.choice(leaves)
        s=size*random.uniform(.7,1.2);k=s/max(src.size);q=src.resize((max(2,int(src.width*k)),max(2,int(src.height*k))),Image.LANCZOS)
        if random.random()<.55:q=q.resize((max(2,int(q.width*random.uniform(.45,.9))),q.height))
        out=math.degrees(math.atan2(-y,x))-90+random.gauss(0,55)
        q=q.rotate(out,expand=True,resample=Image.BICUBIC)
        light=(.36+.72*f**1.3)*random.uniform(.86,1.14)*(1-.16*y)
        q=tone(q,gain*light,random.uniform(-.03,.1))
        im.alpha_composite(q,(int(max(0,min(N-q.width,N/2+x*N*.43-q.width/2))),int(max(0,min(N-q.height,N/2+y*N*.43-q.height/2)))))
    return im.resize((512,512),Image.LANCZOS)
L=sprites(rgba(P+'/island_tree_02/textures/island_tree_02_leaves_diff_1k.jpg',P+'/island_tree_02/textures/island_tree_02_leaves_alpha_1k.png'),4000,90000)
J=sprites(rgba(P+'/jacaranda_tree/textures/jacaranda_tree_leaves_diff_1k.jpg',P+'/jacaranda_tree/textures/jacaranda_tree_leaves_alpha_1k.png'),9000,400000)
J=[j.rotate(90,expand=True) for j in J]
T=sprites(rgba(P+'/tree_small_02/textures/tree_small_02_leaves_diff_1k.jpg',P+'/tree_small_02/textures/tree_small_02_leaves_alpha_1k.png'),2500,200000)
W=sprites(rgba(P+'/periwinkle_plant/textures/periwinkle_plant_diff_1k.jpg',P+'/periwinkle_plant/textures/periwinkle_plant_opacity_1k.png'),9000,90000)
def pale(i):
    a=np.asarray(i).astype(float);l=a[...,:3].mean(-1,keepdims=True);a[...,:3]=np.clip(a[...,:3]*.30+l*.35+np.array([112,92,100]),0,255);return Image.fromarray(a.astype('uint8'))
pink=[w for w in W if (lambda m:m[0]>m[1]*1.25 and m[2]>m[1]*1.1)(np.asarray(w)[...,:3][np.asarray(w)[...,3]>128].mean(0))]
print(len(L),len(J),len(T),len(W),'pink',len(pink))
cells=[None]*16
def green(i):
    a=np.asarray(i).astype(float);a[...,0]*=.74;a[...,1]*=.9;a[...,2]*=1.5;return Image.fromarray(a.astype('uint8'))
def calm(i,k=.3):
    a=np.asarray(i).astype(float);l=a[...,:3].mean(-1,keepdims=True);a[...,:3]+=(l-a[...,:3])*k;return Image.fromarray(a.astype('uint8'))
cells[0]=cluster([calm(l) for l in L],2300,62,1.6);cells[1]=cluster(J,210,250,1.4);cells[2]=cluster([calm(green(l)) for l in L],3000,52,1.75)
cells[3]=cluster([pale(p) for p in pink],2000,54,1.02,mix=[pale(p) for p in pink])
def put(f,g,warm=0):
    i=Image.open(f'{C}/{f}.png').convert('RGBA').resize((512,512),Image.LANCZOS);return tone(i,g,warm)
for k,(f,g) in {4:('fir',1.5),5:('pine',1.55),6:('sear',1.35),7:('rooi',1.7),8:('gl',1.45),9:('gm',1.4),10:('gt2',1.4),11:('dry',1.15),12:('fern',1.25),13:('dan',1.2),15:('gaz',1.1)}.items():cells[k]=put(f,g)
cells[13].alpha_composite(tone(Image.open(C+'/cel.png').convert('RGBA').resize((250,250)),1.2),(262,262)) 
for k in (4,5):
    a=np.asarray(cells[k]).copy();lab,_=nd.label(nd.binary_dilation(a[...,3]>60,iterations=2));n=np.bincount(lab.ravel());n[0]=0;a[lab!=n.argmax(),3]=0;cells[k]=Image.fromarray(a)
def bough(i,parts):
    box=i.getbbox();i=i.crop(box);o=Image.new('RGBA',(512,512))
    for w,turn,y,g in parts:
        q=i.resize((int(w),int(i.height*w/i.width)),Image.LANCZOS);c=Image.new('RGBA',(1024,1024));c.alpha_composite(q,(512,512-q.height//2));c=c.rotate(turn,resample=Image.BICUBIC)
        o.alpha_composite(tone(c.crop((512,256,1024,768)),g),(0,0)) if y==0 else o.alpha_composite(tone(c.crop((512,256-y,1024,768-y)),g),(0,0))
    return o
cells[4]=bough(cells[4],[(330,34,40,.72),(330,-34,-40,.72),(420,20,20,.85),(420,-20,-20,.85),(300,50,0,.8),(300,-50,0,.8),(490,0,0,1.05)])
cells[5]=bough(cells[5],[(330,36,30,.75),(330,-36,-30,.75),(400,16,0,.88),(480,-8,0,1.05)])
# bark: conifer left, broadleaf right
b=Image.new('RGBA',(512,512));
b.paste(ImageEnhance.Brightness(Image.open(P+'/pine_sapling_small/textures/pine_sapling_small_bark_diff_1k.jpg').convert('RGB').resize((512,512))).enhance(1.25).crop((0,0,256,512)),(0,0));
b.paste(ImageEnhance.Brightness(Image.open(P+'/tree_small_02/textures/tree_small_02_diff_1k.jpg').convert('RGB').resize((512,512))).enhance(1.05).crop((0,0,256,512)),(256,0));b.putalpha(255);cells[14]=b
sheet=np.zeros((2048,2048,4),'uint8')
for k,c in enumerate(cells):
    a=np.asarray(c).copy()
    if k!=14:a[:3]=0;a[-2:]=a[-2:];a[:, :3]=0;a[:,-3:]=0
    rgb=a[...,:3].astype(float);al=a[...,3];solid=al>150
    # Bleed leaf colour outward so small mips do not turn grey at the edge.
    _,(iy,ix)=nd.distance_transform_edt(~solid,return_indices=True);rgb=np.where(solid[...,None],rgb,rgb[iy,ix])
    far=nd.gaussian_filter(rgb,(14,14,0),mode='nearest');rgb=np.where((nd.distance_transform_edt(~solid)>12)[...,None],far,rgb)
    y,x=k//4*512,k%4*512;sheet[y:y+512,x:x+512,:3]=rgb;sheet[y:y+512,x:x+512,3]=al
    print(k,'cover',round((al>110).mean(),2),'mean',rgb[solid].mean(0).round())
im=Image.fromarray(sheet);im.save(OUT+'/plants.webp.bin',format='WEBP',quality=84,alpha_quality=80,method=6,exact=True)
from etcpak import compress_etc2_rgba
f=open(OUT+'/plants.ktx.bin','wb');f.write(b"\xabKTX 11\xbb\r\n\x1a\n");f.write(struct.pack("<13I",0x04030201,0,1,0,0x9278,0x1908,2048,2048,0,0,1,12,0))
base=np.asarray(im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)).astype(float)
def cover(a,s):return (a*s>110).reshape(-1)
cell=lambda a,i,j,n:a[i*n:(i+1)*n,j*n:(j+1)*n]
want=[[ (cell(base[...,3],i,j,512)>110).mean() for j in range(4)] for i in range(4)]
m=base;pre=base.copy()
for lv in range(12):
    n=2048>>lv
    if lv:m=m.reshape(n,2,n,2,4).mean((1,3))
    q=m.copy();c=n//4
    if c>=2:
        for i in range(4):
            for j in range(4):
                s=cell(q[...,3],i,j,c);lo,hi=.5,6.
                for _ in range(14):
                    k=(lo+hi)/2
                    if (s*k>110).mean()<want[i][j]:lo=k
                    else:hi=k
                s*=hi
    q=Image.fromarray(np.clip(q,0,255).astype('uint8'))
    if n<4:q=q.resize((4,4),Image.NEAREST)
    d=compress_etc2_rgba(q.tobytes(),q.width,q.height);assert len(d)==max(4,n)**2;f.write(struct.pack("<I",len(d)));f.write(d)
