"""The model's axes: x along Sutter (216 = Grant face), y away from Sutter (0 = Sutter face), feet. Run it to grid the scan."""
import json,math,numpy as np,time
from shapely.geometry import shape,mapping
import shapely
from pyproj import Transformer
from PIL import Image,ImageDraw
F=3.280839895
T=Transformer.from_crs(4326,26910,always_xy=True)
C=np.array([552407,4182619.])
A=math.atan2(11.78,72.73)
u=np.array([math.cos(A),math.sin(A)]);v=np.array([math.sin(A),-math.cos(A)])
S0=np.array([-34.49,16.78]) # point on the Sutter face
G0=np.array([-40.83,-8.6])  # point on the Grant face
def site(P): # utm offset m -> model ft
    P=np.asarray(P,float)
    return np.c_[216-F*((P-G0)@u),F*((P-S0)@v)]
def ll(P): e,n=T.transform(P[:,0],P[:,1]);return site(np.c_[e,n]-C)
if __name__=='__main__':
    z=np.load('work/pc.npz');X=z['X'];K=z['K'];s=site(X[:,:2]).astype('f4');h=(X[:,2]*F).astype('f4')
    X0,Y0,N,c=108-1520,56-1520,1520,2.0
    i=((s[:,0]-X0)/c).astype(int);j=((s[:,1]-Y0)/c).astype(int);ok=(i>=0)&(i<N)&(j>=0)&(j<N)&(K!=7)&(K!=18)&(h>-30)&(h<950)
    i,j,h,K=i[ok],j[ok],h[ok],K[ok];cell=j*N+i
    o=np.lexsort((h,cell));cs=cell[o];hs=h[o];st=np.flatnonzero(np.r_[True,cs[1:]!=cs[:-1]]);en=np.r_[st[1:],len(cs)]
    top=np.full(N*N,np.nan,'f4');top[cs[st]]=hs[np.minimum(en-1,st+((en-st)*.75).astype(int))]
    g=K==2;gr=np.full(N*N,np.nan,'f4');gg=np.bincount(cell[g],h[g],N*N);gn=np.bincount(cell[g],minlength=N*N);m=gn>0;gr[m]=(gg[m]/gn[m])
    top=top.reshape(N,N);gr=gr.reshape(N,N);np.savez('work/ras.npz',top=top,gr=gr,X0=X0,Y0=Y0,c=c)
    print('coverage',np.isfinite(top).mean(),np.isfinite(gr).mean(),np.nanpercentile(top,[1,50,99]),np.nanpercentile(gr,[0,50,100]))
    im=np.nan_to_num(np.clip((top-0)/450,0,1)**.5*255).astype('u1');im=Image.fromarray(im).convert('RGB');d=ImageDraw.Draw(im)
    for b in json.load(open('work/building.json')):
        for p in getattr(shape(b['geometry']),'geoms',[shape(b['geometry'])]):
            q=ll(np.array(p.exterior.coords));d.line([((x-X0)/c,(y-Y0)/c) for x,y in q],fill=(255,90,30))
    im.save('work/top.png');k=760;im.crop((k-190,k-190,k+190,k+190)).resize((1140,1140),0).save('work/topz.png')
    a=(slice(int((-20-Y0)/c)-5,int((-20-Y0)/c)+5));
    for nm,x,y in [('corner',216,0),('Sutter far E',-62,-15),('mid Sutter',80,-15),('Grant S',235,130),('Grant mid',235,60)]:
        ii=int((x-X0)/c);jj=int((y-Y0)/c);print(nm,np.nanmedian(gr[jj-5:jj+6,ii-5:ii+6]))
    print('roof',np.nanpercentile(top[int((20-Y0)/c):int((100-Y0)/c),int((-40-X0)/c):int((200-X0)/c)],[5,25,50,75,95]))
