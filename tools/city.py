"""Turns real building outlines and streets into src/data/city.json. Run tools/map/fetch.py first, in the folder given here.
   python3 -I tools/city.py /tmp/map /tmp/maphs [picture.png]   (the second folder holds the streets round the high school)
Map data (c) OpenStreetMap contributors, through Overture Maps (ODbL). What was changed is listed in docs/MAP_NOTES.md."""
import json, math, struct, sys
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union
from shapely import affinity, set_precision
SRC, SRC2 = sys.argv[1:3]; LAT, LON = 42.34225, -71.12125; KX, KY = 111320 * math.cos(math.radians(LAT)), 111110
def wkb(h, T=None):
    T = T or globals()['T']
    b = bytes.fromhex(h); p = 0
    def rd():
        nonlocal p
        e = '<' if b[p] == 1 else '>'; t = struct.unpack_from(e + 'I', b, p + 1)[0] & 0xff; p += 5
        def n():
            nonlocal p; v = struct.unpack_from(e + 'I', b, p)[0]; p += 4; return v
        def pts(k):
            nonlocal p; o = [struct.unpack_from(e + 'dd', b, p + 16 * i) for i in range(k)]; p += 16 * k; return [T((x - LON) * KX, (y - LAT) * KY) for x, y in o]
        if t == 3: return [pts(n()) for _ in range(n())][0]
        if t == 6: return max((rd() for _ in range(n())), key=lambda g: Polygon(g).area)
        return pts(1) if t == 1 else pts(n())
    return rd()
def T(x, y): dx, dy = x + 70, y - 53; return (.6 * dx + .8 * dy - 45.5, .8 * dx - .6 * dy)
# Roads: name, half the width between the kerbs, middle line. Read off the real lines and cleaned up; the turn lanes at Beacon are left out.
ROADS = [
 ('Harvard Street', 6.4, [(-45, -330), (-45, -122), (-46, 0), (-46, 44), (-52, 76), (-64, 104), (-75, 119), (-104, 152), (-145, 198), (-176, 234), (-226, 262), (-300, 292), (-400, 330)]),
 ('Beacon Street', 5.4, [(-290, -76), (-180, -1), (-169, 6), (-144, 24), (-105, 50), (-69, 71), (-47, 85), (-23, 100), (33, 134), (67, 156), (120, 190), (192, 236), (270, 286)]),
 ('Beacon Street', 5.4, [(-300, -52), (-200, 18), (-158, 49), (-138, 62), (-108, 78), (-81, 94), (-64, 104), (-39, 121), (10, 154), (24, 163), (86, 202), (144, 239), (240, 300)]),
 ('Larkin Street', 4.3, [(-46, 0), (58, 0), (91, -5), (134, -7), (250, -14)]),
 ('Babcock Street', 5.0, [(-45, -122), (16, -123), (75, -125), (114, -129), (148, -141), (202, -166), (280, -200)]),
 ('John Street', 4.6, [(75, -125), (76, -82), (79, -56), (85, -35), (91, -5), (102, 54), (114, 116)]),
 ('Pleasant Street', 5.0, [(18, 159), (33, 134), (43, 128), (62, 125), (114, 116), (183, 105), (280, 88)]),
 ('Centre Street', 5.0, [(-160, -330), (-160, -140), (-158, -51), (-157, -34), (-180, -1), (-200, 18)]),
 ('Webster Street', 4.6, [(-200, 18), (-214, 31), (-204, 61), (-181, 113), (-145, 198)]),
 ('Longwood Avenue', 5.0, [(-104, 152), (-86, 196), (-90, 252)]),
 ('Charles Street', 4.4, [(110, 183), (94, 207), (73, 239), (40, 300)]),
 ('Waldo Street', 4.0, [(57, 90), (62, 125), (67, 156)]),
 # The high school: Harvard Street runs on into Greenough Street here, and Longwood Avenue into Cypress Street.
 ('Greenough Street', 5.0, [(-176, 234), (-202, 302), (-240, 400)]),
 ('Stanton Road', 4.4, [(-184, 254), (-90, 252)]),
 ('Davis Avenue', 4.4, [(-203, 305), (-90, 314)]),
 ('Cypress Street', 5.0, [(-90, 252), (-90, 314), (-90, 400)]),
 ('Tappan Street', 4.8, [(-420, 392), (-330, 400), (-240, 400), (-90, 400), (-20, 392), (60, 392)]),
]
TRACKS = [[(-310, -73), (-184, 4), (-138, 36), (-113, 52), (-68, 80), (-51, 91), (-33, 107), (-13, 126), (4, 138), (24, 150), (58, 171), (107, 201), (250, 293)],
          [(-312, -70), (-186, 6.5), (-139, 39), (-96, 67), (-70, 82.6), (-53, 94), (-35, 110), (-15, 128.6), (2, 140.6), (22, 152.6), (57, 174), (105, 204), (248, 296)]]
def smooth(pts, r=9):  # round the corners of a line, so that kerbs and rails bend
    out = [pts[0]]
    for a, b, c in zip(pts, pts[1:], pts[2:]):
        la, lc = math.dist(a, b), math.dist(b, c); k = min(r, la * .45, lc * .45); p = (b[0] + (a[0] - b[0]) * k / la, b[1] + (a[1] - b[1]) * k / la); q = (b[0] + (c[0] - b[0]) * k / lc, b[1] + (c[1] - b[1]) * k / lc)
        n = 5 if abs(math.atan2((b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]), (b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))) > .03 else 1
        for i in range(n + 1): t = i / n; out.append(tuple((1 - t) ** 2 * p[j] + 2 * t * (1 - t) * b[j] + t * t * q[j] for j in (0, 1)))
    return out + [pts[-1]]
# The Green Line's D branch, behind Tappan Street. It is in a shallow cut in real life and on the level here.
DTRACKS = [[(-460, 484), (-330, 478), (-200, 462), (-90, 448), (40, 436)], [(-460, 487.4), (-330, 481.4), (-200, 465.4), (-90, 451.4), (40, 439.4)]]
O2 = (-240, 400); C2 = (42.3332, -71.1275)
def lerp(t, L):
    for (a, b), (c, d) in zip(L, L[1:]):
        if t <= c or (c, d) == L[-1]: return b + (d - b) * (t - a) / (c - a)
def T2(x, y): dx, s = x - (C2[1] - LON) * KX + 128.3, -(y - (C2[0] - LAT) * KY) - 96.7; return (dx * .918 + s * .397, -dx * .397 + s * .918)
def squeeze(g):
    c = g.centroid; return affinity.translate(g, O2[0] + lerp(c.x, [(-300, -165), (-120, -100), (0, 0), (297, 150), (420, 225)]) - c.x, O2[1] + lerp(c.y, [(-420, -196), (-305, -150), (-103, -92), (0, 0), (60, 50), (120, 92), (220, 140)]) - c.y)
SCHOOL = box(-332, 338, -246, 393); ANNEX = box(-280, 408, -98, 470); FIELD = box(-238, 312, -96, 393)
ZONE = box(-34, -54, 34, 22); OWN = box(-35.2, 22, -9, 38)          # Larkin Street as built by hand, and the bookshop beside it
PLAY = box(-192, -142, 128, 206); PLAY2 = box(-335, 206, -66, 474); ALL = unary_union([box(-290, -240, 230, 240), box(-400, 120, 60, 540)])
road = unary_union([LineString(smooth(p, 14)).buffer(h, join_style=1, cap_style=2, quad_segs=6) for _, h, p in ROADS])
land = ALL.difference(road).buffer(-3.2, quad_segs=5).buffer(3.2, quad_segs=5).difference(ZONE); tracks = [smooth(t, 14) for t in TRACKS]; dtracks = [smooth(t, 14) for t in DTRACKS]; trk = unary_union([LineString(t) for t in tracks])
def polys(g): return [q for q in (g.geoms if hasattr(g, 'geoms') else [g]) if isinstance(q, Polygon) and q.area > .6]
def ring(c): return [[round(x, 2), round(y, 2)] for x, y in list(c.coords)[:-1]]
def P(q): q = q.simplify(.03); return [ring(q.exterior)] + [ring(i) for i in q.interiors]
raw = json.load(open(SRC + '/building.json')); seg = json.load(open(SRC + '/segment.json'))
# Buildings that need a hand: floors, material, name. Keys are places inside them.
HAND = [  # x, z, name, floors, height, style, shops
 (-80, 40, 'pierce', 3, 12.2, 'tudor', 1), (-85, -11, 'theatre', 2, 10.8, 'theatre', 1), (-80, -62, 'row', 2, 8.4, 'limestone', 1), (-80, -100, 'cast', 2, 9, 'cream', 1), (-80, -124, 'arcade', 2, 10.4, 'caststone', 1),
 (-20, 75, 'corner', 2, 9, 'limestone', 1), (-15, -61, 'shop1', 2, 8.6, 'brick', 1), (-25, -90, 'shop2', 2, 8.8, 'cream', 1), (-104, 112, 'trust', 3, 12.5, 'limestone', 1), (-64, 136, 'bank', 3, 13.5, 'deco', 1), (-28, 162, 'market', 3, 13, 'brickDark', 1),
 (92, 143, 'pelham', 9, 29, 'grey', 1), (-134, 167, 'south', 2, 8.2, 'cream', 1), (-148, -18, 'centre', 3, 12, 'brick', 1), (-170, 70, 'willard', 4, 14.5, 'brickDark', 1), (-125, -12, 'centre2', 3, 11.5, 'brickDark', 1)]
seen = set(); B = []; serv = []
for r in raw:
    g = Polygon(wkb(r['geometry'])).buffer(0)
    if g.is_empty or not g.intersects(ALL) or g.area < 22 or g.centroid.y > 238 or g.centroid.x < -290: continue
    c0 = g.representative_point()
    if g.intersection(ZONE).area > g.area * .45 or g.intersection(OWN).area > g.area * .4 or trk.distance(g) < 6: continue
    g = g.difference(ZONE.buffer(.6, join_style=2)).difference(OWN.buffer(.05, join_style=2)).difference(road.buffer(2.2))
    g = max(polys(g), key=lambda q: q.area, default=None)
    if g is None or g.area < 40: continue
    g = g.simplify(.35)
    if not g.exterior.is_ccw: g = Polygon(list(g.exterior.coords)[::-1])
    hand = next((h for h in HAND if g.contains(Point(h[0], h[1]))), None); n = r.get('num_floors'); H = r.get('height'); near = PLAY.contains(g.centroid)
    B.append(dict(g=g, hand=hand, floors=n, height=H, near=near or PLAY2.contains(g.centroid)))
# The streets round the high school: the real houses, set closer together. The school's own buildings are made by hand.
dt = unary_union([LineString(t) for t in dtracks]); keep = unary_union([SCHOOL, ANNEX, FIELD, box(-420, 200, 120, 240).intersection(ALL)])
for r in json.load(open(SRC2 + '/building.json')):
    g = Polygon(wkb(r['geometry'], T2)).buffer(0)
    if g.is_empty or not 45 < g.area < 900: continue
    g = max(polys(squeeze(g)), key=lambda q: q.area)
    house = g.area < 330; g = affinity.scale(g.minimum_rotated_rectangle, .92, .92) if house else g.simplify(.6)   # plain oblongs, so that a pitched roof fits
    if not g.exterior.is_ccw: g = Polygon(list(g.exterior.coords)[::-1])
    if not ALL.contains(g) or g.centroid.y < 236 or g.intersects(keep) or road.buffer(5.6).intersects(g) or dt.distance(g) < 7 or any(o['g'].distance(g) < 3.2 for o in B): continue
    B.append(dict(g=g.simplify(.35), hand=None, floors=r.get('num_floors'), height=None, near=PLAY2.contains(g.centroid), hs=1 + house))
# Gaps left by the squeezing are filled with more houses of the same kind, facing the street.
for n, h, p in ROADS:
    if n not in ('Greenough Street', 'Stanton Road', 'Davis Avenue', 'Cypress Street', 'Tappan Street', 'Harvard Street'): continue
    L = LineString(p)
    for side in (-1, 1):
        for back in (0, 1):
            t = 12
            while t < L.length - 8:
                a, c = L.interpolate(t), L.interpolate(t + .5); dx, dz = (c.x - a.x) * 2, (c.y - a.y) * 2; w, d = 8.6 + (int(t) * 7) % 5 * .5, 11 + (int(t) * 3) % 4 * .7; o = h + 4 + 4.2 + d / 2 + back * 20; x, z = a.x - dz * side * o, a.y + dx * side * o
                g = affinity.rotate(box(x - d / 2, z - w / 2, x + d / 2, z + w / 2), math.degrees(math.atan2(dx * side, -dz * side)), 'centroid')
                if z < 244 or not PLAY2.buffer(20).contains(g) or g.intersects(keep) or road.buffer(6.5).intersects(g) or dt.distance(g) < 8 or any(q['g'].distance(g) < 4.4 for q in B): t += 3; continue
                B.append(dict(g=g if g.exterior.is_ccw else Polygon(list(g.exterior.coords)[::-1]), hand=None, floors=None, height=None, near=PLAY2.contains(g.centroid), hs=2)); t += 16
miss = [h[2] for h in HAND if not any(b['hand'] is h for b in B)]; print('not found:', miss)
fronts = unary_union([LineString(p) for n, h, p in ROADS if n in ('Harvard Street', 'Beacon Street')]); out = []
for i, b in enumerate(B):
    g, h = b['g'], b['hand']; pts = list(g.exterior.coords)[:-1]; seed = int(abs(g.centroid.x * 13 + g.centroid.y * 7)) % 97; others = [o['g'] for o in B if o is not b and o['g'].distance(g) < 1.2]
    if h: floors, H, style, shop, name = h[3], h[4], h[5], h[6], h[2]
    else:
        busy = fronts.distance(g) < 24; name = None; H = b['height']; floors = int(b['floors'] or (max(1, round((H - 1) / 3.2)) if H and H > 5 else 2 if busy else 3)); shop = int(busy and floors <= 3)
        if not H or H < floors * 2.9 + 1: H = floors * 3.15 + 1.3 + (.9 if shop else 0)
        style = ['brick', 'brickDark', 'cream', 'limestone'][seed % 4] if shop else ['brick', 'brickDark', 'brick', 'cream'][seed % 4]
    if b.get('hs') == 2: floors = 2 if seed % 5 else 3; style = 'house'; H = floors * 3.05 + .75; shop = 0
    edges = []
    for a, c in zip(pts, pts[1:] + pts[:1]):
        L = math.dist(a, c); nx, ny = (c[1] - a[1]) / L, -(c[0] - a[0]) / L; m = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2); probe = Point(m[0] + nx * .8, m[1] + ny * .8); ahead = LineString([(m[0] + nx * .3, m[1] + ny * .3), (m[0] + nx * 11, m[1] + ny * 11)])
        if any(o.contains(probe) for o in others) or (abs(probe.x) < 35 and -54 < probe.y < 22) : edges.append('w')
        elif ahead.intersects(road) and not any(o.crosses(ahead) for o in others): edges.append('f')
        else: edges.append('s')
    out.append(dict(p=ring(g.exterior), f=floors, h=round(H, 2), s=style, e=''.join(edges), shop=shop, near=int(b['near']), **({'id': name} if name else {})))
solid = unary_union([b['g'] for b in B] + [ZONE, OWN, SCHOOL, ANNEX])
for r in seg:
    if r.get('class') == 'service':
        g = wkb(r['geometry'])
        if len(g) > 1: serv.append(LineString(g).buffer(2.7, join_style=1, cap_style=2))
lots = unary_union(serv).intersection(ALL).difference(solid.buffer(.2)).difference(trk.buffer(9)).difference(box(-420, 240, 100, 560)) ; walk = road.buffer(4.0, quad_segs=6)
bed = dt.buffer(2.6, cap_style=2).intersection(ALL); land = land.difference(bed)
blocks = [dict(k='rail', all=[P(q)]) for q in polys(bed)]
for q in polys(land):
    mid = q.centroid; d = trk.distance(q)
    if d < .5 and mid.y < 300: kind = 'median'
    elif q.area < 160 and road.buffer(3).contains(q): kind = 'island'
    else: kind = 'block'
    if kind != 'block': blocks.append(dict(k=kind, all=[P(q)])); continue
    front = unary_union([walk, solid.buffer(3.2, join_style=2).intersection(fronts.buffer(26).intersection(box(-900, -900, 900, 240)))]).intersection(q).buffer(-.4).buffer(.4)
    lot = unary_union([lots, solid.buffer(-.3).buffer(1.4, join_style=2).intersection(fronts.buffer(60).intersection(box(-900, -900, 900, 236)))]).intersection(q).difference(front).buffer(1.2).buffer(-1.2).intersection(q).difference(front)
    # Yards behind the shops are paved, yards behind the houses are grass.
    yard = q.difference(front).difference(lot); paved = yard.intersection(fronts.buffer(75)).intersection(box(-900, -900, 900, 236)); blocks.append(dict(k=kind, all=[P(q)], walk=[P(x) for x in polys(front)], lot=[P(x) for x in polys(unary_union([lot, paved]))], grass=[P(x) for x in polys(yard.difference(paved))]))
data = dict(play=[[-192, -142, 128, 206], [-335, 206, -66, 474]], roads=[dict(n=n, h=h, p=[[round(x, 2), round(y, 2)] for x, y in smooth(p, 14)]) for n, h, p in ROADS], tracks=[[[round(x, 2), round(y, 2)] for x, y in t] for t in tracks + dtracks], blocks=blocks, buildings=out)
json.dump(data, open('src/data/city.json', 'w'), separators=(',', ':')); print(len(out), 'buildings,', sum(b['near'] for b in out), 'near;', len(blocks), 'blocks', [b['k'] for b in blocks].count('median'), 'median')
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    s = 3.6; W = 1500; cx, cz = -170, 330; im = Image.new('RGB', (W, W), '#777'); d = ImageDraw.Draw(im); q = lambda p: (W / 2 + (p[0] - cx) * s, W / 2 + (p[1] - cz) * s)
    for b in blocks:
        for key, col in (('all', '#c9a' if b['k'] == 'median' else '#ddd'), ('walk', '#ccc'), ('lot', '#999'), ('grass', '#9b8'), ('rail', '#a86')):
            for pp in b.get(key, []): d.polygon([q(p) for p in pp[0]], fill=col); [d.polygon([q(p) for p in h], fill='#777') for h in pp[1:]]
    for b in out:
        d.polygon([q(p) for p in b['p']], fill='#ddc9b0' if b['near'] else '#eee'); n = len(b['p'])
        for i in range(n): d.line([q(b['p'][i]), q(b['p'][(i + 1) % n])], fill={'f': 'red', 's': 'blue', 'w': 'black'}[b['e'][i]], width=2)
        d.text(q((sum(p[0] for p in b['p']) / n, sum(p[1] for p in b['p']) / n)), f"{b.get('id','')} {b['f']}", fill='black')
    for t in tracks + dtracks: d.line([q(p) for p in t], fill='red')
    d.rectangle([q((-34, -54)), q((34, 22))], outline='magenta', width=3); im.save(sys.argv[3])
