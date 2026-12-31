import * as THREE from 'three';
import { audio } from '../core/audio';
import { BAN, FEE, HERS, OWNED, YARD_LOT } from '../data/ban';
import type { Clock } from '../world/clock';
import type { Door } from '../world/door';
import type { Act, Target } from '../things/types';
import type { Hands } from '../things/things';
import { rng } from '../world/street';
import type { Car } from './car';
import type { Cars } from './cars';
import { Driver, type Street } from './driver';
import type { Lane, Spot } from './roads';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), KINDS = ['sedan', 'sedan', 'sedan', 'hatch', 'hatch', 'suv', 'suv', 'van'];
/** A car with a home on the street: where it stands by day, and when it goes and comes back. */
interface Local { car: Car; spot: Spot; owner: string; away: number; back: number; }
/** Cars passing through, cars at the kerb, and the hours when there must not be any. */
export class Traffic {
  /** Seconds the traffic has been moving, whatever the clock says. */ private ran = 0; drivers: Driver[] = []; locals: Local[] = []; street: Street; private r = rng(4711); private wait = 1; private n = 0; private slow = 0; private taken = new Map<Spot, Local>(); clear = false; mercy = false; /** What to tow, when somebody else decides. */ orders: ((c: Car) => boolean) | null = null; /** Streets closed today. */ closed: (l: Lane) => boolean = () => false; truck!: Car; tower: Driver | null = null; job: { car: Car; t: number; stage: 'out' | 'going' | 'hooking' | 'hauling' | 'in' | 'home' } | null = null; caught: Car[] = []; paid = false; seen: (p: THREE.Vector3) => boolean = () => true; towedHers: () => void = () => {}; private parkedAt = new Map<Car, number>(); hers!: Car; count = (h: number) => h < 1.5 ? 4 : h < 5 ? 2 : h < 7 ? 5 : h < 22 ? 10 : 6; private gate: Door[] = []; crew = '';
  constructor(private cars: Cars, private clock: Clock, private hands: Hands, doors: Door[], rail: (n: number) => boolean) {
    this.street = { roads: cars.roads, around: c => cars.around(c), time: () => this.ran, ice: 0, rail }; this.gate = doors.filter(d => d.spec.id.startsWith('yard.'));
  }
  // ---- at the kerb
  private near(p: [number, number]) { return this.cars.roads.spots.filter(s => !this.taken.has(s)).sort((a, b) => Math.hypot(a.x - p[0], a.z - p[1]) - Math.hypot(b.x - p[0], b.z - p[1]))[0]; }
  private settleIn(car: Car, spot: Spot, owner: string) { const r = this.r, l: Local = { car, spot, owner, away: 23 + r() * 2.7, back: 5.95 + r() * r() * 5 }; car.owner = owner; car.locked = r() < .62; this.taken.set(spot, l); this.locals.push(l); this.cars.park(car, spot, r() * 2 - 1); return l; }
  build() {
    const C = this.cars, r = this.r, h = C.add('hers', HERS.kind, HERS.paint); h.mine = true; h.locked = true; h.owner = 'player'; const s = this.near(HERS.near); this.taken.set(s, null as unknown as Local); C.park(h, s, .4); this.hers = h; this.parkedAt.set(h, this.clock.time); for (const o of OWNED) this.settleIn(C.add('of-' + o.owner, o.kind, o.paint), this.near(o.near), o.owner);
    const S = C.roads.spots, order = S.map(s => ({ s, k: r() + Math.hypot(s.x + 25, s.z - 20) / 260 })).sort((a, b) => a.k - b.k); let n = 0; for (const { s } of order) { if (n >= 105) break; if (this.taken.has(s)) continue; const k = KINDS[Math.floor(r() * KINDS.length)], P = (C.bodies && CARSPAINT(k)); this.settleIn(C.add('kerb' + n++, k, P[Math.floor(r() * P.length)]), s, ''); }
    this.truck = C.add('towtruck', 'tow'); this.truck.owner = 'gus'; this.truck.locked = true; this.truck.place(YARD_LOT.truck[0], 0, YARD_LOT.truck[1], YARD_LOT.truck[2]); this.settle();
  }
  /** Tonight this owner forgets. The same night always goes the same way. */
  private forgets(l: Local) { return rng(Math.floor(this.clock.time - 12 + 1e-6 < 0 ? 0 : (this.clock.time - 12) / 24) * 997 + this.locals.indexOf(l) * 31 + 5)() < BAN.forget; }
  work: (who: string, h: number) => boolean = () => false; private due(l: Local) { const h = this.clock.hour; if (l.owner && this.work(l.owner, h)) return false; const night = l.away >= 24 ? h >= l.away - 24 && h < l.back : h >= l.away || h < l.back; return !night || this.forgets(l); }
  /** After time has jumped: everything is where the hour says it should be. */
  settle() { for (const d of [...this.drivers]) if (this.cars.all.includes(d.car)) this.dismiss(d); else this.drivers.splice(this.drivers.indexOf(d), 1); for (const l of this.locals) { if (l.car.touched || this.caught.includes(l.car)) continue; const on = this.due(l); if (on === l.car.gone) this.put(l, on); } this.job = null; if (this.tower) { this.tower.quit(); this.tower = null; } if (this.truck && !this.truck.touched && this.cars.car !== this.truck) { this.truck.unhook(); this.truck.place(YARD_LOT.truck[0], 0, YARD_LOT.truck[1], YARD_LOT.truck[2]); } const h = this.clock.hour; if (this.mercy) { /* a mission took the time, not her */ } else if (h >= BAN.from + 1 && this.hers && this.offending(this.hers) && h < 12) this.impound(this.hers); else if (h >= 6 && h < 12 && this.hers && !this.spared(this.hers) && this.onStreet(this.hers) && this.stood(this.hers) > h - 5) this.impound(this.hers); this.wait = 0; }
  private put(l: Local, on: boolean) { if (on) { if (!this.cars.open(l.spot.x, l.spot.z)) return; l.car.hide(false); this.cars.park(l.car, l.spot, (this.locals.indexOf(l) % 7 - 3) / 3); } else l.car.hide(true); }
  // ---- going by
  private enter() { const R = this.cars.roads, starts = R.lanes.filter(l => l.from < 0 && !this.closed(l) && Math.hypot(l.pts[0][0], l.pts[0][1]) > 130); const l = starts[Math.floor(this.r() * starts.length)]; if (!l || !this.cars.open(l.pts[0][0], l.pts[0][1], 12)) return; const ids = [l.id]; for (let i = 0; i < 16; i++) { const L = R.lanes[ids[ids.length - 1]]; if (L.to < 0) break; const opt = L.next.filter(n => { const o = R.lanes[n.lane]; return !this.closed(o) && !(o.to < 0 && Math.hypot(o.pts[o.pts.length - 1][0], o.pts[o.pts.length - 1][1]) < 130) && !ids.includes(n.lane); }); if (!opt.length) break; const ahead = opt.find(n => R.lanes[n.lane].road === L.road); ids.push(ahead && this.r() < .55 ? ahead.lane : opt[Math.floor(this.r() * opt.length)].lane); } const last = R.lanes[ids[ids.length - 1]]; if (last.to >= 0) return;
    const k = KINDS[Math.floor(this.r() * KINDS.length)], P = CARSPAINT(k), c = this.cars.add('by' + this.n++, k, P[Math.floor(this.r() * P.length)]); c.place(l.pts[0][0], 0, l.pts[0][1], Math.atan2(l.pts[1][0] - l.pts[0][0], l.pts[1][1] - l.pts[0][1])); const d = new Driver(c, c.id, this.street); d.follow(ids); c.roll2(7); this.drivers.push(d); }
  private dismiss(d: Driver) { d.quit(); this.drivers.splice(this.drivers.indexOf(d), 1); if (!d.car.touched || d.car.driver === '' && !this.cars.car) { if (this.cars.car !== d.car && !d.car.trunk.length) this.cars.remove(d.car); } }
  /** Somebody else has the car now. */
  drop(c: Car) { const d = this.drivers.find(d => d.car === c); if (d) { d.release(); this.drivers.splice(this.drivers.indexOf(d), 1); } if (this.tower?.car === c) { this.tower.release(); this.tower = null; this.job = null; } const l = this.locals.find(l => l.car === c); if (l) { this.locals.splice(this.locals.indexOf(l), 1); this.taken.delete(l.spot); } const i = this.caught.indexOf(c); if (i >= 0) this.caught.splice(i, 1); }
  // ---- the ban
  get on() { const h = this.clock.hour; return h >= BAN.from && h < BAN.to; }
  private inYard(c: Car) { return c.pos.x > YARD_LOT.x[0] && c.pos.x < YARD_LOT.x[1] && c.pos.z > YARD_LOT.z[0] && c.pos.z < YARD_LOT.z[1]; }
  /** Standing on a street, rather than on somebody's lot. */
  onStreet(c: Car) { if (c.gone || this.inYard(c)) return false; const n = this.cars.roads.locate(c.pos.x, c.pos.z); return n.d < 6.5 && c.pos.y < .6; }
  private stood(c: Car) { return this.clock.time - (this.parkedAt.get(c) ?? this.clock.time); }
  /** Set by the game: streets that have been taken back from him. */ spared: (c: Car) => boolean = () => false;
  offending(c: Car) { if (this.orders) return !c.driver && !c.towed && !c.gone && this.orders(c); return this.on && !c.driver && !c.towed && !c.spec.gear && !this.spared(c) && this.onStreet(c) && (this.stood(c) > BAN.grace || this.locals.some(l => l.car === c)); }
  impound(c: Car) { const Y = YARD_LOT, s = Y.slots.find(([x, z]) => this.cars.open(x, z, 2.6)) ?? Y.slots[9]; c.unhook(); c.set(V(s[0], 0, s[1]), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), s[2])); c.ticket = BAN.ticket; c.touched = true; if (!this.caught.includes(c)) this.caught.push(c); if (c.mine) { this.paid = false; this.shut(true); this.towedHers(); } }
  private shut(on: boolean) { for (const g of this.gate) { if (on) { if (g.open) g.toggle(); g.locked = true; } else { g.locked = false; if (!g.open) g.toggle(); } } }
  private tow(dt: number) {
    const T = this.truck, C = this.cars; if (T.gone || T.dead || T.driver === 'player' || T.touched && !this.tower && !this.inYard(T)) { return; } const h = this.clock.hour, J = this.job, Y = YARD_LOT, gx = Y.gate.at;
    if (!this.tower) { if (!this.on || h > BAN.to - .5) return; const c = this.target(); if (!c) return; this.tower = new Driver(T, 'towtruck', this.street); T.locked = true; this.job = { car: c, t: 0, stage: 'out' }; if (this.inYard(T) && this.seen(T.pos)) this.tower.trail([[T.pos.x, T.pos.z], [gx, 77], [gx, 90], [57.9, 97]]); else { T.place(57.7, 0, 98, .14); this.tower.done = true; } return; }
    const D = this.tower; D.step(dt); const near = Math.hypot(T.pos.x - gx, T.pos.z - Y.z[1]) < 15; if (near !== this.nearGate) { this.nearGate = near; if (!this.paid) this.shut(!near); } if (!J) { this.tower.quit(); this.tower = null; return; } J.t += dt;
    if (J.stage === 'out') { if (D.done || J.t > 20) { J.stage = 'going'; J.t = 0; this.route(J.car); } }
    else if (J.stage === 'going') { if (!this.offending(J.car)) { const c = this.target(); if (c) { J.car = c; this.route(c); } else this.home(); return; } if (D.done && T.pos.distanceTo(J.car.pos) > 16) { this.home(); return; } if (D.done || T.pos.distanceTo(J.car.pos) < 8 && Math.abs(T.speed) < .5 && J.t > 6) { J.stage = 'hooking'; J.t = 0; audio.by = 'gus'; audio.play('metal', T.pos); audio.by = ''; J.car.ticket = BAN.ticket; } else if (J.t > 100) this.home(); }
    else if (J.stage === 'hooking') { T.pedals.brake = 1; if (J.t > 3.4) { if (this.offending(J.car)) { C.hitch(T, J.car); J.stage = 'hauling'; J.t = 0; if (!D.goTo(57.8, 95)) this.home(); if (J.car.mine) this.towedHers(); } else this.home(); } }
    else if (J.stage === 'hauling') { if (!T.hauling) { this.home(); return; } if (D.done && T.pos.distanceTo(V(57.8, 0, 95)) < 14) { J.stage = 'in'; J.t = 0; D.trail([[T.pos.x, T.pos.z], [gx, 88], [gx, 82], [gx, 74]]); } else if (J.t > 150 || D.done) { const c = T.hauling; T.unhook(); this.impound(c); this.home(); } }
    else if (J.stage === 'in') { if (D.done || J.t > 16) { const c = T.hauling; T.unhook(); if (c) this.impound(c); this.home(); } }
    else if (J.stage === 'home') { const next = this.target(); if (next && J.t > 2) { J.car = next; J.t = 0; J.stage = 'going'; this.route(next); return; } if (D.done || J.t > 90) { if (!this.seen(T.pos) || J.t > 120) { this.tower.quit(); this.tower = null; this.job = null; T.engine = T.lights = false; T.place(Y.truck[0], 0, Y.truck[1], Y.truck[2]); if (!this.paid) this.shut(true); } } }
  }
  private nearGate = false;
  private target() { let best: Car | null = null, d = 1e9; for (const c of this.cars.all) { if (!this.offending(c) || c === this.cars.car) continue; const k = c.pos.distanceTo(this.truck.pos) - (c.mine ? 60 : 0); if (k < d) { d = k; best = c; } } return best; }
  /** In front of the car, on its own side of the street. From inside the yard, out by the gate first. */
  private route(c: Car) { const T = this.truck, R = this.cars.roads, a = R.locate(c.pos.x, c.pos.z, c.yaw), D = this.tower!; D.side = 0; const l = a.lane, s = Math.min(l.len - .5, a.s + (c.spec.L + T.spec.L) / 2 + 1.2), q = { x: 0, z: 0 }; const f = R.locate(T.pos.x, T.pos.z, T.yaw), w = R.way(f.lane.id, l.id, f.s, s); void q; if (w) D.follow(w, f.s, s); else this.home(); }
  private home() { this.job = { car: this.job!.car, t: 0, stage: 'home' }; if (!this.tower!.goTo(57.8, 95)) this.tower!.done = true; }
  /** For anybody who asks where the player's car went. */
  whereHers() { return this.caught.some(c => c.mine) ? 'It is in Carmody\'s yard, by Beacon Street. The box on the gate takes money.' : null; }
  pay(): boolean { if (this.hands.cash < FEE) return false; this.hands.cash -= FEE; this.paid = true; this.shut(false); for (const c of this.caught) if (c.mine) c.ticket = 0; return true; }
  /** The box by the gate. */
  get box(): Target { const [x, z] = YARD_LOT.box; return { id: 'yard.box', name: 'Carmody & Daughters', at: V(x, 1.35, z + .2), size: .5, own: () => false, acts: (): Act[] => { const L: Act[] = [{ label: 'Read the notice', run: () => this.cars.note(`Tow $${BAN.tow}. Storage $${BAN.storage}. Handling $${BAN.handling}. Kindness free. Total $${FEE}, exact change.`) }]; if (this.caught.some(c => c.mine) && !this.paid) L.unshift({ label: `Pay $${FEE} to get yours back`, run: () => { if (this.pay()) { audio.play('coin', null, .7); audio.play('metal', V(x, 1.4, z)); this.cars.note('Thank you for parking with us. The gate is open.'); } else this.cars.note(`You have $${this.hands.cash}. It wants $${FEE}.`); } }); return L; } }; }
  step(dt: number) {
    this.ran += dt; for (const d of [...this.drivers]) { d.step(dt); if (d.done || d.car.gone || !d.car.upright && d.car.still) { if (!this.seen(d.car.pos) || d.car.pos.length() > 180) this.dismiss(d); } else if (d.jam > 45 && !this.seen(d.car.pos) || d.jam > 150 && d.car.pos.distanceTo(this.cars.player.pos) > 40) this.dismiss(d); } this.tow(dt);
    if ((this.wait -= dt) <= 0) { this.wait = 1.6 + this.r() * 2.5; if (!this.clear && this.drivers.length < this.count(this.clock.hour)) this.enter(); }
    if ((this.slow += dt) < .5) return; this.slow = 0; const h = this.hers; if (h.driver || !this.parkedAt.has(h)) this.parkedAt.set(h, this.clock.time); if (this.caught.includes(h) && !this.inYard(h) && !h.towed) { this.caught.splice(this.caught.indexOf(h), 1); this.paid = false; } for (const c of this.cars.all) if (!c.spec.gear && c !== h && !this.locals.some(l => l.car === c)) { if (c.mine && this.caught.includes(c) && !this.inYard(c) && !c.towed) { this.caught.splice(this.caught.indexOf(c), 1); this.paid = false; } if (c.driver || !this.parkedAt.has(c)) this.parkedAt.set(c, this.clock.time); }
    for (const l of this.locals) { const c = l.car; if (c.driver || c.towed) continue; if (this.caught.includes(c)) { const hr = this.clock.hour; if (hr > 9 && hr < 16 && !this.seen(c.pos)) { this.caught.splice(this.caught.indexOf(c), 1); c.ticket = 0; c.touched = false; this.put(l, true); } continue; } const on = this.due(l); if (on === c.gone && (!on || !this.seen(V(l.spot.x, 1, l.spot.z))) && (on || !this.seen(c.pos))) { if (!on && c.touched && c.pos.distanceTo(V(l.spot.x, 0, l.spot.z)) > 3) continue; this.put(l, on); } }
  }
  save() { return { paid: +this.paid, caught: this.caught.map(c => c.id), at: +(this.parkedAt.get(this.hers) ?? this.clock.time).toFixed(3) }; }
  load(d: ReturnType<Traffic['save']> | undefined) { if (!d) return; this.paid = !!d.paid; this.caught = d.caught.map(id => this.cars.byId(id)).filter((c): c is Car => !!c); this.parkedAt.set(this.hers, d.at); }
}
import { CARS } from '../data/cars';
const CARSPAINT = (k: string) => CARS[k].paints;
