import * as THREE from 'three';
import { audio } from '../core/audio';
import { G, RAPIER, groups } from '../core/physics';
import type { Input } from '../core/input';
import { music } from '../core/music';
import type { TrackName } from '../data/music';
import type { MissionText } from '../data/missions';
import type { LeadId } from '../data/leads';
import type { Player } from '../player/player';
import type { People } from '../people/people';
import type { Crew } from '../people/crew';
import type { Things } from '../things/things';
import type { Act, Target } from '../things/types';
import type { Cars } from '../vehicles/cars';
import type { Car } from '../vehicles/car';
import type { Traffic } from '../vehicles/traffic';
import type { Line } from '../vehicles/trolley';
import type { Law } from '../law/law';
import type { Clock } from '../world/clock';
import type { Weather } from '../world/weather';
import type { School } from '../world/school';
import type { Door } from '../world/door';
import type { Lights } from '../world/lights';
import type { FollowCamera } from '../camera/follow';
import type { Hud } from '../ui/hud';
import type { Mark } from '../ui/map';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The game, as a mission sees it. */
export interface World { scene: THREE.Scene; physics: RAPIER.World; player: Player; people: People; crew: Crew; things: Things; cars: Cars; traffic: Traffic; line: Line; law: Law; clock: Clock; weather: Weather; school: School; doors: Door[]; lights: Lights; camera: FollowCamera; hud: Hud; input: Input; /** Put everything where the hour says. */ settle: () => void; shot: () => unknown; unshot: (s: unknown) => void; snapshot: () => Record<string, unknown>; /** Out of any car, trolley or hiding place. */ free: () => void; quick: boolean; mark: () => void; }
/** One part of a mission. `step` returns true once it is done, or what went wrong. */
export interface Stage { id: string; begin(M: Missions): void; step(M: Missions, dt: number): true | string | void; }
export interface Mission { /** Not part of the story: open from the start, and paid every time. What is chalked on the ground. */ side?: string; /** Whatever moves on its own. */ ride?(M: Missions, dt: number): void; /** On the way out, however it ended. */ finish?(M: Missions): void; text: MissionText; stages: Stage[]; /** The world as the mission wants it, whichever part it starts from. */ setup(M: Missions): void; /** Runs in every part. A string is what went wrong. */ always?(M: Missions, dt: number): string | void; /** Every frame. */ draw?(M: Missions, dt: number): void; /** What is left behind afterwards. */ reward?(M: Missions): void; }
interface Card { title: string; lines: string[]; list?: [boolean, string][]; offer?: boolean; keys: [string, string][]; on: Record<string, () => void>; }
/** What has been done, and how well. */
export interface Record1 { n: number; extras: string[]; skipped: boolean; }

/** Runs one mission at a time, part by part, with a way back to the start of the part that went wrong. */
export class Missions {
  /** What the end of a race or an errand says. */ last = '';
  /** How many parts of this one were skipped: they are not paid for. */ private skips = 0; /** No diamond over the goal. */ pinless = false; /** Things to use that stay for the whole mission. */ fixed: Target[] = []; list: Mission[] = []; done: Record<string, Record1> = {}; now: Mission | null = null; at = 0; tries = 0; /** Extras already lost. */ lost = new Set<string>(); /** Whatever the mission needs to remember; kept from the last part that went well. */ data: Record<string, unknown> = {}; private kept: Record<string, unknown> = {}; private keptLost: string[] = []; card: Card | null = null; private before: unknown = null; private save0: Record<string, unknown> | null = null; private props: THREE.Object3D[] = []; private spawned: Car[] = []; targets: Target[] = []; goals: Mark[] = []; bar: { label: string; v: number; hot: boolean } | null = null; left = -1; private skipped = false; private pin: THREE.Mesh; private chalk = new Map<string, THREE.Mesh>(); heat = 0; tip = ''; goal = ''; private wait = 0; private spot = V(); private failing = 0; private why = ''; tune: TrackName | null = null; /** Whether the leads can be changed over now. */ swap = true; t = 0; fresh = false;
  constructor(public W: World) { this.pin = new THREE.Mesh(new THREE.OctahedronGeometry(.17).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: 0xffc65c, transparent: true, opacity: .92 })); this.pin.visible = false; W.scene.add(this.pin); }
  add(...m: Mission[]) { for (const x of m) { this.list.push(x); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.strokeStyle = '#f4f1e6'; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(64, 14); g.lineTo(112, 64); g.lineTo(64, 114); g.lineTo(16, 64); g.closePath(); g.stroke(); g.font = '700 48px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4f1e6'; g.fillText(x.side ?? String(this.list.filter(q => !q.side).length), 64, 67); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.globalAlpha = .5; g.fillRect((i * 37) % 128, (i * 71) % 128, 1.6, 1.6); } const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(c), transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 })); m.position.set(x.text.start[0], this.ground(x.text.start) + .012, x.text.start[1]); this.W.scene.add(m); this.chalk.set(x.text.id, m); } }
  private ground([x, z]: [number, number]) { const h = this.W.player.probe.ray(x, 3, z, { x: 0, y: -1, z: 0 }, 5, 0xffff0001); return h ? 3 - h.timeOfImpact : .15; }
  get on() { return !!this.now; } get stage() { return this.now?.stages[this.at] ?? null; } get story() { return this.list.filter(m => !m.side); } get count() { return this.story.filter(m => this.done[m.text.id]).length; }
  by(id: string) { return this.list.find(m => m.text.id === id)!; }
  /** Those that can be started: everything done, and the next one. */
  get open() { const n = this.next; return this.list.filter(m => m.side || m === n || this.done[m.text.id]); }
  get next() { return this.story.find(q => !this.done[q.text.id]) ?? null; }
  marks(): Mark[] { if (this.now) return this.goals; return this.open.map(m => ({ x: m.text.start[0], z: m.text.start[1], kind: m.side || this.done[m.text.id] ? 'side' : 'job', label: m.text.title, keep: !m.side && !this.done[m.text.id] })); }
  /** Things to look at: the chalk marks, or whatever the mission has put out. */
  *near(head: THREE.Vector3): Iterable<Target> { if (this.now) { for (const t of [...this.targets, ...this.fixed]) if (t.at.distanceTo(head) < 2.4) yield t; return; } for (const m of this.open) { const c = this.chalk.get(m.text.id)!; if (Math.hypot(c.position.x - head.x, c.position.z - head.z) < 1.7) yield { id: 'job.' + m.text.id, name: m.text.title, at: c.position.clone().setY(c.position.y + .5), size: .9, own: () => false, acts: () => [{ label: m.side ? 'See what it is' : this.done[m.text.id] ? 'Play it again' : 'Start the mission', run: () => this.ask(m) }] }; } }

  // ---- starting and stopping
  private cut(title: string, f: () => void) { if (this.W.quick) { f(); return; } this.wait = 1; this.W.hud.black(title, () => { f(); this.wait = 0; }, 350); }
  /** Set by the game: one has just been finished. */ changed: () => void = () => {};
  ask(m: Mission) { if (this.now) return; if (this.W.law.level) { this.W.hud.note('Not with the police about.'); return; } this.show({ title: m.text.title, lines: m.text.brief, list: Object.entries(m.text.extras).map(([k, t]) => [!!this.done[m.text.id]?.extras.includes(k), t]), offer: true, keys: [['E', 'Start'], ['Q', 'Not now']], on: { KeyE: () => this.start(m.text.id), KeyQ: () => this.show(null) } }); }
  private show(c: Card | null) { this.card = c; this.W.hud.card(c); if (this.W.hud.paused) return; audio.pause(false); }
  start(id: string, at = 0) { const m = this.by(id); if (this.now) this.drop(); this.show(null); this.cut(m.text.title, () => { this.W.free(); this.W.people.talk.close(); this.save0 = this.W.snapshot(); this.before = this.W.shot(); this.now = m; this.at = at; this.tries = 0; this.lost.clear(); this.data = {}; this.kept = {}; this.keptLost = []; this.skipped = at > 0; this.skips = at; if (at) for (const k of Object.keys(m.text.extras)) this.keptLost.push(k); this.build(); this.W.mark(); }); }
  /** Everything as it was before, then the mission's own arrangements, then the part to begin. */
  private build(again = false) {
    const W = this.W, m = this.now!; this.clearSet(); W.free(); if (again) W.unshot(this.before); this.data = structuredClone(this.kept); this.lost = new Set(this.keptLost); W.law.clear(); W.law.crimes = []; W.law.off = true; W.clock.to(m.text.hour); W.weather.choose(m.text.day); W.traffic.mercy = true; W.settle(); W.traffic.mercy = false; W.clock.rate = 0; W.crew.partner.hold = false; W.crew.partner.post = null; W.crew.partner.coming = false; for (const p of [W.people.player, W.crew.partner.f]) p.mendAll(); W.player.stamina = 1; this.swap = true; this.tune = m.text.tune; this.heat = 0; this.fresh = true; m.setup(this); this.enter();
  }
  private enter() { const s = this.stage!, T = this.now!.text.stages[s.id]; this.goal = T[0]; this.tip = T[1]; this.goals = []; this.targets = []; this.bar = null; this.left = -1; s.begin(this); this.fresh = false; }
  private clearSet() { const W = this.W; this.now?.finish?.(this); this.pinless = false; this.fixed = []; W.crew.nod = null; W.line.taken = null; for (const t of W.line.cars) { t.pace = null; t.keepOpen = false; } for (const p of this.props) p.removeFromParent(); this.props = []; for (const c of this.solids) W.physics.removeCollider(c, false); this.solids = []; for (const c of this.spawned) if (W.cars.all.includes(c)) { if (W.cars.car === c) W.cars.leave(true); c.unhook(); W.cars.remove(c); } this.spawned = []; for (const a of W.people.cast.values()) if (!a.away) a.exit(); this.targets = []; this.goals = []; W.hud.extra = []; W.cars.lantern = null; this.pin.visible = false; this.bar = null; W.line.staged = false; }
  /** Out of the mission, with the town as it was. */
  private drop() { if (!this.now) return; const W = this.W; this.failing = 0; this.clearSet(); W.free(); W.clock.rate = 1 / 120; W.law.off = false; this.now = null; W.crew.partner.hold = false; W.crew.partner.post = null; W.unshot(this.before); this.before = null; this.save0 = null; this.tune = null; music.want(null, 0, true); this.show(null); W.hud.job(null); }
  quit() { this.show(null); this.cut('Another night.', () => { this.drop(); this.W.mark(); }); }
  /** From the menu: this part again, as it was when it began. */ restart() { if (this.now) this.retry(); }
  retry() { this.show(null); this.failing = 0; this.cut(this.now!.text.title, () => this.build(true)); }
  skip() { this.show(null); this.skipped = true; this.skips++; this.keptLost = Object.keys(this.now!.text.extras); if (this.at + 1 >= this.now!.stages.length) { this.win(); return; } this.cut('Later that night.', () => { this.at++; this.tries = 0; this.build(true); }); }
  fail(why: string) { if (!this.now || this.card || this.failing) return; this.failing = .9; this.why = why; this.tries++; music.sting('lose'); this.W.hud.note(why); }
  private failed() { this.failing = 0; const more = this.tries >= 3; this.show({ title: this.why, lines: [this.now!.text.stages[this.stage!.id][1], ...(more ? ['That is three tries. You can skip this part and go on with the next one.'] : [])], keys: [['E', 'Try again'], ...(more ? [['K', 'Skip this part'] as [string, string]] : []), ['Q', 'Leave it for another night']], on: { KeyE: () => this.retry(), ...(more ? { KeyK: () => this.skip() } : {}), KeyQ: () => this.quit() } }); }
  private win() {
    const m = this.now!, T = m.text, old = this.done[T.id], part = 1 - Math.min(this.skips, m.stages.length) / m.stages.length, won = Object.keys(T.extras).filter(k => !this.lost.has(k) && !this.skipped), first = !old, fresh = won.filter(k => !old?.extras.includes(k)).length, pay = m.side ? Math.round(T.pay * part * (first ? 1 : .25)) + fresh * 20 : first ? Math.round(T.pay * part) + won.length * 50 : fresh * 50; const rec: Record1 = { n: (old?.n ?? 0) + 1, extras: [...new Set([...(old?.extras ?? []), ...won])], skipped: this.skipped && (old?.skipped ?? true) };
    music.sting('win'); this.cut('', () => { this.drop(); this.done[T.id] = rec; const W = this.W; W.things.hands.cash += pay; if (!m.side) { W.clock.to(9); W.traffic.mercy = true; W.settle(); W.traffic.mercy = false; } m.reward?.(this); this.changed(); W.mark(); const n = this.next; this.show({ title: `${T.title}: done`, lines: [...(T.after || this.last ? [T.after || this.last] : []), ...(pay ? [`$${pay} for the two of you${part < 1 ? ', for the parts you did yourselves' : ''}.`] : []), ...(first && n && !m.side ? [n.text.hint] : [])], list: Object.entries(T.extras).map(([k, t]) => [won.includes(k), t]), keys: [['E', 'Carry on']], on: { KeyE: () => this.show(null) } }); });
  }
  /** The player was arrested, or nearly died, in the middle of one. */
  beaten(why: string) { if (!this.now) return false; if (!this.failing && !this.card) this.fail(why); return true; }

  // ---- every step
  /** True while a card or a cut has the keys, and the town holds still. */
  hold(input: Input) { if (this.card) { for (const [k, f] of Object.entries(this.card.on)) if (input.take(k)) { f(); break; } input.look.x = input.look.y = 0; return true; } return this.wait > 0; }
  step(dt: number) {
    const m = this.now; this.t += dt; if (!m) return; if (this.failing) { if ((this.failing -= dt) <= 0) this.failed(); return; } this.W.hud.extra = []; const r = m.always?.(this, dt); if (typeof r === 'string') { this.fail(r); return; } const s = this.stage!, k = s.step(this, dt); if (typeof k === 'string') { this.fail(k); return; } if (this.left >= 0 && k !== true && (this.left -= dt) < 0) { this.left = 0; this.fail('Out of time.'); return; } if (k !== true) return;
    if (this.at + 1 >= m.stages.length) { this.win(); return; } this.at++; this.tries = 0; this.kept = structuredClone(this.data); this.keptLost = [...this.lost]; music.sting('part'); this.enter(); this.W.mark();
  }
  draw(dt: number) {
    const W = this.W, m = this.now, eye = W.camera.cam.position; for (const [id, c] of this.chalk) c.visible = !m && this.open.some(o => o.text.id === id); m?.draw?.(this, dt); const g = m ? this.goals.find(g => g.kind === 'goal') : this.open.filter(o => !this.done[o.text.id]).map(o => ({ x: o.text.start[0], z: o.text.start[1], y: undefined as number | undefined }))[0]; this.pin.visible = !!g && !this.pinless && !this.card; if (g) { const y = (g as { y?: number }).y ?? 1.5, d = Math.hypot(g.x - eye.x, g.z - eye.z); this.pin.position.set(g.x, y + .35 + Math.sin(this.t * 3) * .06, g.z); this.pin.rotation.y = this.t * 1.6; this.pin.scale.setScalar(Math.max(1, d / 22)); }
    W.hud.job(m && !this.card ? { title: m.text.title, goal: this.goal, tip: this.tip, bar: this.bar, time: this.left >= 0 ? `${Math.floor(this.left / 60)}:${String(Math.floor(this.left % 60)).padStart(2, '0')}` : '' } : null);
  }

  // ---- for the missions themselves
  /** One of the extras is out of reach now. */
  lose(k: string) { if (this.lost.has(k)) return; this.lost.add(k); this.W.hud.note(`Missed: ${this.now!.text.extras[k]}.`); }
  /** Stand the two leads somewhere, and say who is being played. */
  place(who: LeadId, a: [number, number, number, number], b: [number, number, number, number]) { const W = this.W; if (W.crew.now !== who) W.crew.force(); W.people.player.place(...a); W.crew.partner.f.place(...b); W.crew.partner.away = false; W.camera.reset(a[3]); }
  /** Something solid, for as long as the mission lasts. */
  block(x: number, y: number, z: number, w: number, h: number, l: number, mat: THREE.Material) { const m = this.prop(new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.solids.push(this.W.physics.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, l / 2).setTranslation(x, y, z).setCollisionGroups(groups(G.WORLD)))); return m; }
  private solids: RAPIER.Collider[] = [];
  prop<T extends THREE.Object3D>(o: T) { this.W.scene.add(o); this.props.push(o); return o; }
  car(id: string, kind: string, paint: number, x: number, z: number, yaw: number, o: { mine?: boolean; locked?: boolean } = {}) { const c = this.W.cars.add('job-' + id, kind, paint); this.spawned.push(c); c.place(x, .01, z, yaw); c.mine = !!o.mine; c.locked = o.locked ?? true; c.owner = 'nobody'; c.touched = true; return c; }
  aim(x: number, z: number, label: string, y = 1.5) { this.goals = [{ x, z, y, kind: 'goal', label, keep: true } as Mark]; }
  target(id: string, name: string, at: THREE.Vector3, acts: () => Act[], size = .4, stay = false) { const t: Target = { id: 'set.' + id, name, at, size, own: () => false, acts }; (stay ? this.fixed : this.targets).push(t); return t; }
  tag(id: string, at: THREE.Vector3, text: string, hot = false) { this.W.hud.extra.push({ id: 'm.' + id, at, text, hot }); }
  actor(id: string) { return this.W.people.cast.get(id)!; }
  note(t: string) { this.W.hud.note(t); }
  /** How far the player is from a place. */
  far(x: number, z: number) { this.spot.copy(this.W.player.pos); return Math.hypot(this.spot.x - x, this.spot.z - z); }
  save() { return { done: this.done, run: this.now ? { id: this.now.text.id, at: this.at, kept: this.kept, lost: this.keptLost, skipped: this.skipped, skips: this.skips } : null }; }
  /** While one is running, the save is the town from before it. */
  get town() { return this.now ? this.save0 : null; }
  load(d?: { done: Record<string, Record1>; run: { id: string; at: number; kept: Record<string, unknown>; lost: string[]; skipped: boolean; skips?: number } | null }) { this.done = d?.done ?? {}; const r = d?.run; if (!r || !this.by(r.id)) return; const m = this.by(r.id); this.save0 = this.W.snapshot(); this.before = this.W.shot(); this.now = m; this.at = Math.min(r.at, m.stages.length - 1); this.tries = 0; this.kept = r.kept; this.keptLost = r.lost; this.skipped = r.skipped; this.skips = r.skips ?? +r.skipped; this.build(); }
}
