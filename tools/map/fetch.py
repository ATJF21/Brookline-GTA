import sys,os,json,urllib.parse
import pyarrow.fs as fs, pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq
from concurrent.futures import ThreadPoolExecutor
u=urllib.parse.urlparse(os.environ.get('HTTPS_PROXY') or os.environ['https_proxy'])
F=lambda: fs.S3FileSystem(anonymous=True,region='us-west-2',proxy_options={'scheme':u.scheme,'host':u.hostname,'port':u.port,**({'username':u.username,'password':u.password} if u.username else {})},tls_ca_file_path='/root/.ccr/ca-bundle.crt')
# python3 fetch.py <theme> <type> [x0 x1 y0 y1]; without a box, Coolidge Corner. The high school: -71.1335 -71.1205 42.3290 42.3375
t,ty=sys.argv[1:3]; f=F(); x0,x1,y0,y1=[float(a) for a in sys.argv[3:7]] or (-71.1275,-71.1140,42.3390,42.3465)
L=[i.path for i in f.get_file_info(fs.FileSelector(f'overturemaps-us-west-2/release/2026-12-16.0/theme={t}/type={ty}')) if i.path.endswith('parquet')]; print(ty,len(L),flush=True)
def look(p):
    P=pq.ParquetFile(p,filesystem=f); m=P.metadata; names=[m.schema.column(i).path for i in range(m.num_columns)]; ix={k:names.index('bbox.'+k) for k in('xmin','xmax','ymin','ymax')}; out=[]
    for g in range(m.num_row_groups):
        r=m.row_group(g); s={k:r.column(i).statistics for k,i in ix.items()}
        if s['xmin'].min<x1 and s['xmax'].max>x0 and s['ymin'].min<y1 and s['ymax'].max>y0:
            T=P.read_row_group(g); b=T['bbox'].combine_chunks(); k=lambda n:pc.struct_field(b,n); T=T.filter(pc.and_(pc.and_(pc.less(k('xmin'),x1),pc.greater(k('xmax'),x0)),pc.and_(pc.less(k('ymin'),y1),pc.greater(k('ymax'),y0)))); out+=T.to_pylist()
    return out
R=[]
with ThreadPoolExecutor(24) as X:
    for o in X.map(look,L): R+=o
for r in R: r['geometry']=r['geometry'].hex()
json.dump(R,open(ty+'.json','w'),default=str); print(ty,len(R))
