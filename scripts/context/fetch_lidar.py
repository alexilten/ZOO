"""USGS lidar around the site -> work/pc.npz (metres, offset from C; feet conversion happens in site_frame.py)"""
import json,urllib.request,numpy as np,laspy,io,time
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
T=Transformer.from_crs(26910,3857,always_xy=True); Ti=Transformer.from_crs(3857,26910,always_xy=True)
B="https://s3-us-west-2.amazonaws.com/usgs-lidar-public/CA_SanFrancisco_1_B23/"
def get(u):
    for t in range(4):
        try: return urllib.request.urlopen(u,timeout=60).read()
        except Exception as e: err=e
    raise err
C=(552407,4182619);R=500
xs,ys=T.transform([C[0]-R,C[0]+R],[C[1]-R,C[1]+R]); q=(xs[0],ys[0],xs[1],ys[1])
m=json.loads(get(B+"ept.json")); b=m["bounds"]; print(m['srs'].get('vertical'),m['dataType'])
hier={}; todo=["0-0-0-0"]
def bb(k):
    d,x,y,z=map(int,k.split('-')); s=(b[3]-b[0])/2**d
    return b[0]+x*s,b[1]+y*s,b[0]+(x+1)*s,b[1]+(y+1)*s
hit=lambda k:(lambda c:c[0]<q[2] and c[2]>q[0] and c[1]<q[3] and c[3]>q[1])(bb(k))
while todo:
    with ThreadPoolExecutor(16) as ex: hs=list(ex.map(lambda k:json.loads(get(f"{B}ept-hierarchy/{k}.json")),todo))
    todo=[]
    for h in hs:
        for kk,v in h.items():
            if hit(kk):
                if v==-1: todo.append(kk)
                elif v>0: hier[kk]=v
from collections import Counter
c=Counter()
for k,v in hier.items(): c[int(k.split('-')[0])]+=v
print(sorted(c.items()))
D=0;acc=0
for d in sorted(c):
    if acc+c[d]>34e6 and d>8: break
    acc+=c[d];D=d
ks=[k for k in hier if int(k.split('-')[0])<=D];print('depth',D,len(ks),acc)
def pts(k):
    l=laspy.read(io.BytesIO(get(f"{B}ept-data/{k}.laz")))
    x,y=np.array(l.x),np.array(l.y); s=(x>q[0])&(x<q[2])&(y>q[1])&(y<q[3])
    e,n=Ti.transform(x[s],y[s])
    return np.c_[e-C[0],n-C[1],np.array(l.z)[s]].astype('f4'),np.array(l.classification)[s].astype('u1')
t=time.time()
with ThreadPoolExecutor(8) as ex: P=list(ex.map(pts,ks))
X=np.vstack([p[0] for p in P]);K=np.concatenate([p[1] for p in P])
np.savez('work/pc.npz',X=X,K=K);print(X.shape,X.min(0),X.max(0),np.unique(K,return_counts=True),time.time()-t)
