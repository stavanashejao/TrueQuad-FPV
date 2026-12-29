"""Small regression forests for the game. Synthetic targets are design assumptions."""
from pathlib import Path
import json
import numpy as np
import xgboost as xgb
here=Path(__file__).parent
rng=np.random.default_rng(341)
models={}

def train(name,X,y,rounds=12):
    model=xgb.train(dict(objective='reg:squarederror',base_score=0,max_depth=3,
                         eta=.32,nthread=1,seed=341),xgb.DMatrix(X,label=y),rounds)
    def pack(t):
        if 'leaf' in t: return round(t['leaf'],7)
        return [int(t['split'][1:]),round(t['split_condition'],8),*map(pack,t['children'])]
    models[name]=[pack(json.loads(t)) for t in model.get_dump(dump_format='json')]
    print(name,len(X),np.mean(abs(model.predict(xgb.DMatrix(X))-y)))

# Weather-front likelihood adjustments, from synthetic local transition scenarios.
day,wet,shore,desert=rng.random((4,4000))
for name,y in dict(mist=wet-day,thermal=day-wet+.25*desert,
    shower=wet+.4*shore-.45*desert-.55,cross=shore-.5,
    squall=wet*day+.35*shore-.45,breeze=.5-wet).items():
    train(name,np.c_[day,wet,shore,desert],y,7)
# Dimensionless relative deformation from speed, effective mass and grazing angle.
speed,mass,edge,stiff=rng.random((4,5000))
train("impact",np.c_[speed,mass,edge,stiff],np.tanh((.5+mass)*speed**2*(1+edge)/(stiff+.5))-.35)
# Map combined axial and lateral incidence to extra dissipative crossflow drag.
speed,inclination,guard=rng.random((3,5000))
train("flow",np.c_[speed,inclination,guard],speed*4*inclination*(1-inclination)*(.55+.45*guard))
# Separate fault signatures from the project's virtual tuning study.
cases=json.loads((here/'examples.json').read_text())
X=np.array([[row[k] if row[k]!=None else 600 for k in ['rise','overshoot','settling','rms','residual','clip']] for row in cases])
for label,kinds in dict(lag=['lowP','slowFilter'],ring=['lowD','highP','delayed'],tracking=['noI','noFF']).items():
    train(label,X,np.array([float(r['change'] in kinds) for r in cases]),10)
(here/'trees.json').write_text(json.dumps(models,separators=(',',':'))+'\n')
