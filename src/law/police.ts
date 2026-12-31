import * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import { audio } from '../core/audio';
import { HUNT, type OfficerSpec } from '../data/law';
import type { PersonSpec } from '../data/people';
import type { Avatar } from '../player/avatar';
import { Person, type Neighbours } from '../people/person';
import type { Law } from './law';
import { Fighter, type Hurt, type Outcome } from '../people/fighter';
import { POLICE_FIRE } from '../data/guns';
/** Who comes instead. */ const RELIEF = ['Dana Whitlock', 'Teo Marsh', 'Ruth Abelard', 'Colm Reardon', 'Ines Vega', 'Paul Sung', 'Gail Norcross', 'Amir Haddad'];

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The ends of the block, where the police walk in from and back out to. */
export const ENDS: [number, number][] = [[-32.8, -6.1], [-32.8, 6.1], [32.8, -6.1], [32.8, 6.1], [-32.8, -38.5], [32.8, -38.5]];
/** Round about: the ends of the block on Larkin Street, and otherwise wherever somebody could walk up from. */
const ways = (N: Neighbours, p: THREE.Vector3): [number, number][] => { if (Math.abs(p.x) < 31 && p.z > -42 && p.z < 14) return [...ENDS]; const L: [number, number][] = []; for (const r of [24, 34]) for (let i = 0; i < 12; i++) { const a = i * .5236 + r, n = N.town.nav.near({ x: p.x + Math.sin(a) * r, y: .15, z: p.z + Math.cos(a) * r }, 3); if (n < 0) continue; const q = N.town.nav.point(n); if (q.y < 1) L.push([q.x, q.z]); } return L; };
const spec = (o: OfficerSpec): PersonSpec => ({ ...o, age: 40, job: 'Police officer', nerve: .95, temper: .35, climbs: true, start: ENDS[0], route: [{ at: ENDS[0] }], cares: ['peg', 'imani', 'gus', 'osei', 'lind', 'quan'], lines: {} as PersonSpec['lines'] });
/** A police officer: goes to where she was last seen, looks round, chases, takes hold, and gives up in the end. */
export class Officer extends Person {
  job: 'off' | 'going' | 'searching' | 'chasing' | 'arresting' | 'leaving' = 'off'; /** 0 to 1 while somebody is being arrested. */ cuffs = 0; sees = false; private notice = 0; private look = 0; private goal2: THREE.Vector3 | null = null; private pause = 0; private radius = 4; private exit = V(); private yell = 0; private from = 0; private lately = 9; private swing = 0; /** Seconds before another try, after somebody tears loose. */ private cool = 0;
  constructor(o: OfficerSpec, av: Avatar, world: RAPIER.World, N: Neighbours) { super(spec(o), av, world, N); this.duty = true; this.met = true; this.name = o.name; this.leaveNow(); }
  private trigger = 0; private burst = 0; private yelled = false; /** Their pistol is somewhere on the ground. */ private dropped = false; private static names = 0;
  /** This one died: next time it is somebody else. */
  replace() { this.f.name = this.name = 'Officer ' + RELIEF[Officer.names++ % RELIEF.length]; (this.spec as { name: string }).name = this.name; this.leaveNow(); }
  /** Gun out, and used, once it has come to that. Returns true while standing still to do it. */
  private guns(dt: number): boolean {
    const L = this.law, P = this.N.player, f = this.f, b = this.body, d = f.dist(P); if (this.sees && L.gunOut() && !L.armed) { L.armed = true; if (!L.level) L.commit('gunman', P.chest); }
    const go = !this.dropped && (L.armed || L.level >= POLICE_FIRE.level + 1) && L.level > 0 && this.sees && !P.down && !P.heldBy && d > (L.gunOut() ? 1.6 : POLICE_FIRE.near) && d < POLICE_FIRE.far && b.mode === 'ground' && !Fighter.peace(P.body.pos) && !Fighter.peace(b.pos); if (!go) { if (this.aimAt && (this.trigger -= dt) < -1.2) { this.aimAt = null; this.carry(null); } return false; }
    if (!this.aimAt) { this.carry('pistol'); audio.play('cock', b.pos, .8); this.trigger = 1.5; this.burst = 0; if (!this.yelled) { this.yelled = true; this.say('drop', true); this.trigger = 2.3; } } this.aimAt = P.chest; f.square(f.bearing(P), .3); f.guard = false; b.fists = false;
    if (this.burst < 0) { this.burst += dt; return false; } if ((this.trigger -= dt) <= 0) { this.N.shoot(this, this.aimAt.clone()); this.trigger = POLICE_FIRE.wait[0] * .55 + this.N.rnd() * POLICE_FIRE.wait[1] * .5; if (++this.burst >= 3) { this.burst = -1.6; this.trigger = .5; } } return d < 14 || this.burst > 0;
  }
  protected hurt(h: Hurt, o: Outcome) { if (this.carried && o === 'down') { this.dropped = true; this.aimAt = null; } super.hurt(h, o); }
  private get law() { return this.N.town.law; }
  get mood(): string { return this.away ? 'not here' : this.f.down || this.f.heldBy || this.state === 'fighting' ? super.mood : this.job; }
  acts() { return this.away || this.job === 'chasing' || this.job === 'arresting' ? [] : super.acts(); }
  leaveNow() { this.away = true; this.carry(null); this.aimAt = null; this.dropped = this.yelled = false; this.deadFor = 0; this.job = 'off'; this.f.let(); this.f.heldBy?.let(); this.f.place(0, -40, 0, 0); this.body.collider.setEnabled(false); this.av.root.visible = this.av.blob.visible = false; this.state = 'walking'; this.foe = null; this.cuffs = 0; }
  arrive(at: [number, number]) { this.away = false; this.f.health = this.f.max; this.f.place(at[0], .2, at[1], at[0] < 0 ? Math.PI / 2 : -Math.PI / 2); this.job = 'going'; this.notice = 0; this.radius = 4; this.goal2 = null; this.anger = this.fear = 0; this.state = 'walking'; this.foe = null; audio.by = this.id; audio.play('squawk', this.body.pos, .9); audio.by = ''; this.say('arrive', true); }
  private perceive(dt: number) {
    const L = this.law, P = this.N.player, b = this.body, eye = V(b.pos.x, b.pos.y + 1.6, b.pos.z), v = L.sight(eye, b.yaw, 1.1), wanted = L.known || L.place === 'trespass' || (L.place === 'prowl' && this.N.town.law.night) || this.job === 'chasing', rate = wanted ? 2.6 : P.dist(this.f) < 5 ? .5 : .1; if (v > 0) this.notice = Math.min(1.4, this.notice + (.12 + v) * rate * dt); else this.notice = Math.max(0, this.notice - dt * .35); this.sees = v > 0 && this.notice >= 1; if (v > 0) L.seen = Math.max(L.seen, Math.min(1, this.notice)); if (this.sees) L.spot();
  }
  protected mind(dt: number) {
    const L = this.law, P = this.N.player, b = this.body, f = this.f; if (this.away) return true; this.look -= dt; if (this.look <= 0) { this.perceive(.1 - this.look); this.look = .1; } this.yell -= dt; this.lately = this.sees ? 0 : this.lately + dt; b.pace = this.spec.pace * (L.level >= 3 ? 1.06 : 1);
    if (!L.level && this.job !== 'leaving') { this.job = 'leaving'; this.state = 'walking'; this.foe = null; f.aim = null; f.let(); this.cuffs = 0; this.say('leave', true); const e = ways(this.N, b.pos).sort((p, q) => Math.hypot(p[0] - b.pos.x, p[1] - b.pos.z) - Math.hypot(q[0] - b.pos.x, q[1] - b.pos.z) - (Math.hypot(p[0] - P.body.pos.x, p[1] - P.body.pos.z) - Math.hypot(q[0] - P.body.pos.x, q[1] - P.body.pos.z)) * .8)[0] ?? ENDS[0]; this.exit.set(e[0], .15, e[1]); }
    if (this.job === 'leaving') { if (this.travel(this.exit, false, .8) || this.lost) { const d = f.dist(P); if (d > 24 || !L.spotClear(P.chest, f.chest)) this.leaveNow(); else f.square(f.bearing(P), .3); } return true; }
    this.cool = Math.max(0, this.cool - dt); if (f.holds === P) return this.arrest(dt); if (this.cuffs > 0) this.cool = 1.9; this.cuffs = 0;
    // Knocked down, or worn out on the ground: that is an arrest too.
    if ((this.sees || this.lately < 2) && (P.down || P.cold)) { this.job = 'chasing'; this.state = 'walking'; if (P.rag && this.travel(P.body.pos, true, 1)) { f.square(f.bearing(P), .3); this.swing += dt; if (this.swing > (P.cold ? 1 : 2)) { this.swing = 0; this.N.arrested(this); } } return true; } this.swing = 0;
    if (this.guns(dt)) { if (this.state === 'fighting') this.state = 'walking'; this.job = 'chasing'; return true; }
    if (this.state === 'fighting') { if (this.lately > 4) { this.state = 'walking'; this.foe = null; f.aim = null; } else { if (f.dist(P) < 1.35 && f.ready && !f.busy && !P.guard && !P.busy && this.N.rnd() < dt * 1.3) this.take(); return false; } }
    if (this.state === 'fleeing' || this.state === 'wary' || this.state === 'watching') this.state = 'walking'; if (this.state === 'talking') return false;
    if (this.sees || (this.job === 'chasing' && this.lately < 1.6)) {
      if (this.job !== 'chasing') { this.job = 'chasing'; this.say('stop', true); audio.play('squawk', b.pos, .5); this.yell = 5; this.from = 0; } this.goal2 = null; this.radius = 3; this.from += dt; const d = f.dist(P), up = P.body.pos.y - b.pos.y;
      if (this.yell <= 0) { this.yell = 6 + this.N.rnd() * 4; this.say(up > 1.8 ? 'down' : 'chase'); } if (d < 1.25 && Math.abs(up) < .9) { f.square(f.bearing(P), .3); this.take(); return true; } f.aim = null;
      if (this.sees && !this.chase(P) && !this.travel(this.spotFor(P.body.pos), true, .8)) { if (f.dist(P) < 7 && up > 1.8) f.square(f.bearing(P), .3); } else if (!this.sees && !this.chase(P)) this.travel(L.last ?? P.body.pos, true, .6); return true;
    }
    if (this.job === 'chasing') { this.job = 'searching'; this.say('lost', true); this.goal2 = L.last?.clone() ?? null; this.pause = 0; }
    if (this.job === 'going') { const to = this.spotFor(L.last ?? V(2.35, .15, -6)); if (this.travel(to, this.f.dist(P) > 8, 2.2) || this.lost) { this.job = 'searching'; this.pause = 2; this.radius = 4; } return true; }
    // Looking round, wider and wider.
    if (this.pause > 0) { this.pause -= dt; if (!this.av.acting) this.av.gesture('look'); f.square(b.yaw + Math.sin(this.pause * 2.1) * dt * 3.2, .1); return true; }
    if (!this.goal2) { const c = this.spotFor(L.last ?? b.pos); const spots = this.N.hides().filter(h => h.at.distanceTo(c) < this.radius + 3 && !this.checked.has(h.id)); if (spots.length && this.N.rnd() < .45) { const h = spots[0]; this.checked.set(h.id, 1); this.goal2 = h.at.clone(); this.opening = h.id; } else this.goal2 = this.N.town.nav.around(c, this.radius, this.N.rnd); this.radius = Math.min(18, this.radius + 1.6); if (this.N.rnd() < .3) this.say('search'); if (!this.goal2) { this.pause = 1; return true; } }
    if (this.travel(this.goal2, false, .7) || this.lost) { this.goal2 = null; this.pause = 1.6 + this.N.rnd() * 1.6; if (this.opening) { const id = this.opening; this.opening = null; if (this.N.search(id)) { this.say('found', true); L.spot(); this.notice = 1.4; this.sees = true; } } if (this.checked.size > 1) this.checked.clear(); } return true;
  }
  /** Where to stand for a place nobody can walk to, such as a roof: outside, below it, where it can be seen. */
  private below(p: THREE.Vector3) { const N = this.N.town.nav; if (N.near(p, 1.8) >= 0) return p; let best: THREE.Vector3 | null = null, score = 99; for (const r of [4, 6.5, 9]) for (let i = 0; i < 12; i++) { const a = i * .5236, n = N.near(V(p.x + Math.sin(a) * r, .15, p.z + Math.cos(a) * r), 1.5); if (n < 0) continue; const q = N.point(n); if (q.y > .8) continue; const k = q.distanceTo(this.body.pos) * .15 + r * .3 + (this.law.spotClear(q.clone().setY(q.y + 1.6), p.clone().setY(p.y + 1.3)) ? 0 : 8); if (k < score) { score = k; best = q; } } return best ?? p; }
  private checked = new Map<string, number>(); private opening: string | null = null;
  private asked = V(0, -99, 0); private stood = V(); private spotFor(p: THREE.Vector3) { if (this.asked.distanceTo(p) > .5) { this.asked.copy(p); this.stood.copy(this.below(p)); } return this.stood; }
  private take() { const P = this.N.player; if (this.cool > 0) return; if (P.body.mode === 'sit') P.body.stand(); if (P.body.mode !== 'ground') return; if (this.f.grab(P)) { this.job = 'arresting'; this.cuffs = 0; this.say('grab', true); } else if (P.guard && this.f.ready) this.f.start('shove', .9); }
  private arrest(dt: number) { this.job = 'arresting'; this.state = 'walking'; this.f.square(this.body.yaw, .1); this.cuffs += dt / 3.4; this.law.spot(); if (this.cuffs >= 1) { this.cuffs = 0; this.N.arrested(this); } return true; }
  /** Told where she is by somebody pointing, or by the noise she makes. */
  heard(at: THREE.Vector3) { if (this.away || this.job === 'chasing' || this.job === 'arresting' || !this.law.level || this.job === 'leaving') return; this.goal2 = at.clone(); this.pause = 0; this.job = 'searching'; if (this.law.last) this.law.last.copy(at); }
  after(dt: number) { this.throwSoon = 0; if (!this.away) super.after(dt); }
}
/** Decides who is sent, when, and from which end of the block. */
export class Dispatch {
  private wait = 0; private sent = 0; constructor(public officers: Officer[], private law: Law, private N: Neighbours, private looking: (p: THREE.Vector3) => boolean) {
    for (const o of officers) law.ears.push({ id: o.id, ear: () => o.f.chest, keen: 1, hear: n => { if (n.by || n.k < 1.1) return; o.heard(n.at); } });
  }
  /** On wheels: leave it to the cars. */ rolling: () => boolean = () => false;
  report(was: number) { if (!was) { this.wait = 9; this.sent = 0; } }
  step(dt: number) {
    const L = this.law, here = this.officers.filter(o => !o.away && !o.f.dead); L.onScene = here.filter(o => o.job !== 'leaving').length; if (!L.level || this.rolling()) return; this.wait -= dt; if (this.wait > 0 || L.onScene >= HUNT[L.level].men) return; const o = here.find(o => o.job === 'leaving' && !o.f.down) ?? this.officers.find(o => o.away); if (!o) return; if (!o.away) { o.job = 'going'; this.wait = 5; return; }
    const P = this.N.player.body.pos, ends = ways(this.N, P).map(e => ({ e, d: Math.hypot(e[0] - P.x, e[1] - P.z), hid: !this.looking(V(e[0], 1.2, e[1])) })).filter(x => x.d > 14 && (x.hid || x.d > 40)).sort((a, b) => +b.hid - +a.hid || a.d - b.d); const pick = ends[this.sent % Math.max(1, Math.min(2, ends.length))]; if (!pick) { this.wait = .5; return; } o.arrive(pick.e); this.sent++; /* The worse it is, the sooner the next one is there. */ this.wait = [5, 5, 4.5, 3.5, 2.2, 1.2][L.level];
  }
  clear() { for (const o of this.officers) o.leaveNow(); this.wait = 0; }
}
