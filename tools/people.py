"""Writes tools/people/<name>.json for the people of Larkin Street. Run once after editing, then bake each and run slim-person.py."""
import json, pathlib
P = pathlib.Path(__file__).parent / 'people'
S = lambda c, d=None, p='solid': {'pattern': p, 'color': c, 'color2': d or c}
base = {'expression': 'neutral', 'makeup': 0, 'outfit': 'none', 'faceShapes': False, 'speechShapes': False, 'teeth': 'none', 'tongue': False, 'accessories': [], 'jacket': 'none'}
people = {
 'peg': {'gender': 0, 'age': .82, 'muscle': .4, 'weight': .64, 'height': .4, 'african': 0, 'asian': 0, 'caucasian': 1, 'skin': 'old_caucasian_female', 'eyes': 'lightblue', 'hair': 'toigo_curled_under_bob', 'hairTint': '#c9c6c0',
         'top': 'silk_blouse', 'jacket': 'overcoat', 'bottom': 'trousers', 'shoes': 'loafers', 'garmentStyles': {'silk_blouse': S('#d9cfba'), 'overcoat': S('#5a2f3a'), 'trousers': S('#3a3733')}},
 'gus': {'gender': 1, 'age': .62, 'muscle': .78, 'weight': .74, 'height': .5, 'african': 0, 'asian': .05, 'caucasian': .95, 'skin': 'middleage_caucasian_male', 'eyes': 'brown', 'hair': 'short04', 'hairTint': '#2b2320', 'facialHair': 'mustache_stubble', 'beardColor': '#2b2320',
         'top': 'uniform_shirt_long', 'bottom': 'cargo_pants', 'shoes': 'combat_boots', 'accessories': ['reflective_vest', 'belt'], 'garmentStyles': {'uniform_shirt_long': S('#33475c'), 'cargo_pants': S('#4a4336')}},
 'imani': {'gender': 0, 'age': .47, 'muscle': .7, 'weight': .4, 'height': .56, 'african': 1, 'asian': 0, 'caucasian': 0, 'skin': 'young_african_female', 'eyes': 'brown', 'hair': 'elvs_double_mh_braid', 'hairTint': '#2a1d18',
         'top': 'techwear_jacket', 'bottom': 'techwear_pants', 'shoes': 'sneakers', 'accessories': ['watch'], 'garmentStyles': {'techwear_jacket': S('#1f6f78', '#16484e'), 'techwear_pants': S('#23252b'), 'sneakers': S('#c8552f', '#e8e2d4', 'workwear')}},
}
UNIFORM = {'uniform_shirt_long': S('#1f2c44', '#c8b479'), 'suit_trousers': S('#1a2438', None, 'suiting'), 'police_badge': S('#c9ad56'), 'police_nameplate': S('#c9ad56'), 'utility_belt': S('#16191e', None, 'leather'), 'baseball_cap': S('#141c2e', None, 'jersey')}
def officer(**k): return {'gender': 1, 'muscle': .66, 'weight': .55, 'height': .58, 'eyes': 'brown', 'top': 'uniform_shirt_long', 'bottom': 'suit_trousers', 'shoes': 'combat_boots', 'hat': 'baseball_cap', 'accessories': ['police_badge', 'police_nameplate', 'utility_belt'], 'garmentStyles': UNIFORM, **k}
people |= {
 'osei': officer(age=.56, african=1, asian=0, caucasian=0, skin='middleage_african_male', hair='buzz', hairTint='#1c1614'),
 'lind': officer(gender=0, age=.5, muscle=.6, weight=.48, height=.62, african=0, asian=0, caucasian=1, skin='young_caucasian_female', eyes='green', hair='rehmanpolanski_hair_bun_brown', hairTint='#8a5a34'),
 'quan': officer(age=.62, weight=.62, height=.5, african=0, asian=1, caucasian=0, skin='middleage_asian_male', hair='short02', hairTint='#1d1b1b'),
}
nell = json.loads((P / 'nell.json').read_text())[0]
def look(**k): n = json.loads(json.dumps(nell)); n['garmentStyles'] |= k.pop('styles', {}); return {**n, **k}
people |= {  # Nell again in other clothes. Only the meshes are used, on the same bones.
 'nell_shirt': look(jacket='none'), 'nell_coat': look(jacket='overcoat', styles={'overcoat': S('#6b5a44')}), 'nell_cap': look(hat='baseball_cap', styles={'baseball_cap': S('#7a2f2a', None, 'jersey')}),
}
for n, p in people.items(): (P / f'{n}.json').write_text(json.dumps([{**base, **p}, {'animations': 'none', 'detail': 'low'}], indent=1) + '\n')
