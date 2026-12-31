import * as THREE from 'three';
import { audio } from '../core/audio';
import type { Car } from '../vehicles/car';
import type { Cars } from '../vehicles/cars';
import { Driver, type Street } from '../vehicles/driver';
import type { People } from '../people/people';
import type { Law } from './law';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Unit { car: Car; d: Driver; plan: number; out: boolean; still: number; off: boolean; loop: { set(r: number, v: number): void; move(p: THREE.Vector3): void; stop(): void } | null; }
/** Police cars. They come when there is something with an engine to chase, and pull up when it stops. */
export class Cruisers {
  units: Unit[] = []; private wait = 0; private n = 0; private tag: Car | null = null; /** Set by the game: is the player riding something? */ riding: () => boolean = () => false;
  constructor(private cars: Cars, private street: Street, private law: Law, private people: People, private seen: (p: THREE.Vector3) => boolean) {}
  get chasing() { return this.riding(); }
  private spawn() {
    const R = this.cars.roads, P = this.people.player.body.pos, all = R.lanes.flatMap(l => { const o: { l: typeof l; s: number; x: number; z: number; yaw: number }[] = []; for (let s = 4; s < l.len - 4; s += 12) { let i = 0; while (i < l.at.length - 2 && l.at[i + 1] < s) i++; const a = l.pts[i], b = l.pts[i + 1], k = (s - l.at[i]) / (l.at[i + 1] - l.at[i] || 1); o.push({ l, s, x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); } return o; });
    const ok = all.filter(q => { const d = Math.hypot(q.x - P.x, q.z - P.z); return d > 55 && d < 125 && this.cars.open(q.x, q.z, 8) && !this.seen(V(q.x, 1.2, q.z)); }); const t = R.locate(P.x, P.z); let q: typeof ok[number] | null = null, len = 1e9; for (let i = 0; i < 14 && ok.length; i++) { const k = ok[Math.floor(this.people.rnd() * ok.length)], w = R.way(k.l.id, t.lane.id, k.s, t.s); if (!w) continue; const n = w.reduce((a, i) => a + R.lanes[i].len + 12, 0) - k.s - (t.lane.len - t.s); if (n < len) { len = n; q = k; } }
    if (q) { const c = this.cars.add('police' + this.n++, 'cruiser'); c.owner = 'osei'; c.locked = true; c.place(q.x, 0, q.z, q.yaw); const d = new Driver(c, c.id, this.street); d.wild = true; d.hurry = 1.9; c.siren = true; this.units.push({ car: c, d, plan: 0, out: false, still: 0, off: false, loop: null }); return; }
  }
  /** The player has taken one, or it is wrecked. */
  drop(c: Car) { const i = this.units.findIndex(u => u.car === c); if (i < 0) return; this.units[i].loop?.stop(); c.siren = false; this.units[i].d.release(); this.units.splice(i, 1); }
  private gone(u: Unit) { u.loop?.stop(); u.d.quit(); this.units.splice(this.units.indexOf(u), 1); if (this.cars.car !== u.car) this.cars.remove(u.car); }
  clear() { for (const u of [...this.units]) this.gone(u); }
  step(dt: number) {
    const L = this.law, me = this.people.player, P = me.body.pos, ride = this.riding(), mine = this.cars.car; if (!ride) this.tag = null; const want = L.level && ride ? Math.min(2, L.level) : 0, on = this.units.filter(u => !u.off).length; if ((this.wait -= dt) <= 0 && on < want) { this.wait = 6; this.spawn(); }
    for (const u of [...this.units]) {
      const c = u.car, D = u.d, d = c.pos.distanceTo(P), eye = V(c.pos.x, c.pos.y + 1.2, c.pos.z), sees = !u.off && d < 58 && !L.hidden() && (L.known || this.tag !== null && this.tag === mine) && L.spotClear(eye, P.clone().setY(P.y + 1)); if (c.dead || !c.upright && c.still) { u.off = true; if (d > 60 && !this.seen(c.pos)) { this.gone(u); continue; } c.siren = false; D.quit(); u.loop?.stop(); u.loop = null; continue; }
      if (sees) { L.spot(); if (mine) this.tag = mine; } if (!L.level && !u.off) { u.off = true; c.siren = false; D.wild = false; D.hurry = 1; const R = this.cars.roads, ends = R.lanes.filter(l => l.to < 0 && Math.hypot(...l.pts[l.pts.length - 1]) > 130), e = ends[Math.floor(this.people.rnd() * ends.length)], q = e.pts[e.pts.length - 1]; D.goTo(q[0], q[1]); } if (L.level && u.off && d < 90) { u.off = false; u.out = false; c.siren = true; D.wild = true; D.hurry = 1.9; u.plan = 0; }
      if (u.off) { D.step(dt); if ((D.done || d > 70 || D.stuck > 20) && !this.seen(c.pos)) this.gone(u); u.loop?.stop(); u.loop = null; continue; }
      if (audio.ctx && !u.loop) u.loop = audio.loop('alarm', c.pos, .55) as unknown as Unit['loop']; u.loop?.move(c.pos);
      // Pull up beside somebody who has stopped, and get out.
      const slow = me.body.vel.length() < 2.6; if (d < 13 && slow) { u.still += dt; c.pedals.gas = 0; c.pedals.brake = 1; c.pedals.steer = 0; if (u.still > .5 && !u.out && Math.abs(c.speed) < 1.5) { const o = this.people.officers.find(o => o.away); if (o) { const q = c.world3(c.spec.W / 2 + .5, 0, c.spec.seat.z); o.arrive([q.x, q.z]); o.heard(P); c.swing(c.fronts[0], true); u.out = true; } } continue; } u.still = 0;
      if (u.out && ride && !slow && d > 13) { u.out = false; c.opening.fill(0); for (const o of this.people.officers) if (!o.away && o.f.dist(me) > 14 && o.body.pos.distanceTo(c.pos) < 9) o.leaveNow(); }
      if ((u.plan -= dt) <= 0) { u.plan = d < 24 ? .35 : 1.4; const aim = sees ? P.clone().addScaledVector(me.body.vel, Math.min(1.1, d * .03)) : L.last ?? P; if (d < 24 && sees) D.trail([[c.pos.x, c.pos.z], [aim.x, aim.z], [aim.x + (aim.x - c.pos.x) * .4, aim.z + (aim.z - c.pos.z) * .4]]); else if (!D.goTo(aim.x, aim.z)) D.trail([[c.pos.x, c.pos.z], [aim.x, aim.z]]); if (D.stuck > 5) u.plan = 3; }
      D.step(dt); if (D.stuck > 14 && !this.seen(c.pos)) this.gone(u);
    }
    if (L.level) L.onScene += this.units.filter(u => !u.off).length;
    // Officers left a long way behind go back to their car.
    if (ride) for (const o of this.people.officers) if (!o.away && o.f.dist(me) > 75 && !this.seen(o.body.pos)) o.leaveNow();
  }
}
