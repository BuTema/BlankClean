"""Refresh published MIoT definitions in a developer-owned cache, never on a user's network."""
import concurrent.futures,json,subprocess,sys,time
from pathlib import Path
from urllib.parse import quote
D=Path(sys.argv[1])
D.mkdir(exist_ok=True,parents=True)
base='https://miot-spec.org/miot-spec-v2/'
def get(url):
    return json.loads(subprocess.check_output(['curl','-fsSL','--max-time','18','--retry','1',url]))
index=get(base+'instances?status=all')
models={}
for spec in index['instances']:
    id=spec['model']
    if spec['status']!='released' or ':device:vacuum:' not in spec['type'] or '.vacuum.' not in id:continue
    if id.split('.')[0] not in ('xiaomi','mijia','dreame','roborock','ijai','viomi','roidmi'):continue
    if id not in models or spec['version']>models[id]['version']:models[id]=spec
def one(item):
    model,entry=item
    path=D/(model+'.json')
    if path.exists() and json.loads(path.read_text())['type']==entry['type']:return
    try:
        data=get(base+'instance?type='+quote(entry['type'],safe=':'))
        assert data['type']==entry['type']
        path.write_text(json.dumps(data,ensure_ascii=False))
    except Exception:print('Skipped',model,flush=True)
    time.sleep(.28)
with concurrent.futures.ThreadPoolExecutor(4) as pool:
    list(pool.map(one,sorted(models.items(),key=lambda x: not x[0].startswith('xiaomi.'))))
print('Catalog',len(models),'Downloaded',len(list(D.glob('*.json'))))
