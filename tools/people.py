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
def adult(sex, age, race, skin, hair, tint, top, bottom, shoes, styles, **k): return {'gender': sex, 'age': age, 'muscle': .5, 'weight': .5, 'height': .5, 'african': 0, 'asian': 0, 'caucasian': 0, **race, 'skin': skin, 'eyes': 'brown', 'hair': hair, 'hairTint': tint, 'top': top, 'bottom': bottom, 'shoes': shoes, 'garmentStyles': styles, **k}
AF, AS, CA = {'african': 1}, {'asian': 1}, {'caucasian': 1}
people |= {  # Milestone 5: the rest of the neighbours.
 'tomas': adult(1, .52, {'caucasian': .7, 'african': .3}, 'young_caucasian_male2', 'short04', '#1f1814', 'oversized_tee', 'baggy_jeans', 'sneakers', {'oversized_tee': S('#7c2f28', None, 'jersey'), 'baggy_jeans': S('#2d3a4d'), 'apron': S('#2a3b32'), 'sneakers': S('#2a2a2c', None, 'nappa')}, accessories=['apron'], facialHair='short_beard', beardColor='#1f1814', weight=.6),
 'bea': adult(0, .88, CA, 'old_caucasian_female', 'toigo_blunt_bob_with_bangs', '#e4e2dc', 'silk_blouse', 'trousers', 'loafers', {'silk_blouse': S('#8fa3b8'), 'overcoat': S('#2f4a43'), 'trousers': S('#55504a'), 'neck_scarf': S('#c7772f')}, jacket='overcoat', accessories=['neck_scarf'], eyes='grey', height=.38, weight=.42),
 'winston': adult(1, .66, AF, 'old_african_male', 'buzz', '#8d8a86', 'uniform_shirt', 'resort_shorts', 'sneakers', {'uniform_shirt': S('#8fb0cf', '#24344f'), 'resort_shorts': S('#5b6470'), 'sneakers': S('#1c1d20', None, 'nappa'), 'baseball_cap': S('#24344f', None, 'jersey')}, hat='baseball_cap', carry='backpack', facialHair='mustache', beardColor='#a9a6a1', height=.62),
 'roz': adult(0, .64, CA, 'middleage_caucasian_female', 'rehmanpolanski_hair_bun_brown', '#7a3a22', 'chef_jacket', 'trousers', 'loafers', {'chef_jacket': S('#f1ece2', '#8c3b2e'), 'trousers': S('#2c2b2d'), 'apron': S('#8c3b2e')}, accessories=['apron'], eyes='green', weight=.62, height=.44),
 'marcus': adult(1, .44, AF, 'young_african_male', 'afro01', '#1a1412', 'camp_shirt', 'baggy_jeans', 'sneakers', {'camp_shirt': S('#c9a44a', '#7a4a2a', 'tropical'), 'baggy_jeans': S('#3a3f49'), 'sneakers': S('#e9e4d8', None, 'nappa')}, height=.66, weight=.4),
 'priya': adult(0, .5, {'asian': .35, 'caucasian': .65}, 'young_asian_female', 'braid01', '#17110f', 'scrub_top', 'uniform_trousers', 'sneakers', {'scrub_top': S('#35607c', '#2b4f67'), 'uniform_trousers': S('#35607c'), 'sneakers': S('#f0ede6', None, 'nappa')}, accessories=['stethoscope', 'watch_silver'], eyes='darkbrown', height=.46),
 'hal': adult(1, .76, CA, 'old_caucasian_male', 'short03', '#b9b4ab', 'uniform_shirt_long', 'cargo_pants', 'combat_boots', {'uniform_shirt_long': S('#5d5a3c'), 'cargo_pants': S('#3b3a36')}, accessories=['belt'], facialHair='full_beard', beardColor='#c4bfb6', weight=.68, eyes='blue'),
 'june': adult(0, .46, AS, 'young_asian_female', 'toigo_blunt_bob', '#120f0f', 'silk_blouse', 'pencil_skirt_midi', 'heels', {'silk_blouse': S('#f0e7dc'), 'suit_jacket': S('#a83a4a', '#8f2f3e', 'suiting'), 'pencil_skirt_midi': S('#2a2830')}, jacket='suit_jacket', accessories=['watch_gold'], eyes='darkbrown', height=.52),
 'dev': adult(1, .57, {'asian': .3, 'caucasian': .7}, 'middleage_asian_male', 'short01', '#1b1614', 'uniform_shirt_long', 'uniform_trousers', 'combat_boots', {'uniform_shirt_long': S('#d8d4c4', '#3c4a3e'), 'uniform_trousers': S('#2f3b33'), 'baseball_cap': S('#2f3b33', None, 'jersey')}, hat='baseball_cap', accessories=['belt', 'aviators'], height=.6, weight=.4),
 'sofia': adult(0, .5, CA, 'young_caucasian_female2', 'long01', '#3a2118', 'singlet', 'baggy_jeans', 'sneakers', {'singlet': S('#d9d2c0', None, 'rib'), 'baggy_jeans': S('#5a6f86'), 'biker_vest': S('#3b2a22', None, 'leather'), 'sneakers': S('#b7452f', None, 'nappa')}, jacket='biker_vest', eyes='green', height=.55, muscle=.55),
 'ray': adult(1, .62, AF, 'middleage_african_male', 'short02', '#2b2624', 'uniform_shirt_long', 'uniform_trousers', 'oxfords', {'uniform_shirt_long': S('#4a5a52', '#c0a85a'), 'uniform_trousers': S('#23282c'), 'suit_jacket': S('#1f3a34', '#1a302b', 'suiting'), 'baseball_cap': S('#1f3a34', None, 'jersey')}, jacket='suit_jacket', hat='baseball_cap', weight=.66, height=.56),
 'lena': adult(0, .6, CA, 'middleage_caucasian_female', 'bob01', '#a98a5c', 'silk_blouse', 'suit_trousers', 'loafers', {'silk_blouse': S('#5a4a6a'), 'suit_jacket': S('#6d6a66', '#5c5a56', 'suiting'), 'suit_trousers': S('#3d3b3a', None, 'suiting')}, jacket='suit_jacket', eyes='lightblue', weight=.4, height=.5),
 'eddie': adult(1, .42, CA, 'young_caucasian_male', 'culturalibre_hair_02', '#9a5a2a', 'uniform_shirt_long', 'cargo_pants', 'combat_boots', {'uniform_shirt_long': S('#33475c'), 'cargo_pants': S('#4a4336')}, accessories=['reflective_vest'], eyes='blue', weight=.38, height=.6),
 'abby': adult(0, .7, CA, 'middleage_caucasian_female', 'short04', '#5a4a42', 'silk_blouse', 'trousers', 'loafers', {'silk_blouse': S('#c7b26a'), 'overcoat': S('#46506a'), 'trousers': S('#4a3a35')}, jacket='overcoat', accessories=['pearl_necklace'], eyes='brownlight', weight=.52, height=.45),
 # Strangers, who pass through.
 'pass1': adult(1, .5, CA, 'young_caucasian_male', 'short02', '#4a3526', 'suit_shirt_tie', 'suit_trousers', 'oxfords', {'suit_shirt_tie': S('#dfe4ea', '#5a2f3a'), 'overcoat': S('#3a3a40'), 'suit_trousers': S('#2f3138', None, 'suiting')}, jacket='overcoat', height=.6),
 'pass2': adult(0, .5, AF, 'middleage_african_female', 'afro01', '#241a16', 'silk_blouse', 'trousers', 'loafers', {'silk_blouse': S('#c98a3a'), 'overcoat': S('#7a5a44'), 'trousers': S('#2f2a28')}, jacket='overcoat', weight=.6),
 'pass3': adult(1, .8, AS, 'old_asian_male', 'short03', '#cfcac4', 'uniform_shirt_long', 'trousers', 'loafers', {'uniform_shirt_long': S('#8a8f7a'), 'trousers': S('#5a5348'), 'neck_scarf': S('#6b2f2f')}, accessories=['neck_scarf'], height=.4, weight=.4),
 'pass4': adult(0, .43, CA, 'young_caucasian_female', 'ponytail01', '#c49a5a', 'oversized_tee', 'baggy_jeans', 'sneakers', {'oversized_tee': S('#4a6a5a', None, 'jersey'), 'baggy_jeans': S('#2b2f38'), 'sneakers': S('#d8d4cc', None, 'nappa')}, accessories=['headphones'], eyes='blue', height=.58),
 'pass5': adult(1, .58, AF, 'middleage_african_male', 'short04', '#1d1715', 'oversized_tee', 'cargo_pants', 'combat_boots', {'oversized_tee': S('#8a5a2a', None, 'jersey'), 'cargo_pants': S('#33343a'), 'baseball_cap': S('#26304a', None, 'jersey')}, hat='baseball_cap', muscle=.7, weight=.62, height=.63),
 'pass6': adult(0, .62, AS, 'middleage_asian_female', 'toigo_inverted_bob', '#2a2422', 'silk_blouse', 'suit_trousers', 'loafers', {'silk_blouse': S('#7a9a94'), 'suit_jacket': S('#33403f', None, 'suiting'), 'suit_trousers': S('#33403f', None, 'suiting')}, jacket='suit_jacket', carry='handbag', height=.42),
}
for n, p in people.items(): (P / f'{n}.json').write_text(json.dumps([{**base, **p}, {'animations': 'none', 'detail': 'low'}], indent=1) + '\n')
