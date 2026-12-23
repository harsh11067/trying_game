# python3 -I work/ph_fetch.py model <res> id… | tex <res> id…  — Poly Haven (CC0) downloads into assets/raw/polyhaven
import json, sys, os, urllib.request
from concurrent.futures import ThreadPoolExecutor
kind, res, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'raw', 'polyhaven')
def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=60).read()
def save(u, p, size=None):
    if os.path.exists(p) and (size is None or os.path.getsize(p) == size): return
    os.makedirs(os.path.dirname(p), exist_ok=True); d = get(u)
    with open(p, 'wb') as f: f.write(d)
jobs = []
def plan(i):
    f = json.loads(get('https://api.polyhaven.com/files/' + i)); d = os.path.join(OUT, i); r = []
    if kind == 'model':
        g = f['gltf'][res]['gltf']; r.append((g['url'], os.path.join(d, i + '.gltf'), g['size']))
        for k, v in g['include'].items():
            assert '..' not in k and not k.startswith('/'); r.append((v['url'], os.path.join(d, k), v['size']))
    else:
        for key, short in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Displacement', 'disp')):
            if key in f and res in f[key] and 'jpg' in f[key][res]: v = f[key][res]['jpg']; r.append((v['url'], os.path.join(d, short + '.jpg'), v['size']))
    return r
with ThreadPoolExecutor(12) as ex:
    for r in ex.map(plan, ids): jobs += r
    list(ex.map(lambda j: save(*j), jobs))
print(len(ids), 'assets', len(jobs), 'files', round(sum(j[2] for j in jobs) / 1e6, 1), 'MB')
