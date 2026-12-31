import * as THREE from 'three';
import { RAPIER, G, groups, SOLID } from '../core/physics';
import { audio } from '../core/audio';
import type { Keys } from '../core/input';
import type { Avatar } from '../player/avatar';
import { Player } from '../player/player';
import type { Door } from '../world/door';
import type { Mood, PersonSpec } from '../data/people';
import { Fighter, type Hurt, type Outcome } from './fighter';
import type { Act, Target } from '../things/types';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), SIGHT = groups(0xffff, G.WORLD | G.DOOR);
export type State = 'walking' | 'talking' | 'watching' | 'fighting' | 'fleeing' | 'wary';
/** Somebody's decisions, pressed as keys on the same body the player has. */
class Will implements Keys { down = new Set<string>(); hits = new Set<string>(); yaw = 0; take(c: string) { return this.hits.delete(c); } held(...c: string[]) { return c.some(k => this.down.has(k)); } clear() { this.down.clear(); this.hits.clear(); } }
/** The corners of the block people run to and between. */
const CORNERS: [number, number][] = [[-31, -6.1], [-31, 6.1], [31, -6.1], [31, 6.1], [0, 6.1], [-16, 0], [16, 0]];
/** What the people in charge can do for each person. */
export interface Neighbours { all: Fighter[]; player: Fighter; people: Person[]; doors: Door[]; say: (p: Person, text: string) => void; trail: THREE.Vector3[]; rnd: () => number; mark: () => void; }

export class Person implements Target {
  f: Fighter; body: Player; will = new Will(); state: State = 'walking'; /** 0 to 1. */ anger = 0; fear = 0; foe: Fighter | null = null; met = false;
  name: string; id: string; at = V(); size = .4; private stop = 0; private waited = 0; private t = 0; private think = 0; private beat = 0; private side = 1; private lost = 0; private stuck = 0; private last = V(); private turn = 0; private refuge: [number, number] | null = null; private said = new Map<Mood, number>(); private hush = 0; private bored = 0; private talk = 0; private grabbedFor = 0; private boldness = 0;
  constructor(public spec: PersonSpec, public av: Avatar, world: RAPIER.World, private N: Neighbours) {
    this.id = spec.id; this.name = 'Somebody'; this.body = new Player(world, G.PERSON); this.f = new Fighter(spec.id, spec.name, this.body, av, world, spec.health, spec.strength, spec.size); this.body.teleport(spec.start[0], .4, spec.start[1], 0);
    this.f.others = () => N.all.filter(o => o !== this.f); this.f.suffered = (h, o) => this.hurt(h, o); this.f.rose = () => this.rose(); this.f.landed = (o, r) => { if (r === 'down' && o === this.foe) { this.beat = 1.8; this.say('win'); } };
  }
  own = (h: number) => h === this.body.collider.handle;
  /** How they feel about the player, in a word, for the debug menu. */
  get mood() { const f = this.f; return f.rag ? (f.cold ? 'out cold' : 'knocked down') : f.down ? 'getting up' : f.heldBy ? 'grabbed' : this.state; }
  say(m: Mood, force = false) { if (!force && (this.hush > 0 || (this.said.get(m) ?? -99) > this.t - 9)) return; const L = this.spec.lines[m]; this.said.set(m, this.t); this.hush = 2.4; this.N.say(this, L[Math.floor(this.N.rnd() * L.length)]); }
  acts(): Act[] {
    const f = this.f, P = this.N.player, L: Act[] = []; if (P.holds) return []; if (f.rag) return [{ label: 'Drag', run: () => P.grab(f) }]; if (f.down) return [];
    if (this.state === 'walking' || this.state === 'talking' || this.state === 'watching') L.push({ label: 'Talk', run: () => this.greet() }); return L;
  }
  private greet() { this.say(this.anger + this.fear > .25 ? 'wary' : this.met ? 'again' : 'hello', true); this.met = true; this.name = this.spec.name; this.state = 'talking'; this.talk = 4.2; this.av.gesture('talk'); this.N.mark(); }

  // ---- what happens to them
  private hurt(h: Hurt, o: Outcome) {
    const who = h.from, S = this.spec; if (!who || o === 'miss') return; const hit = h.hurt / this.f.max, mine = this.foe === who || !this.foe; this.anger = Math.min(1, this.anger + ((h.hurt ? .3 : .16) + hit * 2.4) * (.4 + S.temper)); this.fear = Math.min(1, this.fear + ((h.hurt ? .2 : .08) + hit * 2.6) * (1.25 - S.nerve)); this.bored = 0; this.N.mark();
    if (!h.hurt && this.anger < .55) { this.say('shoved'); if (this.state !== 'fighting' && this.state !== 'fleeing') { this.state = 'wary'; this.waited = 0; } if (mine) this.foe = who; return; } if (mine) this.foe = who; this.decide(true);
    // Everybody near enough to see it has something to say about it.
    for (const q of this.N.people) if (q !== this) q.witness(who, this, h.hurt);
  }
  /** Saw somebody get hit. */
  witness(who: Fighter, victim: Person, hurt: number) {
    if (who === this.f || this.f.down || this.foe === who || this.f.dist(victim.f) > 17 || !this.f.sees(victim.f)) return; if (who !== this.N.player && this.spec.cares.includes(who.id)) return;
    if (this.spec.cares.includes(victim.id) && hurt > 0) { this.anger = Math.min(1, this.anger + .5); this.foe = who; if (this.spec.nerve > .6 || this.spec.temper > .7) { this.state = 'fighting'; this.say('defend', true); return; } }
    this.fear = Math.min(1, this.fear + .1 * (1.2 - this.spec.nerve)); if (this.state === 'fighting' || this.state === 'fleeing') return; this.foe = who; this.state = 'watching'; this.waited = 0; this.say('watch');
  }
  private decide(now = false) {
    const f = this.f, S = this.spec, weak = f.health / f.max, before = this.state; const scared = this.fear > .3 + S.nerve * .75 || weak < .34 - S.nerve * .3; if (scared) { this.state = 'fleeing'; if (before !== 'fleeing') this.refuge = null; } else if (this.anger > .42) this.state = 'fighting'; else this.state = 'wary';
    if (before !== this.state || now) this.say(this.state === 'fleeing' ? 'flee' : this.state === 'fighting' ? (before === 'fighting' ? 'hurt' : 'fight') : 'hurt'); if (before !== this.state) { this.lost = 0; this.waited = 0; this.boldness = 0; }
  }
  private rose() { if (!this.foe) return; this.beat = .5; this.f.blow = null; this.decide(); this.say(this.state === 'fleeing' ? 'flee' : 'fight', true); }
  calmDown() { this.anger = this.fear = 0; this.foe = null; this.state = 'walking'; this.f.health = this.f.max; this.f.aim = null; }
  provoke(who: Fighter) { this.anger = 1; this.fear = 0; this.foe = who; this.state = 'fighting'; }

  // ---- moving
  /** Head for a place. Feels ahead and slides round whatever is in the way. */
  private go(to: THREE.Vector3, run: boolean, near = .35): boolean {
    const p = this.body.pos, W = this.will, dx = to.x - p.x, dz = to.z - p.z, L = Math.hypot(dx, dz); if (L < near) { this.stuck = 0; return true; } const want = Math.atan2(dx, dz); let best = want, score = -9; const rise = THREE.MathUtils.clamp((to.y - p.y) / Math.max(1, L), 0, .75);
    for (const o of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3]) { const a = want + o, d = V(Math.sin(a), rise, Math.cos(a)).normalize(), far = Math.min(L, run ? 2.2 : 1.3); let free = far; for (const h of [.45, 1.15]) for (const s of [-.2, .2]) { const r = this.body.probe.ray(p.x + d.z * s, p.y + h, p.z - d.x * s, d, far, SOLID); if (r) free = Math.min(free, r.timeOfImpact); } const k = free / far * 1.5 - Math.abs(o) * .42 + (Math.sign(o) === this.side ? .1 : 0) - Math.abs(wrap(a - W.yaw)) * .06; if (k > score) { score = k; best = a; if (o && Math.sign(o) !== this.side) this.turn = Math.sign(o); } if (!o && free >= far) break; }
    if (this.turn) { this.side = this.turn; this.turn = 0; } W.yaw = best; W.down.add('KeyW'); if (run) W.down.add('ShiftLeft'); return false;
  }
  /** Straight there if the way is clear, or in the footsteps of whoever they are after. */
  private chase(o: Fighter): boolean {
    const p = this.body.pos, q = o.body.pos, T = this.N.trail, open = (t: THREE.Vector3) => { const d = V(t.x - p.x, t.y - p.y, t.z - p.z), L = d.length(); return Math.abs(d.y) < 1.3 && (L < .4 || !this.body.probe.ray(p.x, p.y + .45, p.z, d.divideScalar(L), L - .3, SIGHT)); };
    if (open(q) && Math.abs(q.y - p.y) < .9) { this.lost = 0; this.go(q, this.f.dist(o) > 2.6, .5); return true; } if (o !== this.N.player) return false;
    for (let i = T.length - 1; i >= Math.max(0, T.length - 60); i--) if (open(T[i])) { const t = T[Math.min(T.length - 1, T[i].distanceTo(p) < .7 ? i + 1 : i)], up = t.y - p.y; this.go(t, true, .25); if (up > .8 && Math.hypot(t.x - p.x, t.z - p.z) < 1.6 && this.spec.climbs && this.body.mode === 'ground') this.will.hits.add('Space'); return true; } return false;
  }
  /** Doors in the way get opened. */
  private doorway() { if (this.body.speed > 1.2 || !this.will.held('KeyW')) return; const p = this.body.pos, d = V(Math.sin(this.will.yaw), 0, Math.cos(this.will.yaw)); for (const o of this.N.doors) { if (o.open || o.locked) continue; const h = o.handleAt().sub(p); if (Math.hypot(h.x, h.z) < 1.15 && Math.abs(h.y) < 1.8 && h.setY(0).normalize().dot(d) > .3) { o.toggle(); audio.play('door', p, .8); return; } } }

  // ---- deciding
  step(dt: number) {
    const f = this.f, b = this.body, W = this.will, S = this.spec, r = this.N.rnd; this.t += dt; this.hush = Math.max(0, this.hush - dt); this.beat = Math.max(0, this.beat - dt); W.clear(); this.at.copy(f.chest); this.anger = Math.max(0, this.anger - dt * (this.state === 'fighting' ? .004 : .007)); this.fear = Math.max(0, this.fear - dt * (this.state === 'fleeing' ? .004 : .007)); b.pace = S.pace;
    if (f.down) { this.grabbedFor = 0; return; }
    if (f.heldBy) { this.grabbedFor += dt; f.wriggle(dt * (this.state === 'fleeing' || this.state === 'fighting' ? .42 : .3)); if (this.grabbedFor > .6 && !this.foe) { this.foe = f.heldBy; this.anger += .25 * (.4 + S.temper); this.fear += .2 * (1.2 - S.nerve); this.say('shoved'); } if (f.heldBy) return; this.decide(); } this.grabbedFor = 0;
    const foe = this.foe; switch (this.state) {
      case 'walking': this.stroll(dt); break;
      case 'talking': { f.square(f.bearing(this.N.player), .2); if ((this.talk -= dt) <= 0 || f.dist(this.N.player) > 3.2) { this.state = this.anger + this.fear > .25 ? 'wary' : 'walking'; if (this.state === 'wary') this.foe = this.N.player; } break; }
      case 'watching': case 'wary': {
        if (!foe) { this.state = 'walking'; break; } const d = f.dist(foe); f.square(f.bearing(foe), .2); this.waited += dt; const keep = this.state === 'wary' ? 2.6 : 5; if (d < keep) { const a = f.bearing(foe) + Math.PI; W.yaw = a; W.down.add('KeyW'); }
        if (this.waited > (this.state === 'wary' ? 7 : 6) || d > 14) { this.say('calm'); this.foe = null; this.state = 'walking'; f.aim = null; } break; }
      case 'fleeing': {
        if (!foe) { this.state = 'walking'; break; } const d = f.dist(foe); if (d > 13 || !f.sees(foe)) this.lost += dt; else this.lost = Math.max(0, this.lost - dt * .5); if (this.lost > 6) { this.state = 'wary'; this.waited = 4; break; }
        const p = b.pos, q = foe.body.pos; if (!this.refuge || Math.hypot(this.refuge[0] - p.x, this.refuge[1] - p.z) < 1.5) { let best = -99; for (const c of CORNERS) { const a = Math.hypot(c[0] - q.x, c[1] - q.z), m = Math.hypot(c[0] - p.x, c[1] - p.z); if (m < 2) continue; const past = wrap(Math.atan2(c[0] - p.x, c[1] - p.z) - f.bearing(foe)), k = a - m * .35 - (Math.abs(past) < .9 ? 12 : 0) + r() * 2; if (k > best) { best = k; this.refuge = c; } } }
        if (d < 15 || Math.hypot(this.refuge![0] - p.x, this.refuge![1] - p.z) > 2) this.go(V(this.refuge![0], b.pos.y, this.refuge![1]), true, 1.2); f.aim = null; if (d < 1.1 && f.ready && r() < dt * 2.2) { f.square(f.bearing(foe), .5); f.start('shove'); } if (r() < dt * .16) this.say('flee'); break; }
      case 'fighting': this.fight(dt); break;
    }
    // Not getting anywhere: try the other side, then somewhere else.
    if (W.held('KeyW') && b.mode === 'ground' && f.stun <= 0 && !f.blow) { this.think += dt; if (this.think > .8) { const moved = this.last.distanceTo(b.pos); this.last.copy(b.pos); this.think = 0; if (moved < .22) { this.stuck++; this.side = -this.side; if (this.stuck > 1 && S.climbs && this.state !== 'walking') W.hits.add('Space'); if (this.stuck > 3) { this.stuck = 0; this.refuge = null; if (this.state === 'walking') this.stop = (this.stop + 1) % S.route.length; } } else this.stuck = 0; } } this.doorway();
  }
  private stroll(dt: number) {
    const s = this.spec.route[this.stop], b = this.body, W = this.will, P = this.N.player, near = this.f.dist(P); this.f.aim = null; if (this.spec.jogs) { b.pace = .62; b.stamina = Math.max(b.stamina, .6); }
    if (!this.go(V(s.at[0], b.pos.y, s.at[1]), !!this.spec.jogs)) { if (near < 1 && Math.abs(P.body.pos.y - b.pos.y) < 1 && Math.abs(wrap(this.f.bearing(P) - W.yaw)) < .7 && P.body.speed < .3 && !this.spec.jogs) { W.down.clear(); } return; }
    this.waited += dt; if (s.look !== undefined) this.f.square(s.look * Math.PI / 180, .2); if (this.waited > 1.5 && !this.av.acting && (s.wait ?? 0) > 5 && this.N.rnd() < dt * .3) this.av.gesture('look'); if (this.waited > (s.wait ?? 0)) { this.waited = 0; this.stop = (this.stop + 1) % this.spec.route.length; }
  }
  private fight(dt: number) {
    const f = this.f, foe = this.foe, S = this.spec, W = this.will, r = this.N.rnd; if (!foe) { this.state = 'walking'; return; } const d = f.dist(foe), up = Math.abs(foe.body.pos.y - this.body.pos.y), see = d < 25 && f.sees(foe); this.bored += dt; this.lost = see && up < 1.4 ? 0 : this.lost + dt;
    if (f.health / f.max < .34 - S.nerve * .3) { this.decide(); return; } if (foe.cold || this.lost > 9 || d > 28 || this.bored > 45) { if (foe.cold) { this.say('win'); this.anger *= .4; } else this.say('calm'); this.state = 'wary'; this.waited = foe.cold ? 5 : 3; return; }
    const face = f.bearing(foe); if (foe.down) { f.guard = false; f.square(face, .3); if (d < 1.9) { W.yaw = face + Math.PI; W.down.add('KeyW'); } this.beat = Math.max(this.beat, .5); return; } if (d > 2.4 || up > .9) { f.guard = false; f.aim = null; this.chase(foe); return; }
    f.square(face, .25); if (!f.ready || f.busy) return; const them = foe.blow;
    // Seeing it coming, and doing something about it.
    if (them && !them.done && them.t < .16 && d < 1.7 && foe.others().length && Math.abs(wrap(foe.bearing(f) - foe.body.yaw)) < .8) { if (this.boldness === 0) { this.boldness = r() < S.skill * .85 ? 1 : -1; if (this.boldness > 0) { if (r() < .3 && f.slip(r() < .5 ? 1.5 : -1.5)) return; f.guard = true; this.beat = Math.max(this.beat, .25); } } } else if (!them) this.boldness = 0;
    if (f.guard && this.beat <= 0) f.guard = false;
    if (this.beat > 0 || f.guard) { // Circle, just out of reach.
      const ring = 1.55; if (d < ring - .25) { W.yaw = face + Math.PI + this.side * .4; W.down.add('KeyW'); } else if (d > ring + .3) { W.yaw = face; W.down.add('KeyW'); } else if (!f.guard && this.beat > .25) { W.yaw = face + this.side * 1.57; W.down.add('KeyW'); if (r() < dt * .6) this.side = -this.side; } return; }
    if (d > 1.12) { W.yaw = face; W.down.add('KeyW'); return; }
    const k = r(), slow = .66 + S.skill * .26; if (k < .13 && S.strength > .8 && !foe.guard) { if (f.grab(foe)) { this.beat = .7; this.throwSoon = .75; return; } } if (k < .3 && foe.guard) f.start('shove', .9); else if (k < .36 + (1 - S.skill) * .25) { f.start('heavy', slow); this.beat = 1.2 - S.skill * .5; } else if (k < .5) { f.start('kick', slow); this.beat = 1.1 - S.skill * .4; } else { f.start('jab', slow); if (r() < S.skill) { f.punch(); this.follow = r() < S.skill ? 2 : 1; } this.beat = .55 + (1 - S.skill) * 1.1 + r() * .7; }
    if (r() < .2) this.say('fight');
  }
  throwSoon = 0; private follow = 0;
  /** After everybody has moved: finish throws and strings of punches. */
  after(dt: number) { const f = this.f; if (f.holds && this.throwSoon > 0) { f.square(f.body.yaw, .1); if ((this.throwSoon -= dt) <= 0) f.throwHeld(); } if (this.follow > 0 && f.blow?.done) { f.punch(); this.follow--; } if (!f.blow) this.follow = 0; if (this.body.pos.y < -3) this.f.place(this.spec.start[0], .4, this.spec.start[1], 0); }

  save() { const p = this.body.pos; return { p: [p.x, p.y, p.z, this.body.yaw].map(v => +v.toFixed(2)), h: +this.f.health.toFixed(1), a: +this.anger.toFixed(2), f: +this.fear.toFixed(2), m: +this.met, s: this.stop }; }
  load(d: ReturnType<Person['save']>) { this.f.place(d.p[0], d.p[1], d.p[2], d.p[3]); this.f.health = Math.max(this.f.max * .3, d.h); this.anger = d.a; this.fear = d.f; this.met = !!d.m; this.stop = d.s % this.spec.route.length; this.name = this.met ? this.spec.name : 'Somebody'; if (this.anger + this.fear > .25) { this.foe = this.N.player; this.state = 'wary'; } }
}
