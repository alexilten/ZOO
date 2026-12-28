"""Overture footprints + USGS lidar -> assets/context-data.js, in the model's own feet (see site_frame.py).
Each building becomes stacked tiers read from the scan, so towers keep their setbacks."""
import json,math,sys,numpy as np,shapely
from shapely.geometry import shape,Polygon,MultiPolygon,box,LineString
from shapely.ops import unary_union
from shapely import affinity
from scipy import ndimage as nd
from site_frame import ll
OUT=sys.argv[1] if len(sys.argv)>1 else '../../assets/context-data.js'
DATUM=61.0                     # NAVD88 ft at the Grant/Sutter corner sidewalk = model 0
CX,CY,HALF=108,56,1350
R=box(CX-HALF,CY-HALF,CX+HALF,CY+HALF)
z=np.load('work/ras.npz');top,gr,X0,Y0,c=z['top']-DATUM,z['gr']-DATUM,float(z['X0']),float(z['Y0']),float(z['c']);N=top.shape[0]
fill=lambda a:a[tuple(nd.distance_transform_edt(~np.isfinite(a),return_distances=False,return_indices=True))]
load=lambda n:json.load(open(f'work/{n}.json'))
def geom(r):
    g=shape(r['geometry']);return shapely.transform(g,lambda P:ll(P))
polys=lambda g:[p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>1] if not g.is_empty else []

# ground: median-filter the bare-earth returns, bridge the buildings, hold it flat over the model's basement
G=nd.gaussian_filter(nd.median_filter(fill(gr),9),4)
def smooth_ground(x,y):
    i=np.clip((np.asarray(x)-X0)/c,0,N-1);j=np.clip((np.asarray(y)-Y0)/c,0,N-1)
    h=nd.map_coordinates(G,[np.atleast_1d(j),np.atleast_1d(i)],order=1)
    d=np.hypot(np.maximum(np.maximum(-62-x,x-216.5),0),np.maximum(np.maximum(-13.3-y,y-136.5),0));t=np.clip(d/45,0,1);t=t*t*(3-2*t)
    return -.2*(1-t)+h*t
xs=sorted(set(np.arange(CX-HALF,CX+HALF+1,25.).tolist()+[-62,216.5]));ys=sorted(set(np.arange(CY-HALF,CY+HALF+1,25.).tolist()+[-13.3,136.5]))
XX,YY=np.meshgrid(xs,ys);TZ=smooth_ground(XX.ravel(),YY.ravel())

I=lambda v:int(round(v*2))     # half-foot integers
def rings(p): return [[I(v) for q in list(shapely.geometry.polygon.orient(p).exterior.coords)[:-1] for v in q]]+[[I(v) for q in list(r.coords)[:-1] for v in q] for r in p.interiors if Polygon(r).area>60]
def tidy(p,t=1.2): return p.simplify(t)

ground=json.load(open('work/ground.json'))
house=max(polys(box(-62,0,216,136.5).difference(Polygon(ground).buffer(.4))),key=lambda q:q.area)   # not the sliver outside the round corner
blk=box(-62.5,-1,217,137)
B=[]
for r in load('building'):
    for p in polys(geom(r)):
        if r['names']=='The White House Building': continue
        p=p.buffer(0).intersection(R).difference(blk)
        for q in polys(p.buffer(-1).buffer(1,join_style=2)):
            if q.area>150: B.append((r['names'],r['height'],q))
B.sort(key=lambda b:-b[2].area)
keep=[];foot=[]
def sample(p):
    """scan heights inside p, on a 2 ft grid turned to p's own axes"""
    m=p.minimum_rotated_rectangle;q=list(m.exterior.coords);a=max(range(2),key=lambda i:math.dist(q[i],q[i+1]));a=math.degrees(math.atan2(q[a+1][1]-q[a][1],q[a+1][0]-q[a][0]))
    a=(a+45)%90-45
    if abs(a)<3:a=0
    o=(p.centroid.x,p.centroid.y);w=affinity.rotate(p,-a,origin=o);x0,y0,x1,y1=w.bounds;nx,ny=max(2,int((x1-x0)/2+.99)),max(2,int((y1-y0)/2+.99))
    gx,gy=np.meshgrid(x0+1+2*np.arange(nx),y0+1+2*np.arange(ny));ins=shapely.contains_xy(w,gx,gy)
    A=math.radians(a);ux=o[0]+(gx-o[0])*math.cos(A)-(gy-o[1])*math.sin(A);uy=o[1]+(gx-o[0])*math.sin(A)+(gy-o[1])*math.cos(A)
    i=((ux-X0)/c).astype(int).clip(0,N-1);j=((uy-Y0)/c).astype(int).clip(0,N-1)
    return top[j,i],ins,(x0,y0,a,o),w
drop=0
for name,oh,p in B:
    H,ins,(x0,y0,a,o),w=sample(p);cc=p.representative_point();base=float(np.percentile(G[((shapely.get_coordinates(p)[:,1]-Y0)/c).astype(int).clip(0,N-1),((shapely.get_coordinates(p)[:,0]-X0)/c).astype(int).clip(0,N-1)],80))
    core=nd.binary_erosion(ins,iterations=2)
    if core.sum()<12: core=ins
    ok=core&np.isfinite(H)
    if ok.sum()<8: drop+=1;continue
    if np.median(H[ok])-base<8: drop+=1;continue
    V=np.where(ok,H,np.nan);V=nd.median_filter(fill(V),5);v=V[ins]
    # levels: peaks of the height histogram, weighted by area
    lo=v.min();hist=np.bincount(((v-lo)/2).astype(int));sm=nd.gaussian_filter1d(np.r_[hist,0,0].astype(float),1.2)
    need=max(80,.05*len(v));L=[]
    for k in np.argsort(-sm):
        z0=lo+2*k+1;n=((v>z0-5)&(v<z0+5)).sum()
        if n<need: continue
        if all(abs(z0-q)>max(9,.06*(max(z0,q)-base)) for q in L): L.append(z0)
        if len(L)>=6: break
    if not L: L=[float(np.median(v))]
    L=[max(base+9,q) for q in L];L=sorted(set(L));L=np.array(L)
    lab=np.abs(V[...,None]-L).argmin(-1)
    lab=nd.median_filter(lab,7)
    L=[float(np.median(v[lab[ins]==k])) if (lab[ins]==k).any() else float(L[k]) for k in range(len(L))]
    T=[];prev=p;zp=base
    for k in range(len(L)):
        if k==0: reg=p
        else:
            m=(lab>=k);m=nd.binary_opening(m,iterations=2)
            l,n=nd.label(m&ins)
            for q in range(1,n+1):
                if (l==q).sum()*4<320: m[l==q]=False
            # keep cells outside the footprint so tiers reach the facade
            m=m&nd.binary_dilation(l*m>0,iterations=2)
            if not (m&ins).any(): continue
            # roofs are square-cornered: a near-full component becomes its rectangle, the rest snaps to 6 ft blocks
            l,n=nd.label(m);bx=[]
            for q in range(1,n+1):
                jj,ii=np.nonzero(l==q);j0,j1,i0,i1=jj.min(),jj.max()+1,ii.min(),ii.max()+1
                if len(jj)>.7*(j1-j0)*(i1-i0): bx.append(box(x0+2*i0,y0+2*j0,x0+2*i1,y0+2*j1));continue
                for j in range(j0,j1,3):
                    for i in range(i0,i1,3):
                        if (l[j:j+3,i:i+3]==q).mean()>.5: bx.append(box(x0+2*i,y0+2*j,x0+2*i+6,y0+2*j+6))
            if not bx: continue
            g=unary_union(bx).buffer(-4,join_style=2).buffer(8,join_style=2).buffer(-4,join_style=2)
            reg=affinity.rotate(g,a,origin=o).intersection(prev)
            if reg.area>.95*prev.area: reg=prev
        ps=[q for q in polys(tidy(reg.buffer(-1.5,join_style=2).buffer(1.5,join_style=2).intersection(prev),.8 if k==0 else 1.5)) if q.area>(100 if k==0 else 260)]
        if not ps: 
            if k==0: break
            continue
        # floor of this tier = top of the one below
        T.append((L[k],ps));prev=MultiPolygon(ps).buffer(0)
    if not T: drop+=1;continue
    keep.append(dict(n=name,g=round(base,1),t=[[round(h,1),*[rings(q) for q in ps]] for h,ps in T]));foot.append(p)
print('buildings',len(keep),'dropped',drop,'tiers',sum(len(b['t']) for b in keep))
keep.insert(0,dict(n='The White House',g=0,t=[[85,*[rings(q) for q in polys(house)]]]))

# trees: blobs of canopy in the scan, clear of every footprint
def raster(g):
    gx,gy=np.meshgrid(X0+c*(np.arange(N)+.5),Y0+c*(np.arange(N)+.5));shapely.prepare(g);return shapely.contains_xy(g,gx,gy)
allf=unary_union([*foot,blk]);near=raster(allf.buffer(5));rel=np.where(np.isfinite(top),top-G,0);rel[near]=0;rel[(rel<9)|(rel>75)]=0
can=nd.binary_opening(rel>0,iterations=2);ht=nd.gaussian_filter(np.where(can,rel,0),1.6)
pk=(ht==nd.maximum_filter(ht,9))&(ht>9)&can;dist=nd.distance_transform_edt(can)*c
trees=[(X0+c*(i+.5),Y0+c*(j+.5),rel[max(j-2,0):j+3,max(i-2,0):i+3].max(),min(11,max(5,dist[j,i]*1.1))) for j,i in zip(*np.nonzero(pk))]
trees=[t for t in trees if R.buffer(-8).contains(shapely.Point(t[0],t[1]))];print('trees',len(trees))

W=dict(secondary=44,tertiary=40,residential=36,unclassified=24,living_street=16,service=14,pedestrian=0,unknown=12)
roads=[];cross=[];rail=[]
def lines(g): return [l for l in getattr(g,'geoms',[g]) if l.geom_type=='LineString' and l.length>4] if not g.is_empty else []
line=lambda l:[I(v) for q in l.simplify(1).coords for v in q]
for s in load('segment'):
    g=geom(s).intersection(R)
    if s['subclass'] in('driveway','parking_aisle'): continue
    for l in lines(g):
        if s['class']=='tram': rail.append(line(l))
        elif s['subclass']=='crosswalk': cross.append(line(l))
        elif W.get(s['class']) : roads.append([62 if s['names']=='Market Street' else 16 if s['subclass']=='alley' else W[s['class']],line(l)])
parks=[rings(q) for u in load('land_use') if u['class'] in('park','plaza') and u['names'] for q in polys(geom(u).intersection(R).difference(allf))]
# names: one label per street, on the block nearest the site
from collections import defaultdict
st=defaultdict(list)
for s in load('segment'):
    if s['names'] and s['class'] in('secondary','tertiary','residential') and s['subtype']=='road': st[s['names']].append(geom(s).intersection(R))
labels=[]
for n,g in st.items():
    g=unary_union(g)
    if g.is_empty or g.length<500 or n in('Sutter Street','Grant Avenue','Stockton Tunnel'): continue
    q=g.interpolate(g.project(shapely.Point(CX,CY)));labels.append([n,round(q.x),round(q.y),round(float(smooth_ground(np.array([q.x]),np.array([q.y]))[0]))+2,0])
MARK={'Union Square':0,'Four Fifty Sutter Building':'450 Sutter','Grand Hyatt San Francisco':'Grand Hyatt','555 California Street':'555 California','Hallidie Building':0,'Crocker Galleria':0,'The Westin St. Francis':'Westin St. Francis','V.C. Morris Gift Shop Building':'V.C. Morris Gift Shop','Russ Building':0,'Palace Hotel':0,'The Ritz-Carlton':'Ritz-Carlton',"Macy's":0,'Sutter Stockton Garage':0,"Old Saint Mary's Cathedral":'Old St. Mary’s','Apple Union Square':0}
for b,f in zip(keep[1:],foot):
    if b['n'] in MARK: q=f.centroid;labels.append([MARK[b['n']] or b['n'],round(q.x),round(q.y),round(b['t'][-1][0])+8,1,keep.index(b)])
for u in load('land_use'):
    if u['names']=='Union Square' and u['class']=='park': q=geom(u).centroid;labels.append(['Union Square',round(q.x),round(q.y),20,1])
D=dict(rect=[CX-HALF,CY-HALF,CX+HALF,CY+HALF],xs=[round(x,1) for x in xs],ys=[round(y,1) for y in ys],z=[int(round(h*10)) for h in TZ],
  b=[dict(g=b['g'],t=b['t']) for b in keep],trees=[[round(v) for v in t] for t in trees],roads=roads,cross=cross,rail=rail,parks=parks,labels=labels)
open(OUT,'w').write('''/* The city around 256 Grant, generated by scripts/context (do not edit by hand).
   Footprints, streets, crossings: Overture Maps 2026-12-16, © OpenStreetMap contributors (ODbL).
   Heights, setbacks, ground, trees: USGS 3DEP lidar CA_SanFrancisco_1_B23 (public domain).
   Same feet and axes as building.js; polygons and lines are in half feet, ground in tenths. */
export default '''+json.dumps(D,separators=(',',':'),ensure_ascii=False)+';\n')
