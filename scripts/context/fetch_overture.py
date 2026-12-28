"""Overture Maps features around the site -> work/*.json"""
import re,urllib.request,urllib.parse,json,sys
from concurrent.futures import ThreadPoolExecutor
import pyarrow.parquet as pq, pyarrow.compute as pc, fsspec, shapely.wkb, shapely.geometry as g
B="https://overturemaps-us-west-2.s3.amazonaws.com/"
bb=(-122.4125,37.7845,-122.3975,37.7950)
fs=fsspec.filesystem('http',client_kwargs=dict(trust_env=True))
def ls(p):
    x=urllib.request.urlopen(B+f"?list-type=2&prefix={p}").read().decode(); return re.findall('<Key>([^<]+)',x)
def scan(k,cols):
  for t in range(3):
    try:
        f=fs.open(B+k,block_size=2**20,cache_type='readahead');p=pq.ParquetFile(f);md=p.metadata
        idx={md.schema.column(i).path:i for i in range(md.num_columns)};out=[]
        for r in range(md.num_row_groups):
            R=md.row_group(r);s=lambda n:R.column(idx['bbox.'+n]).statistics
            if s('xmin').min<=bb[2] and s('xmax').max>=bb[0] and s('ymin').min<=bb[3] and s('ymax').max>=bb[1]:
                t=p.read_row_group(r,columns=[c for c in cols if c in p.schema_arrow.names])
                b=t['bbox'].combine_chunks();m=pc.and_(pc.and_(pc.less(b.field('xmin'),bb[2]),pc.greater(b.field('xmax'),bb[0])),pc.and_(pc.less(b.field('ymin'),bb[3]),pc.greater(b.field('ymax'),bb[1])))
                out+=t.filter(m).to_pylist()
        return out
    except Exception as e: err=('ERR',k,str(e)[:200])
  return [err]
for name,p,cols in [('building','theme=buildings/type=building/',['id','bbox','geometry','names','height','min_height','class','num_floors','roof_shape','roof_height','has_parts','sources']),('part','theme=buildings/type=building_part/',['id','building_id','bbox','geometry','names','height','min_height','num_floors','roof_shape','roof_height']),('segment','theme=transportation/type=segment/',['id','bbox','geometry','names','subtype','class','subclass']),('land_use','theme=base/type=land_use/',['id','bbox','geometry','names','subtype','class']),('land','theme=base/type=land/',['id','bbox','geometry','names','subtype','class'])]:
    ks=ls('release/2026-12-16.0/'+p)
    with ThreadPoolExecutor(24) as ex: rs=[x for l in ex.map(lambda k:scan(k,cols),ks) for x in l]
    er=[r for r in rs if isinstance(r,tuple)];rs=[r for r in rs if not isinstance(r,tuple)]
    for r in rs: r['geometry']=g.mapping(shapely.wkb.loads(r['geometry'])); r['names']=(r.get('names') or {}).get('primary')
    json.dump(rs,open(f'work/{name}.json','w'),default=str);print(name,len(ks),len(rs),'err',er[:2],flush=True)
