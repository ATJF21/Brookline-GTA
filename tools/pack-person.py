"""Last step for a person, after slim-person.py: makes the file small and adds a light body for the distance.
 - Textures move to public/ptex as WebP, named by what is in them, so people with the same skin share one file and one texture.
 - Normals, weights and most texture coordinates are stored in fewer bytes.
 - A second mesh called Far: about 5,000 triangles, one piece, coloured per vertex. The game shows it beyond a few metres and uses it for shadows.
Needs numpy, Pillow and meshoptimizer. Usage: python3 tools/pack-person.py public/people/peg.glb ..."""
import hashlib, io, json, os, pathlib, struct, sys
import meshoptimizer as mo, numpy as np
from PIL import Image
T = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; N = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
OUT = pathlib.Path(__file__).parent.parent / 'public/ptex'; OUT.mkdir(exist_ok=True); TARGET = 5000
def main(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]; A = g['accessors']; BV = g['bufferViews']
    if any('tex' in m.get('extras', {}) for m in g['materials']): print(path, 'is packed already'); return
    def raw(v): o = BV[v].get('byteOffset', 0); return bin_[o:o + BV[v]['byteLength']]
    def read(i): a = A[i]; return np.frombuffer(raw(a['bufferView']), T[a['componentType']]).reshape(a['count'], N[a['type']])
    out = bytearray(); views, accs = [], []
    def acc(x, norm=False, box=False, stride=0):
        ct = {np.dtype(v): k for k, v in T.items()}[x.dtype]; count, w = x.shape
        if stride: d = np.zeros((count, stride), np.uint8); r = x.view(np.uint8).reshape(count, -1); d[:, :r.shape[1]] = r; data = d.tobytes()
        else: data = x.tobytes()
        while len(out) % 4: out.append(0)
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), **({'byteStride': stride} if stride else {})}); out.extend(data)
        a = {'bufferView': len(views) - 1, 'componentType': ct, 'count': count, 'type': {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}[w]}
        if norm: a['normalized'] = True
        if box: a['min'] = x.min(0).tolist(); a['max'] = x.max(0).tolist()
        accs.append(a); return len(accs) - 1
    pics = {}
    def picture(t, m, slot):
        s = g['textures'][t]['source']
        if s not in pics:
            im = Image.open(io.BytesIO(raw(g['images'][s]['bufferView']))); im = im.convert('RGBA' if im.mode == 'RGBA' else 'RGB'); f = io.BytesIO(); im.save(f, 'WEBP', quality=84 if slot == 'map' else 80, method=6); h = hashlib.sha1(f.getvalue()).hexdigest()[:12]; (OUT / (h + '.webp')).write_bytes(f.getvalue()); pics[s] = (h, np.asarray(im.convert('RGBA'), np.float32) / 255)
        return pics[s]
    small = lambda x: acc(np.clip(np.round(x * 127), -127, 127).astype(np.int8), True, stride=4)
    def weights(w): w = w / np.maximum(1e-9, w.sum(1, keepdims=True)); q = np.floor(w * 255).astype(int); q[np.arange(len(q)), w.argmax(1)] += 255 - q.sum(1); return q.astype(np.uint8)
    prims, far = [], []; total = sum(A[p['indices']]['count'] for p in g['meshes'][0]['primitives']) // 3
    for p in g['meshes'][0]['primitives']:
        at = p['attributes']; m = g['materials'][p['material']]; P, NO, J, W, I = [read(at[k]) for k in ('POSITION', 'NORMAL', 'JOINTS_0', 'WEIGHTS_0')] + [read(p['indices']).ravel().astype(np.uint32)]; W = weights(W); UV = read(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None; tex = {}
        pbr = m.get('pbrMetallicRoughness', {}); base = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1]), np.float32); col = np.tile(base, (len(P), 1))
        if 'COLOR_0' in at: col[:, :3] = read(at['COLOR_0'])[:, :3]
        if 'baseColorTexture' in pbr:
            h, px = picture(pbr['baseColorTexture']['index'], m, 'map'); tex['map'] = h; H, WW = px.shape[:2]; u = UV - np.floor(UV); blur = np.asarray(Image.fromarray((px * 255).astype(np.uint8)).resize((max(1, WW // 8), max(1, H // 8)), Image.BOX), np.float32) / 255; c = blur[np.minimum((u[:, 1] * blur.shape[0]).astype(int), blur.shape[0] - 1), np.minimum((u[:, 0] * blur.shape[1]).astype(int), blur.shape[1] - 1)]
            lin = np.where(c[:, :3] <= .04045, c[:, :3] / 12.92, ((c[:, :3] + .055) / 1.055) ** 2.4); col = np.concatenate([lin * base[:3], c[:, 3:] * base[3]], 1); pbr.pop('baseColorTexture')
        for k in ('normalTexture', 'emissiveTexture'):
            if k in m: t = m.pop(k); tex[{'normalTexture': 'normalMap', 'emissiveTexture': 'emissiveMap'}[k]] = picture(t['index'], m, 'other')[0]; tex['scale'] = t.get('scale', 1)
        if tex: m['extras'] = {'tex': tex}
        a = {'POSITION': acc(P, box=True), 'NORMAL': small(NO), 'JOINTS_0': acc(J), 'WEIGHTS_0': acc(W, True)}
        if UV is not None: ok = UV.min() >= 0 and UV.max() <= 1; a['TEXCOORD_0'] = acc(np.round(UV * 65535).astype(np.uint16), True) if ok else acc(UV)
        if 'COLOR_0' in at: a['COLOR_0'] = acc(np.round(np.clip(read(at['COLOR_0'])[:, :3], 0, 1) * 255).astype(np.uint8), True, stride=4)
        prims.append({'attributes': a, 'indices': acc((I.astype(np.uint16) if len(P) < 65535 else I).reshape(-1, 1)), 'material': p['material']})
        # The light body: weld, thin out, keep one colour per corner.
        if any(w in m['name'] for w in ('Lash', 'lash', 'Teeth')): continue
        keys, first, inv = np.unique(np.round(P * 5000).astype(np.int32), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); I2 = inv[I].astype(np.uint32); T3 = I2.reshape(-1, 3); T3 = T3[(T3[:, 0] != T3[:, 1]) & (T3[:, 1] != T3[:, 2]) & (T3[:, 0] != T3[:, 2])]
        k = len(first); cs = np.zeros((k, 4)); ns = np.zeros((k, 3)); cnt = np.bincount(inv, minlength=k)[:, None]; np.add.at(cs, inv, col); np.add.at(ns, inv, NO); cs /= cnt
        if m.get('alphaMode', 'OPAQUE') != 'OPAQUE': T3 = T3[cs[T3, 3].mean(1) > .42]
        if not len(T3): continue
        idx = T3.ravel().astype(np.uint32); want = max(60, int(len(I) / 3 * TARGET / total)) * 3; dst = np.zeros_like(idx); pos = P[first].astype(np.float32).copy()
        r = mo.simplify(dst, idx, pos, target_index_count=min(want, len(idx)), target_error=.08) if len(idx) > want else 0; idx = dst[:r] if r else idx
        used, j = np.unique(idx, return_inverse=True); nn = ns[used] / np.maximum(1e-9, np.linalg.norm(ns[used], axis=1, keepdims=True)); far.append((pos[used], nn, J[first][used], W[first][used], cs[used, :3], j.ravel()))
    base = 0; idx = []
    for f in far: idx.append(f[5] + base); base += len(f[0])
    c = [np.concatenate([f[i] for f in far]) for i in range(5)]; i = np.concatenate(idx); g['materials'].append({'name': 'Far', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .85}, 'doubleSided': True})
    fp = {'attributes': {'POSITION': acc(c[0], box=True), 'NORMAL': small(c[1]), 'JOINTS_0': acc(c[2]), 'WEIGHTS_0': acc(c[3], True), 'COLOR_0': acc(np.round(np.clip(c[4], 0, 1) * 65535).astype(np.uint16), True, stride=8)}, 'indices': acc(i.astype(np.uint16).reshape(-1, 1)), 'material': len(g['materials']) - 1}
    for s in g['skins']: s['inverseBindMatrices'] = acc(read(s['inverseBindMatrices']))
    for a in g.get('animations', []):
        for q in a['samplers']: q['input'] = acc(read(q['input']), box=True); q['output'] = acc(read(q['output']))
    body = next(k for k, x in enumerate(g['nodes']) if 'mesh' in x); parent = next((x for x in g['nodes'] if body in x.get('children', [])), None); g['nodes'].append({'name': 'Far', 'mesh': 1, 'skin': g['nodes'][body]['skin']}); (parent['children'] if parent else g['scenes'][0]['nodes']).append(len(g['nodes']) - 1)
    while len(out) % 4: out.append(0)
    g['meshes'] = [{'name': 'person', 'primitives': prims}, {'name': 'far', 'primitives': [fp]}]; g.update(accessors=accs, bufferViews=views, buffers=[{'byteLength': len(out)}], extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'])
    for k in ('textures', 'images', 'samplers'): g.pop(k, None)
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(out)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out))
    print(os.path.basename(path), f'{len(b) / 1e6:.2f} to {(28 + len(j) + len(out)) / 1e6:.2f} MB,', len(prims), 'pieces, far', len(i) // 3, 'triangles,', len(c[0]), 'corners')
for p in sys.argv[1:]: main(p)
