"""Makes a baked person lighter: hidden parts out, plain-coloured pieces merged into one (colour per vertex), textures made smaller.
Usage: python3 tools/slim-person.py public/people/peg.glb"""
import io, json, struct, sys
import numpy as np
from PIL import Image
T = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def main(path, own=(), only=None):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]; A = g['accessors']; BV = g['bufferViews']
    def raw(v): o = BV[v].get('byteOffset', 0); return bin_[o:o + BV[v]['byteLength']]
    def read(i):
        a = A[i]; d = np.dtype(T[a['componentType']]); k = N[a['type']]; v = BV[a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride', 0) or d.itemsize * k
        x = np.ndarray((a['count'], k), d, bin_, o, (st, d.itemsize)).copy(); return x.astype(np.float32) / np.iinfo(d).max if a.get('normalized') else x
    out = bytearray(); views, accs = [], []
    def view(data):
        while len(out) % 4: out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}); out.extend(data); return len(views) - 1
    def acc(x, norm=False, box=False):
        ct = {np.dtype(v): k for k, v in T.items()}[x.dtype]; a = {'bufferView': view(x.tobytes()), 'componentType': ct, 'count': len(x), 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[x.shape[1]]}
        if norm: a['normalized'] = True
        if box: a['min'] = x.min(0).tolist(); a['max'] = x.max(0).tolist()
        accs.append(a); return len(accs) - 1
    group = {}; mats = g['materials']
    for mesh in g['meshes']:
        for p in mesh['primitives']:
            m = mats[p['material']]
            if m['name'] in ('Teeth', 'Tongue') or only and m['name'] not in only: continue
            pbr = m.get('pbrMetallicRoughness', {}); tex = pbr.get('baseColorTexture', {}).get('index')
            key = ('plain', bool(m.get('doubleSided'))) if tex is None and 'normalTexture' not in m else (tex, m.get('alphaMode'), bool(m.get('doubleSided')), json.dumps(pbr.get('baseColorFactor')))
            group.setdefault(key, []).append((p, m))
    prims, nm = [], []
    for key, L in group.items():
        P, NO, UV, J, W, C, I, base = [], [], [], [], [], [], [], 0
        for p, m in L:
            at = p['attributes']; x = read(at['POSITION']).astype(np.float32); k = len(x); used, idx = np.unique(read(p['indices']).ravel(), return_inverse=True)
            P.append(x[used]); NO.append(read(at['NORMAL']).astype(np.float32)[used]); UV.append(read(at['TEXCOORD_0']).astype(np.float32)[used]); J.append(read(at['JOINTS_0']).astype(np.uint16)[used]); W.append(read(at['WEIGHTS_0']).astype(np.float32)[used])
            C.append(np.tile(np.array(m.get('pbrMetallicRoughness', {}).get('baseColorFactor', [1, 1, 1, 1])[:3], np.float32), (len(used), 1))); I.append(idx.astype(np.uint32) + base); base += len(used); del k
        m = json.loads(json.dumps(L[0][1])); plain = key[0] == 'plain'; cat = np.concatenate
        at = {'POSITION': acc(cat(P), box=True), 'NORMAL': acc(cat(NO)), 'JOINTS_0': acc(cat(J).astype(np.uint8) if cat(J).max() < 256 else cat(J)), 'WEIGHTS_0': acc(cat(W))}
        if plain: at['COLOR_0'] = acc(cat(C)); m = {'name': 'Plain', 'doubleSided': key[1], 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .7}}
        else: at['TEXCOORD_0'] = acc(cat(UV))
        i = cat(I); i = i.astype(np.uint16) if i.max() < 65535 else i; nm.append(m); prims.append({'attributes': at, 'indices': acc(i.reshape(-1, 1)), 'material': len(nm) - 1})
    # Keep only the textures still in use.
    texs, imgs, seen = [], [], {}
    def keep(i, name, slot):
        if i in seen: return seen[i]
        im = Image.open(io.BytesIO(raw(g['images'][g['textures'][i]['source']]['bufferView']))); big = 1024 if name.startswith('Skin') and slot == 'c' or 'nell' in path else 512; im.thumbnail((big, big), Image.LANCZOS); f = io.BytesIO(); alpha = im.mode in ('RGBA', 'LA', 'P') and np.asarray(im.convert('RGBA'))[..., 3].min() < 250
        im.convert('RGBA').save(f, 'PNG', optimize=True) if alpha else im.convert('RGB').save(f, 'JPEG', quality=88)
        imgs.append({'bufferView': view(f.getvalue()), 'mimeType': 'image/png' if alpha else 'image/jpeg'}); texs.append({'source': len(imgs) - 1, 'sampler': 0}); seen[i] = len(texs) - 1; return seen[i]
    for m in nm:
        if m['name'] in own: m.pop('normalTexture', None); m.pop('emissiveTexture', None); m.get('pbrMetallicRoughness', {}).pop('baseColorTexture', None)
        pbr = m.get('pbrMetallicRoughness', {}); pbr.pop('metallicRoughnessTexture', None); m.pop('occlusionTexture', None); m.pop('extensions', None)
        for o, k, s in ((pbr, 'baseColorTexture', 'c'), (m, 'normalTexture', 'n'), (m, 'emissiveTexture', 'e')):
            if k in o: o[k]['index'] = keep(o[k]['index'], m['name'], s); o[k].pop('extensions', None)
    for s in g['skins']: s['inverseBindMatrices'] = acc(read(s['inverseBindMatrices']))
    for a in g.get('animations', []):
        done = {}
        for q in a['samplers']:
            for k in ('input', 'output'):
                if q[k] not in done: done[q[k]] = acc(read(q[k]).astype(np.float32), box=k == 'input')
                q[k] = done[q[k]]
        a['channels'] = [c for c in a['channels'] if c['target']['path'] != 'weights']
    first = next(i for i, x in enumerate(g['nodes']) if 'mesh' in x)
    for i, x in enumerate(g['nodes']):
        if 'mesh' in x and i != first: x.pop('mesh'); x.pop('skin', None); x.pop('weights', None)
    g['nodes'][first]['mesh'] = 0; g['nodes'][first].pop('weights', None)
    while len(out) % 4: out.append(0)
    g.update(meshes=[{'name': 'person', 'primitives': prims}], materials=nm, textures=texs, images=imgs, samplers=[{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}], accessors=accs, bufferViews=views, buffers=[{'byteLength': len(out)}])
    for k in ('extensionsUsed', 'extensionsRequired', 'extensions'): g.pop(k, None)
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print(path, f'{len(b) / 1e6:.1f} MB to {(28 + len(j) + len(out)) / 1e6:.1f} MB,', len(prims), 'pieces,', sum(accs[p['indices']]['count'] for p in prims) // 3, 'triangles', [m['name'] for m in nm], g['nodes'][first])
# Other clothes for somebody: `--like public/people/nell.glb` leaves out every texture that person already has. The game puts them back.
args = sys.argv[1:]; own = ()
if '--like' in args: i = args.index('--like'); f = open(args[i + 1], 'rb').read(); own = {m['name'] for m in json.loads(f[20:20 + struct.unpack('<I', f[12:16])[0]])['materials']}; del args[i:i + 2]
only = None
if '--only' in args: i = args.index('--only'); only = args[i + 1].split(','); del args[i:i + 2]
for p in args: main(p, own, only)
