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
import { SAY } from '../data/law';
import { HOUSEHOLD } from '../data/law';
import { Watch, type Town } from './watch';
import { Mind } from './mind';
import type { Way } from '../data/plans';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), SIGHT = groups(0xffff, G.WORLD | G.DOOR), WAY = groups(0xffff, G.WORLD | G.THIN | G.DOOR);
export type State = 'walking' | 'talking' | 'watching' | 'fighting' | 'fleeing' | 'wary';
/** Somebody's decisions, pressed as keys on the same body the player has. */
class Will implements Keys { down = new Set<string>(); hits = new Set<string>(); yaw = 0; take(c: string) { return this.hits.delete(c); } held(...c: string[]) { return c.some(k => this.down.has(k)); } clear() { this.down.clear(); this.hits.clear(); } }
/** The corners of the block people run to and between. */
const CORNERS: [number, number][] = [[-31, -6.1], [-31, 6.1], [31, -6.1], [31, 6.1], [0, 6.1], [-16, 0], [16, 0]];
/** What the people in charge can do for each person. */
export interface Neighbours { all: Fighter[]; player: Fighter; people: Person[]; doors: Door[]; say: (p: Person, text: string) => void; trail: THREE.Vector3[]; rnd: () => number; mark: () => void; town: Town; /** An officer has the player. */ arrested: (o: Person) => void; hides: () => { id: string; at: THREE.Vector3 }[]; /** Look inside a hiding place. True if the player was in it. */ search: (id: string) => boolean; harmed: (victim: Person, o: Outcome, hurt: number) => void; /** What the player has found out. */ facts: Set<string>; /** Can the player see this place now? */ watched: (p: THREE.Vector3) => boolean; /** Pull the trigger. */ shoot: (p: Person, at: THREE.Vector3) => void; /** Hand over the money. */ robbed: (p: Person) => void; bandaged: (p: Person) => void; canBandage: () => boolean; /** The player wants a word. */ converse: (p: Person) => void; helped: (p: Person) => void; }

export class Person implements Target {
  /** What they think of the player, and why. */ heart: Mind; /** Walking with the player, and for how many more seconds. */ tag: { left: number } | null = null; /** Talking to a neighbour. */ chat = false; /** For strangers: how long they stop, and which way they leave. */ stay = 0; out: Way = 'se'; /** Seconds until they run. */ scareSoon = 0; /** Hands up, for this much longer. */ cower = 0; /** Where they are pointing a gun. */ aimAt: THREE.Vector3 | null = null; /** Seconds since they died. */ deadFor = 0; private inHand: { kind: string; mesh: THREE.Object3D } | null = null;
  f: Fighter; body: Player; will = new Will(); state: State = 'walking'; /** 0 to 1. */ anger = 0; fear = 0; foe: Fighter | null = null; met = false;
  name: string; id: string; at = V(); size = .4; /** Not in this part of town at all. */ away = false; /** On police business. */ duty = false; watch: Watch; /** No way there. */ lost = false; private route: THREE.Vector3[] | null = null; private leg = 0; private goal = V(); private stale = 0; private held: THREE.Mesh | null = null; private behind: Door | null = null; protected stop = 0; protected waited = 0; private t = 0; private think = 0; protected beat = 0; private side = 1; protected gone = 0; private stuck = 0; private last = V(); private turn = 0; private refuge: [number, number] | null = null; private said = new Map<string, number>(); private hush = 0; private bored = 0; private talk = 0; private grabbedFor = 0; private boldness = 0;
  constructor(public spec: PersonSpec, public av: Avatar, world: RAPIER.World, public N: Neighbours) {
    this.id = spec.id; this.heart = new Mind(spec); this.name = this.unnamed; this.body = new Player(world, G.PERSON); this.f = new Fighter(spec.id, spec.name, this.body, av, world, spec.health, spec.strength, spec.size); this.body.teleport(spec.start[0], .4, spec.start[1], 0);
    this.f.others = () => N.all.filter(o => o !== this.f); this.f.suffered = (h, o) => this.hurt(h, o); this.f.rose = () => this.rose(); this.f.landed = (o, r) => { if (r === 'down' && o === this.foe) { this.beat = 1.8; this.say('win'); } }; this.watch = new Watch(this, N.town);
  }
  /** What to call them before they have been introduced. */
  get stranger(): boolean { return this.spec.job === 'Passing through' || this.runner; }
  /** Here for the marathon, and only for the marathon. */
  get runner() { return this.spec.job === 'Running the marathon'; } race: ((dt: number) => void) | null = null; /** Until when they have shouted enough. */ cheered = 0;
  /** One step of running towards a place, round whatever is in the way. */
  jog(to: THREE.Vector3) { this.f.aim = null; this.body.stamina = 1; if (this.body.mode === 'sit') { this.body.stand(); return; } this.go(to, true, .2); }
  get unnamed() { return this.stranger ? this.spec.name : 'Somebody'; }
  get waitedFor() { return this.waited; }
  /** Too taken up with a fight to think about anything else. */
  get busyMind() { return this.state === 'fighting' || this.state === 'fleeing' || this.f.down || !!this.f.heldBy; }
  scare(who: Fighter) { this.foe = who; this.fear = Math.max(this.fear, .6); this.state = 'fleeing'; this.refuge = null; this.gone = 0; this.phone(false); this.say('flee'); }
  /** Somebody is pointing a gun at them. */
  gunpoint(first: boolean) { if (this.duty || this.f.heldBy) return; const S = this.spec; this.phone(false); this.watch.mode = 'free'; if (first && S.nerve > .84 && this.N.rnd() < .55) { this.provoke(this.N.player); this.say('fight', true); return; } if (this.state === 'fighting') return; if (first) { this.say('gunpoint', true); this.idleHands(); if (this.body.mode === 'sit') this.body.stand(); } this.foe = this.N.player; this.fear = 1; this.cower = 1.7; this.f.guard = false; }
  phone(on: boolean) { if (on) { this.av.gesture('phone'); if (!this.held) { this.held = new THREE.Mesh(new THREE.BoxGeometry(.07, .145, .009), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .25, emissive: 0x9fc4ff, emissiveIntensity: .12 })); this.held.position.set(0, .09, .03); this.av.bone('LeftHand').add(this.held); } } else if (this.av.acting === 'phone') this.av.quiet(); if (this.held) this.held.visible = on; }
  own = (h: number) => h === this.body.collider.handle;
  /** How they feel about the player, in a word, for the debug menu. */
  get mood(): string { const f = this.f; return this.away ? 'not here' : f.rag ? (f.dead ? 'dead' : f.cold ? (f.bleed ? 'bleeding to death' : 'out cold') : 'knocked down') : f.down ? 'getting up' : f.heldBy ? 'grabbed' : (this.state === 'walking' || this.watch.mode === 'calling' ? this.watch.mood : null) ?? this.state; }
  say(m: string, force = false) { if (!force && (this.hush > 0 || (this.said.get(m) ?? -99) > this.t - 9)) return false; const L = this.words(m); if (!L) return false; this.said.set(m, this.t); this.hush = 2.4; this.N.say(this, L[Math.floor(this.N.rnd() * L.length)]); return true; }
  /** Their words for a moment, from their own lines first. */
  words(m: string): string[] | null { return (this.duty ? SAY.police[m] : null) ?? this.spec.lines[m as Mood] ?? SAY[this.id]?.[m] ?? this.heart.bank(m) ?? SAY.any[m] ?? null; }
  /** Exactly these words. */
  speak(text: string) { this.hush = 2; this.N.say(this, text); }
  /** Hold something, or nothing. It is only for show until they are knocked down, and then it is real. */
  carry(kind: string | null) { if (this.inHand?.kind === kind || (!kind && !this.inHand)) return; if (this.inHand) { this.inHand.mesh.removeFromParent(); this.inHand = null; } if (kind) { const mesh = this.N.town.things.prop(kind); this.av.root.parent!.add(mesh); this.inHand = { kind, mesh }; } }
  get carried() { return this.inHand; }
  /** Put away whatever they were busy with. */
  idleHands() { this.carry(null); this.phone(false); this.chat = false; }
  /** Off the block, out of sight and out of reach. */
  leave() { this.idleHands(); this.away = true; this.tag = null; this.cower = 0; this.aimAt = null; this.deadFor = 0; this.f.let(); this.f.heldBy?.let(); this.f.place(0, -40, 0, 0); this.body.collider.setEnabled(false); this.av.root.visible = this.av.blob.visible = false; this.state = 'walking'; this.foe = null; this.anger = this.fear = 0; this.f.health = this.f.max; }
  arrive(at: [number, number]) { this.away = false; this.f.place(at[0], .2, at[1], at[0] < 0 ? Math.PI / 2 : -Math.PI / 2); this.route = this.round = null; this.lost = false; this.stuck = 0; this.watch.stage = null; this.watch.mode = 'free'; }
  /** Keep talking for a little longer. */
  attend(t = 1) { this.state = 'talking'; this.talk = t; }
  acts(): Act[] {
    const f = this.f, P = this.N.player, L: Act[] = []; if (P.holds) return []; if (f.rag) return [...(f.bleed > 0 && !f.dead && this.N.canBandage() ? [{ label: 'Bandage them', run: () => this.N.bandaged(this) }] : []), ...(f.cold ? [] : [{ label: 'Help up', run: () => this.N.helped(this) }]), { label: 'Drag', run: () => P.grab(f) }]; if (f.down || this.watch.asleep) return []; if (this.cower > 0) return this.heart.purse >= 1 ? [{ label: 'Take their money', run: () => this.N.robbed(this) }] : [];
    if (this.watch.mode !== 'calling' && this.watch.mode !== 'warning') if (this.state === 'walking' || this.state === 'talking' || this.state === 'watching') L.push({ label: 'Talk', run: () => this.greet() }); if (this.tag) L.push({ label: 'Tell them to go', run: () => { this.tag = null; this.say('go', true); this.watch.stage = null; } }); return L;
  }
  private greet() { this.N.converse(this); }

  // ---- what happens to them
  protected hurt(h: Hurt, o: Outcome) {
    const who = h.from, S = this.spec; this.phone(false); this.chat = false; if (o === 'down' && this.inHand) { const k = this.inHand; this.carry(null); this.N.town.things.letGo(k.kind, this.f.chest, h.dir.clone().multiplyScalar(1.4)); } if (who === this.N.player && o !== 'miss') this.tag = null; if (o !== 'miss') { if (this.body.mode === 'sit') this.body.stand(); this.watch.asleep = false; } if (!who || o === 'miss') return; const hit = h.hurt / this.f.max, mine = this.foe === who || !this.foe; this.anger = Math.min(1, this.anger + ((h.hurt ? .3 : .16) + hit * 2.4) * (.4 + S.temper)); this.fear = Math.min(1, this.fear + ((h.hurt ? .2 : .08) + hit * 2.6) * (1.25 - S.nerve)); this.bored = 0; this.N.mark(); if (who === this.N.player && h.hurt) this.N.harmed(this, o, h.hurt);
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
  protected decide(now = false) {
    const f = this.f, S = this.spec, weak = f.health / f.max, before = this.state; const scared = this.fear > .3 + S.nerve * .75 || weak < .34 - S.nerve * .3; if (scared) { this.state = 'fleeing'; if (before !== 'fleeing') this.refuge = null; } else if (this.anger > .42) this.state = 'fighting'; else this.state = 'wary';
    if (before !== this.state || now) this.say(this.state === 'fleeing' ? 'flee' : this.state === 'fighting' ? (before === 'fighting' ? 'hurt' : 'fight') : 'hurt'); if (before !== this.state) { this.gone = 0; this.waited = 0; this.boldness = 0; }
  }
  protected rose() { if (!this.foe) return; this.beat = .5; this.f.blow = null; this.decide(); this.say(this.state === 'fleeing' ? 'flee' : 'fight', true); }
  calmDown() { this.cower = 0; this.f.bleed = 0; this.anger = this.fear = 0; this.foe = null; this.state = 'walking'; this.f.health = this.f.max; this.f.aim = null; }
  provoke(who: Fighter) { this.anger = 1; this.fear = 0; this.foe = who; this.state = 'fighting'; }

  // ---- moving
  /** Head for a place. Feels ahead and slides round whatever is in the way. */
  go(to: THREE.Vector3, run: boolean, near = .35): boolean {
    const p = this.body.pos, W = this.will, dx = to.x - p.x, dz = to.z - p.z, L = Math.hypot(dx, dz); if (L < near) { this.stuck = 0; return true; } const want = Math.atan2(dx, dz); let best = want, score = -9; const rise = THREE.MathUtils.clamp((to.y - p.y) / Math.max(1, L), 0, .75);
    for (const o of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3]) { const a = want + o, d = V(Math.sin(a), rise, Math.cos(a)).normalize(), far = Math.min(L, run ? 2.2 : 1.3); let free = far; for (const h of [.45, 1.15]) for (const s of [-.2, .2]) { const r = this.body.probe.ray(p.x + d.z * s, p.y + h, p.z - d.x * s, d, far, SOLID); if (r) free = Math.min(free, r.timeOfImpact); } const k = free / far * 1.5 - Math.abs(o) * .42 + (Math.sign(o) === this.side ? .1 : 0) - Math.abs(wrap(a - W.yaw)) * .06; if (k > score) { score = k; best = a; if (o && Math.sign(o) !== this.side) this.turn = Math.sign(o); } if (!o && free >= far) break; }
    if (this.turn) { this.side = this.turn; this.turn = 0; } W.yaw = best; W.down.add('KeyW'); if (run) W.down.add('ShiftLeft'); return false;
  }
  /** Straight there if the way is clear, or in the footsteps of whoever they are after. */
  chase(o: Fighter): boolean {
    const p = this.body.pos, q = o.body.pos, T = this.N.trail, open = (t: THREE.Vector3) => { const d = V(t.x - p.x, t.y - p.y, t.z - p.z), L = d.length(); return Math.abs(d.y) < 1.3 && (L < .4 || !this.body.probe.ray(p.x, p.y + .45, p.z, d.divideScalar(L), L - .3, SIGHT)); };
    if (open(q) && Math.abs(q.y - p.y) < .9) { this.gone = 0; this.go(q, this.f.dist(o) > 2.6, .5); return true; } if (o !== this.N.player) return false;
    for (let i = T.length - 1; i >= Math.max(0, T.length - 60); i--) if (open(T[i])) { const t = T[Math.min(T.length - 1, T[i].distanceTo(p) < .7 ? i + 1 : i)], up = t.y - p.y; this.go(t, true, .25); if (up > .8 && Math.hypot(t.x - p.x, t.z - p.z) < 1.6 && this.spec.climbs && this.body.mode === 'ground') this.will.hits.add('Space'); return true; } return false;
  }
  private jamT = 0; private jamAt = V(); private round: THREE.Vector3 | null = null; private roundT = 0;
  /** Go somewhere by the way through: stairs, doorways, round the furniture. Returns true once there. */
  travel(to: THREE.Vector3, run: boolean, near = .4): boolean {
    // Getting nowhere for a while, behind a parked car, say: go round by some other way first.
    if (++this.jamT > 480) { this.jamT = 0; if (this.jamAt.distanceTo(this.body.pos) < 1.8 && this.body.mode === 'ground') { const p = this.body.pos, a = this.N.rnd() * 6.283, d = 4 + this.N.rnd() * 6, n = this.N.town.nav.near(V(p.x + Math.cos(a) * d, p.y, p.z + Math.sin(a) * d), 2); if (n >= 0) { this.round = this.N.town.nav.point(n); this.roundT = 420; } } this.jamAt.copy(this.body.pos); }
    if (this.round) { if (--this.roundT <= 0 || Math.hypot(this.round.x - this.body.pos.x, this.round.z - this.body.pos.z) < .8) this.round = null; else { near = 0; to = this.round; } }
    const p = this.body.pos, W = this.will, nav = this.N.town.nav; if (Math.hypot(to.x - p.x, to.z - p.z) < near && Math.abs(to.y - p.y) < 1.6) { this.route = null; this.lost = false; return true; } if (this.body.mode === 'sit') { this.body.stand(); return false; }
    this.stale += 1 / 60; if (!this.route && !this.lost || this.goal.distanceTo(to) > (this.lost ? 4 : .9) || this.stale > 5) { this.goal.copy(to); this.stale = 0; this.route = nav.path(p, to, d => !d.locked || this.opens(d)); this.leg = 1; this.lost = !this.route; if (!this.route) this.stale = 3.5; } const R = this.route; if (!R) return false;
    while (this.leg < R.length - 1 && Math.hypot(R[this.leg].x - p.x, R[this.leg].z - p.z) < .3) this.leg++; if (this.leg >= R.length - 1 && Math.hypot(R[R.length - 1].x - p.x, R[R.length - 1].z - p.z) < .35) { this.route = null; return true; }
    let aim = R[Math.min(this.leg, R.length - 1)]; for (const n of [7, 4, 2, 1]) { const q = R[this.leg + n]; if (!q || Math.abs(q.y - p.y) > .25) continue; const d = V(q.x - p.x, 0, q.z - p.z), L = d.length(); d.divideScalar(L || 1); if ([-.24, 0, .24].every(s => [.4, 1.2].every(h => !this.body.probe.ray(p.x + d.z * s, p.y + h, p.z - d.x * s, d, L, WAY)))) { aim = q; break; } }
    W.yaw = Math.atan2(aim.x - p.x, aim.z - p.z); W.down.add('KeyW'); if (run) W.down.add('ShiftLeft'); return false;
  }
  /** Doors they have the right, or the means, to unlock. */
  opens(d: Door) { return HOUSEHOLD.has(this.id) || this.duty || !d.outside(this.body.pos); }
  private ajar: Door | null = null; private ajarFor = 0;
  /** Is this the side the door swings towards? */
  private swings(d: Door) { const s = d.spec, p = this.body.pos; return ((s.axis === 'x' ? p.z : p.x) - s.wall) * s.swing > 0; }
  /** Doors in the way get opened, and outside doors get shut again behind them. */
  private doorway() { const D = this.behind; if (D) { const far = D.centre.distanceTo(this.body.pos); if (!D.open || far > 5) this.behind = null; else if (far > 1.5) { D.toggle(); audio.play('latch', D.handleAt(), .7); if (HOUSEHOLD.has(this.id) && this.N.town.law.night && !D.forced) D.locked = true; this.behind = null; } } if (this.ajar) { const d = this.ajar, c = d.centre, q = this.body.pos; if ((this.ajarFor += 1 / 60) > .9 || !d.open || d.angle > .9) this.ajar = null; else { const W = this.will; W.down.clear(); if (this.swings(d) && Math.hypot(c.x - q.x, c.z - q.z) < 1.2) { const s = d.spec, k = s.axis === 'x' ? Math.sign(q.z - s.wall) : Math.sign(q.x - s.wall); W.yaw = s.axis === 'x' ? (k > 0 ? 0 : Math.PI) : k > 0 ? Math.PI / 2 : -Math.PI / 2; W.down.add('KeyW'); this.f.square(W.yaw + Math.PI, .1); } return; } }
    if ((this.body.speed > 1.2 && !this.route) || !this.will.held('KeyW')) return; const p = this.body.pos, d = V(Math.sin(this.will.yaw), 0, Math.cos(this.will.yaw)); for (const o of this.N.doors) { if (o.open || (o.locked && !this.opens(o))) continue; const h = o.handleAt().sub(p); if (Math.hypot(h.x, h.z) < 1.15 && Math.abs(h.y) < 1.8 && h.setY(0).normalize().dot(d) > .3) { if (o.locked) { o.locked = false; audio.play('lock', o.handleAt()); } o.toggle(); if (this.route) { this.ajar = o; this.ajarFor = 0; } audio.play('door', p, .8); if (o.spec.out && !this.busyMind) this.behind = o; return; } } }

  // ---- deciding
  step(dt: number) {
    const f = this.f, b = this.body, W = this.will, S = this.spec, r = this.N.rnd; this.t += dt; this.hush = Math.max(0, this.hush - dt); this.beat = Math.max(0, this.beat - dt); W.clear(); this.at.copy(f.chest); this.anger = Math.max(0, this.anger - dt * (this.state === 'fighting' ? .004 : .007)); this.fear = Math.max(0, this.fear - dt * (this.state === 'fleeing' ? .004 : .007)); b.pace = S.pace; if (this.scareSoon > 0 && (this.scareSoon -= dt) <= 0 && !f.down) this.scare(this.N.player);
    if (f.down) { this.grabbedFor = 0; return; }
    if (this.cower > 0) { f.square(f.bearing(this.N.player), .2); if ((this.cower -= dt) <= 0) this.scare(this.N.player); return; }
    if (f.heldBy) { this.grabbedFor += dt; f.wriggle(dt * (this.state === 'fleeing' || this.state === 'fighting' ? .42 : .3)); if (this.grabbedFor > .6 && !this.foe) { this.foe = f.heldBy; this.anger += .25 * (.4 + S.temper); this.fear += .2 * (1.2 - S.nerve); this.say('shoved'); } if (f.heldBy) return; this.decide(); } this.grabbedFor = 0;
    if (this.mind(dt)) { this.unstick(dt); return; }
    const foe = this.foe; switch (this.state) {
      case 'walking': this.stroll(dt); break;
      case 'talking': { if (b.mode !== 'sit') f.square(f.bearing(this.N.player), .2); if ((this.talk -= dt) <= 0 || f.dist(this.N.player) > 3.2) { this.state = this.anger + this.fear > .25 ? 'wary' : 'walking'; if (this.state === 'wary') this.foe = this.N.player; } break; }
      case 'watching': case 'wary': {
        if (!foe) { this.state = 'walking'; break; } const d = f.dist(foe); f.square(f.bearing(foe), .2); this.waited += dt; const keep = this.state === 'wary' ? 2.6 : 5; if (d < keep) { const a = f.bearing(foe) + Math.PI; W.yaw = a; W.down.add('KeyW'); }
        if (this.waited > (this.state === 'wary' ? 7 : 6) || d > 14) { this.say('calm'); this.foe = null; this.state = 'walking'; f.aim = null; } break; }
      case 'fleeing': {
        if (!foe) { this.state = 'walking'; break; } const d = f.dist(foe); if (d > 13 || !f.sees(foe)) this.gone += dt; else this.gone = Math.max(0, this.gone - dt * .5); if (this.gone > 6) { this.state = 'wary'; this.waited = 4; break; }
        const p = b.pos, q = foe.body.pos; if (!this.refuge || Math.hypot(this.refuge[0] - p.x, this.refuge[1] - p.z) < 1.5) { let best = -99; for (const c of CORNERS) { const a = Math.hypot(c[0] - q.x, c[1] - q.z), m = Math.hypot(c[0] - p.x, c[1] - p.z); if (m < 2) continue; const past = wrap(Math.atan2(c[0] - p.x, c[1] - p.z) - f.bearing(foe)), k = a - m * .35 - (Math.abs(past) < .9 ? 12 : 0) + r() * 2; if (k > best) { best = k; this.refuge = c; } } }
        if (d < 15 || Math.hypot(this.refuge![0] - p.x, this.refuge![1] - p.z) > 2) this.go(V(this.refuge![0], b.pos.y, this.refuge![1]), true, 1.2); f.aim = null; if (d < 1.1 && f.ready && r() < dt * 2.2) { f.square(f.bearing(foe), .5); f.start('shove'); } if (r() < dt * .16) this.say('flee'); break; }
      case 'fighting': this.fight(dt); break;
    }
    this.unstick(dt);
  }
  /** Whatever comes before fighting and strolling. Returns true if it has decided this step. */
  protected mind(dt: number) { return this.watch.step(dt); }
  /** Not getting anywhere: try the other side, then somewhere else. */
  private unstick(dt: number) {
    const f = this.f, b = this.body, W = this.will, S = this.spec; if (W.held('KeyW') && b.mode === 'ground' && f.stun <= 0 && !f.blow) { this.think += dt; if (this.think > .8) { const moved = this.last.distanceTo(b.pos); this.last.copy(b.pos); this.think = 0; if (moved < .22) { this.stuck++; if (this.route) { this.stale = 9; if (this.stuck > 1) this.side = -this.side; if (this.stuck > 1) { const a = W.yaw + (this.stuck % 2 ? 1.5 : -1.5); b.push.set(Math.sin(a) * 1.6, 0, Math.cos(a) * 1.6); } if (this.stuck > 5) { const q = this.route[Math.min(this.leg + 1, this.route.length - 1)]; this.f.place(q.x, q.y + .03, q.z, W.yaw); this.stuck = 0; } } this.side = -this.side; if (this.stuck > 1 && S.climbs && this.state !== 'walking') W.hits.add('Space'); if (this.stuck > 3 && !this.route) { this.stuck = 0; this.refuge = null; if (this.state === 'walking') this.stop = (this.stop + 1) % S.route.length; } } else this.stuck = 0; } } this.doorway();
  }
  private levels = new Map<unknown, number>();
  /** How high the ground is at one of their stops: the porch is not the pavement. */
  private level(at: [number, number]) { let y = this.levels.get(at); if (y === undefined) { const h = this.body.probe.ray(at[0], 2.2, at[1], { x: 0, y: -1, z: 0 }, 3, WAY); this.levels.set(at, y = h ? 2.2 - h.timeOfImpact : .15); } return y; }
  private polite = 0;
  private stroll(dt: number) {
    if (this.race) { this.race(dt); return; }
    const s = this.spec.route[this.stop], b = this.body, W = this.will, P = this.N.player, near = this.f.dist(P); this.f.aim = null; if (this.spec.jogs) { b.pace = .62; b.stamina = Math.max(b.stamina, .6); }
    if (!(this.N.town.law.indoors(b.pos) || Math.abs(b.pos.y - .15) > .7 ? this.travel(V(s.at[0], this.level(s.at), s.at[1]), !!this.spec.jogs, .35) : this.go(V(s.at[0], b.pos.y, s.at[1]), !!this.spec.jogs))) { if (near < 1 && Math.abs(P.body.pos.y - b.pos.y) < 1 && Math.abs(wrap(this.f.bearing(P) - W.yaw)) < .7 && P.body.speed < .3 && !this.spec.jogs) { if ((this.polite += dt) < 1.6) W.down.clear(); else W.yaw += 1.25; } else this.polite = Math.max(0, this.polite - dt * .8); return; }
    this.waited += dt; if (s.look !== undefined) this.f.square(s.look * Math.PI / 180, .2); if (this.waited > 1.5 && !this.av.acting && (s.wait ?? 0) > 5 && this.N.rnd() < dt * .3) this.av.gesture('look'); if (this.waited > (s.wait ?? 0)) { this.waited = 0; this.stop = (this.stop + 1) % this.spec.route.length; }
  }
  protected fight(dt: number) {
    const f = this.f, foe = this.foe, S = this.spec, W = this.will, r = this.N.rnd; if (!foe) { this.state = 'walking'; return; } const d = f.dist(foe), up = Math.abs(foe.body.pos.y - this.body.pos.y), see = d < 25 && f.sees(foe); this.bored += dt; this.gone = see && up < 1.4 ? 0 : this.gone + dt;
    if (f.health / f.max < .34 - S.nerve * .3) { this.decide(); return; } if (foe.cold || this.gone > 9 || d > 28 || this.bored > 45) { if (foe.cold) { this.say('win'); this.anger *= .4; } else this.say('calm'); this.state = 'wary'; this.waited = foe.cold ? 5 : 3; return; }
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

  save() { const p = this.body.pos; return { p: [p.x, p.y, p.z, this.body.yaw].map(v => +v.toFixed(2)), h: +this.f.health.toFixed(1), a: +this.anger.toFixed(2), f: +this.fear.toFixed(2), m: +this.met, s: this.stop, w: this.watch.save(), i: this.heart.save(), g: +this.away }; }
  load(d: Omit<ReturnType<Person['save']>, 'w' | 'i' | 'g'> & { w?: ReturnType<Watch['save']>; i?: Record<string, unknown>; g?: number }) { this.heart.load(d.i); this.met = !!d.m; this.name = this.met ? this.spec.name : this.unnamed; if (d.g) { this.leave(); return; } this.away = false; this.watch.called = !!d.w?.c; this.f.place(d.p[0], d.p[1], d.p[2], d.p[3]); this.f.health = Math.max(this.f.max * .3, d.h); this.anger = d.a; this.fear = d.f; this.stop = d.s % this.spec.route.length; if (this.anger + this.fear > .25) { this.foe = this.N.player; this.state = 'wary'; } }
}
