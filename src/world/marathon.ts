import * as THREE from 'three';
import { audio } from '../core/audio';
import { RACE } from '../data/marathon';
import { SPOTS, WAYS } from '../data/plans';
import { bib } from '../people/bib';
import type { People } from '../people/people';
import type { Person } from '../people/person';
import type { Avatar } from '../player/avatar';
import type { Act } from '../things/types';
import type { Thing, Things } from '../things/things';
import type { Cars } from '../vehicles/cars';
import { along, nearest, type Track } from '../vehicles/roads';
import type { Traffic } from '../vehicles/traffic';
import type { Clock } from './clock';
import { inPlay, onWalk } from './city';
import type { Weather } from './weather';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clockwise = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** One day a year Beacon Street belongs to people on foot, and anybody may join in. */
export class Marathon {
  note: (t: string) => void = () => {}; mark: () => void = () => {}; seen: (p: THREE.Vector3) => boolean = () => true; riding: () => boolean = () => false;
  line: Track; private runners: Person[]; private at = new Map<Person, { s: number; side: number; cool: number }>(); private from: number; private to: number; private a: number; private b: number; private out = false; private paint: THREE.Mesh[] = []; private fans = new Map<string, Person>(); private wait = 0; private slow = 0; private hers: THREE.Object3D | null = null;
  /** The player's own race. */ me: { on: boolean; t: number; s: number; off: number; half: boolean; ahead: Map<Person, boolean>; passed: number; by: number } | null = null; best = 0; private medal = -1;
  constructor(private scene: THREE.Scene, private people: People, private things: Things, private cars: Cars, traffic: Traffic, private clock: Clock, private weather: Weather, private av: Avatar) {
    const R = cars.roads, one = (p: readonly [number, number], yaw?: number) => R.locate(p[0], p[1], yaw).lane.id, first = R.lanes.find(l => l.road === R.lanes[one(RACE.start, 1)].road && l.from < 0 && l.dir === R.lanes[one(RACE.start, 1)].dir)!, last = R.lanes.find(l => l.road === first.road && l.dir === first.dir && l.to < 0)!, ids = R.way(first.id, last.id)!;
    this.line = R.line(ids, 0, last.len); const course = new Set(ids), nodes = new Set(ids.slice(1).map(i => R.lanes[i].from)); this.a = nearest(this.line, ...RACE.start).s; this.b = nearest(this.line, ...RACE.finish).s; let e = 0; while (e < this.line.len && !this.inside(e)) e += 1; this.from = Math.max(0, e - 42); e = this.line.len; while (e > 0 && !this.inside(e)) e -= 1; this.to = Math.min(this.line.len, e + 26);
    // Nothing on wheels may use the course, or cross it.
    traffic.closed = l => this.soon && (course.has(l.id) || nodes.has(l.to) || nodes.has(l.from)); this.runners = people.people.filter(p => p.runner); this.runners.forEach((p, i) => { this.at.set(p, { s: 0, side: [-1.9, .6, -.7, 1.7, -2.6, 0][i % 6] + (i > 5 ? .5 : 0), cool: i * RACE.gap }); p.race = dt => this.run(p, dt); bib(p.av, String(p.spec.name.match(/\d+/)?.[0] ?? '')); });
    for (let i = 0; i < 6; i++) { const s = [nearest(this.line, ...RACE.water).s + 7, nearest(this.line, ...RACE.water).s + 9.4, nearest(this.line, ...RACE.water).s - 9, this.b + 3, this.b - 6, this.b - 8.2][i], q = this.kerb(s, 0); SPOTS['cheer' + i] = [q.x, q.z, q.yaw * 180 / Math.PI + 90]; }
    for (const [s, text, c] of [[this.a, 'START', '#1d4f8a'], [this.b, 'FINISH', '#8a2430']] as const) this.paint.push(this.stripe(s, text, c)); people.arranged = () => this.settle(); 
  }
  private inside(s: number) { const q = along(this.line, s); return inPlay(q.x, q.z); }
  /** The pavement on the near side, some way along. */
  private kerb(s: number, back = 0) { const q = along(this.line, s); let d = 4.5; while (d < 9 && !onWalk(q.x - Math.cos(q.yaw) * d, q.z + Math.sin(q.yaw) * d)) d += .1; d += .55 + back; return { x: q.x - Math.cos(q.yaw) * d, z: q.z + Math.sin(q.yaw) * d, yaw: q.yaw }; }
  get on() { const h = this.clock.hour; return this.weather.index === RACE.day && h >= RACE.from && h < RACE.to; }
  /** Cars are kept away a little earlier. */
  /** How loud the crowd is from here. */ crowd(p: THREE.Vector3) { if (!this.on) return 0; const d = nearest(this.line, p.x, p.z).d; return Math.max(0, 1 - d / 70); }
  get soon() { const h = this.clock.hour; return this.weather.index === RACE.day && h >= RACE.from - .4 && h < RACE.to; }
  private stripe(s: number, text: string, colour: string) {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const x = c.getContext('2d')!; x.fillStyle = colour; x.fillRect(0, 0, 1024, 160); x.fillStyle = '#f1e9d6'; x.fillRect(0, 10, 1024, 8); x.fillRect(0, 142, 1024, 8); x.font = 'bold 104px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text.split('').join('\u2009'), 512, 84);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const q = along(this.line, s), m = new THREE.Mesh(new THREE.PlaneGeometry(8.2, 1.28), new THREE.MeshStandardMaterial({ map: t, roughness: .95, envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.rotation.set(-Math.PI / 2, 0, q.yaw + Math.PI, 'YXZ'); m.rotation.set(-Math.PI / 2, q.yaw + Math.PI, 0, 'YXZ'); m.position.set(q.x + Math.cos(q.yaw) * -.35, .022, q.z - Math.sin(q.yaw) * -.35); m.receiveShadow = true; m.visible = false; this.scene.add(m); return m;
  }
  // ---- what is put out for the day
  private things2(): { id: string; kind: string; at: [number, number, number]; turn: number }[] {
    const L: { id: string; kind: string; at: [number, number, number]; turn: number }[] = [], deg = (r: number) => r * 180 / Math.PI; for (const [id, p] of [['race.bibs', RACE.bibs], ['race.water', RACE.water]] as const) { const q = this.kerb(nearest(this.line, p[0], p[1]).s, .1); L.push({ id, kind: id === 'race.bibs' ? 'bibTable' : 'waterTable', at: [q.x, .15, q.z], turn: deg(q.yaw) + 90 }); }
    // Barriers where Harvard Street would cross, on both sides of the course.
    const n = this.cars.roads.nodes.reduce((b, n) => { const d = nearest(this.line, n.x, n.z).d + Math.hypot(n.x + 64, n.z - 104) * .1; return d < b.d ? { d, n } : b; }, { d: 1e9, n: this.cars.roads.nodes[0] }).n, s = nearest(this.line, n.x, n.z).s, q = along(this.line, s), f = [Math.sin(q.yaw), Math.cos(q.yaw)], r = [-Math.cos(q.yaw), Math.sin(q.yaw)]; let i = 0; for (const [side, off] of [[1, 6.6], [-1, 5.2]]) for (const u of [-3.6, -1.2, 1.2, 3.6]) { const x = q.x + r[0] * side * off + f[0] * u, z = q.z + r[1] * side * off + f[1] * u; if (onWalk(x, z)) continue; L.push({ id: 'race.bar' + i++, kind: 'barrier', at: [x, .8, z], turn: deg(q.yaw) + 90 }); } return L;
  }
  private dress(now = false) {
    const want = this.soon; if (want === this.out && !now) return; const T = this.things, L = this.things2(), free = (p: number[]) => now || !this.seen(V(p[0], 1, p[2])); let done = true;
    for (const t of L) { const it = T.map.get(t.id); if (want && !it) { if (free(t.at) && this.cars.open(t.at[0], t.at[2], 1.6)) T.spawn(t); else if (!now) done = false; } else if (!want && it && it.where !== 'held') { if (free(it.root.position.toArray())) T.remove(it); else done = false; } }
    for (const m of this.paint) { if (m.visible === want) continue; if (free(m.position.toArray())) m.visible = want; else done = false; } if (done) this.out = want;
  }
  // ---- the field
  private run(p: Person, dt: number) {
    const a = this.at.get(p)!, b = p.body.pos; let n = nearest(this.line, b.x, b.z, a.s - 12, a.s + 25); if (n.d > 12) n = nearest(this.line, b.x, b.z); a.s = n.s; void dt; if (a.s > this.to - 1) { p.leave(); a.cool = 2 + this.people.rnd() * 6; this.gone(p); return; }
    const q = along(this.line, a.s + 5), aim = V(q.x - Math.cos(q.yaw) * a.side, b.y, q.z + Math.sin(q.yaw) * a.side); p.jog(aim);
  }
  private enter(p: Person, s: number) { const a = this.at.get(p)!, q = along(this.line, s); p.arrive([q.x - Math.cos(q.yaw) * a.side, q.z + Math.sin(q.yaw) * a.side]); p.body.yaw = q.yaw; p.f.place(p.body.pos.x, .1, p.body.pos.z, q.yaw); a.s = s; p.watch.trip = null; }
  /** Time has jumped, or a saved game has been read. */
  settle() {
    this.quit(); this.fans.clear(); this.dress(true); const live = this.on, n = this.runners.length, span = this.to - this.from; this.runners.forEach((p, i) => { const a = this.at.get(p)!; if (!p.away) p.leave(); a.cool = i * RACE.gap * .5; if (live) this.enter(p, this.from + 4 + (span - 12) * ((i * 5 % n) + this.people.rnd() * .5) / n); }); if (live) for (let i = 0; i < 6; i++) this.fan(i, true);
  }
  private fan(i: number, there: boolean) { const p = this.people.people.find(p => p.stranger && !p.runner && p.away && ![...this.fans.values()].includes(p)); if (!p) return; const q = SPOTS['cheer' + i]; p.arrive(there ? [q[0], q[1]] : WAYS[this.people.rnd() < .5 ? 'sw' : 'se']); if (there) p.f.place(q[0], .2, q[1], q[2] * Math.PI / 180); p.watch.trip = { from: 0, do: 'be', at: 'cheer' + i, act: 'look' }; p.stay = 1e9; p.out = 'sw'; this.fans.set('cheer' + i, p); }
  step(dt: number) {
    if (!this.soon && !this.out && !this.me && !this.fans.size) return; if ((this.slow += dt) > .5) { this.slow = 0; this.dress(); this.cheer(); if (this.on) { for (let i = 0; i < 6; i++) { const p = this.fans.get('cheer' + i); if (!p || p.away) { this.fans.delete('cheer' + i); if (this.people.rnd() < .02) this.fan(i, false); } } } else if (this.clock.hour >= RACE.to || this.weather.index !== RACE.day) { for (const p of this.fans.values()) p.stay = this.people.rnd() * 25; this.fans.clear(); } }
    this.wait -= dt; if (this.on) for (const p of this.runners) { if (!p.away) continue; const a = this.at.get(p)!; if ((a.cool -= dt) > 0 || this.wait > 0) continue; const q = along(this.line, this.from); if (this.seen(V(q.x, 1, q.z)) && this.people.player.body.pos.distanceTo(V(q.x, 0, q.z)) < 38) continue; this.wait = RACE.gap * (.6 + this.people.rnd() * .7); this.enter(p, this.from); } this.mine(dt);
  }
  private cheer() { const me = this.me?.on ? this.people.player.body.pos : null; for (const p of this.fans.values()) { if (p.away || !p.watch.idle || p.chat || p.body.pos.distanceTo(this.people.player.body.pos) > 30) continue; const near = (q: THREE.Vector3) => q.distanceTo(p.body.pos) < 11, hers = me && near(me); if (!hers && !this.runners.some(r => !r.away && r.body.speed > 2 && near(r.body.pos)) || this.people.rnd() > (hers ? .6 : .12)) continue; const L = hers ? RACE.hers : RACE.cheer; if (p.cheered > this.clock.time) continue; p.cheered = this.clock.time + .07; p.speak(L[Math.floor(this.people.rnd() * L.length)]); p.av.gesture('talk'); } }
  // ---- the player's own race
  acts(t: Thing): Act[] {
    const H = this.things.hands, L: Act[] = [{ label: 'Take a cup of water', run: () => { this.things.give('waterCup'); audio.play('drink', t.at, .5); this.things.act('use', 0); this.mark(); } }]; void H; if (t.placed.kind !== 'bibTable' || !this.on) return L;
    L.unshift(this.me ? { label: 'Hand the number back', run: () => { this.quit(); this.note('You hand the number back. Nobody minds.'); } } : { label: 'Pin on a number', run: () => { this.me = { on: false, t: 0, s: 0, off: 0, half: false, ahead: new Map(), passed: 0, by: 0 }; this.hers = bib(this.av, '9999'); audio.play('cloth', t.at, .6); this.things.act('use', 0); this.note(`Number 9999. Your race starts at the blue line and ends at the red one, past Harvard Street.${this.best ? ` Your best is ${clockwise(this.best)}.` : ''}`); } }); return L;
  }
  private quit() { if (!this.me) return; this.me = null; this.hers?.removeFromParent(); this.hers = null; }
  /** Somebody has left the course by the far end, so they are ahead for good. */
  private gone(p: Person) { const m = this.me; if (m?.on && m.ahead.get(p) === false) m.by++; m?.ahead.delete(p); }
  private mine(dt: number) {
    const m = this.me; if (!m) return; const p = this.people.player.body.pos, n = nearest(this.line, p.x, p.z), was = m.s; m.s = n.s; if (this.riding()) { if (m.on) { this.note('That is not running. They take your number.'); this.quit(); } return; }
    if (!m.on) { if (n.d < 7 && was < this.a && m.s >= this.a && m.s - was < 3) { m.on = true; m.t = 0; for (const r of this.runners) if (!r.away) m.ahead.set(r, this.at.get(r)!.s > m.s); audio.play('bell', null, .5); this.note('Go! Down Beacon Street, all the way to the red line.'); } else if (!this.on) { this.note('The race is over for this year. You take the number off.'); this.quit(); } return; }
    m.t += dt; for (const r of this.runners) { if (r.away || r.f.down) continue; const a = this.at.get(r)!.s > m.s + (m.ahead.get(r) ? -.4 : .4), b = m.ahead.get(r); if (b === undefined) { m.ahead.set(r, a); continue; } if (a !== b) { m.ahead.set(r, a); if (a) m.by++; else m.passed++; } }
    m.off = n.d > 13 ? m.off + dt : 0; if (m.off > 5) { this.note('You have left the course. They cross your number out.'); this.quit(); return; } if (!m.half && m.s > (this.a + this.b) / 2) { m.half = true; this.note(`Halfway. ${clockwise(m.t)}.`); }
    if (m.s < this.b) return; const net = m.passed - m.by, first = this.medal !== this.clock.day, record = !this.best || m.t < this.best; if (record) this.best = +m.t.toFixed(1); this.note(`Finished in ${clockwise(m.t)}${record ? ', your best yet' : ''}. ${net > 0 ? `You passed ${net} ${net === 1 ? 'runner' : 'runners'}.` : net < 0 ? `${-net} ${net === -1 ? 'runner' : 'runners'} passed you.` : 'You held your place.'}${first ? ' Somebody puts a medal in your hand.' : ''}`); audio.play('bell', null, .6); if (first) { this.medal = this.clock.day; this.things.give('medal'); } this.quit(); this.mark();
  }
  save() { return { best: this.best, medal: this.medal }; }
  load(d?: ReturnType<Marathon['save']>) { this.best = d?.best ?? 0; this.medal = d?.medal ?? -1; }
}
