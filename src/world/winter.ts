import * as THREE from 'three';
import { audio } from '../core/audio';
import { OWNED, YARD_LOT } from '../data/ban';
import { SAVED, WINTER } from '../data/winter';
import type { People } from '../people/people';
import type { Player } from '../player/player';
import type { Things } from '../things/things';
import type { Car } from '../vehicles/car';
import type { Cars } from '../vehicles/cars';
import { Driver } from '../vehicles/driver';
import type { Traffic } from '../vehicles/traffic';
import { along, type P } from '../vehicles/roads';
import { CITY, onWalk } from './city';
import type { Clock } from './clock';
import type { Weather } from './weather';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What people do about snow: the plow, wheel ruts, trodden paths, digging, and the chair in the space you dug. */
export class Winter {
  plow: Car; private man: Driver | null = null; private t = 0; private slow = 0; private notes = new Map<string, string>(); private angry = new Set<string>(); note: (t: string) => void = () => {}; private dug: { at: P; left: number } | null = null; private seen: (p: THREE.Vector3) => boolean = () => true; private lines: { p: P[]; r: number }[] = []; private passes = 0; private told = false;
  constructor(private w: Weather, private cars: Cars, private traffic: Traffic, private clock: Clock, private people: People, private player: Player, private things: Things) {
    this.seen = p => traffic.seen(p); this.plow = cars.add('townplow', 'plow'); this.plow.owner = 'gus'; this.plow.locked = true; this.stable(); traffic.work = (who, h) => this.snowed && h > WINTER.work[0] && h < WINTER.work[1] && OWNED.some(o => o.owner === who); for (const l of cars.roads.lanes) { const r = CITY.roads[l.road]; this.lines.push({ p: l.pts, r: r.n === 'Beacon Street' ? 1.9 : Math.max(1.62, (r.h - 1.9) / 2 + .12) }); }
  }
  /** Is this a day when a clear space is worth something? */
  get snowed() { return this.w.deep > .05 && this.w.snow < .3; }
  private stable() { const [x, z, a] = YARD_LOT.plow; this.plow.blade = 0; this.plow.engine = this.plow.lights = false; this.plow.place(x, 0, z, a); }
  // ---- the plow
  private here(p: P) { const b = CITY.play; return p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3]; }
  private dirty(i: number) { const l = this.cars.roads.lanes[i]; let d = 0; for (const k of [.25, .5, .75]) { const q = along(l, l.len * k); if (this.here([q.x, q.z])) d += this.w.at(q.x, q.z) / 3; } return d; }
  private rounds(dt: number) {
    const c = this.plow; if (c.driver === 'player') return; if (!this.man) { if (c.touched || this.w.deep < .05 || c.dead || this.seen(c.pos) || (this.passes -= dt) > 0) return; const L = this.cars.roads.lanes, d = L.map((_, i) => this.dirty(i)); if (Math.max(...d) < .035) { this.passes = 20; return; } const starts = L.filter(l => this.here(l.pts[0]) && !this.seen(V(l.pts[0][0], 1, l.pts[0][1])) && Math.hypot(l.pts[0][0] - this.player.pos.x, l.pts[0][1] - this.player.pos.z) > 45 && this.cars.open(...l.pts[0], 9)); if (!starts.length) return; const s = starts.sort((a, b) => d[b.id] - d[a.id])[0]; c.place(s.pts[0][0], 0, s.pts[0][1], along(s, 1).yaw); this.man = new Driver(c, 'plow', this.traffic.street); this.man.hurry = .72; c.blade = 1; this.next(); return; }
    const D = this.man; D.step(dt); if (c.driver !== 'plow') { this.man = null; return; } if (D.done || D.stuck > 30) { if (!this.next()) { if (this.seen(c.pos)) { D.done = true; return; } D.quit(); this.man = null; this.passes = 25; this.stable(); } }
  }
  /** On to the worst street it can still reach. */
  private next() { const R = this.cars.roads, c = this.plow, a = R.locate(c.pos.x, c.pos.z, c.yaw); let best = 0, go: { w: number[]; s: number } | null = null; for (const l of R.lanes) { const d = this.dirty(l.id); if (d < .035 || l.id === a.lane.id && a.s > l.len * .5) continue; const w = R.way(a.lane.id, l.id, a.s, l.len - 1); if (!w) continue; const k = d * 10 + l.len / 60 - w.length * .22; if (!go || k > best) { best = k; go = { w, s: l.len - 1 }; } } if (!go) return false; this.man!.follow(go.w, a.s, go.s); return true; }
  /** Hours have gone by, and so have the plow and everybody's boots. */
  catchUp() {
    const h = this.clock.hour, d = this.w.deep; if (this.man) { this.man.quit(); this.man = null; } if (!this.plow.touched) this.stable(); if (d < .05) return; const fresh = this.w.snow > .3 ? .035 : .004; for (const l of this.lines) for (let i = 0; i + 1 < l.p.length; i++) this.w.scrape(l.p[i], l.p[i + 1], l.r, .13, fresh); for (const n of this.cars.roads.nodes) this.w.clear(n.x, n.z, n.r + 1.2, fresh);
    if (this.w.snow < .3 && h > 8) for (const z of [-5.9, 5.9]) this.w.scrape([-34, z], [34, z], .5, 0, .012);
    if (this.w.snow < .3 && (h > 8 || this.w.index > 3)) { for (let x = CITY.play[0]; x < CITY.play[2]; x += .4) for (let z = CITY.play[1]; z < CITY.play[3]; z += .4) if (onWalk(x, z) && onWalk(x + .75, z) && onWalk(x - .75, z) && onWalk(x, z + .75) && onWalk(x, z - .75)) this.w.clear(x, z, .3, .006 + ((x * 7.3 + z * 3.1) % 1 + 1) % 1 * .03); }
    if (this.snowed && h > 8) for (const s of this.spots()) this.space(s.at, s.yaw);
  }
  private space(at: P, yaw: number) { const f = [Math.sin(yaw), Math.cos(yaw)]; this.w.scrape([at[0] - f[0] * 1.9, at[1] - f[1] * 1.9], [at[0] + f[0] * 1.9, at[1] + f[1] * 1.9], .95, 0, .01); }
  // ---- somebody's space
  private spots() { return this.traffic.locals.filter(l => OWNED.some(o => o.owner === l.owner)).map(l => ({ l, at: [l.spot.x, l.spot.z] as P, yaw: l.spot.yaw })); }
  private savers() {
    for (const { l, at, yaw } of this.spots()) {
      const id = 'saver-' + l.owner, chair = this.things.map.get(id), out = this.snowed && l.car.gone && !l.car.touched && this.traffic.work(l.owner, this.clock.hour), here = V(at[0], .8, at[1]);
      if (out && !chair && !this.angry.has(l.owner)) { if (this.seen(here)) continue; if (!this.cars.open(at[0], at[1], 2.6)) continue; this.space(at, yaw); this.things.spawn({ id, kind: 'saver', at: [at[0], .8, at[1]], turn: yaw * 180 / Math.PI + 90 }); }
      else if (!out && chair && chair.where !== 'gone' && chair.where !== 'held' && !this.seen(here)) { chair.gone(); this.things.map.delete(id); this.things.all.splice(this.things.all.indexOf(chair), 1); }
      if (!this.snowed) { this.angry.delete(l.owner); continue; } const c = this.cars.all.find(c => !c.gone && c.touched && c.owner !== l.owner && Math.hypot(c.pos.x - at[0], c.pos.z - at[1]) < 2.4 && c.speed < .3); if (!c || c.driver || !chair || this.angry.has(l.owner)) continue;
      const who = this.people.byId(l.owner); if (who && !who.away && who.f.dist(this.people.player) < 16 && this.seen(who.body.pos)) { this.people.say(who, SAVED.shout[l.owner] ?? SAVED.shout.any); this.crossed(l.owner); continue; } if (this.seen(c.pos) || c.pos.distanceTo(this.player.pos) < 25) continue; this.crossed(l.owner); c.broken.add('d0'); c.broken.add('d1'); c.locked = false; c.rig = c.rig; this.notes.set(c.id, SAVED.note[l.owner] ?? SAVED.note.any);
    }
    // And the space she dug for herself, unless something is standing in it.
    const c = this.traffic.hers; if (!this.snowed) { this.dug = null; return; } if (!c.gone && !c.driver && this.traffic.onStreet(c)) { if (this.w.at(c.pos.x, c.pos.z) < .03 && this.w.deep > .08) this.dug = { at: [c.pos.x, c.pos.z], left: 0 }; } else if (this.dug) { this.dug.left += .5; const p = V(this.dug.at[0], .5, this.dug.at[1]); if (this.dug.left > WINTER.patience && c.pos.distanceTo(p) > 6) { if (this.things.all.some(t => t.where === 'world' && t.item && t.item.size === 'big' && t.root.position.distanceTo(p) < 2.4)) { this.dug.left = 0; return; } if (this.seen(p) || !this.cars.open(p.x, p.z, 4)) return; const o = this.traffic.locals.filter(l => !l.owner && !l.car.gone && !this.seen(l.car.pos) && l.car.pos.distanceTo(p) < 70)[0]; if (o) { this.cars.park(o.car, { ...o.spot, x: p.x, z: p.z, yaw: this.cars.roads.locate(p.x, p.z, o.car.yaw).lane.pts.length ? along(this.cars.roads.locate(p.x, p.z).lane, this.cars.roads.locate(p.x, p.z).s).yaw : o.car.yaw }); if (!this.told) { this.told = true; this.note('Somebody is in the space you dug. People put a chair out for a reason.'); } } this.dug = null; } }
  }
  private crossed(owner: string) { this.angry.add(owner); const p = this.people.byId(owner); p?.heart.warm(-WINTER.grudge); p?.heart.flags.add('parked'); }
  /** The note under the wiper. */
  word(c: Car) { return this.notes.get(c.id) ?? ''; } read(c: Car) { const t = this.notes.get(c.id); if (t) { this.notes.delete(c.id); this.note(t); } }
  // ---- digging
  dig() { const p = this.player, f = p.forward, x = p.pos.x + f.x * .95, z = p.pos.z + f.z * .95; if (p.pos.y > .8) return false; return this.w.dig(x, z); }
  step(dt: number) {
    this.rounds(dt); const p = this.player, open = this.w.deep > .01 && p.pos.y < .8 && !this.people.town.law.indoors(p.pos), d = open ? this.w.at(p.pos.x, p.pos.z) : 0; p.wade = 1 - Math.min(.45, d * 1.15);
    if ((this.t += dt) < .1) return; const t = this.t; this.t = 0; if (this.w.deep > .008) {
      for (const c of this.cars.all) { if (c.gone || c.still || Math.abs(c.speed) < .5) continue; if (c.blade && c.contact) { const a = c.world3(-.4, 0, c.spec.L / 2 + .35), b = c.world3(-.4, 0, c.spec.L / 2 - .5); this.w.scrape([b.x, b.z], [a.x, a.z], 1.85, .13, .004); if (c === this.cars.car && Math.random() < .3) audio.play('scrape', a, .25); continue; } for (const s of [1, -1]) { const q = c.world3(s * c.spec.W * .4, 0, -1), n = this.w.at(q.x, q.z); if (n > .02) this.w.clear(q.x, q.z, .26, Math.max(.012, n * .5)); } }
      const feet = (b: Player) => { if (b.mode !== 'ground' || b.speed < .4 || b.pos.y > .8 || this.people.town.law.indoors(b.pos)) return; const n = this.w.at(b.pos.x, b.pos.z); if (n > .02) this.w.clear(b.pos.x, b.pos.z, .25, Math.max(.01, n * .7)); }; feet(p); for (const q of this.people.here) if (q.body.pos.distanceToSquared(p.pos) < 2500) feet(q.body);
    }
    if ((this.slow += t) > .5) { this.slow = 0; this.savers(); }
  }
  save() { return { notes: [...this.notes], angry: [...this.angry], dug: this.dug?.at ?? null }; }
  load(d: ReturnType<Winter['save']> | undefined) { this.notes = new Map(d?.notes ?? []); this.angry = new Set(d?.angry ?? []); this.dug = d?.dug ? { at: d.dug, left: 0 } : null; }
}
