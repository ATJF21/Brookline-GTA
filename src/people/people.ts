import * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import { audio } from '../core/audio';
import type { Input } from '../core/input';
import { Avatar } from '../player/avatar';
import type { Player } from '../player/player';
import type { Things } from '../things/things';
import type { Door } from '../world/door';
import { PEOPLE } from '../data/people';
import { Fighter } from './fighter';
import { Person, type Neighbours } from './person';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), HEAVY = .24;
/** Everybody on the street, and the player's own fists. */
export class People implements Neighbours {
  people: Person[] = []; all: Fighter[] = []; player: Fighter; trail: THREE.Vector3[] = []; private seed = 7; private press = -1; private pushed = false; private mouse2 = false; line: { who: string; text: string; t: number } | null = null; mark: () => void = () => {}; private flown = new WeakSet<object>(); private feet = new Map<Person, number>();
  constructor(private world: RAPIER.World, private scene: THREE.Scene, public doors: Door[], private things: Things, body: Player, av: Avatar) {
    const f = this.player = new Fighter('player', 'You', body, av, world); f.others = () => this.people.map(p => p.f); this.all.push(f); f.crash = (at, v) => this.through(at, v); f.fell = () => { if (things.hands.held) things.hands.drop(); things.player.laden = false; this.press = -1; };
    things.struck = (held, dir) => { const o = f.target(1.45, Math.atan2(dir.x, dir.z)); if (!o) return false; const m = held.item!.mass, soft = held.item!.sound === 'cloth', k = soft ? .15 : 1; f.square(f.bearing(o), .4); const at = o.chest.setY(o.chest.y + .2), r = o.take({ hurt: (6 + Math.min(4, m) * 9) * k, poise: (38 + Math.min(4, m) * 34) * k, push: (1.6 + m) * k, up: 1.2, dir, from: f, at, sound: soft ? 'cloth' : 'punch' }); if (r !== 'miss') { if (held.item!.breaks) held.smash(dir.clone()); else audio.play(held.item!.sound ?? 'thud', at, .7); } return true; };
  }
  rnd = () => (this.seed = this.seed * 16807 % 2147483647) / 2147483647;
  async load(progress: (f: number) => void) {
    let n = 0; const made = await Promise.all(PEOPLE.map(async s => { const a = await Avatar.load(`./people/${s.model}.glb`, this.player.av); progress(++n / PEOPLE.length); return [s, a] as const; }));
    for (const [s, a] of made) { this.scene.add(a.root, a.blob); const p = new Person(s, a, this.world, this); p.f.crash = (at, v) => this.through(at, v); this.people.push(p); this.all.push(p.f); }
  }
  say = (p: Person, text: string) => { if (p.f.dist(this.player) < 16) this.line = { who: p.met ? p.spec.name : '', text, t: 1.6 + text.length * .055 }; };
  /** Somebody flying through the air takes the glass with them. */
  private through(at: THREE.Vector3, v: THREE.Vector3) { this.things.breakNear(at.clone().addScaledVector(v.clone().normalize(), .15), .42, v, 20); }
  get idle() { return !this.things.hands.held && this.things.hands.swing <= 0; }
  /** Fists: only with nothing in the hand. Taken before anything else can use the same buttons. */
  control(input: Input, yaw: number, dt: number) {
    const f = this.player, b = f.body; b.haul = f.holds ? (f.drags ? .5 : .62) : 1; if (f.heldBy) { if (input.take('Space') || input.take('Mouse0') || input.take('KeyE')) f.wriggle(.16); input.flush(); f.settle(true); return; }
    if (f.down) { this.press = -1; f.guard = false; input.flush(); return; } if (!this.idle || b.mode !== 'ground') { this.press = -1; f.guard = false; if (!this.idle) { f.settle(false); return; } }
    if (f.holds) {
      f.guard = false; if (!f.drags) { f.square(yaw, .1); } if (input.take('Mouse0') && !f.drags) f.start('low'); if (input.take('Mouse2') || input.take('KeyR')) { f.throwHeld(); this.mouse2 = true; } else if (input.take('KeyF')) f.shoveHeld(); else if (input.take('KeyQ') || input.take('KeyE')) f.let(); input.take('Space'); input.take('KeyC'); input.take('KeyZ'); f.settle(!f.drags); return;
    }
    if (b.mode !== 'ground') { f.settle(false); return; }
    if (!input.held('Mouse2')) this.mouse2 = false; const g = input.held('Mouse2') && !this.mouse2 && f.stun <= 0 && !f.blow && b.stance === 'stand'; input.take('Mouse2'); f.guard = g; if (g) { const t = f.target(3.2, yaw, false); f.square(t ? f.bearing(t) : yaw, .12); if (input.take('Space')) { const x = (input.held('KeyA') ? 1 : 0) - (input.held('KeyD') ? 1 : 0), z = (input.held('KeyW') ? 1 : 0) - (input.held('KeyS') ? 1 : 0); f.slip((x || z ? Math.atan2(x, z) : Math.PI) + yaw - b.yaw); } }
    const near = f.target(2.4, yaw); if (input.take('Mouse0')) { f.square(near ? f.bearing(near) : yaw, .3); if (b.speed > 3 && b.stance === 'stand') f.start('kick'); else if (near?.rag && f.dist(near) < 1.2) f.start('kick'); else if (b.stance === 'crouch') f.start('low'); else { this.press = 0; this.pushed = false; } }
    if (this.press >= 0) { this.press += dt; if (!input.held('Mouse0')) { if (!this.pushed) f.punch(); this.press = -1; } else if (this.press > HEAVY && !this.pushed && !f.busy) { this.pushed = f.start('heavy'); } }
    if (input.take('KeyR')) { const t = f.target(1.4, yaw); if (t) { f.square(f.bearing(t), .3); f.grab(t); } } if (input.take('KeyF') && f.target(2, yaw, false)) f.start('shove');
    const foe = this.close(); if (foe && !f.blow && !f.guard && b.stance === 'stand' && !input.held('ShiftLeft', 'ShiftRight')) f.square(f.bearing(foe), .1); f.settle(!!foe);
  }
  /** Fists come up when somebody means trouble. */
  private close(): Fighter | null { let best: Fighter | null = null, d = 4; for (const p of this.people) if (p.state === 'fighting' && p.foe === this.player && !p.f.down && p.f.dist(this.player) < d && Math.abs(p.body.pos.y - this.player.body.pos.y) < 1.2) { best = p.f; d = p.f.dist(this.player); } return best; }
  /** Just before the physics step. */
  pre(dt: number) { for (const p of this.people) { p.step(dt); p.f.settle(p.state === 'fighting'); } for (const f of this.all) f.pre(); }
  /** After the player's own step. */
  step(dt: number) {
    for (const p of this.people) p.body.step(dt, p.will, p.will.yaw); for (const f of this.all) f.step(dt); for (const f of this.all) if (!f.heldBy) f.body.free(dt); for (const p of this.people) p.after(dt); if (this.line && (this.line.t -= dt) <= 0) this.line = null;
    for (const p of this.people) { const b = p.body; if (b.mode !== 'ground' || b.speed < .4) continue; const k = (this.feet.get(p) ?? 1) - dt * b.speed / (b.speed > 2.5 ? 1.25 : .74); this.feet.set(p, k <= 0 ? 1 : k); if (k <= 0) audio.play('step', b.pos, b.speed > 2.5 ? .9 : .5); }
    // Nobody stands inside anybody else.
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) { const a = this.all[i], b = this.all[j]; if (a.down || b.down || a.holds === b || b.holds === a) continue; const d = V(b.body.pos.x - a.body.pos.x, 0, b.body.pos.z - a.body.pos.z), L = d.length(); if (L > .5 || Math.abs(a.body.pos.y - b.body.pos.y) > 1.5) continue; if (L < .01) d.set(1, 0, 0); d.normalize().multiplyScalar(Math.min(.03, (.52 - L) / 2)); b.body.nudge(d); a.body.nudge(d.negate()); }
    const p = this.player.body.pos, T = this.trail; if (this.player.body.mode === 'ground' && (!T.length || T[T.length - 1].distanceTo(p) > .55)) { if (T.length && T[T.length - 1].distanceTo(p) > 6) T.length = 0; T.push(p.clone()); if (T.length > 400) T.splice(0, 200); }
    // Things thrown at people land.
    for (const t of this.things.all) { const b = t.body; if (!b || !t.item || b.isSleeping()) continue; const s = t.vel.length(); if (s < 3.6) { this.flown.delete(t); continue; } if (this.flown.has(t)) continue; for (const o of this.people) { const c = o.f.chest, q = t.root.position; if (o.f.rag ? c.distanceTo(q) > .45 : Math.hypot(c.x - q.x, c.z - q.z) > .36 + Math.min(.2, t.ext.x) || q.y < o.body.pos.y || q.y > o.body.pos.y + 1.85) continue;
      this.flown.add(t); const m = t.item.mass, k = t.item.sound === 'cloth' ? .2 : 1, dir = t.vel.clone().setY(0).normalize(); o.f.take({ hurt: Math.min(45, (1.5 + m * s * .9) * k), poise: Math.min(140, (10 + m * s * 5.5) * k), push: Math.min(5, m * s * .35), up: .6, dir, from: this.player, at: q.clone(), sound: m > .4 ? 'punch' : 'cloth' }); if (t.item.breaks) t.smash(t.vel.clone().multiplyScalar(.2)); else { t.vel.multiplyScalar(-.18); b.setLinvel(t.vel, true); } break; } }
  }
  private view = new THREE.Frustum(); private ball = new THREE.Sphere(V(), 2.4); private m4 = new THREE.Matrix4();
  draw(alpha: number, dt: number, cam: THREE.PerspectiveCamera, inside: (p: THREE.Vector3) => boolean) { cam.updateMatrixWorld(); this.view.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (const p of this.people) { const d = p.body.pos.distanceTo(cam.position); this.ball.center.copy(p.body.pos).y += 1; p.av.update(p.body, alpha, dt); p.av.root.visible = d < 90 && this.view.intersectsSphere(this.ball); if (!p.av.root.visible) p.av.blob.visible = false; const dim = inside(p.body.pos) ? .35 : 1; for (const m of p.av.meshes) { const k = m.material as THREE.MeshStandardMaterial; k.envMapIntensity += (dim - k.envMapIntensity) * Math.min(1, dt * 5); m.castShadow = d < 40; } } }
  save() { return { me: +this.player.health.toFixed(1), who: Object.fromEntries(this.people.map(p => [p.id, p.save()])) }; }
  restore(d: ReturnType<People['save']> | undefined) { if (!d) return; this.player.health = Math.max(20, d.me); for (const p of this.people) if (d.who[p.id]) p.load(d.who[p.id]); }
}
