import * as THREE from 'three';
import { audio } from '../core/audio';
import { RAPIER, G, groups } from '../core/physics';
import { TURKEYS as T } from '../data/turkeys';
import type { Act, Target } from '../things/types';
import type { Cars } from '../vehicles/cars';
import type { Thing2 } from '../vehicles/driver';
import { along } from '../vehicles/roads';
import { STREET } from '../data/street';
import { CITY, CITY_TREES } from '../world/city';
import type { People } from './people';
import { TurkeyBody } from './turkeybody';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp, WALL = groups(0xffff, G.WORLD | G.THIN | G.CAR | G.DOOR);
type Mood = 'feeding' | 'going' | 'standing' | 'showing' | 'chasing' | 'fleeing' | 'roosting';
class Turkey implements Target {
  id: string; name: string; size = .34; at = V(); pos = V(); yaw = 0; speed = 0; mood: Mood = 'feeding'; body: TurkeyBody; t = 0; to = V(); private want = 0; private turnTo = 0; private feel = 0; private peckT = 0; air = 0; private from = V(); private wide = Math.random() * 6; private lost = 0;
  constructor(private F: Flock, n: number, public spec: { name: string; size: number; tom: boolean }) { this.id = 'turkey' + n; this.name = 'Turkey'; this.body = new TurkeyBody(spec.size, spec.tom); }
  own = () => false;
  acts(): Act[] { const H = this.F.people.things.hands.held, L: Act[] = []; if (this.mood === 'roosting' || this.air > 0) return L; if (H?.item?.use === 'eat') L.push({ label: `Give it the ${H.name.toLowerCase()}`, run: () => { this.F.people.things.hands.release(H); H.gone(); this.F.fed(this); } }); if (this.mood !== 'chasing') L.push({ label: 'Shoo', run: () => this.F.shoo(this) }); return L; }
  /** Into the air for a second and a bit, to come down somewhere else. */
  leap(to: THREE.Vector3) { this.from.copy(this.pos); this.to.copy(to); this.air = .001; audio.by = this.id; audio.play('cloth', this.pos, 1.3); audio.play('gobble', this.pos, 1); audio.by = ''; }
  flee(from: THREE.Vector3, far = 6) { const d = this.pos.clone().sub(from).setY(0).normalize(); let a = Math.atan2(d.x, d.z); for (const k of [0, .7, -.7, 1.4, -1.4]) if (this.free(a + k, 3)) { a += k; break; } this.to.set(this.pos.x + Math.sin(a) * far, 0, this.pos.z + Math.cos(a) * far); this.mood = 'fleeing'; this.t = 0; }
  private free(a: number, d: number) { const h = this.F.world.castRay(new RAPIER.Ray(V(this.pos.x, this.pos.y + .38, this.pos.z), V(Math.sin(a), 0, Math.cos(a))), d, true, undefined, WALL); return !h; }
  private walk(top: number, dt: number) { const dx = this.to.x - this.pos.x, dz = this.to.z - this.pos.z, d = Math.hypot(dx, dz); if ((this.feel -= dt) <= 0) { this.feel = .18; const a = Math.atan2(dx, dz), look = .7 + this.speed * .4; this.turnTo = a; if (!this.free(a, Math.min(look, d))) for (const k of [.5, -.5, 1, -1, 1.6, -1.6, 2.4]) if (this.free(a + k * (this.wide > 3 ? 1 : -1), look)) { this.turnTo = a + k * (this.wide > 3 ? 1 : -1); this.lost += .18; break; } } this.want = d < .35 ? 0 : top; this.yaw = wrap(this.yaw + clamp(wrap(this.turnTo - this.yaw), -5 * dt, 5 * dt)); return d < .5; }
  face(p: THREE.Vector3, dt: number) { this.yaw = wrap(this.yaw + clamp(wrap(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw), -4 * dt, 4 * dt)); }
  step(dt: number) {
    const F = this.F, me = F.people.player, mp = me.body.pos, d = Math.hypot(mp.x - this.pos.x, mp.z - this.pos.z), g = this.body.goal; this.t += dt; this.want = 0; g.down = g.reach = g.fan = g.flap = g.sit = 0;
    if (this.air > 0) { this.air += dt / 1.25; g.flap = 1; g.reach = .5; if (this.air >= 1) { this.air = 0; this.pos.copy(this.to); } else { const k = this.air; this.pos.lerpVectors(this.from, this.to, k); this.pos.y = this.from.y + (this.to.y - this.from.y) * k + Math.sin(k * Math.PI) * 1.7; this.yaw = Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z); } this.speed = 0; this.place(); return; }
    switch (this.mood) {
      case 'roosting': g.sit = 1; g.down = 0; this.speed = 0; this.place(); return;
      case 'going': if (this.walk(1.15, dt) || this.lost > 4) { this.lost = 0; this.mood = F.road ? 'standing' : 'feeding'; this.t = 0; } break;
      case 'standing': if (this.spec.tom && (d < 7 && !F.people.town.law.hidden() || F.held)) { g.fan = 1; this.face(F.held ? F.held : mp, dt); } else if (this.t % 9 < 4) g.down = 1; break;
      case 'feeding': if (this.t % (6 + this.wide) < 4) g.down = 1; else if (this.t % (6 + this.wide) < 4 + dt * 1.5) { const a = Math.random() * 6.28; this.to.set(this.pos.x + Math.sin(a) * 1.6, 0, this.pos.z + Math.cos(a) * 1.6); } else if (this.walk(.55, dt)) g.down = 1; break;
      case 'fleeing': this.walk(4.6, dt); g.reach = .4; g.flap = this.t < 1 ? .5 : 0; if (this.t > 2.6) { this.mood = 'standing'; this.t = 0; } break;
      case 'chasing': {
        const c = F.cars.car, high = mp.y - this.pos.y > 1.05; g.reach = 1; this.to.set(mp.x, 0, mp.z); const near = c ? F.cars.within(c, V(this.pos.x, .4, this.pos.z), .55) : d < .85; if (!near) { this.walk(c ? 5 : 4.35, dt); this.peckT = Math.max(this.peckT, .15); if (Math.random() < dt * .4) F.say(this); }
        else { this.face(mp, dt); g.down = this.peckT < .25 ? .45 : 0; if ((this.peckT -= dt) <= 0) { this.peckT = .75 + Math.random() * .5; F.say(this); if (c) { audio.by = this.id; audio.play('thud', this.pos, .6); audio.by = ''; c.health = Math.max(20, c.health - .4); } else if (!high && !me.down) me.take({ hurt: T.peck, poise: 14, push: 1.3, dir: V(mp.x - this.pos.x, 0, mp.z - this.pos.z).normalize(), from: null, sound: 'cloth' }); } } break;
      }
    }
    if (this.mood !== 'going') this.lost = 0; this.speed += clamp(this.want - this.speed, -10 * dt, 7 * dt); const s = this.speed * dt; if (s > 1e-5) { if (this.free(this.yaw, .28 + s)) { this.pos.x += Math.sin(this.yaw) * s; this.pos.z += Math.cos(this.yaw) * s; } else { this.speed *= .6; this.lost += dt * 2; } }
    if (d < .42 && d > .01 && Math.abs(mp.y - this.pos.y) < 1) { this.pos.x += (this.pos.x - mp.x) / d * dt * 1.5; this.pos.z += (this.pos.z - mp.z) / d * dt * 1.5; } for (const o of F.birds) if (o !== this) { const x = this.pos.x - o.pos.x, z = this.pos.z - o.pos.z, k = Math.hypot(x, z); if (k < .62 && k > .001) { this.pos.x += x / k * dt * .9; this.pos.z += z / k * dt * .9; } }
    const h = F.world.castRay(new RAPIER.Ray(V(this.pos.x, this.pos.y + .6, this.pos.z), { x: 0, y: -1, z: 0 }), 2.5, true, undefined, groups(0xffff, G.WORLD | G.THIN)); if (h && h.timeOfImpact > 0) this.pos.y += (this.pos.y + .6 - h.timeOfImpact - this.pos.y) * Math.min(1, dt * 14); this.place();
  }
  private place() { this.at.set(this.pos.x, this.pos.y + .55 * this.spec.size, this.pos.z); }
}
/** The turkeys of Coolidge Corner. They go where they like, stop where they like, and forget nothing. */
export class Flock {
  birds: Turkey[]; /** 0 to 1: what they think of her. */ grudge = 0; private stay = 20; road = true; private spot = 0; held: THREE.Vector3 | null = null; private slow = 0; private hot = 0; private said = 0; mark: () => void = () => {}; note: (t: string) => void = () => {}; seen: (p: THREE.Vector3) => boolean = () => true; private told = false; private day = -1; private rnd = Math.random;
  constructor(public world: RAPIER.World, scene: THREE.Scene, public people: People, public cars: Cars) { this.birds = T.birds.map((b, i) => new Turkey(this, i, b)); for (const b of this.birds) scene.add(b.body.root); people.town.law.ears.push({ id: 'turkeys', ear: () => this.lead.at.clone(), keen: 1.3, hear: n => this.hear(n.what, n.at, n.by) }); this.settle(); }
  get lead() { return this.birds[0]; }
  sample(tom: boolean) { return new TurkeyBody(1, tom); }
  say(b: Turkey) { if (this.said > 0) return; this.said = 1.1 + this.rnd(); audio.by = b.id; audio.play('gobble', b.at, .9); audio.by = ''; }
  /** Things they turn out to mind: a horn at close quarters, a fist, a boot, anything thrown. */
  hear(what: string, at: THREE.Vector3, by: string) {
    if (by || this.lead.mood === 'roosting') return; const near = this.birds.reduce((a, b) => b.pos.distanceTo(at) < a.pos.distanceTo(at) ? b : a), d = near.at.distanceTo(at); if (what === 'horn' && d < 15) { this.cross(T.horn); this.say(near); if (this.rnd() < .25 && this.grudge < .4) this.move(); return; }
    const p = this.people.player.body; if (what === 'whoosh') { const b = this.birds.find(b => !b.air && b.pos.distanceTo(p.pos) < 1.5 && Math.abs(wrap(Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z) - p.yaw)) < .9); if (b) this.hit(b, p.pos); return; } if (['thud', 'wood', 'metal', 'china', 'smash'].includes(what) && d < .75 && near.pos.distanceTo(p.pos) > 1.2) this.hit(near, at);
  }
  hit(b: Turkey, from: THREE.Vector3) { if (b.air > 0) return; this.people.things.fx.shatter(b.at.clone(), V(.2, .15, .2), 0x3b2a1e, 14, .06, V(0, 1, 0)); const a = b.pos.clone().sub(from).setY(0).normalize().multiplyScalar(2.6).add(b.pos); b.leap(this.land(b.pos, a)); this.cross(T.blow); }
  private land(p: THREE.Vector3, to: THREE.Vector3) { const d = to.clone().sub(p).setY(0), L = d.length() || 1, h = this.world.castRay(new RAPIER.Ray(V(p.x, p.y + .4, p.z), d.clone().normalize()), L + .4, true, undefined, WALL); if (h) d.setLength(Math.max(0, h.timeOfImpact - .5)); return V(p.x + d.x, p.y, p.z + d.z); }
  private cross(n: number) { const was = this.grudge; this.grudge = clamp(this.grudge + n, 0, 1); this.mark(); if (this.grudge >= T.war) { this.hot = 16; if (was < T.war) this.note('The turkeys will remember that.'); } }
  fed(b: Turkey) { audio.play('eat', b.pos, .8); this.grudge = Math.max(0, this.grudge - .5); this.hot = 0; for (const x of this.birds) if (x.mood === 'chasing') { x.mood = 'standing'; x.t = 0; } b.mood = 'feeding'; b.t = 0; this.note(this.grudge > .1 ? 'It eats, and watches you while it eats.' : 'It eats. You are, for now, forgiven.'); this.mark(); }
  shoo(b: Turkey) { const p = this.people.player.body.pos; audio.play('cloth', p, 1); if (b.spec.tom && this.rnd() < .45 || this.grudge > .3) { this.say(b); this.cross(.12); this.note('It does not care to be shooed.'); return; } for (const x of this.birds) if (x.pos.distanceTo(b.pos) < 5) x.flee(p, 7); this.stay = Math.min(this.stay, 3); }
  /** Off to another piece of road, or the pavement beside it. */
  private move() { const R = this.cars.roads.lanes.filter(l => { const m = along(l, l.len / 2), b = CITY.play; return m.x > b[0] + 25 && m.x < b[2] - 20 && m.z > b[1] + 20 && m.z < b[3] - 20; }), at = this.lead.pos; this.road = this.road ? this.rnd() < .4 : true; const l = R.map(l => { const s = this.rnd() * l.len, q = along(l, s); return { q, d: Math.hypot(q.x - at.x, q.z - at.z) }; }).filter(o => o.d > 6 && o.d < 34); const o = l[Math.floor(this.rnd() * l.length)]; if (!o) return; const side = this.road ? 1 : -1, off = this.road ? 1.2 : 4.6; void side; const c = V(o.q.x - Math.cos(o.q.yaw) * off * (this.road ? -1 : 1), 0, o.q.z + Math.sin(o.q.yaw) * off * (this.road ? -1 : 1)); this.birds.forEach((b, i) => { b.to.copy(c).add(V(Math.sin(i * 2.4) * (.6 + i * .35), 0, Math.cos(i * 2.4) * (.6 + i * .35))); b.mood = 'going'; b.t = 0; }); this.stay = (this.road ? T.block : T.graze) * (.6 + this.rnd()); this.spot++; }
  *targets(head: THREE.Vector3): Iterable<Target> { if (this.cars.car) return; for (const b of this.birds) if (b.at.distanceTo(head) < 2.1 && b.mood !== 'roosting') yield b; }
  /** What a driver sees in the road. */
  things(): Thing2[] { return this.birds.filter(b => b.mood !== 'roosting' && !b.air).map(b => ({ x: b.pos.x, z: b.pos.z, r: .4, v: 0, who: b.id })); }
  step(dt: number) {
    const h = this.people.town.clock.hour, me = this.people.player, mp = me.body.pos, storm = false; this.said -= dt; this.hot = Math.max(0, this.hot - dt); void storm;
    const d0 = Math.floor(this.people.now / 24); if (this.day >= 0 && d0 > this.day) this.grudge *= T.forget ** (d0 - this.day); this.day = d0;
    if ((this.slow += dt) > .4) { this.slow = 0; const night = h > T.bed || h < T.up; if (night !== (this.lead.mood === 'roosting')) { if (night) this.toRoost(); else if (!this.lead.air) { this.birds.forEach((b, i) => { b.mood = 'standing'; b.t = 0; const a = i * 1.7; b.leap(this.land(V(b.pos.x, .3, b.pos.z), V(b.pos.x + Math.sin(a) * 2, .1, b.pos.z + Math.cos(a) * 2)).setY(.1)); }); this.stay = 8; this.road = false; } }
      else if (!night) { const L = this.people.town.law, open = !L.indoors(mp) && !L.hidden() && !me.down, near = this.lead.pos.distanceTo(mp); if (this.grudge >= T.war && open && (near < T.sight || this.hot > 0 && near < 30) && (this.hot > 0 || L.spotClear(this.lead.at, V(mp.x, mp.y + 1, mp.z)))) { if (this.hot <= 0) this.say(this.lead); this.hot = Math.max(this.hot, 3); for (const b of this.birds) if (b.mood !== 'fleeing' && !b.air) b.mood = 'chasing'; } else for (const b of this.birds) if (b.mood === 'chasing') { b.mood = 'standing'; b.t = 0; } } }
    if (this.lead.mood !== 'chasing' && this.lead.mood !== 'roosting' && (this.stay -= dt) <= 0) this.move(); this.held = null;
    for (const c of this.cars.all) { if (c.gone || Math.abs(c.speed) < .4) continue; for (const b of this.birds) { if (b.air || b.mood === 'roosting' || b.pos.distanceToSquared(c.pos) > 40) continue; const l = c.local(b.pos); if (Math.abs(l.x) < c.spec.W / 2 + .3 && Math.abs(l.z) < c.spec.L / 2 + .35 + Math.abs(c.speed) * .05) { const s = l.x > 0 ? 1 : -1, out = V(s * (c.spec.W / 2 + 1.7), 0, l.z + .5).applyQuaternion(c.quat).add(c.pos).setY(b.pos.y); this.people.things.fx.shatter(b.at.clone(), V(.2, .15, .2), 0x3b2a1e, 10, .06, V(0, 1, 0)); b.leap(this.land(b.pos, out)); if (c === this.cars.car) this.cross(T.bumper); } } if (c.driver && c.driver !== 'player' && c.pos.distanceTo(this.lead.pos) < 8) this.held = c.pos; }
    for (const b of this.birds) b.step(dt); if (!this.told && this.grudge < .05 && this.lead.pos.distanceTo(mp) < 5 && this.lead.mood === 'standing' && !this.cars.car) { this.told = true; this.say(this.lead); }
  }
  private toRoost() { const at = this.lead.pos, L = [...STREET.trees.map(t => [t[0], t[1]]), ...CITY_TREES].map(([x, z]) => ({ x, z, d: Math.hypot(x - at.x, z - at.z) })).sort((a, b) => a.d - b.d)[0]; this.birds.forEach((b, i) => { const a = i * 1.57 + .4, p = V(L.x + Math.sin(a) * (.42 + i % 2 * .12), 4.02 + (i % 3) * .1, L.z + Math.cos(a) * (.42 + i % 2 * .12)); b.mood = 'roosting'; if (this.seen(b.pos)) b.leap(p); else { b.pos.copy(p); b.air = 0; } b.yaw = a; }); }
  /** After time has jumped. */
  settle() { const h = this.people.town.clock.hour, home = T.haunts[Math.floor(this.people.now / 24) % T.haunts.length]; this.birds.forEach((b, i) => { b.air = 0; b.mood = 'standing'; b.t = i; b.pos.set(home[0] + Math.sin(i * 2.4) * (.5 + i * .3), .1, home[1] + Math.cos(i * 2.4) * (.5 + i * .3)); b.yaw = i * 1.3; }); this.road = true; this.stay = T.block; this.hot = 0; if (h > T.bed || h < T.up) { const s = this.seen; this.seen = () => false; this.toRoost(); this.seen = s; } }
  draw(dt: number, eye: THREE.Vector3) { for (const b of this.birds) { const r = b.body.root, d = b.pos.distanceTo(eye); r.visible = d < 90; if (!r.visible) continue; r.position.copy(b.pos); r.rotation.y = b.yaw; b.body.update(dt, b.speed); } }
  save() { return { g: +this.grudge.toFixed(2), d: this.day }; } load(d: ReturnType<Flock['save']> | undefined) { this.grudge = d?.g ?? 0; this.day = d?.d ?? -1; this.settle(); }
}
