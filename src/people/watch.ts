import * as THREE from 'three';
import { audio } from '../core/audio';
import { ALARMING, HOUSEHOLD } from '../data/law';
import { PLANS, SPOTS, WAYS, type Plan } from '../data/plans';
import { VENUES } from '../data/venues';
import { LAMPS } from '../data/things';
import type { Crime, Law, Noise } from '../law/law';
import type { Alarm } from '../law/alarm';
import type { Nav } from '../world/nav';
import type { Door } from '../world/door';
import type { Things } from '../things/things';
import type { Clock } from '../world/clock';
import type { Person } from './person';

/** Who looks after which place. */
const KEEPS: Record<string, string> = Object.fromEntries(VENUES.flatMap(v => v.keepers.map(k => [k, v.id])));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const DOING = { talk: 'chatting', phone: 'on the phone', sweep: 'sweeping', read: 'reading', drink: 'having a drink', play: 'playing', look: 'waiting', tend: 'minding the cart', sit: 'sitting' };
/** What people need to know about the world around them. */
export interface Town { nav: Nav; law: Law; alarm: Alarm; doors: Door[]; things: Things; clock: Clock; }
interface Job { at: THREE.Vector3; do: () => void; near?: number; }
export type Watching = 'free' | 'errand' | 'rest' | 'checking' | 'warning' | 'calling';
/**
 * The half of somebody's mind that is not about fists: what they are doing at this hour, what they hear, what they see, and
 * when they pick up the phone.
 */
export class Watch {
  mode: Watching = 'free'; asleep = false; stir = 0; notice = 0; sees = false; /** Crimes they know of and have not reported yet. */ knows: Crime[] = []; look: string | null = null; lastSaw: THREE.Vector3 | null = null; stage: Plan | null = null; spot: THREE.Vector3 | null = null; called = false; id: string; home: boolean;
  private jobs: Job[] = []; private t = 0; private gap = 0; private tick = 0; private looked = 0; private first = true; private lit: string[] = []; private keep = 0; private mumbled = false; private warned = 0; vis = 0;
  constructor(private p: Person, private w: Town) { this.id = p.id; this.home = HOUSEHOLD.has(p.id); this.tick = (p.id.length * .037) % .12; w.law.ears.push({ id: p.id, ear: () => this.eye, keen: 1, hear: n => this.hear(n) }); }
  get eye() { const b = this.p.body; return V(b.pos.x, b.pos.y + (b.mode === 'sit' ? (b.seat?.lie ? .75 : 1.15) : b.stance === 'stand' ? 1.55 : .9), b.pos.z); }
  get mood() { return this.asleep ? 'asleep' : this.mode === 'rest' && this.home && this.stage?.do !== 'sit' ? 'at home' : this.mode === 'errand' ? 'busy at home' : this.p.tag ? 'walking with you' : this.stage && this.stage.do !== 'round' && this.stage.act ? DOING[this.stage.act] : this.mode === 'checking' ? 'looking into a noise' : this.mode === 'calling' ? 'calling the police' : this.mode === 'warning' ? 'telling you to leave' : null; }
  private get able() { const f = this.p.f; return !f.down && !f.cold && !this.p.away; }
  /** Somewhere to be that is not in the day's plan: how strangers cross the block. */ trip: Plan | null = null; private act = 0; private spotted = 0; private shift = 0;
  /** Standing or sitting still with nothing pressing. */
  get idle() { return this.able && !this.asleep && (this.mode === 'free' || this.mode === 'rest') && this.p.state === 'walking' && this.p.body.speed < .25 && !this.p.tag; }
  plan() { if (this.trip) return this.trip; const L = PLANS[this.id]; if (!L) return null; const h = this.w.clock.hour; let best = L[L.length - 1]; for (const s of L) if (s.from <= h) best = s; return best; }

  // ---- hearing
  hear(n: Noise) {
    if (!this.able || this.p.duty || HOUSEHOLD.has(n.by) && n.what !== 'shout') return; if (n.by && !['chowder', 'alarm', 'peg', 'imani'].includes(n.by) && !ALARMING.has(n.what)) return; const loud = ALARMING.has(n.what) || (n.what === 'bark' && this.w.law.night), L = this.w.law;
    if (this.asleep) { this.stir += loud ? .38 + (n.k - 1) * .6 : (n.k - 1) * .22; if (this.stir > .45 && !this.mumbled) { this.mumbled = true; this.p.say('stir'); } if (this.stir >= 1) { this.wake(); this.check(n.at); this.p.say('heard', true); } return; }
    if (this.sees || this.mode === 'calling' || this.mode === 'warning' || this.p.busyMind) return; const inside = L.indoors(n.at), mine = this.home && inside && !n.by, quiet = this.mode === 'rest' || L.night; if (!(loud && n.k > 1.05) && !(mine && n.k > (quiet ? 1.2 : 1.6))) return;
    if (this.mode === 'checking' && !loud && this.spot && this.spot.distanceTo(n.at) < 3) { this.spot.copy(n.at); return; } if (!this.home && !loud) return; this.p.say('heard'); this.check(n.at);
  }
  check(at: THREE.Vector3) { this.mode = 'checking'; this.spot = at.clone(); this.t = 0; this.looked = 0; this.first = true; }
  wake() { this.asleep = false; this.stir = 0; this.mumbled = false; if (this.p.body.mode === 'sit') this.p.body.stand(); if (this.mode === 'rest') this.mode = 'free'; }

  // ---- seeing
  /** A crime was just done. Did they see it? */
  saw(c: Crime, sure = false): boolean {
    if ((sure ? this.p.f.cold || this.p.away : !this.able) || this.asleep || this.knows.includes(c) || c.reported || this.p.duty) return false; if (!sure) { const b = this.p.body, v = this.w.law.sight(this.eye, b.yaw); if (v < .12 && !(this.sees && v > 0)) return false; } if (this.quiet && !(sure && c.victim === this.id && c.kind !== 'threat')) return true; this.look = this.w.law.clothes(); this.lastSaw = this.p.N.player.body.pos.clone(); this.knows.push(c); if (c.kind !== 'assault' && c.kind !== 'knockout' && this.mode !== 'calling' && !this.p.busyMind) { this.shout(); } return true;
  }
  /** Has been paid, or frightened, into seeing nothing. */
  get quiet() { return this.p.heart.hush > this.w.clock.time; }
  private shout() { const b = this.p.body; if (this.p.say('intruder')) this.w.law.sound('shout', this.eye, 24, this.id); void b; }
  private perceive(dt: number) {
    const L = this.w.law, b = this.p.body, v = this.vis = L.sight(this.eye, b.yaw); if (v > 0) this.notice = Math.min(1.3, this.notice + (.1 + v) * dt * 1.7); else this.notice = Math.max(0, this.notice - dt * .3); this.sees = v > 0 && this.notice >= 1; const place = L.place;
    if (v > 0 && (place || L.level)) L.seen = Math.max(L.seen, Math.min(1, this.notice)); if (this.home) this.signs(); if (!this.sees) return; this.lastSaw = this.p.N.player.body.pos.clone(); if (this.p.busyMind || this.quiet) return;
    if (this.called && L.level && this.gap <= 0 && this.mode !== 'calling') { this.look = L.clothes(); this.call(); return; }
    const shop = L.shop(), mine = shop ? KEEPS[this.id] === shop : this.home;
    if (place && (mine || place === 'prowl') && this.mode !== 'warning' && this.mode !== 'calling' && this.gap <= 0) {
      if ((L.night && this.home) || this.warned > 2 || this.knows.length) { L.commit(place, this.p.N.player.body.pos); this.saw(L.crimes.find(c => c.kind === place && !c.reported)!, true); this.shout(); this.call(); }
      else { this.mode = 'warning'; this.t = 0; this.warned++; this.p.say(place === 'prowl' ? 'seen' : 'out', true); if (b.mode === 'sit') b.stand(); }
    }
  }
  /** Broken glass and forced doors speak for themselves. */
  private signs() { const L = this.w.law, b = this.p.body; if (this.mode === 'calling' || this.mode === 'warning' || this.p.busyMind) return; for (const t of L.traces) if (!t.found && t.at.distanceTo(b.pos) < 5.5 && L.spotClear(this.eye, t.at.clone().add(b.pos.clone().sub(t.at).setY(0).normalize().multiplyScalar(.35)))) { t.found = true; this.p.say('broken', true); this.knows.push(L.commit('found', t.at)); this.lastSaw ??= t.at.clone(); this.gap = 0; } }
  call() { if (this.mode === 'calling') return; if (this.asleep) this.wake(); else if (this.p.body.mode === 'sit') this.p.body.stand(); this.mode = 'calling'; this.t = 0; this.first = true; }

  // ---- doing
  private errands(list: Job[]) { this.jobs = list; this.mode = list.length ? 'errand' : 'free'; this.t = 0; }
  private inside(d: Door): THREE.Vector3 { const s = d.spec, c = d.centre, k = -(s.out ?? 1) * .75; return s.axis === 'x' ? V(c.x, s.y0, c.z + k) : V(c.x + k, s.y0, c.z); }
  private outer() { return this.w.doors.filter(d => d.spec.out && d.spec.id.startsWith('larkin14')); }
  private lamp(id: string, on: boolean) { const T = this.w.things; for (const k of T.knobs) if ((k.def.kind === 'light' || k.def.kind === 'lamp') && k.host.placed.lights === id && k.on !== on) { k.flip(); return; } }
  private tv(on: boolean) { for (const k of this.w.things.knobs) if (k.def.kind === 'tv' && k.on !== on) k.flip(); }
  private lampAt(id: string) { const T = this.w.things; return T.knobs.find(k => (k.def.kind === 'light') && k.host.placed.lights === id)?.at ?? null; }
  /** The chores that go with moving from one part of the day to the next. */
  private chores(to: Plan): Job[] {
    const L: Job[] = [], W = this.w, lock = (d: Door) => ({ at: this.inside(d), do: () => { if (d.open) d.toggle(); if (!d.locked && !d.forced) { d.locked = true; audio.play('lock', d.handleAt(), .7); } W.things.saveSoon(); } }), light = (id: string, on: boolean) => { const at = this.lampAt(id); if (at) L.push({ at, do: () => this.lamp(id, on) }); };
    if (to.do === 'seat') { for (const id of to.lamps ?? []) light(id, true); if (to.tv) L.push({ at: V(-3.1, 1.05, -15.3), do: () => this.tv(true) }); }
    if (to.do === 'bed' && this.id === 'peg') { L.push({ at: V(-3.1, 1.05, -15.3), do: () => this.tv(false) }); light('living', false); for (const d of this.outer().filter(d => d.spec.y0 < 2).reverse()) L.push(lock(d)); L.push({ at: V(2.1, 1.05, -12.75), do: () => { audio.play('keys', W.alarm.at, .7); W.alarm.arm(true); } }); light('hall', false); for (const d of this.outer().filter(d => d.spec.y0 > 2)) L.push(lock(d)); }
    if (to.do === 'bed' && this.id === 'imani') light('kitchen', false);
    if (to.do === 'round' && this.id === 'peg') { const f = this.outer().find(d => d.spec.id.endsWith('front'))!; if (W.law.indoors(this.p.body.pos)) L.push({ at: V(2.1, 1.05, -12.75), do: () => { if (W.alarm.on) { audio.play('keys', W.alarm.at, .7); W.alarm.arm(false); } } }, { at: this.inside(f), do: () => { f.locked = false; } }); }
    return L;
  }
  private seat() { const s = this.stage; if (!s?.at) return null; const t = this.w.things.map.get(s.at); if (!t || !t.kind.seats || (t.item && t.where !== 'world')) return null; const k = t.kind.seats[s.seat ?? 0] ?? t.kind.seats[0], at = t.root.localToWorld(V(...k.at).sub(t.item ? V(0, t.ext.y, 0) : V())), yaw = new THREE.Euler().setFromQuaternion(t.root.quaternion, 'YXZ').y + k.yaw, pp = this.p.N.player.body; if (pp.mode === 'sit' && pp.seat && pp.seat.at.distanceTo(at) < .5) return null; if (this.p.N.people.some(q => q !== this.p && !q.away && q.body.mode === 'sit' && q.body.seat && q.body.seat.at.distanceTo(at) < .3)) return null; return { at, yaw, lie: !!k.lie }; }
  /** Jump straight to where they would be at this hour, for when time has passed without anybody watching. */
  settle(quiet = false, work = true) {
    const s = this.plan(); if (!s) return; if (s.do === 'gone') { this.stage = s; this.p.leave(); return; } if (this.p.away) this.p.arrive(WAYS.nw); if (!this.able) return; this.p.idleHands(); const was = quiet ? audio.heard : null; if (quiet) audio.heard = () => {}; this.stage = s; this.jobs = []; this.mode = 'free'; this.asleep = false; this.stir = this.notice = 0; this.sees = false; const list = this.chores(s); if (work) for (const j of list) j.do(); const p = this.p;
    if (s.do === 'round') { if (this.id === 'peg' && work) { this.w.alarm.arm(false); const f = this.outer().find(d => d.spec.id.endsWith('front')); if (f) f.locked = false; } if (this.w.law.indoors(p.body.pos) || Math.abs(p.body.pos.x) > 34 || !this.home) p.f.place(p.spec.start[0], .4, p.spec.start[1], 0); } else if (s.do === 'be') { const q = SPOTS[s.at!]; p.f.place(q[0], .2, q[1], q[2] * Math.PI / 180); } else { const k = this.seat(), at = k?.at ?? V(2.3, 1.05, -14), n = this.w.nav.near(at, 3); const q = n >= 0 ? this.w.nav.point(n) : at; p.f.place(q.x, q.y + .02, q.z, 0); p.body.mode = 'ground'; if (k) { p.body.sit(k.at, k.yaw, k.lie); this.mode = 'rest'; this.asleep = k.lie; this.t = 9; } } if (was) audio.heard = was;
  }
  /** Returns true when it has decided what the body does this step. */
  step(dt: number): boolean {
    const p = this.p, b = p.body, L = this.w.law; this.gap = Math.max(0, this.gap - dt); this.stir = Math.max(0, this.stir - dt * .035); if (this.stir < .2) this.mumbled = false; this.warned = Math.max(0, this.warned - dt / 40); if (this.asleep) { this.notice = 0; this.sees = false; } else if ((this.tick += dt) > .12) { this.perceive(this.tick); this.tick = 0; }
    this.knows = this.knows.filter(c => !c.reported); if (p.state === 'fighting' || p.state === 'fleeing') { if (this.mode !== 'free' && this.mode !== 'calling') this.mode = 'free'; if (this.mode === 'calling') this.mode = 'free'; this.jobs = []; this.asleep = false; this.stage = this.stage?.do === 'round' ? this.stage : null; return false; } if (p.state === 'talking') return false;
    const me = p.N.player, d = p.f.dist(me), brave = p.spec.nerve > .6; if (this.knows.length && this.mode !== 'calling' && this.gap <= 0 && (p.state !== 'watching' || p.waitedFor > 1.4) && (d > 3 || brave || !this.sees)) this.call(); if ((p.state === 'watching' || p.state === 'wary') && this.mode !== 'calling') return false;
    switch (this.mode) {
      case 'calling': {
        if (b.mode === 'sit') { b.stand(); return true; } if (d < 2.6 && this.sees && !brave && !me.down) { p.scare(me); return false; } if (this.first) { this.first = false; p.say(this.called && L.level ? 'still' : 'call', true); p.phone(true); } if (this.sees) p.f.square(p.f.bearing(me), .3); this.t += dt; if (this.t < 5) return true; p.phone(false); p.state = 'walking'; p.foe = null; L.report(this.knows.length ? this.knows : this.called ? [] : [L.commit('found', b.pos)], this.lastSaw ?? this.spot ?? b.pos, this.look); this.look = this.lastSaw = null; this.knows = []; this.called = true; this.gap = 20; this.mode = 'free'; this.stage = null; this.keep = 14; return true; }
      case 'warning': {
        const at = L.place; this.t += dt; if (this.sees || d < 5) p.f.square(p.f.bearing(me), .3); if (!at) { p.say('left', true); this.mode = 'free'; this.gap = 2; return true; } if (this.t > 5 && this.t - dt <= 5 && at === 'trespass') p.say('last', true); if (this.t > 9.5) { const c = L.commit(at, me.body.pos); this.look ??= L.clothes(); this.lastSaw = me.body.pos.clone(); if (!this.knows.includes(c)) this.knows.push(c); this.call(); return true; } if (at === 'trespass' && d > 2.6) p.travel(me.body.pos, false, 2.3); return true; }
      case 'checking': {
        if (this.home) this.lighten();
        if (this.looked > 0) { this.looked -= dt; p.f.square(b.yaw + Math.sin(this.looked * 1.6) * dt * 3, .1); if (this.looked <= 0) { const q = this.first && this.w.nav.around(this.spot!, 4.5, p.N.rnd); if (q && this.home) { this.first = false; this.spot = q; this.looked = 0; this.t = 0; } else { p.say('nothing'); this.mode = 'free'; this.stage = null; } } return true; }
        this.t += dt; if (p.travel(this.spot!, p.spec.nerve > .5 && this.first, this.home ? 1.1 : 6) || p.lost || this.t > 30) { this.looked = 3.6; if (this.first) p.say('check', true); p.av.gesture('look'); } return true; }
      case 'errand': {
        const j = this.jobs[0]; if (!j) { this.mode = 'free'; return true; } this.t += dt; if (p.travel(j.at, false, j.near ?? .75) || this.t > 45 || (p.lost && this.t > 6)) { p.f.square(Math.atan2(j.at.x - b.pos.x, j.at.z - b.pos.z), .4); p.av.touch('Right', j.at.clone().setY(j.at.y < b.pos.y + .3 ? b.pos.y + 1.1 : j.at.y), .6); j.do(); this.jobs.shift(); this.t = 0; this.keep = .7; } return true; }
      case 'rest': { if (b.mode !== 'sit') { this.mode = 'free'; return true; } this.t += dt; if (b.seat?.lie && this.t > 5) this.asleep = true; const s = this.plan(); if (s !== this.stage) { this.wake(); this.p.idleHands(); } else if (!b.seat?.lie) this.pastime(dt, s!); return true; }
    }
    if (this.keep > 0) { this.keep -= dt; return true; }
    if (p.tag) return this.along(dt); const s = this.plan(); if (!s) return false; if (s !== this.stage) { this.stage = s; p.idleHands(); this.shift = 0; this.errands(this.chores(s)); return true; } if (s.do === 'round') return false;
    if (s.do === 'gone') { const w = WAYS[s.way ?? 'nw']; this.t += dt; if ((p.travel(V(w[0], .146, w[1]), false, 1.2) && (s.way !== 'se' || !p.N.watched(b.pos))) || (p.lost && this.t > 12 && !p.N.watched(b.pos))) p.leave(); return true; }
    if (s.do === 'be') { const q = SPOTS[s.at!], to = V(q[0] + this.shift, .15, q[1]); if (Math.hypot(to.x - b.pos.x, to.z - b.pos.z) > (this.spotted ? .7 : .4)) { this.spotted = 0; if (p.travel(to, false, .4)) this.spotted = 1; return true; } this.spotted = 1; if (!p.chat) p.f.square(q[2] * Math.PI / 180, .2); this.pastime(dt, s); return true; }
    const k = this.seat(); if (!k) return true; if (p.travel(k.at, false, .9) || p.lost) { b.sit(k.at, k.yaw, k.lie); this.mode = 'rest'; this.t = 0; audio.play('cloth', b.pos); for (const id of this.lit) this.lamp(id, false); this.lit = []; } return true;
  }
  /** Small things people do with their hands while they stand or sit about. */
  private pastime(dt: number, s: Plan) {
    const p = this.p, a = s.act; if (!a || p.chat) return; const L = p.N, props = { read: 'crossword', drink: 'coffeeCup', sweep: 'broom' } as Record<string, string>; if (props[a]) p.carry(props[a]); if (a === 'play' && L.facts.has('uke')) p.carry('ukulele'); if ((this.act -= dt) > 0) return; const r = L.rnd(); this.act = 5 + r * 4;
    if (a === 'phone') { p.phone(true); this.act = 5; if (r < .4) p.say('phone'); this.act = 7 + r * 12; } else if (a === 'sweep') { audio.by = p.id; audio.play('cloth', p.body.pos, .3); audio.by = ''; this.act = 2.6; if (r < .08) this.shift = (L.rnd() - .5) * 3.4; } else if (a === 'drink') { p.av.touch('Right', 'mouth', 1.2); audio.by = p.id; audio.play('drink', p.body.pos, .3); audio.by = ''; this.act = 8 + r * 6; } else if (a === 'play') { if (L.facts.has('uke')) { audio.by = p.id; audio.play('strum', p.f.chest, .7); audio.by = ''; p.av.touch('Right', 'chest', .4); this.act = [.6, .6, 1.2, .6, 2.4][Math.floor(r * 5)]; } else { p.say('sing'); this.act = 26 + r * 40; } } else if (a !== 'read' && !p.av.acting && p.body.mode !== 'sit') p.av.gesture('look');
  }
  /** Walking with the player, because they were asked to or made to. */
  private along(dt: number) {
    const p = this.p, me = p.N.player, d = p.f.dist(me), T = p.tag!; T.left -= dt; const inside = this.w.law.indoors(me.body.pos) && !this.home; if (T.left <= 0 || inside || this.w.law.level > 1 || me.body.pos.y > 2.4) { p.tag = null; p.say(T.left <= 0 ? 'busy' : 'stop', true); this.stage = null; return true; }
    if (d > 2.4) p.travel(me.body.pos, d > 5.5, 1.9); else p.f.square(p.f.bearing(me), .2); return true;
  }
  /** Lights on as they go through dark rooms. */
  private lighten() { if (this.w.clock.dark < .5) return; const q = this.p.body.pos; for (const [id, l] of Object.entries(LAMPS)) { const r = l.room; if (id === 'porch' || !(q.x > r[0] && q.y + 1 > r[1] && q.z > r[2] && q.x < r[3] && q.y + 1 < r[4] && q.z < r[5])) continue; const k = this.w.things.knobs.find(k => k.def.kind === 'light' && k.host.placed.lights === id); if (k && !k.on && !this.lit.includes(id)) { this.lit.push(id); this.lamp(id, true); } } }
  save() { return { m: this.mode === 'rest' ? 1 : 0, s: +this.asleep, c: +this.called }; }
}
