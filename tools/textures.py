"""Packs downloaded Poly Haven textures and draws the clapboard and sidewalk textures that Poly Haven has no match for.
Usage: python3 tools/textures.py <folder of downloads> ; each download is <id>/{diff,nor,arm}.jpg"""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], os.path.join(os.path.dirname(__file__), '..', 'public', 'tex')
os.makedirs(out, exist_ok=True)
IDS = ['asphalt_04','bark_brown_02','floor_tiles_06','leafy_grass','painted_plaster_wall','red_brick_03','brick_wall_10','roof_slates_02','wood_floor','wood_planks_grey','concrete_floor_worn_001']
def save(im, name, q=82): im.convert('RGB').save(os.path.join(out, name + '.webp'), quality=q, method=6)
for i in IDS:
    for k in ('diff', 'nor', 'arm'):
        save(Image.open(f'{src}/{i}/{k}.jpg'), f'{i}_{k}', 88 if k == 'nor' else 80)
rng = np.random.default_rng(7)
def noise(h, w, sy, sx):
    n = rng.random((max(2, h // sy), max(2, w // sx)))
    n = np.concatenate([n, n[:1]], 0); n = np.concatenate([n, n[:, :1]], 1)
    a = np.asarray(Image.fromarray((n * 255).astype('uint8')).resize((w + sx, h + sy), Image.BICUBIC))[:h, :w] / 255
    return a - a.mean()
def normal(hgt, strength):
    dx = (np.roll(hgt, -1, 1) - np.roll(hgt, 1, 1)) * strength; dy = (np.roll(hgt, -1, 0) - np.roll(hgt, 1, 0)) * strength
    n = np.dstack([-dx, dy, np.ones_like(hgt)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * .5 + .5) * 255).astype('uint8'))
def pack(name, col, hgt, rough, ao, strength):
    save(Image.fromarray((np.clip(col, 0, 1) * 255).astype('uint8')), name + '_diff', 84)
    save(normal(hgt, strength), name + '_nor', 90)
    save(Image.fromarray((np.clip(np.dstack([ao, rough, np.zeros_like(ao)]), 0, 1) * 255).astype('uint8')), name + '_arm', 80)
# Painted clapboard: 1.2 m square, 12 boards with a 10 cm reveal. White, so houses tint it.
S = 1024; y = np.arange(S)[:, None] * 12 / S; t = np.broadcast_to(y % 1, (S, S)).copy(); board = np.broadcast_to(np.floor(y).astype(int) % 12, (S, S))
grain = noise(S, S, 2, 64) * .5 + noise(S, S, 4, 200) * .5; tone = rng.random(12)[board] * .05
butt = np.zeros((S, S))
for b in range(12):
    x = int(rng.integers(0, S)); butt[(board == b) & (np.abs(np.arange(S)[None, :] - x) < 1)] = 1
shade = np.clip((t - .93) / .07, 0, 1); top = np.clip(1 - t / .10, 0, 1)
col = .90 - tone + grain * .05 - shade * .10 - top * .30 - butt * .3 + noise(S, S, 128, 128) * .05
hgt = t * 1.0 + grain * .06 - butt * .3
pack('clapboard', np.dstack([col, col * .995, col * .98]), hgt, .62 + grain * .1, 1 - top * .55, 5)
# Poured sidewalk: 1.5 m slab with a tooled joint.
base = np.asarray(Image.open(f'{src}/concrete_floor_worn_001/diff.jpg').resize((S, S)).convert('L')) / 255; base = base - base.mean()
u = np.arange(S) / S; d = np.minimum(np.minimum(u, 1 - u)[None, :], np.minimum(u, 1 - u)[:, None]); j = np.clip(1 - d / .006, 0, 1); lip = np.clip(1 - np.abs(d - .012) / .006, 0, 1)
speck = rng.normal(0, .035, (S, S)); col = .60 + base * 1.4 + speck + noise(S, S, 200, 200) * .10 - j * .32 + lip * .05
pack('sidewalk', np.dstack([col, col * .985, col * .95]), -j * 2 + speck * 2, .88 + speck, 1 - j * .5, 1.5)
