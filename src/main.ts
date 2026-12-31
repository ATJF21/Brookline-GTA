import * as THREE from 'three';
import { loadBytes } from './core/bytes';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { createPhysics } from './core/physics';
import { Input } from './core/input';
import { Builder } from './world/builder';
import { buildStreet, scatterLeaves } from './world/street';
import { Knocks } from './world/houses';
import { AREA, City, STOPS, back, footway, inPlay as inTown } from './world/city';
import { buildHouse } from './world/house';
import type { Door } from './world/door';
import { HOUSE } from './data/house';
import { STREET, YARD } from './data/street';
import { Player } from './player/player';
import { Avatar } from './player/avatar';
import { Lights } from './world/lights';
import { Clock } from './world/clock';
import { Windows } from './world/window';
import { Fx } from './things/fx';
import { People } from './people/people';
import { Things } from './things/things';
import { Interact } from './things/interact';
import { KINDS } from './data/kinds';
import { audio } from './core/audio';
import { music } from './core/music';
import { air } from './core/air';
import { voices } from './core/voices';
import { Booth } from './ui/booth';
import { store } from './core/save';
import { settings } from './core/settings';
import { Menu } from './ui/menu';
import type { Mark } from './ui/map';
import { FollowCamera } from './camera/follow';
import { Hud } from './ui/hud';
import { sealed, shut } from './world/sealed';
import { Nav } from './world/nav';
import { Law } from './law/law';
import { Alarm } from './law/alarm';
import { Lookouts } from './law/lookouts';
import { Pick } from './law/pick';
import { Outfit } from './player/wardrobe';
import { Weather } from './world/weather';
import { Flock } from './people/turkey';
import { Winter } from './world/winter';
import { YEAR } from './data/year';
import { Cars } from './vehicles/cars';
import { Traffic } from './vehicles/traffic';
import { Cruisers } from './law/cruiser';
import { Line, wires } from './vehicles/trolley';
import { Roads } from './vehicles/roads';
import { figures } from './vehicles/figures';
import { buildYard } from './world/yard';
import { buildVenues, Venues } from './world/venue';
import { School, buildSchool } from './world/school';
import { Fighter } from './people/fighter';
import { Guns } from './people/guns';
import { Crew } from './people/crew';
import { LEADS } from './data/leads';
import { Missions } from './missions/missions';
import { Town } from './town/town';
import { signs } from './missions/signs';
import { trolley } from './missions/trolley';
import { pass } from './missions/pass';
import { dawn } from './missions/dawn';
import { race as racing } from './missions/race';
import { COURSES } from './data/side';
import { favor, soup } from './missions/errand';
import { van } from './missions/van';
import { Marathon } from './world/marathon';
import { VENUES, place } from './data/venues';
import { FINE, HOUSEHOLD, LOUD } from './data/law';
import type { Thing } from './things/things';
import { material, MATS, type MatKey } from './world/materials';

const STEP = 1 / 60, params = new URLSearchParams(location.search), test = params.has('test');
export const PLACES: Record<string, [string, number, number, number, number]> = {
  street: ['Larkin Street', -20, .1, 1, Math.PI / 2], door: ['Front door', 2.35, 1.1, -9.9, Math.PI], landing: ['Upstairs landing', 2.3, 4.1, -14, 0], roof: ['House roof', -2, 9.2, -18, 0], yard: ['Back yard', 1, .3, -29, Math.PI], alley: ['Alley', -22, .3, -38.5, 0], flats: ['Flats roof', -20, 14.2, -30, Math.PI / 2], corner: ['Harvard and Beacon', -45, .3, 78, -2.2], theatre: ['Coolidge Corner Theatre', -42, .1, -11, -Math.PI / 2], stop: ['Trolley stop', -90, .4, 75, -2.2], babcock: ['Harvard and Babcock', -38, .3, -112, -.6], carmody: ['Carmody\'s tow yard', 53.6, .3, 88.5, Math.PI],
  school: ['Brookline High School', -246, .3, 370.6, -Math.PI / 2], gym: ['High school gym', -262, .3, 405.5, 0], poolside: ['High school pool, side door', -210.2, 1.5, 426, -Math.PI / 2], schoolroof: ['High school roof', -322, 9.3, 377, Math.PI], field: ['Cypress Field', -167, .3, 384, Math.PI], ...Object.fromEntries(STOPS.filter(s => s.id === 'hillsW').map(s => ['hills', ['Brookline Hills station', s.x, .6, s.z, Math.PI / 2]])),
  ...Object.fromEntries(VENUES.map(v => { const [x, z] = place(v, v.door[0], v.door[1] + .3); return [v.id, [v.name.split(',')[0], x, .3, z, (v.turn + 180) * Math.PI / 180]]; })),
};

async function boot() {
  const hud = new Hud(), canvas = document.querySelector('canvas')!, scene = new THREE.Scene(), physics = await createPhysics(), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.25; renderer.info.autoReset = false;
  hud.loading('Sky', .1); const sky = new HDRLoader().createDataTexture(await loadBytes('./sky/kloofendal_48d_partly_cloudy_puresky.hdr')); sky.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky; scene.environment = sky; scene.backgroundRotation.y = scene.environmentRotation.y = 2.2; scene.environmentIntensity = .75; scene.backgroundIntensity = .9; scene.fog = new THREE.Fog(0xb9c6d2, 90, 330);
  hud.loading('Larkin Street', .25); const lights = new Lights(scene), clock = new Clock(scene, lights), fx = new Fx(scene, physics), wins = new Windows(physics, scene); wins.fx = fx;
  const b = new Builder(physics, scene), doors: Door[] = []; buildStreet(b); buildHouse(b, HOUSE, YARD, doors, wins); const city = new City(physics, scene); buildYard(city, doors); buildVenues(city, doors, wins); buildSchool(city, doors, wins); wires(city, new Roads()); city.build(); const stats = b.finish(); stats.triangles += city.stats.triangles; stats.meshes += city.stats.meshes; scatterLeaves(scene); wins.finish(HOUSE.trim); const still = [...scene.children], weather = new Weather(clock, scene);
  weather.survey(renderer, still); weather.settle(); hud.loading('People', .4); const avatar = await Avatar.load('./people/nell.glb'); scene.add(avatar.root, avatar.blob);
  const player = new Player(physics), input = new Input(canvas), camera = new FollowCamera(physics); physics.step();
  const things = new Things(physics, scene, lights, fx, player, doors, wins); await things.load(f => hud.loading('Everything in the house', .5 + f * .45)); things.build(); physics.step(); const nav = new Nav(physics, doors); nav.build(AREA[0], AREA[1], AREA[2], AREA[3], [[-20, 0, 1]], footway); const law = new Law(physics, player, lights, clock, wins, doors), alarm = new Alarm(doors, wins, law, t => hud.note(t)), town = { nav, law, alarm, doors, things, clock }, lookouts = new Lookouts(scene, law, clock), outfit = new Outfit(avatar, things); await outfit.load('nell', avatar); const people = new People(physics, scene, doors, things, player, avatar, town); people.lookouts = lookouts; await people.load(f => hud.loading('The neighbours', .95 + f * .04)); await outfit.load('dez', people.partner.av); const hands = things.hands, see = new Interact(things, player, camera, doors);
  // ---- things on wheels
  const seenBy = (p: THREE.Vector3) => p.distanceTo(player.pos) < 130 && people.watching(p) && law.spotClear(camera.cam.position, p.clone().setY(p.y + 1));
  const cars = new Cars(physics, scene, player, people, law, things), line = new Line(physics, scene, cars.roads, player, people, law), traffic = new Traffic(cars, clock, hands, doors, line.crossing); traffic.build(); traffic.seen = seenBy; cars.dummies = figures(people); const crew = new Crew(people, things, camera, outfit, people.partner); crew.note = t => hud.note(t); crew.changed = w => { mark(); hud.lead(LEADS[w].name); }; crew.busy = () => missions.on && !missions.swap ? 'Not in this part.' : resting ? 'Not just now.' : cars.car || cars.entering || line.ride ? 'Not while riding.' : hiding || pick ? 'Not from in here.' : ''; if (!test) crew.blink = f => hud.blink(f); people.together = () => crew.settle(); const cruisers = new Cruisers(cars, traffic.street, law, people, seenBy); cruisers.riding = () => !!cars.car; people.dispatch.rolling = () => !!cars.car;
  cars.note = t => hud.note(t); cars.taken = c => { traffic.drop(c); cruisers.drop(c); }; traffic.towedHers = () => hud.note('Your car has been towed.'); const box = traffic.box; line.note = t => hud.note(t); cars.more = () => line.things(); line.obstacles = () => cars.solids(); line.over = t => { if (resting) return; resting = true; const lost = law.level > 0; hud.black(`You ride out to ${t.name}, look at it, and ride back.${lost ? ' Nobody followed.' : ''}`, () => { if (lost) { cruisers.clear(); people.dispatch.clear(); law.clear(); } clock.to((clock.hour + .6) % 24); people.settle(); weather.settle(); winter.catchUp(); venues.settle(); school.settle(); line.back(t, p => inPlay(p, 4)); resting = false; mark(); }, 1800); };
  const guns = new Guns(physics, scene, people, camera, cars); guns.note = t => hud.note(t); law.gunOut = () => !!guns.gun;
  /** The end of the line: wake up in the clinic, poorer and later. */
  people.player.died = () => { if (missions.beaten('You nearly died.')) return; if (resting) return; resting = true; const lost = Math.min(150, Math.ceil(hands.cash * .3)); setTimeout(() => hud.black(`You nearly died. Somebody got you to the clinic in time.${lost ? ` It cost $${lost}.` : ''}`, () => { hands.cash -= lost; emerge(); cruisers.clear(); people.dispatch.clear(); law.clear(); law.crimes = []; lookouts.quiet(); clock.to((clock.hour + 7) % 24); people.player.mendAll(); go('clinic'); people.player.mendAll(); player.stamina = 1; people.settle(); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); resting = false; mark(); }, 2600), test ? 0 : 1600); };
  const knocks = new Knocks(() => clock.hour); knocks.note = t => hud.note(t);
  see.more = function* (head) { yield* knocks.targets(head); yield* line.targets(head); yield* cars.targets(head); yield* turkeys.targets(head); if (box.at.distanceTo(head) < 1.9) yield box; }; see.ride = () => cars.car ? cars.rideActs : line.ride ? line.acts : cars.entering ? [] : null;
  const turkeys = new Flock(physics, scene, people, cars); turkeys.seen = seenBy; turkeys.note = t => hud.note(t); turkeys.mark = () => mark(); cars.more = () => [...line.things(), ...turkeys.things()]; line.obstacles = () => [...cars.solids(), ...turkeys.things()];
  const winter = new Winter(weather, cars, traffic, clock, people, player, things); winter.note = t => hud.note(t); cars.word = c => winter.word(c); cars.read = c => winter.read(c); things.snowy = () => weather.deep > .02 && !roofed(player.pos); things.dig = () => { winter.dig(); };
  camera.mine = b => { const c = cars.car ?? cars.entering?.car; return !!c && (b.handle === c.body.handle || b.handle === c.hauling?.body.handle); };
  weather.note = t => hud.note(t); cars.ice = (x, z) => weather.ice(x, z);
  /** Somebody comes out of the driver's door faster than they meant to. */
  cars.pulled = (c, i) => { const at = c.doorAt(i), out = at.clone().sub(c.pos).setY(0).normalize(), who = c.driver.startsWith('police') ? people.officers.find(o => o.away) : c.driver === 'towtruck' ? ['gus', 'eddie'].map(id => people.byId(id)).find(p => p && p.away && !p.f.dead && !people.graves.has(p.id)) : people.people.find(p => p.stranger && !p.runner && p.away); traffic.drop(c); cruisers.drop(c); c.driver = ''; if (!who || !who.away) return; at.addScaledVector(out, .7); who.arrive([at.x, at.z]); who.f.take({ hurt: 5, poise: 400, push: 1.4, up: .4, dir: out, from: people.player, sound: 'cloth' }); who.foe = people.player; who.fear = .7; };
  const go = (id: string) => { const [, x, y, z, yaw] = PLACES[id]; if (cars.car) cars.leave(true); if (line.ride) line.off(); people.player.place(x, y, z, yaw); camera.reset(yaw); }; go(params.get('at') ?? 'street');
  const indoors = (p: THREE.Vector3) => p.x > HOUSE.x[0] && p.x < HOUSE.x[1] && p.z > HOUSE.z[0] && p.z < HOUSE.z[1] && p.y > .8 && p.y < HOUSE.eave;
  const venues = new Venues(scene, clock, things, people, law, doors), school = new School(scene, clock, () => weather.index, things, doors, player), roofed = (p: THREE.Vector3) => indoors(p) || !!venues.at(p) || school.roofed(p); Fighter.peace = things.peace = p => school.peace(p); school.note = t => hud.note(t); school.mark = () => mark(); school.black = (t, then) => { if (resting) return; resting = true; hud.black(t, () => { then(); resting = false; mark(); }, 1800); }; school.out = () => go('school'); people.shopOwner = t => venues.owner(t); law.shop = () => venues.trespass?.v.id ?? null; law.roofed = p => !!venues.at(p) || school.roofed(p); venues.note = t => hud.note(t); venues.mark = () => mark(); venues.wanted = () => law.level > 0; venues.towed = () => traffic.whereHers(); venues.busted = () => { gave = true; people.busted(); };
  venues.patch = done => { if (resting) return; resting = true; hud.black('A few minutes, a few stitches, and a talking to.', () => { clock.to((clock.hour + .4) % 24); done(); resting = false; }, 1600); }; things.mend = () => { const f = people.player; if (f.health >= f.max && !f.bleed && !f.hurtLeg && !f.hurtArm) return false; f.bandage(40); hud.note('That helps.'); return true; }; let gave = false;
  const race = new Marathon(scene, people, things, cars, traffic, clock, weather, avatar); race.note = t => hud.note(t); race.mark = () => mark(); race.seen = seenBy; race.riding = () => !!cars.car || !!line.ride;
  let safe = { x: -20, y: .1, z: 1, yaw: Math.PI / 2 }, time = 0, free: THREE.Vector3 | null = null, greet = -1, unsaved = 0, resting = false;
  // ---- how the parts talk to each other
  wins.who = () => player.pos; const mark = () => { unsaved = Math.max(unsaved, .001); }; wins.changed = mark; things.saveSoon = mark; things.note = t => hud.note(t); things.read = id => hud.read(id);
  things.act = (what, hold) => {
    if (hold) player.busy = Math.max(player.busy, hold); const side = hands.held && hands.grab >= 1 ? 'Left' : 'Right';
    if (what === 'swing' || what === 'throw' || what === 'sweep') avatar.gesture(what); else if (what === 'put') avatar.gesture('put'); else if (what === 'pick') { if (hold) avatar.gesture('pick'); avatar.touch('Right', hands.from, hold ? .75 : .42); if (hands.held?.item!.size === 'big') avatar.touch('Left', hands.from, hold ? .75 : .42); } else if (what === 'use') { if (see.focus && player.stance !== 'crawl') avatar.touch(side, see.focus.at); } else avatar.touch('Right', what === 'eat' ? 'mouth' : what === 'photo' ? 'eyes' : 'chest', what === 'eat' ? 1.1 : .9);
  };
  see.people = () => people.people; people.mark = mark; things.picture = () => { hud.photoSoon = true; };
  see.sleep = hour => { if (resting) return; if (law.level) { hud.note('Not while they are looking for you.'); return; } resting = true; hud.black(hour < 12 ? 'You sleep until morning.' : 'You sleep until night.', () => { clock.to(hour); people.settle(); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); people.player.mendAll(); player.stamina = 1; player.tired = false; resting = false; mark(); }); };
  // ---- the law
  let hiding: { t: Thing; exposed: boolean } | null = null, pick: Pick | null = null, picked = 0; const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4();
  people.watching = p => { const c = camera.cam; c.updateMatrixWorld(); return frustum.setFromProjectionMatrix(m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)).containsPoint(p); };
  law.clothes = () => outfit.look; law.torch = () => things.all.some(t => t.on && t.item?.use === 'light' && t.where === 'held'); law.hidden = () => !!hiding && !hiding.exposed; alarm.known = () => things.known.has('alarm'); alarm.changed = mark; things.keypad = () => alarm.acts(); things.wear = i => { player.busy = Math.max(player.busy, .5); outfit.wear(i); mark(); };
  law.onReport = (level, was) => { people.dispatch.report(was); if (!was) hud.note('Somebody called the police.'); else if (level > was) hud.note('They want you more than they did.'); mark(); }; law.onClear = () => { hud.note('They have given up looking for you.'); mark(); };
  /** Things in the house and yard belong to the people who live there. */
  const theirs = (t: Thing) => !!people.owner(t); things.taken = (i, kept) => { if (!theirs(i)) return; if (i.placed.of) { const s = venues.get(i.placed.of); if (i.item!.money || !s.open) { people.stolen.add(i.id); if (kept || i.where !== 'held') law.commit('theft', player.pos, people.owner(i)); } return; } people.stolen.add(i.id); if (kept && (i.where !== 'pocket' && i.where !== 'held' || i.where === 'held' && indoors(player.pos))) law.commit('theft', player.pos, people.owner(i)); };
  /** The coffee cart: pay if somebody is there to take the money. */
  things.sell = t => {
    if (t.kind.sells?.serves === 'race') return race.acts(t);
    if (t.placed.of) return venues.acts(t);
    if (t.id.startsWith('bhs.') && t.placed.kind !== 'bookcase') return school.acts(t); if (t.placed.kind === 'bookcase') return [{ label: 'Take one down and read a page', run: () => { audio.play('page', t.at); things.read('book' + (1 + Math.floor(Math.random() * 6))); } }, { label: 'Take a book with you', run: () => { things.give('book' + (1 + Math.floor(Math.random() * 20))); mark(); } }];
    const T = people.byId('tomas')!, there = !T.away && !T.f.down && !T.busyMind && T.body.pos.distanceTo(t.at) < 5, free = T.heart.flags.has('free'), buy = (kind: string) => { things.give(kind); audio.play(kind === 'croissant' ? 'cloth' : 'drink', t.at, .6); if (player.stance !== 'crawl') avatar.touch('Right', t.at); mark(); };
    if (!there) return t.kind.sells!.list.map(l => ({ label: `Help yourself to ${l.label}`, run: () => { buy(l.kind); law.commit('theft', player.pos, 'tomas'); } }));
    if (T.heart.like < -30) return [{ label: 'Ask for a coffee', run: () => { T.say('hiHate', true); } }]; return t.kind.sells!.list.map(l => ({ label: free && l.kind === 'coffeeCup' ? 'Have a coffee on the house' : `Buy ${l.label} ($${l.price})`, run: () => { const n = free && l.kind === 'coffeeCup' ? 0 : l.price; if (hands.cash < n) { hud.note(`You do not have $${n}.`); return; } hands.cash -= n; if (n) audio.play('coin', null, .5); buy(l.kind); if (T.heart.again('sale') < 4) T.heart.warm(1.5); T.av.touch('Right', t.at); T.say(l.kind === 'coffeeCup' ? 'sold' : 'soldFood', true); } }));
  };
  wins.onBreak = p => { if (audio.by) return; law.trace(p); law.commit('glass', p); venues.broken(p); }; things.happened = (what, at) => { if (what === 'ring' || what === 'radio') { law.sound(what, at, LOUD[what]); return; } if (audio.by) return; if (what === 'force') { venues.broken(at); law.trace(at); law.commit('force', at); } if (what === 'smash' && doors.some(d => d.spec.out && d.broken && d.paneAt().distanceTo(at) < .1)) { law.trace(at); law.commit('glass', at); } };
  things.busySeat = at => people.here.some(p => p.body.mode === 'sit' && p.body.seat && p.body.seat.at.distanceTo(at) < .6);
  things.pick = d => { pick = new Pick(d); picked = 0; player.setStance('crouch'); };
  const emerge = () => { if (!hiding) return; hiding = null; if (player.mode === 'sit') player.stand(); player.collider.setEnabled(true); };
  things.hide = t => { const at = t.root.localToWorld(new THREE.Vector3(...t.kind.hide!)), seen = people.here.some(p => p.f.down || p.watch.asleep ? false : law.sight(p.watch.eye, p.body.yaw) > 0) || lookouts.posts.some(p => p.up > 0 && p.sees); for (const p of t.parts) if (p.to > .5) p.toggle(); audio.play('door', at, .5); if (hands.held?.item!.size === 'big') hands.drop(); player.teleport(at.x, at.y + .02, at.z, new THREE.Euler().setFromQuaternion(t.root.quaternion, 'YXZ').y); player.sit(at.clone().setY(at.y + .46), player.yaw, false); player.collider.setEnabled(false); hiding = { t, exposed: seen }; hud.note(seen ? 'Somebody saw you get in.' : 'Nobody saw you get in.'); };
  people.inside = () => hiding ? { id: hiding.t.id, out: emerge } : null;
  people.busted = () => {
    if (missions.beaten('They have you.')) return; if (resting) return; resting = true; pick = null; const fine = Math.min(FINE[law.level] / (gave ? 2 : 1), hands.cash), loot = things.all.filter(t => theirs(t) && (t.where === 'pocket' || t.where === 'held' || t.where === 'worn'));
    hud.black(`${gave ? 'You turn yourself in.' : 'Busted.'} ${loot.length ? 'They take back what is not yours' : 'They take your name'}${fine ? `, and a $${fine} fine` : ''}. You are out by ${(h => `${(h + 11) % 12 + 1}:${String(Math.floor(clock.time % 1 * 60)).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`)(Math.floor(clock.hour + 3) % 24)}.`, () => { hiding = null; gave = false; hands.cash -= fine; for (const t of loot) things.putBack(t); outfit.refresh(); law.clear(); law.crimes = []; law.traces = []; people.dispatch.clear(); lookouts.quiet(); alarm.arm(false); cruisers.clear(); clock.to((clock.hour + 3) % 24); go('police'); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); people.player.mendAll(); player.stamina = 1; people.settle(); resting = false; hud.note('You are outside the station. Nobody is looking for you.'); mark(); }, 2600);
  };
  const friend = (at: THREE.Vector3) => people.here.some(p => HOUSEHOLD.has(p.id) && !p.f.down && p.body.pos.distanceTo(at) < 2.3 && p.body.pos.distanceTo(at) < player.pos.distanceTo(at) + .4);
  /** The parts of a step that belong to the law. */
  const legal = (dt: number) => {
    law.step(dt); alarm.step(dt, friend); lookouts.step(dt); if (hiding && player.mode !== 'sit') { hiding = null; player.collider.setEnabled(true); audio.play('door', player.pos, .5); }
    if (pick) { const d = pick.door, off = player.pos.distanceTo(d.handleAt()) > 2.4 || player.mode !== 'ground' || people.player.down || !!people.player.heldBy || input.take('KeyE') || input.held('KeyW', 'KeyA', 'KeyS', 'KeyD'); if (off || d.open || !d.locked) { pick = null; player.setStance('stand'); } else { player.face = Math.atan2(d.handleAt().x - player.pos.x, d.handleAt().z - player.pos.z); if ((picked += dt) > .6) { law.commit('pick', player.pos); avatar.touch('Right', d.handleAt(), .75); avatar.touch('Left', d.handleAt().add(new THREE.Vector3(0, -.06, 0)), .75); picked = .001; } const won = pick.step(dt, input); input.take('Mouse0'); input.take('Space'); if (won) { d.locked = false; audio.play('lock', d.handleAt()); hud.note('The lock turns.'); pick = null; player.face = null; player.setStance('stand'); mark(); } } if (!pick) player.face = null; }
  };
  const settle = () => { people.settle(); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); race.settle(); people.dress(weather.cold); };
  /** Everything that differs from the start of the game. */
  const snapshot = (full = false) => ({ ...things.save(full), people: people.save(), cars: cars.save(), ban: traffic.save(), weather: weather.save(), winter: winter.save(), turkeys: turkeys.save(), venues: venues.save(), race: race.save(), school: school.save(), crew: crew.save(), law: law.save(), alarm: alarm.save(), time: clock.time, player: { x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, stamina: player.stamina, fed: player.fed, seat: player.seat ? [player.seat.from.x, player.seat.from.y, player.seat.from.z] : null } });
  const about = () => ({ lead: LEADS[crew.now].name, day: YEAR[weather.index].name, clock: clock.text, cash: hands.cash, done: missions.count, at: Date.now() }); const save = () => { unsaved = 0; return store.write({ ...(missions.town ?? snapshot()), missions: missions.save(), town: chores.save(), about: about() }); };
  const missions: Missions = new Missions({ scene, physics, player, people, crew, things, cars, traffic, line, law, clock, weather, school, doors, lights, camera, hud, input, settle, shot: () => ({ s: snapshot(true), c: cars.snap() }), unshot: x => { const q = x as { s: ReturnType<typeof snapshot>; c: ReturnType<typeof cars.snap> }; cars.unsnap(q.c); load({ ...q.s, cars: undefined } as unknown as Parameters<typeof load>[0]); traffic.clear = clearRoads; }, snapshot: () => snapshot(), free: () => { if (cars.car) cars.leave(true); cars.entering = null; if (line.ride) line.off(); emerge(); pick = null; resting = false; if (player.mode === 'sit') player.stand(); }, quick: test, mark });
  missions.add(van, signs, trolley, pass, dawn, ...COURSES.map((c, i) => racing(c, 'R' + (i + 1))), soup, favor); let clearRoads = false; const more0 = see.more; const chores = new Town(missions); traffic.spared = c => chores.spared(c); crew.partner.tell = () => missions.on ? null : missions.next?.text.hint ?? null; missions.changed = () => { crew.partner.asked = 0; chores.refresh(); }; see.more = function* (head) { yield* missions.near(head); yield* chores.near(head); yield* more0(head); };
  const load = (d: Omit<ReturnType<typeof snapshot>, 'law' | 'alarm' | 'cars' | 'ban' | 'school' | 'crew'> & { crew?: ReturnType<Crew['save']>; cars?: ReturnType<Cars['save']>; ban?: ReturnType<Traffic['save']>; weather?: ReturnType<Weather['save']>; winter?: ReturnType<Winter['save']>; turkeys?: ReturnType<Flock['save']>; venues?: ReturnType<Venues['save']>; race?: ReturnType<Marathon['save']>; school?: ReturnType<School['save']>; law?: ReturnType<Law['save']>; alarm?: ReturnType<Alarm['save']> }) => { things.restore(d); outfit.refresh(); clock.time = d.time; clock.refresh(); weather.load(d.weather); winter.load(d.winter); turkeys.load(d.turkeys); winter.catchUp(); people.restore(d.people); cars.load(d.cars); traffic.load(d.ban); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); venues.load(d.venues); race.load(d.race); race.settle(); school.load(d.school); alarm.load(d.alarm ?? { o: 0 }); if (d.law) law.load(d.law); people.player.place(0, 1, 0, 0); const p = d.player, at = p.seat ?? [p.x, p.y, p.z]; player.teleport(at[0], at[1] + .02, at[2], p.yaw); player.stamina = p.stamina; player.fed = p.fed; crew.load(d.crew); camera.reset(p.yaw); if ('about' in d) chores.load((d as { town?: ReturnType<Town['save']> }).town); if ((d as { missions?: unknown }).missions) missions.load((d as { missions?: ReturnType<Missions['save']> }).missions); };
  /* A game that cannot be opened is put aside first, and the town is made afresh, because loading may have stopped halfway. */
  let lostGame: boolean = sessionStorage.getItem('overnight-ban-lost') === String(store.slot); sessionStorage.removeItem('overnight-ban-lost');
  const keep = !test || params.has('save'), old = keep ? store.read() : null; let resumed = false; if (keep && store.bad()) { store.shelve(); lostGame = true; } if (old) { try { load(old as unknown as ReturnType<typeof snapshot>); resumed = true; } catch (e) { console.warn('The saved game could not be read.', e); if (store.shelve()) { sessionStorage.setItem('overnight-ban-lost', String(store.slot)); location.reload(); await new Promise(() => {}); } lostGame = true; } } if (!resumed) { people.settle(true); crew.partner.beside(); }
  store.told = ok => hud.note(ok ? 'Your game is being saved again.' : 'This game cannot be saved: the browser has no room for it. See Saved games in the menu.', 9); const menu = new Menu(), marks = (): Mark[] => { const m = crew.partner, hers = cars.all.find(c => c.mine), o: Mark[] = []; if (hers && cars.car !== hers) o.push({ x: hers.pos.x, z: hers.pos.z, kind: 'car', label: 'Your car' }); if (!m.away && !m.seatIn) o.push({ x: m.body.pos.x, z: m.body.pos.z, kind: 'mate', label: m.lead.name, keep: !m.coming }); if (law.level) for (const p of people.officers) if (!p.away && !p.f.down) o.push({ x: p.body.pos.x, z: p.body.pos.z, kind: 'police', keep: p.body.pos.distanceTo(player.pos) < 120 }); return o; };
  menu.marks = () => [...missions.marks(), ...chores.marks(), ...marks()]; menu.me = () => ({ x: player.pos.x, z: player.pos.z, face: cars.car ? cars.car.yaw : player.yaw }); const apply = () => { audio.levels(); camera.sensitivity = .0023 * settings.mouse; camera.invertY = settings.invert; camera.fov = settings.fov; document.getElementById('radar')!.hidden = !settings.radar; resize(); }; menu.changed = apply;
  hud.onPause = () => { save(); audio.pause(true); menu.playing = true; }; let leaving = false; addEventListener('pagehide', () => { if (!hud.paused && !leaving) save(); });
  const inBody = (lo: number[], hi: number[]) => { const p = player.pos, h = player.stance === 'crawl' ? .6 : player.stance === 'crouch' ? 1.1 : 1.75, r = .25; return p.x + r > lo[0] && p.x - r < hi[0] && p.y + h > lo[1] && p.y < hi[1] && p.z + r > lo[2] && p.z - r < hi[2]; };
  let stepIn = 0; const footsteps = (dt: number) => { if (player.mode !== 'ground' || player.speed < .4 || player.stance === 'crawl') { stepIn = .2; return; } stepIn -= dt * player.speed / (player.speed > 2.5 ? 1.25 : .74); if (stepIn <= 0) { stepIn = 1; audio.play('step', player.pos, player.stance === 'crouch' ? .25 : player.speed > 2.5 ? 1 : .55); } };
  const inPlay = (p: THREE.Vector3, m: number) => inTown(p.x, p.z, m);
  const tick = () => {
    if (missions.hold(input)) { input.flush(); return; } time += STEP; if (hud.reading) { if (input.take('KeyE') || input.take('Escape') || input.take('Mouse0')) hud.shut(); input.down.clear(); input.look.x = input.look.y = 0; input.flush(); } if (input.take('Tab')) hud.togglePockets(); if (input.take('KeyM') && !test) { hud.pause(); menu.show('map'); } if (input.take('KeyT') && !people.talk.on && !resting) crew.swap(); crew.step(STEP); if (hud.pocketsOpen && !pick) { if (input.take('KeyG')) outfit.off('coat'); if (input.take('KeyH')) outfit.off('cap'); } if (people.talk.on) { people.talk.step(STEP, input); if (people.talk.on) { input.take('Mouse0'); input.take('KeyR'); input.take('KeyF'); see.focus = null; see.acts = []; } } camera.mate = people.talk.with ? new THREE.Vector3(people.talk.with.body.pos.x, people.talk.with.body.pos.y + (people.talk.with.body.mode === 'sit' ? 1.15 : 1.55), people.talk.with.body.pos.z) : null; legal(STEP); if (people.talk.on) { /* a conversation has the keys */ } else if (pick) { see.focus = null; see.acts = []; } else if (!resting) { if (line.ride) { for (const k of ['Mouse0', 'Mouse2', 'KeyQ', 'KeyX', 'KeyR', 'KeyC', 'KeyZ', 'KeyF']) input.take(k); if (input.take('Space')) line.off(); } else if (cars.car) { if (!see.open) cars.control(input); for (const k of ['Mouse0', 'Mouse2', 'KeyQ', 'KeyX', 'KeyR', 'KeyC', 'KeyZ']) input.take(k); } else if (!see.open) { guns.control(input, STEP); people.control(input, camera.yaw, STEP); } if (!people.player.down && !people.player.heldBy && !people.player.holds) see.step(STEP, input); else { see.focus = null; see.acts = []; } }
    // A new game: the keys first, then Dez says what there is to do, and where.
    if (greet >= 0 && !missions.on) { const was = greet; greet += STEP; const at = (t: number) => was < t && greet >= t, m = crew.partner; if (at(.6)) hud.note('W A S D to walk, the mouse to look, Shift to run. E uses whatever you are looking at.', 8); if (at(9)) { const h = missions.next?.text.hint; if (h && !m.away) { m.f.square(m.f.bearing(people.player), 3); m.av.gesture('talk'); m.speak(h); m.asked = 1; } } if (at(12)) hud.note(`${crew.partner.who === 'dez' ? 'Dez' : 'Nell'} has a job in mind. It starts at the gold mark on the small map. M opens the whole town.`, 10); if (greet > 14) greet = -1; }
    clock.step(STEP); weather.step(STEP, player.pos); winter.step(STEP); turkeys.step(STEP); knocks.step(STEP); venues.step(STEP); race.step(STEP); school.step(STEP); if (time % 5 < STEP) people.dress(weather.cold); people.outside = 1 - .75 * Math.max(weather.snow, weather.rain * .6); traffic.street.ice = weather.ice(1e6, 0); things.step(STEP, see.dir); guns.step(STEP); wins.step(STEP, inBody); footsteps(STEP); if (unsaved) { unsaved += STEP; if (unsaved > 2) save(); } else if (time % 15 < STEP) mark();
    for (const d of doors) d.step(physics, STEP, player.collider); people.pre(STEP); cars.dark = clock.dark; traffic.step(STEP); cruisers.step(STEP); cars.pre(STEP); line.quiet = clock.hour > 1 && clock.hour < 5; line.pre(STEP); physics.step(); line.carry([player, ...people.here.map(p => p.body)]); player.step(STEP, input, camera.yaw); people.step(STEP); cars.post(STEP); { const m = crew.partner; if (cars.car && !m.seatIn && m.coming && !m.f.down && !m.away && !m.hold && m.body.pos.distanceTo(player.pos) < 9 && (!cars.car.mine || Math.abs(cars.car.speed) < 4)) m.ride(cars.car); else if (!cars.car && m.seatIn) m.ride(null); m.carry(); } cars.carry(player); line.post(STEP, p => inPlay(p, 5)); missions.step(STEP); chores.step(STEP);
    const p = player.pos; if (player.mode === 'ground' && inPlay(p, 1)) { if (time % .5 < STEP) safe = { x: p.x, y: p.y + .02, z: p.z, yaw: player.yaw }; }
    if (cars.car && !inPlay(p, 2)) { const c = cars.car, [bx, bz] = back(p.x, p.z), mid = [[1, 0], [-1, 0], [0, 1], [0, -1]].reduce((s, [a, b]) => inTown(p.x + a * 4, p.z + b * 4) ? [s[0] + a, s[1] + b] : s, [0, 0]); c.turn(new THREE.Vector3(bx - p.x || mid[0], 0, bz - p.z || mid[1])); if (time % 3 < STEP) hud.note('This is as far as the game goes.'); }
    else if (time % 2 < STEP && (free = sealed(player, nav, physics, cars.car))) { player.teleport(free.x, free.y + .03, free.z, player.yaw); hud.note('There was no way out of there. Now there is.'); }
    else if (p.y < -4 || !inPlay(p, 0)) { if (cars.car) cars.leave(true); player.teleport(safe.x, safe.y, safe.z, safe.yaw); hud.note('This is as far as the game goes. You turned back.'); }
    input.flush();
  };
  const sharpest = () => settings.sharp === 'fast' ? .7 : Math.min(devicePixelRatio, settings.sharp === 'high' ? 2 : 1.5); let scale = sharpest(); const resize = () => { renderer.setPixelRatio(scale); renderer.setSize(innerWidth, innerHeight, false); camera.cam.aspect = innerWidth / innerHeight; camera.cam.updateProjectionMatrix(); }; addEventListener('resize', resize); { const f = apply; menu.changed = () => { scale = sharpest(); f(); }; } apply();
  let inside = 0; const materialsOut = Object.keys(MATS) as MatKey[]; void materialsOut;
  const pose = (alpha: number, dt: number) => {
    camera.look(input, dt); { const c = cars.car; cars.draw(alpha, dt, camera.cam); camera.ride = c ? { at: new THREE.Vector3().lerpVectors(c.prevPos, c.pos, alpha), yaw: c.yaw, speed: c.speed, far: 3.4 + c.spec.L * .55, up: c.info.eaves + .25 } : null; line.draw(alpha, clock.dark); avatar.tool = cars.grip ?? line.hands ?? guns.hands; hud.keys = c ? [['W A S D', 'Drive'], ['Space', 'Handbrake'], ['H', 'Horn'], ...(cars.gearAct() ? [['F', cars.gearAct()!.label] as [string, string]] : [])] : line.ride ? [['Space', line.ride.hang ? 'Let go' : 'Stand up']] : null; } for (const d of doors) d.draw(alpha); avatar.update(player, alpha, dt); avatar.sheer.value = camera.update(player, alpha, dt); { const a = camera.cam.position, q = crew.partner.f.chest, d = camera.head.clone().sub(a), t = THREE.MathUtils.clamp(q.clone().sub(a).dot(d) / Math.max(.01, d.lengthSq()), 0, .85), off = q.distanceTo(d.multiplyScalar(t).add(a)), to = THREE.MathUtils.clamp((off - .35) / .35, .12, 1), s = crew.partner.av.sheer; s.value += (to - s.value) * Math.min(1, dt * 9); } const vis = avatar.sheer.value > .02 && !hiding; avatar.root.visible = vis;
    const want = roofed(player.pos) ? 1 : 0; inside += (want - inside) * Math.min(1, dt * 5); for (const m of avatar.meshes) (m.material as THREE.MeshStandardMaterial).envMapIntensity = 1 - inside * .65; avatar.load = hands.held?.item!.size === 'big' && hands.grab >= 0 ? hands.held.ext : null; avatar.holding = !!hands.held && !avatar.load && hands.grab >= 0;
    people.draw(alpha, dt, camera.cam, roofed); clock.draw(player.pos); weather.draw(camera.cam.position, dt); turkeys.draw(dt, camera.cam.position); lookouts.draw(); lights.update(camera.cam.position, dt); things.hold(avatar.bone('RightHand'), avatar.root, see.dir, dt); guns.place(); things.draw(camera.cam.position); school.draw(camera.cam.position, dt); audio.listen(camera.cam.position, camera.yaw); missions.draw(dt); chores.draw(dt); score(dt);
    hud.calm = missions.on; hud.fight(people, camera.yaw); hud.gun(guns); hud.talk(people); hud.law(law, people, lookouts, pick, !!hiding, camera.cam, alarm.state, outfit); hud.riding = !!see.ride?.(); hud.frame(player, see.view(), hands, hands.held ? things.useAct(hands.held)?.label ?? null : null, camera.cam, clock.text, clock.hour); if (settings.radar) menu.chart.radar(document.getElementById('radar') as HTMLCanvasElement, player.pos.x, player.pos.z, camera.yaw, cars.car ? cars.car.yaw : player.yaw, [...missions.marks(), ...marks()], cars.car ? Math.abs(cars.car.speed) : 0);
  };
  /** What to play, and what outdoors sounds like. */
  const score = (dt: number) => {
    if (!audio.ctx) return; if (missions.tune) { music.want(missions.tune, missions.heat); music.update(); } const L = law.level, hot = L > 0 && law.cold < 1; if (missions.tune) { /* the mission has its own */ } else if (L) music.want('chase', Math.min(1, (L - 1) * .22 + (hot ? .3 : 0))); else if (law.place && !school.peace(player.pos)) music.want('sneak', Math.min(1, law.seen + law.noise * .6)); else if (music.playing !== 'stroll') music.want(null); music.idle(dt); music.update();
    const p = player.pos, busy = Math.max(0, 1 - Math.min(Math.abs(p.x + 45), Math.abs(p.z - 90 - (p.x + 60) * .45)) / 60); air.step(dt, { hour: clock.hour, dark: clock.dark, rain: weather.rain, snow: weather.snow, deep: weather.deep, season: weather.day.season, cold: weather.cold, inside, up: Math.max(0, p.y), busy, crowd: race.crowd(p) });
  };
  const draw = (alpha: number, dt: number) => {
    pose(alpha, dt); renderer.info.reset(); renderer.render(scene, camera.cam);
    if (hud.photoSoon) { hud.photoSoon = false; const v = avatar.root.visible, c = camera.cam, was = c.position.clone(); avatar.root.visible = false; if (hands.held) hands.held.root.visible = false; c.position.copy(player.pos).setY(player.pos.y + 1.55).addScaledVector(player.forward, .1); renderer.render(scene, c); const m = document.createElement('canvas'); m.width = 520; m.height = 390; const src = renderer.domElement, h = Math.min(src.height, src.width * .75), w = h / .75; m.getContext('2d')!.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, 520, 390); hud.photo(m.toDataURL('image/jpeg', .85)); c.position.copy(was); avatar.root.visible = v; if (hands.held) hands.held.root.visible = true; renderer.render(scene, c); }
  };
  if (!test) for (let i = 0; i < 40; i++) tick(); hud.loading('Ready', 1); draw(1, STEP);
  const api = { chores, player, camera, input, doors, scene, renderer, physics, avatar, stats, go, tick, draw, pose, get fade() { return avatar.sheer; }, crew, places: PLACES, probe: player.probe, material, THREE, things, hands, see, wins, clock, lights, fx, hud, audio, law, alarm, nav, lookouts, outfit, cars, traffic, line, weather, winter, turkeys, venues, race, school, guns, YEAR, cruisers, get pick() { return pick; }, get hiding() { return hiding; }, save, load, snapshot, store, menu, settings, music, missions, KINDS, people,
    step(n: number) { for (let i = 0; i < n; i++) { camera.look(input, STEP); tick(); { const c = cars.car; camera.ride = c ? { at: c.pos, yaw: c.yaw, speed: c.speed, far: 3.4 + c.spec.L * .55, up: c.info.eaves + .25 } : null; } camera.update(player, 1, STEP); } }, get focus() { return see.focus; } };
  if (test) (api as unknown as { shells: unknown }).shells = shut(nav);   (window as unknown as { game: typeof api }).game = api; if (!resumed && (!test || params.has('greet'))) greet = 0; if (test) { input.active = true; hud.hide(); return; }
  hud.seasons(YEAR.map(y => y.name), () => weather.index, i => { weather.choose(i); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); race.settle(); people.dress(weather.cold); mark(); });
  hud.ready(() => { menu.show(null); input.capture(); audio.start(); audio.pause(false); things.wakeSounds(); alarm.wake(); if (lostGame) hud.note(`Game ${store.slot} could not be opened, so this is a new one. The old one was not changed: see Saved games in the menu.`, 12); }, go, Object.entries(PLACES).map(([id, p]) => [id, p[0]]), Object.entries(KINDS).filter(([, k]) => k.item).map(([id, k]) => [id, k.name]).sort((a, b) => a[1].localeCompare(b[1])), k => { things.spawnNear(k); mark(); }, h => { clock.to(h); people.settle(); weather.settle(); winter.catchUp(); traffic.settle(); turkeys.settle(); venues.settle(); school.settle(); mark(); }, resumed, people, n => law.setLevel(n), () => alarm.ring());
  menu.todo = () => {
    const R = chores.report(), row = (m: (typeof missions.list)[number]) => { const d = missions.done[m.text.id], can = missions.open.includes(m); return { name: m.text.title, about: !can ? 'Not yet. The one before it comes first.' : d ? d.skipped ? 'Done, with a part skipped.' : 'Done. You can play it again.' : m.text.hint || m.text.brief[0], at: can && !missions.on ? [m.text.start[0], m.text.start[1]] as [number, number] : undefined, ticks: can ? Object.entries(m.text.extras).map(([k, t]) => [!!d?.extras.includes(k), t] as [boolean, string]) : [] }; };
    return { now: missions.now?.text.title ?? '', quit: () => missions.quit(), again: () => missions.restart(), list: [{ name: 'The five', items: missions.story.map(row) }, { name: 'Races and errands', items: missions.list.filter(m => m.side).map(row) },
      { name: `Streets to take back: ${R.patches.filter(p => p[0] === 3).length} of ${R.patches.length}`, about: 'Unscrew all three tow zone signs in a part of town, with nobody from the tow company looking, and the truck stops going there.', items: [], ticks: R.patches.map(([n, t]) => [n === 3, n === 3 ? t : `${t}, ${n} of 3 signs down`] as [boolean, string]) },
      { name: 'Places to buy', items: R.places.map(p => ({ name: p[1], about: p[0] ? `Yours: ${p[2]}.` : `$${p[3]}: ${p[2]}.`, at: missions.on ? undefined : p[4], ticks: [] })) },
      { name: `Pink slips: ${R.slips.filter(s => s[0]).length} of ${R.slips.length}`, about: 'Carmody drops his pink slips all over town. Every one is worth $10, and the newsletter pays extra for every five.', items: [], ticks: R.slips }] };
  };
  { const s = document.getElementById('which') as HTMLSelectElement; for (const m of missions.list) s.add(new Option(m.text.title, m.text.id)); document.getElementById('begin')!.onclick = () => { missions.start(s.value); s.blur(); }; }
  menu.play = () => document.getElementById('play')!.click(); menu.leave = n => { hud.paused = true; unsaved = 0; leaving = true; store.choose(n); location.reload(); }; hud.back = code => { if (menu.page && !(code === 'KeyM' && menu.page === 'map')) menu.show(code === 'KeyM' ? 'map' : null); else if (menu.page || code === 'Escape') { menu.show(null); menu.play(); input.flush(); input.down.clear(); } else menu.show('map'); };
  const booth = new Booth(people), speak = document.getElementById('voices')!; await voices.open(); people.voiced = (p, text) => { void voices.play(p === people.partner ? people.partner.who : p.id, text, p.f.chest); }; speak.onclick = () => booth.show(); booth.onClose = () => audio.pause(true);
  if (!store.works) hud.note('This page cannot keep a saved game, so changes last until you close it.');
  canvas.addEventListener('mousedown', () => { if (!input.locked) input.capture(); });
  let last = performance.now(), acc = 0, slow = 0, fast = 0; const frames: number[] = [];
  const loop = (now: number) => {
    requestAnimationFrame(loop); const ms = now - last, dt = Math.min(.1, ms / 1000); last = now; if (hud.paused) { input.flush(); return; } if (input.take('F3')) hud.toggleStats(); if (input.take('Backquote')) hud.toggleDebug(); const c0 = performance.now(); acc = Math.min(acc + dt, STEP * 6); while (acc >= STEP) { tick(); acc -= STEP; } const c1 = performance.now(); draw(acc / STEP, dt); const c2 = performance.now();
    frames.push(ms); if (frames.length > 120) frames.shift();
    hud.stats(frames, c1 - c0, c2 - c1, renderer.info.render.calls, renderer.info.render.triangles, scale, player);
    // Trade sharpness for speed when frames run long, and take it back when there is room.
    if (ms > 20 && ms < 200) { slow++; fast = 0; } else { fast++; slow = Math.max(0, slow - .25); } if (settings.sharp === 'auto' && slow > 40 && scale > .7) { scale = Math.max(.7, scale * .87); slow = 0; resize(); } else if (settings.sharp === 'auto' && fast > 900 && scale < sharpest()) { scale = Math.min(sharpest(), scale * 1.08); fast = 0; resize(); }
  };
  requestAnimationFrame(loop);
}
boot().catch(e => { console.error(e); (window as unknown as { failed: boolean }).failed = true; document.getElementById('load')!.textContent = 'The game could not start: ' + (e as Error).message; });
void STREET;
