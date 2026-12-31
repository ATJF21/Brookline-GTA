import * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import { audio } from '../core/audio';
import type { Input } from '../core/input';
import { Avatar } from '../player/avatar';
import type { Player } from '../player/player';
import type { Things } from '../things/things';
import type { Door } from '../world/door';
import { PEOPLE } from '../data/people';
import { Fighter } from './fighter';
import { Person, type Neighbours } from './person';
import { HOUSEHOLD, OFFICERS } from '../data/law';
import { Dispatch, Officer } from '../law/police';
import type { Crime } from '../law/law';
import type { Outcome } from './fighter';
import type { Town } from './watch';
import { Dog } from './dog';
import { DogBody } from './dogbody';
import { Talk } from './talk';
import { Gossip } from './gossip';
import { gunPose } from './guns';
import { Partner } from './partner';
import { Actor } from './actor';
import { CAST } from '../data/cast';
import type { Mind, World } from './mind';
import type { Deed } from '../data/social';
import { SOCIAL } from '../data/social';
import { hat } from './hats';
import { CROWD, WAYS, type Way } from '../data/plans';
import type { Thing } from '../things/things';
import { DYE } from '../data/marathon';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), HEAVY = .24;
/** A crime somebody saw, as something they will remember. */
const AS: Partial<Record<Crime['kind'], Deed>> = { theft: 'thief', force: 'breakin', pick: 'breakin', trespass: 'breakin', glass: 'breakin', threat: 'threat', robbery: 'robbed', assault: 'hit', knockout: 'floored', cartheft: 'thief', carjack: 'robbed', runover: 'floored', gunman: 'gun', shooting: 'gun', murder: 'killed' };
/** Everybody on the street, and the player's own fists. */
export class People implements Neighbours {
  /** Set by the game: an officer has taken the player in. */ busted: () => void = () => {}; inside: () => { id: string; out: () => void } | null = () => null; officers: Officer[] = []; dispatch!: Dispatch; dog!: Dog; people: Person[] = []; all: Fighter[] = []; player: Fighter; trail: THREE.Vector3[] = []; private seed = 7; private press = -1; private pushed = false; private mouse2 = false; line: { who: string; text: string; t: number } | null = null; mark: () => void = () => {}; private flown = new WeakSet<object>(); private feet = new Map<Person, number>();
  /** What the player has found out, for later. */ facts = new Set<string>(); /** Taken without asking, by id. */ stolen = new Set<string>(); talk = new Talk(this); gossip = new Gossip(this); private tails = new Map<Person, number>(); private slow = 0; private swung = false; private beat = 0; private hd = new THREE.Vector3(); private brisk = 5;
  constructor(private physics: RAPIER.World, private scene: THREE.Scene, public doors: Door[], public things: Things, body: Player, av: Avatar, public town: Town) {
    const f = this.player = Fighter.hero = new Fighter('player', 'You', body, av, physics); f.others = () => this.here.map(p => p.f); this.all.push(f); town.law.onCrime = c => this.crime(c); f.crash = (at, v) => this.through(at, v); f.fell = () => { if (things.hands.held) things.hands.drop(); things.player.laden = false; this.press = -1; };
    things.struck = (held, dir) => { const o = f.target(1.45, Math.atan2(dir.x, dir.z)); if (!o) return false; const m = held.item!.mass, soft = held.item!.sound === 'cloth', k = soft ? .15 : 1; f.square(f.bearing(o), .4); const at = o.chest.setY(o.chest.y + .2), r = o.take({ hurt: (6 + Math.min(4, m) * 9) * k, poise: (38 + Math.min(4, m) * 34) * k, push: (1.6 + m) * k, up: 1.2, dir, from: f, at, sound: soft ? 'cloth' : 'punch' }); if (r !== 'miss') { if (held.item!.breaks) held.smash(dir.clone()); else audio.play(held.item!.sound ?? 'thud', at, .7); } return true; };
  }
  /** Set by the guns. */ shoot: (p: Person, at: THREE.Vector3) => void = () => {}; guns: { spec: unknown; hands: unknown; up: number } | null = null; /** Named people who have died. They stay dead. */ graves = new Set<string>();
  canBandage() { const H = this.things.hands; return [H.held, ...H.pockets].some(t => t?.item?.use === 'heal'); }
  bandaged(p: Person) { const H = this.things.hands, t = [H.held, ...H.pockets].find(t => t?.item?.use === 'heal'); if (!t) return; if (--t.left <= 0) { if (H.held === t) H.held = null; H.pockets = H.pockets.filter(i => i !== t); t.gone(); } audio.play('cloth', p.f.chest); this.player.av.touch('Right', p.f.chest, .9); this.player.av.touch('Left', p.f.chest, .9); this.player.body.busy = Math.max(this.player.body.busy, .9); p.f.bandage(0); p.heart.learn('helped', p.id, this.now); this.seen('helped', p); this.things.note('That stopped the bleeding.'); this.mark(); }
  robbed(p: Person) { const n = Math.round(p.heart.purse); p.heart.purse = 0; this.things.hands.cash += n; audio.play('coin', null, .7); this.things.note(`$${n}`); p.av.touch('Right', this.player.chest, .8); p.heart.learn('robbed', p.id, this.now); this.town.law.commit('robbery', p.f.chest, p.id); this.mark(); }
  /** A shot rings out: whoever is near gets away from it. */
  gunfire(at: THREE.Vector3, by: Fighter) { const mine = by === this.player; if (mine) this.town.law.commit('shooting', at); for (const p of this.here) { if (p.duty || p.f === by || p.f.down || p.watch.asleep || p.f.heldBy) continue; const d = p.body.pos.distanceTo(at); if (d > 34) continue; if (mine && p.f.sees(by)) p.heart.learn('gun', p.id, this.now); if (p.state === 'fighting' && p.spec.nerve > .8 || p.cower > 0) continue; this.gossip.drop(p); if (p.body.mode === 'sit') p.body.stand(); if (p.state !== 'fleeing') p.scare(by); p.fear = 1; } }
  rnd = () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
  async load(progress: (f: number) => void) {
    let n = 0; const made = await Promise.all(PEOPLE.map(async s => { const a = await Avatar.load(`./people/${s.model}.glb`, this.player.av); progress(++n / PEOPLE.length); return [s, a] as const; }));
    for (const [s, a] of made) { this.scene.add(a.root, a.blob); if (DYE[s.id]) a.dye(...DYE[s.id]); const p = new Person(s, a, this.physics, this); p.f.crash = (at, v) => this.through(at, v); this.people.push(p); }
    for (const o of await Promise.all(OFFICERS.map(async s => [s, await Avatar.load(`./people/${s.model}.glb`, this.player.av)] as const))) { this.scene.add(o[1].root, o[1].blob); const p = new Officer(o[0], o[1], this.physics, this); p.f.crash = (at, v) => this.through(at, v); this.officers.push(p); this.people.push(p); }
    { const a = await Avatar.load('./people/dez.glb', this.player.av, true); this.scene.add(a.root, a.blob); this.partner = new Partner(a, this.physics, this); this.partner.f.crash = (at, v) => this.through(at, v); this.people.push(this.partner); }
    for (const [s, a] of await Promise.all(CAST.map(async s => [s, await Avatar.load(`./people/${s.model}.glb`, this.player.av)] as const))) { this.scene.add(a.root, a.blob); const p = new Actor(s, a, this.physics, this); this.cast.set(s.id, p); this.people.push(p); }
    const L = this.town.law, cam = V(); this.dispatch = new Dispatch(this.officers, L, this, p => (cam.copy(this.player.chest), L.spotClear(cam, p) && this.watching(p))); const body = await DogBody.load(); this.scene.add(body.root); this.dog = new Dog(body, this.physics, this.town, this.player, () => { const p = this.people.find(p => p.id === 'peg')!; return { pos: p.body.pos, home: L.indoors(p.body.pos), down: p.f.down }; }, () => this.mark()); this.muster();
  }
  /** Set by the game: could the player's camera see this place? */ watching: (p: THREE.Vector3) => boolean = () => true;
  /** Everybody who is in this part of town now. */
  /** How many people the weather lets out. */ outside = 1; private hats = new Map<Person, THREE.Object3D | null>();
  /** Everybody dresses for the day. */
  dress(cold: number) { this.people.forEach((p, i) => { if (p.duty) return; let h = this.hats.get(p); if (h === undefined) { if (cold > 3) return; this.hats.set(p, h = hat(p.av, i * 7 + 1)); } if (h) h.visible = cold < 3 - (i % 4) * 1.6; }); }
  get here() { return this.people.filter(p => !p.away); }
  /** The other lead. */ partner!: Partner; /** People who are only here when a mission needs them. */ cast = new Map<string, Actor>();
  private muster() { this.all.length = 0; this.all.push(this.player, ...this.here.map(p => p.f)); }
  byId(id: string) { return this.people.find(p => p.id === id); }
  get now() { return this.town.clock.time; }
  watched = (p: THREE.Vector3) => p.distanceTo(this.player.body.pos) < 60 && this.watching(p) && this.town.law.spotClear(this.player.chest, p.clone().setY(p.y + 1));
  /** Whose it is. Things on the cart are Tomás's, things the game made are nobody's, and the rest belongs to Peg. */
  shopOwner: (t: Thing) => string = () => ''; owner(t: Thing) { if (t.placed.of) return this.shopOwner(t); return !t.item || t.id.startsWith('extra') || t.id === 'nellJacket' || t.id === 'dezJacket' ? '' : t.placed.in?.startsWith('cart') ? 'tomas' : 'peg'; }
  /** For the conditions and effects in the talk files. */
  get world(): World { const self = this, H = this.things.hands; return { get cash() { return H.cash; }, get night() { return self.town.law.night; }, get hurt() { return self.player.health < 90; }, facts: this.facts, knows: w => this.things.known.add(w), pay: n => { H.cash = Math.max(0, H.cash + n); }, heal: () => { this.player.mendAll(); this.things.note('You feel better.'); }, give: k => { this.things.give(k); }, note: t => this.things.note(t), hush: (m: Mind) => { m.hush = this.now + SOCIAL.hushHours; const p = this.byId(m.spec.id); if (p) { p.watch.knows = []; p.watch.called = false; } }, mind: id => this.byId(id)?.heart }; }
  converse(p: Person) { this.gossip.drop(p); this.talk.open(p); }
  helped(p: Person) { const f = p.f; if (!f.rag || f.cold) return; f.rouse(); p.heart.learn('helped', p.id, this.now); if (p.foe === this.player) { p.foe = null; p.anger *= .3; p.fear *= .3; p.state = 'walking'; } p.met = true; p.name = p.spec.name; this.seen('helped', p); p.say('helped', true); this.mark(); }
  /** Everybody close enough to notice what was just done to somebody. */
  seen(what: Deed, to: Person) { const L = this.town.law; for (const p of this.here) if (p !== to && !p.duty && !p.f.down && !p.watch.asleep && p.f.dist(to.f) < 11 && L.spotClear(p.watch.eye, to.f.chest)) p.heart.learn(what, to.id, this.now); }
  // ---- the law
  private crime(c: Crime) {
    const L = this.town.law; for (const p of this.here) { if (p instanceof Officer) { const near = p.f.dist(this.player) < 2.5; if (p.id === c.victim ? near : p.f.down ? false : L.sight(p.f.chest.setY(p.body.pos.y + 1.6), p.body.yaw) > .12) { if (!c.reported) L.report([c], this.player.body.pos, L.clothes()); L.spot(); p.sees = true; } } else { const saw = p.watch.saw(c, p.id === c.victim && p.f.dist(this.player) < 14 && L.sight(p.watch.eye, null) > 0), d = AS[c.kind]; if (saw && d && c.kind !== 'threat' && c.kind !== 'robbery') p.heart.learn(d, c.victim || 'peg', this.now); } } this.lookouts?.crime(c);
  }
  lookouts: { crime(c: Crime): void } | null = null;
  harmed(p: Person, o: Outcome, hurt: number) { if (o === 'miss' || hurt <= 0 || p === this.partner) return; if (p.f.dead) { this.seen('killed', p); this.town.law.commit('murder', p.f.chest, p.id); this.facts.add('killed:' + p.id); return; } for (const q of this.here) if (q !== p && q.foe === p.f && (p.state === 'fighting' || q.f.heldBy === p.f) && !q.duty) q.heart.learn('defended', q.id, this.now); p.heart.learn(p.f.cold ? 'floored' : 'hit', p.id, this.now); if (o === 'hit' || o === 'down') p.heart.like -= 3; this.town.law.commit(p.duty ? 'officer' : p.f.cold ? 'knockout' : 'assault', p.f.chest, p.id); }
  arrested() { this.busted(); }
  hides() { return this.things.all.filter(t => t.kind.hide).map(t => ({ id: t.id, at: t.root.localToWorld(V(...t.kind.hide!)) })); }
  search(id: string) { const t = this.things.map.get(id), q = t?.parts[0]; if (q && q.to < .5) { q.jump(0); q.toggle(); } const i = this.inside(); if (i?.id !== id) return false; i.out(); return true; }
  /** Time has jumped: everybody is where the clock says. */
  settle(quiet = true, work = true) { this.talk.close(); this.gossip.clear(); for (const p of this.people) if (!p.duty && (p.f.dead || this.graves.has(p.id))) { this.bury(p); } else if (!p.duty) { p.calmDown(); p.tag = null; p.heart.clock(this.now); if (p.stranger) { p.watch.trip = { from: 0, do: 'gone' }; p.leave(); } else p.watch.settle(quiet, HOUSEHOLD.has(p.id) && work); } this.brisk = 0; this.dog.settle(); this.arranged(); this.together(); }
  /** Set by the game: the leads find each other again. */ together: () => void = () => {};
  /** Taken away. Strangers are replaced by other strangers; everybody else is gone for good. */
  private bury(p: Person) { if (p instanceof Officer) p.replace(); else { if (!p.stranger) this.graves.add(p.id); p.leave(); } }
  /** Set by the game: whatever else is on today. */ arranged: () => void = () => {};
  /** The dog's supper: anything to eat that is lying about near him. */
  private food() { let best: Things['all'][number] | null = null, d = 3.3; for (const t of this.things.all) if (t.item?.use === 'eat' && t.where === 'world') { const k = t.root.position.distanceTo(this.dog.pos); if (k < d && Math.abs(t.root.position.y - this.dog.pos.y) < .75) { best = t; d = k; } } return best && { at: best.root.position, name: best.name, gone: () => best!.gone() }; }
  /** Set by the game: a recorded voice, if there is one. */ voiced: (p: Person, text: string) => void = () => {};
  /** People know the lead they are dealing with by name. */
  private named(t: string) { return this.partner.who === 'nell' ? t.replace(/\bNell\b/g, 'Dez').replace('She\'s got a gun', 'He\'s got a gun') : t; }
  say = (p: Person, text: string) => { if (p !== this.partner) text = this.named(text); const d = p.f.dist(this.player); if (this.talk.with && this.talk.with !== p && this.line && d > 3) return; if (d < 14) this.voiced(p, text); if (d < (p.chat ? SOCIAL.overhear : 16)) this.line = { who: p.met ? p.spec.name : '', text, t: 1.6 + text.length * .055 }; };
  /** Somebody flying through the air takes the glass with them. */
  private through(at: THREE.Vector3, v: THREE.Vector3) { this.things.breakNear(at.clone().addScaledVector(v.clone().normalize(), .15), .42, v, 20); }
  get idle() { return !this.things.hands.held && this.things.hands.swing <= 0; }
  /** Fists: only with nothing in the hand. Taken before anything else can use the same buttons. */
  control(input: Input, yaw: number, dt: number) {
    const f = this.player, b = f.body; b.haul = f.holds ? (f.drags ? .5 : .62) : 1; if (f.heldBy) { if (input.take('Space') || input.take('Mouse0') || input.take('KeyE')) f.wriggle(.16); input.flush(); f.settle(true); return; }
    if (f.down) { this.press = -1; f.guard = false; input.flush(); return; } if (!this.idle || b.mode !== 'ground') { this.press = -1; f.guard = false; if (!this.idle) { f.settle(false); return; } }
    if (f.holds && (Fighter.peace(b.pos) || Fighter.peace(f.holds.chest))) { f.let(); this.things.note('Not on school grounds. You let go.'); }
    if (f.holds) {
      f.guard = false; if (!f.drags) { f.square(yaw, .1); } if (input.take('Mouse0') && !f.drags) f.start('low'); if (input.take('Mouse2') || input.take('KeyR')) { f.throwHeld(); this.mouse2 = true; } else if (input.take('KeyF')) f.shoveHeld(); else if (input.take('KeyQ') || input.take('KeyE')) f.let(); input.take('Space'); input.take('KeyC'); input.take('KeyZ'); f.settle(!f.drags); return;
    }
    if (b.mode !== 'ground') { f.settle(false); return; }
    if (Fighter.peace(b.pos)) { this.press = -1; f.guard = false; if ([input.take('Mouse0'), input.take('KeyR'), input.take('KeyF')].some(Boolean)) this.things.note('Not on school grounds. Nobody gets hurt here.'); f.settle(false); return; }
    if (!input.held('Mouse2')) this.mouse2 = false; const g = input.held('Mouse2') && !this.mouse2 && f.stun <= 0 && !f.blow && b.stance === 'stand'; input.take('Mouse2'); f.guard = g; if (g) { const t = f.target(3.2, yaw, false); f.square(t ? f.bearing(t) : yaw, .12); if (input.take('Space')) { const x = (input.held('KeyA') ? 1 : 0) - (input.held('KeyD') ? 1 : 0), z = (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0); f.slip((x || z ? Math.atan2(x, z) : Math.PI) + yaw - b.yaw); } }
    const near = f.target(2.4, yaw); if (input.take('Mouse0')) { f.square(near ? f.bearing(near) : yaw, .3); if (b.speed > 3 && b.stance === 'stand') f.start('kick'); else if (near?.rag && f.dist(near) < 1.2) f.start('kick'); else if (b.stance === 'crouch') f.start('low'); else { this.press = 0; this.pushed = false; } }
    if (this.press >= 0) { this.press += dt; if (!input.held('Mouse0')) { if (!this.pushed) f.punch(); this.press = -1; } else if (this.press > HEAVY && !this.pushed && !f.busy) { this.pushed = f.start('heavy'); } }
    if (input.take('KeyR')) { const t = f.target(1.4, yaw); if (t) { f.square(f.bearing(t), .3); f.grab(t); } } if (input.take('KeyF') && f.target(2, yaw, false)) f.start('shove');
    const foe = this.close(); if (foe && !f.blow && !f.guard && b.stance === 'stand' && !input.held('ShiftLeft', 'ShiftRight')) f.square(f.bearing(foe), .1); f.settle(!!foe);
  }
  /** Fists come up when somebody means trouble. */
  private close(): Fighter | null { let best: Fighter | null = null, d = 4; for (const p of this.here) if (p.state === 'fighting' && p.foe === this.player && !p.f.down && p.f.dist(this.player) < d && Math.abs(p.body.pos.y - this.player.body.pos.y) < 1.2) { best = p.f; d = p.f.dist(this.player); } return best; }
  /** Just before the physics step. */
  pre(dt: number) { this.dispatch.step(dt); this.town2(dt); this.muster(); for (const p of this.here) { audio.by = p.id; p.step(dt); p.f.settle(p.state === 'fighting'); } audio.by = ''; for (const f of this.all) f.pre(); }
  /** Who comes and goes, who is talking to whom, and who has noticed being followed. */
  private town2(dt: number) {
    this.gossip.step(dt); if (this.things.hands.swing > 0) this.swung = true; if ((this.slow += dt) < .25) return; const t = this.slow, me = this.player; this.slow = 0; let strangers = 0; for (const p of this.people) if (p.f.dead && !p.away && (p.deadFor += t) > 45 && !this.watched(p.body.pos)) this.bury(p); for (const p of this.people) { if (p.duty || this.graves.has(p.id)) continue; p.heart.clock(this.now); if (p.stranger) { if (!p.away && !p.runner && p.stay < 1e6) strangers++; continue; } if (p.away) { const s = p.watch.plan(); if (s && s.do !== 'gone') { const last = p.watch.stage?.way ?? 'nw'; p.arrive(WAYS[last]); } } }
    if ((this.brisk -= t) <= 0) { this.brisk = 7 + this.rnd() * 14; const off = this.people.filter(p => p.stranger && !p.runner && p.away); if (off.length && strangers < CROWD(this.town.clock.hour) * this.outside) { const p = off[Math.floor(this.rnd() * off.length)], ways: Way[] = ['nw', 'ne', 'sw', 'se'], from = ways[Math.floor(this.rnd() * 4)], out = ways.filter(w => w[1] !== from[1])[this.rnd() < .7 ? (from[0] === 'n' ? 0 : 1) : (from[0] === 'n' ? 1 : 0)]; if (from === 'se' && p.N.watched(V(WAYS.se[0], .2, WAYS.se[1]))) return; p.arrive(WAYS[from]); p.watch.trip = this.rnd() < .4 && this.town.clock.hour < 16.5 && this.town.clock.hour > 7 ? { from: 0, do: 'be', at: 'cartB', act: 'drink' } : this.rnd() < .3 ? { from: 0, do: 'sit', at: this.rnd() < .5 ? 'benchE' : 'benchW', seat: 1, act: 'sit' } : { from: 0, do: 'gone', way: out }; p.stay = 25 + this.rnd() * 35; p.out = out; } }
    for (const p of this.here) if (p.stranger && !p.runner && p.watch.trip?.do !== 'gone' && p.body.speed < .2 && !p.chat && p.state === 'walking' && (p.stay -= t) < 0) p.watch.trip = { from: 0, do: 'gone', way: p.out };
    // Being followed.
    for (const p of this.here) { if (p.duty || p.tag || p.state !== 'walking' || this.town.law.off) { this.tails.delete(p); continue; } const d = p.f.dist(me), b = p.body, back = Math.cos(p.f.bearing(me) - b.yaw) < -.35; let k = this.tails.get(p) ?? 0; if (d > 1 && d < 9 && b.speed > .5 && me.body.speed > .5 && back) k += t * (.7 + (p.spec.nosy ?? .5) * .6); else if (d > 9 || b.speed > .5) k = Math.max(0, k - t * .8); if (k > 9 && k - t < 9.1 && !p.heart.flags.has('tail')) { p.say('tailed', true); p.heart.flags.add('tail'); } if (k > 17) { p.heart.flags.delete('tail'); k = 0; p.heart.learn('tailed', p.id, this.now); p.say('tailed2', true); p.foe = me; p.state = p.spec.nerve < .4 ? 'fleeing' : 'wary'; if (p.spec.nerve < .4) this.town.law.commit('stalk', p.f.chest, p.id); } if (k <= 0) { this.tails.delete(p); p.heart.flags.delete('tail'); } else this.tails.set(p, k); }
    // A gun in the hand, whether or not it is pointed at anybody.
    if (this.guns?.spec && this.things.hands.grab >= 1) for (const p of this.here) if (!p.duty && p.cower <= 0 && p.state === 'walking' && !p.watch.asleep && p.f.dist(me) < 9 && this.town.law.sight(p.watch.eye, p.body.yaw) > .15) { this.gossip.drop(p); p.heart.learn('gun', p.id, this.now); this.town.law.commit('gunman', me.chest, ''); p.say('gun', true); p.foe = me; p.fear = Math.min(1, p.fear + .5); if (p.body.mode === 'sit') p.body.stand(); p.state = p.spec.nerve < .75 ? 'fleeing' : 'wary'; }
    // Swinging something heavy about.
    const h = this.things.hands, i = h.held?.item; const swung = this.swung; this.swung = false; if (i && swung && i.size === 'hand' && i.mass >= .5 && i.sound !== 'cloth') for (const p of this.here) if (!p.duty && p.state === 'walking' && !p.watch.asleep && p.f.dist(me) < 5.5 && p.spec.nerve < .84 && p.f.sees(me)) { this.gossip.drop(p); p.heart.learn('armed', p.id, this.now); p.say('armed', true); p.foe = me; p.fear = Math.min(1, p.fear + .3); if (p.body.mode === 'sit') p.body.stand(); p.state = p.spec.nerve < .38 ? 'fleeing' : 'wary'; }
  }
  /** After the player's own step. */
  step(dt: number) {
    const here = this.here, me = this.player; for (const p of here) { audio.by = p.id; p.body.step(dt, p.will, p.will.yaw); } for (const f of this.all) { audio.by = f === me ? '' : f.id; f.step(dt); } audio.by = ''; for (const f of this.all) if (!f.heldBy) f.body.free(dt); for (const p of here) { audio.by = p.id; p.after(dt); } audio.by = ''; if (this.line && (this.line.t -= dt) <= 0) this.line = null;
    for (const p of here) { const b = p.body; if (b.mode !== 'ground' || b.speed < .4) continue; const k = (this.feet.get(p) ?? 1) - dt * b.speed / (b.speed > 2.5 ? 1.25 : .74); this.feet.set(p, k <= 0 ? 1 : k); if (k <= 0) { audio.by = p.id; audio.play('step', b.pos, b.speed > 2.5 ? .9 : .5); audio.by = ''; } }
    { const f = this.all.find(f => f.blow || f.rag || f.holds); this.dog.step(dt, () => this.food(), f ? f.chest : null); }
    // Nobody stands inside anybody else.
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) { const a = this.all[i], b = this.all[j]; if (a.down || b.down || a.holds === b || b.holds === a) continue; const d = V(b.body.pos.x - a.body.pos.x, 0, b.body.pos.z - a.body.pos.z), L = d.length(); if (L > .5 || Math.abs(a.body.pos.y - b.body.pos.y) > 1.5) continue; if (L < .01) d.set(1, 0, 0); d.normalize().multiplyScalar(Math.min(.03, (.52 - L) / 2)); b.body.nudge(d); a.body.nudge(d.negate()); }
    const p = this.player.body.pos, T = this.trail; if (this.player.body.mode === 'ground' && (!T.length || T[T.length - 1].distanceTo(p) > .55)) { if (T.length && T[T.length - 1].distanceTo(p) > 6) T.length = 0; T.push(p.clone()); if (T.length > 400) T.splice(0, 200); }
    // Things thrown at people land.
    for (const t of this.things.all) { const b = t.body; if (!b || !t.item || b.isSleeping()) continue; const s = t.vel.length(); if (s < 3.6) { this.flown.delete(t); continue; } if (this.flown.has(t)) continue; for (const o of here) { const c = o.f.chest, q = t.root.position; if (o.f.rag ? c.distanceTo(q) > .45 : Math.hypot(c.x - q.x, c.z - q.z) > .36 + Math.min(.2, t.ext.x) || q.y < o.body.pos.y || q.y > o.body.pos.y + 1.85) continue;
      this.flown.add(t); const m = t.item.mass, k = t.item.sound === 'cloth' ? .2 : 1, dir = t.vel.clone().setY(0).normalize(); o.f.take({ hurt: Math.min(45, (1.5 + m * s * .9) * k), poise: Math.min(140, (10 + m * s * 5.5) * k), push: Math.min(5, m * s * .35), up: .6, dir, from: this.player, at: q.clone(), sound: m > .4 ? 'punch' : 'cloth' }); if (t.item.breaks) t.smash(t.vel.clone().multiplyScalar(.2)); else { t.vel.multiplyScalar(-.18); b.setLinvel(t.vel, true); } break; } }
  }
  private view = new THREE.Frustum(); private ball = new THREE.Sphere(V(), 2.4); private m4 = new THREE.Matrix4();
  draw(alpha: number, dt: number, cam: THREE.PerspectiveCamera, inside: (p: THREE.Vector3) => boolean) { cam.updateMatrixWorld(); this.view.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.dog.draw(dt, cam.position); for (const p of this.people) { if (p.away) { p.av.root.visible = p.av.blob.visible = false; continue; } if (p.carried) p.carried.mesh.visible = p.body.pos.distanceTo(cam.position) < 30 && !p.f.down; const d = p.body.pos.distanceTo(cam.position); this.ball.center.copy(p.body.pos).y += 1; const two = p.carried && 'broom crossword'.includes(p.carried.kind) && (p.body.mode === 'sit' || p.body.speed < .3) && !p.f.down && !p.f.heldBy && !p.av.acting && !p.chat && this.talk.with !== p; p.av.tool = two ? this.things.inHands(p.carried!.mesh, p.body.pos, p.body.yaw, p.av.bone('Head').getWorldPosition(this.hd).y, this.beat += dt) : null; const head = p.av.bone('Head').getWorldPosition(this.hd).y, gun = p.aimAt && p.carried && !p.f.down ? gunPose(p.body, head + .02, p.aimAt, false) : null; p.av.grasp = gun ? { dir: gun.dir, long: false } : null; if (gun) p.av.tool = gun.hands; else if (p.cower > 0) { const f = p.body.forward, c = V(p.body.pos.x + f.x * .16, head + .02, p.body.pos.z + f.z * .16); p.av.tool = [c.clone().add(V(f.z * .27, 0, -f.x * .27)), c.add(V(-f.z * .27, 0, f.x * .27))]; } p.av.update(p.body, alpha, dt); if (gun) { const h = p.av.bone('RightHand').getWorldPosition(V()); p.carried!.mesh.position.copy(gun.pos).add(h.sub(gun.hands[1])).add(V(0, -.028, 0)); p.carried!.mesh.quaternion.copy(gun.quat); } else if (p.carried && !two) this.things.inFist(p.carried.mesh, p.av.bone('RightHand'), p.body.yaw); p.av.root.visible = d < 90 && this.view.intersectsSphere(this.ball); if (!p.av.root.visible) p.av.blob.visible = false; const dim = inside(p.body.pos) ? .35 : 1; p.av.detail(d < (p.av.far?.userData.near ? 11 : 9.5)); if (p.av.far) p.av.far.castShadow = d < 45; for (const m of p.av.far ? [...p.av.meshes, p.av.far] : p.av.meshes) { const k = m.material as THREE.MeshStandardMaterial; k.envMapIntensity += (dim - k.envMapIntensity) * Math.min(1, dt * 5); if (!p.av.far) m.castShadow = d < 40; } } }
  save() { return { me: +this.player.health.toFixed(1), who: Object.fromEntries(this.people.filter(p => !p.duty).map(p => [p.id, p.save()])), dog: this.dog.save(), facts: [...this.facts], stolen: [...this.stolen], graves: [...this.graves] }; }
  restore(d: (Omit<ReturnType<People['save']>, 'dog' | 'facts' | 'stolen' | 'graves'> & { graves?: string[]; dog?: ReturnType<Dog['save']>; facts?: string[]; stolen?: string[] }) | undefined) { if (!d) return; this.player.health = Math.max(20, d.me); this.facts = new Set(d.facts ?? []); this.stolen = new Set(d.stolen ?? []); this.graves = new Set(d.graves ?? []); for (const p of this.people) if (this.graves.has(p.id)) p.leave(); else if (d.who[p.id]) { p.load(d.who[p.id]); if (!p.away && !HOUSEHOLD.has(p.id) && d.who[p.id].w?.m) p.watch.settle(true, false); } else if (p.stranger) p.leave(); else if (!p.duty) p.watch.settle(true, false); if (d.dog) this.dog.load(d.dog); for (const p of this.people) if (HOUSEHOLD.has(p.id) && !this.graves.has(p.id) && p.watch.plan()?.do !== 'round') p.watch.settle(true, false); }
}
