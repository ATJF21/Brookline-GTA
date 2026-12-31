import * as THREE from 'three';
import { audio } from '../core/audio';
import { RAPIER, G, groups } from '../core/physics';
import type { Act, Target } from '../things/types';
import type { Noise } from '../law/law';
import { DogBody, EASY } from './dogbody';
import type { Fighter } from './fighter';
import type { Town } from './watch';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), GROUND = groups(0xffff, G.WORLD | G.THIN | G.DOOR | G.PART), FOOD = new Set(['eat']);
type Mind = 'asleep' | 'resting' | 'following' | 'sniffing' | 'growling' | 'barking' | 'eating' | 'friendly' | 'hiding';
/**
 * Chowder, a beagle. He hears twice what people hear. He warns before he barks, and he can be won over with food. He is never
 * hurt by anything: when fists fly he gets out of the way.
 */
export class Dog implements Target {
  id = 'chowder'; name = 'Chowder'; at = V(); size = .28; pos = V(1.6, .15, -7.6); yaw = 0; speed = 0; mind: Mind = 'resting'; /** 0 a stranger, 1 a friend. */ trust = 0; private route: THREE.Vector3[] | null = null; private leg = 0; private stale = 9; private goal = V(); private t = 0; private yap = 0; private spot: THREE.Vector3 | null = null; private look = 0; private vis = 0; private meal: string | null = null; private anger = 0; private quiet = 0; private stir = 0; private pad = 0; private calmFor = 0;
  constructor(public body: DogBody, private world: RAPIER.World, private w: Town, private me: Fighter, private owner: () => { pos: THREE.Vector3; home: boolean; down: boolean } | null, private mark: () => void) { w.law.ears.push({ id: 'chowder', ear: () => V(this.pos.x, this.pos.y + .5, this.pos.z), keen: 1.7, hear: n => this.hear(n) }); this.body.root.visible = true; }
  own = () => false;
  get mood() { return this.mind; }
  acts(): Act[] {
    const L: Act[] = [], held = this.w.things.hands.held, food = held && FOOD.has(held.item?.use ?? '') ? held : null; if (food) L.push({ label: `Give him the ${food.name.toLowerCase()}`, run: () => { this.w.things.hands.release(food); this.eat(food); } }); if (this.mind !== 'barking' && this.mind !== 'growling' && this.mind !== 'hiding') L.push({ label: 'Pet him', run: () => this.pet() }); else if (this.trust > .2) L.push({ label: 'Hush him', run: () => { if (Math.random() < this.trust + .25) { this.friend(.1); this.mind = 'friendly'; this.calmFor = 12; } } }); return L;
  }
  private friend(n: number) { this.trust = Math.min(1, this.trust + n); this.mark(); }
  private pet() { this.friend(.12); this.t = 0; this.mind = 'friendly'; this.calmFor = 5 + this.trust * 25; this.stir = 0; audio.play('cloth', this.pos, .8); }
  private eat(food: { gone(): void; name: string }) { food.gone(); audio.play('eat', this.pos); this.friend(.65); this.mind = 'eating'; this.t = 0; this.anger = 0; }
  hear(n: Noise) {
    if (['peg', 'imani', 'chowder'].includes(n.by) || this.mind === 'eating' || this.mind === 'hiding') return; if (this.trust >= .5 && !n.by && !['glass', 'smash', 'crack', 'siren'].includes(n.what)) return; const loud = ['glass', 'smash', 'crack', 'siren', 'bell', 'bark'].includes(n.what), inside = this.w.law.indoors(n.at), home = this.w.law.indoors(this.pos);
    if (this.mind === 'asleep') { this.stir += loud ? 1 : (n.k - 1) * .3; if (this.stir < 1) return; this.mind = 'sniffing'; this.t = 0; } if (n.what === 'bell') { this.bark(); this.bark(); return; } if (!home && !loud) return; if (home && !inside && !loud) return; if (this.mind === 'resting' || this.mind === 'sniffing' || this.mind === 'following') { this.mind = 'sniffing'; this.spot = n.at.clone(); this.t = 0; if (loud) { this.anger = 1; this.quiet = 4; } }
  }
  private bark() { if (this.yap > 0) return; this.yap = .42 + Math.random() * .5; this.body.bark(); audio.by = 'chowder'; audio.play('bark', V(this.pos.x, this.pos.y + .5, this.pos.z), 1.1); audio.by = ''; }
  /** Walk or run there, by doors that stand open. */
  /** No way there: looking for one is dear, so only now and then. */ private lost = false;
  private go(to: THREE.Vector3, top: number, near: number, dt: number) {
    this.stale += dt; const d = Math.hypot(to.x - this.pos.x, to.z - this.pos.z); let want = 0; if (d < near && Math.abs(to.y - this.pos.y) < 1) { this.route = null; } else { if (this.lost ? this.stale > 2 : !this.route || this.goal.distanceTo(to) > .8 || this.stale > 4) { this.goal.copy(to); this.stale = 0; this.route = this.w.nav.path(this.pos, to, d => d.open); this.leg = 1; this.lost = !this.route; } const R = this.route; if (R) { while (this.leg < R.length - 1 && Math.hypot(R[this.leg].x - this.pos.x, R[this.leg].z - this.pos.z) < .32) this.leg++; const a = R[Math.min(this.leg + (Math.abs((R[this.leg + 2] ?? R[R.length - 1]).y - this.pos.y) < .05 ? 1 : 0), R.length - 1)], y = Math.atan2(a.x - this.pos.x, a.z - this.pos.z), off = wrap(y - this.yaw); this.yaw = wrap(this.yaw + THREE.MathUtils.clamp(off, -7 * dt, 7 * dt)); want = top * Math.max(.15, 1 - Math.abs(off) * .7) * Math.min(1, .35 + d * .5); if (this.leg >= R.length - 1 && Math.hypot(a.x - this.pos.x, a.z - this.pos.z) < .2) { this.route = null; want = 0; } } }
    this.speed += THREE.MathUtils.clamp(want - this.speed, -9 * dt, 6 * dt); const s = this.speed * dt; if (s > 1e-5) { const dir = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)), h = this.world.castRay(new RAPIER.Ray(V(this.pos.x, this.pos.y + .3, this.pos.z), dir), .3 + s, true, undefined, GROUND); if (!h || h.timeOfImpact === 0) { this.pos.addScaledVector(dir, s); } else { this.speed *= .5; this.stale += dt * 8; if (this.route) { const R = this.route[this.leg]; this.pos.lerp(V(R.x, this.pos.y, R.z), Math.min(1, dt * 2)); } } } return want === 0 && !this.route;
  }
  private face(p: THREE.Vector3, dt: number) { const o = wrap(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw); if (Math.abs(o) > .25) this.yaw = wrap(this.yaw + THREE.MathUtils.clamp(o, -3.4 * dt, 3.4 * dt)); this.body.goal.look = THREE.MathUtils.clamp(o, -1, 1); }
  step(dt: number, food: () => { at: THREE.Vector3; gone(): void; name: string } | null, brawl: THREE.Vector3 | null) {
    const L = this.w.law, me = this.me.body.pos, B = this.body, d = Math.hypot(me.x - this.pos.x, me.z - this.pos.z), level = Math.abs(me.y - this.pos.y) < 1.4; this.t += dt; this.yap = Math.max(0, this.yap - dt); this.quiet = Math.max(0, this.quiet - dt); this.calmFor = Math.max(0, this.calmFor - dt); this.stir = Math.max(0, this.stir - dt * .03); this.look -= dt; const eye = V(this.pos.x, this.pos.y + .5, this.pos.z);
    if (this.look <= 0) { this.look = .2; const smell = d < 2.2 && level && !L.hidden() && this.mind !== 'asleep' ? .6 : 0; this.vis = this.mind === 'asleep' ? 0 : Math.max(smell, L.sight(eye, this.yaw, .8)); const f = food(); if (f && this.mind !== 'eating' && this.mind !== 'asleep' && f.at.distanceTo(eye) < 3.2 && L.spotClear(eye, f.at.clone().setY(f.at.y + .08))) { if (f.at.distanceTo(this.pos) < .75) this.eat(f); else { this.meal = f.name; this.spot = f.at.clone(); } } else this.meal = null; }
    Object.assign(B.goal, EASY); const own = this.owner(), home = L.indoors(this.pos), wary = this.trust < .5 && this.calmFor <= 0, cross = wary && (L.place === 'trespass' || (L.place === 'prowl' && L.night)) && L.indoors(me) === home; B.goal.tail = .35 + this.trust * .3;
    if (brawl && this.mind !== 'hiding' && this.mind !== 'asleep' && brawl.distanceTo(this.pos) < 3.4) { this.mind = 'hiding'; this.t = 0; audio.by = 'chowder'; audio.play('whine', this.pos); audio.by = ''; const n = this.w.nav.around(this.pos.clone().add(this.pos.clone().sub(brawl).setY(0).normalize().multiplyScalar(6)), 2, Math.random); this.spot = n ?? this.pos.clone(); }
    if (this.meal && this.spot && this.mind !== 'hiding') { this.go(this.spot, 2.4, .5, dt); B.goal.low = .7; B.goal.wag = .7; }
    else switch (this.mind) {
      case 'asleep': this.speed = 0; B.goal.lie = B.goal.shut = 1; B.goal.tail = .1; if (!own?.home || (this.w.clock.hour > 7 && this.w.clock.hour < 21)) { this.mind = 'resting'; this.t = 0; } break;
      case 'eating': this.go(this.pos, 0, 9, dt); B.goal.low = 1; B.goal.wag = 1; if (this.t > 5) { this.mind = 'friendly'; this.calmFor = 60; this.t = 0; } break;
      case 'hiding': this.go(this.spot!, 5, .4, dt); B.goal.crouch = .8; B.goal.tail = 0; if (this.t > 7 && !brawl) { this.mind = 'resting'; this.t = 0; } break;
      case 'friendly': if (d > 1.7 && d < 14 && level) this.go(me, d > 5 ? 4.6 : 1.8, 1.4, dt); else { this.go(this.pos, 0, 9, dt); this.face(me, dt); B.goal.sit = 1; B.goal.lookUp = .6; } B.goal.wag = 1; B.goal.tail = .9; if (this.calmFor <= 0) { this.mind = 'resting'; this.t = 0; } break;
      case 'growling': this.go(this.pos, 0, 9, dt); this.face(me, dt); B.goal.crouch = 1; B.goal.tail = .75; if (this.t < dt * 1.5) { audio.by = 'chowder'; audio.play('growl', this.pos, 1); audio.by = ''; } if (!cross || this.vis <= 0) { if (this.t > 2) { this.mind = 'resting'; this.t = 0; } } else if (this.t > 2.6 || d < 1) { this.mind = 'barking'; this.t = 0; } break;
      case 'barking': { if (level && d > 2.4 && this.vis > 0) this.go(me, 3.4, 2, dt); else this.go(this.pos, 0, 9, dt); this.face(me, dt); B.goal.tail = 1; if (this.t % 4.4 < 2.6) this.bark(); if (this.vis > 0 && cross) this.quiet = 6; if (this.quiet <= 0 || !wary) { this.mind = 'resting'; this.t = 0; } break; }
      case 'sniffing': { const there = !this.spot || this.go(this.spot, 2.6, 1.2, dt) || this.t > 9; B.goal.low = there ? .9 : .2; if (cross && this.vis > .15) { this.mind = 'growling'; this.t = 0; } else if (this.anger > 0 && this.t > .8 && this.quiet > 0) this.bark(); if (this.t > 10) { this.anger = 0; this.mind = 'resting'; this.t = 0; } break; }
      default: {
        if (cross && this.vis > .15) { this.mind = 'growling'; this.t = 0; break; } const bed = V(3.75, 1.05, -19.35), night = !!own?.home, to = night ? bed : own && !own.down ? own.pos : V(2.35, .15, -7.2); const there = this.go(to, d > 0 && Math.hypot(to.x - this.pos.x, to.z - this.pos.z) > 5 ? 3.2 : 1.1, night ? .35 : 1.5, dt); if (night && there && L.night) { this.mind = 'asleep'; this.t = 0; this.stir = 0; break; } if (there) { if (this.t > 3) B.goal.sit = 1; if (night) B.goal.lie = 1; if (d < 3 && this.vis > 0) { this.face(me, dt); B.goal.lookUp = .5; B.goal.wag = .3 + this.trust * .7; } } else this.t = 0; }
    }
    const g = this.world.castRay(new RAPIER.Ray(V(this.pos.x, this.pos.y + .5, this.pos.z), { x: 0, y: -1, z: 0 }), 1.6, true, undefined, groups(0xffff, G.WORLD | G.THIN)); if (g && g.timeOfImpact > 0) this.pos.y += (this.pos.y + .5 - g.timeOfImpact - this.pos.y) * Math.min(1, dt * 14); if (d < .38 && level && d > .01) { this.pos.x += (this.pos.x - me.x) / d * dt * 1.4; this.pos.z += (this.pos.z - me.z) / d * dt * 1.4; } this.at.set(this.pos.x + Math.sin(this.yaw) * .12, this.pos.y + (B.goal.lie ? .16 : .4), this.pos.z + Math.cos(this.yaw) * .12);
    if (this.speed > .4 && (this.pad -= dt * this.speed) <= 0) { this.pad = .55; audio.by = 'chowder'; audio.play('click', this.pos, .12); audio.by = ''; }
  }
  /** Put him where he would be at this hour. */
  settle() { const o = this.owner(); this.route = null; this.speed = 0; this.t = 0; this.quiet = 0; if (o?.home) { this.pos.set(3.75, 1.2, -19.4); this.yaw = Math.PI; this.mind = this.w.law.night ? 'asleep' : 'resting'; } else { this.pos.set(1.6, .2, -7.6); this.mind = 'resting'; } }
  draw(dt: number, cam: THREE.Vector3) { const d = cam.distanceTo(this.pos); this.body.root.visible = d < 45; if (this.body.root.visible) this.body.update(V(this.pos.x, this.pos.y + (this.mind === 'asleep' ? .09 : 0), this.pos.z), this.yaw, this.speed, dt, d); }
  save() { return { p: [this.pos.x, this.pos.y, this.pos.z, this.yaw].map(v => +v.toFixed(2)), t: +this.trust.toFixed(2) }; }
  load(d: ReturnType<Dog['save']>) { this.pos.set(d.p[0], d.p[1], d.p[2]); this.yaw = d.p[3]; this.trust = d.t; this.mind = 'resting'; this.route = null; }
}
