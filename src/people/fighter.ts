import * as THREE from 'three';
import { RAPIER, ALL, FIXED } from '../core/physics';
import { audio } from '../core/audio';
import { moveTime, type Avatar, type MoveName } from '../player/avatar';
import type { Player } from '../player/player';
import { STAND, LOW } from '../player/probe';
import { BLOWS, type Blow, type BlowName } from '../data/people';
import { BLEED } from '../data/guns';
import { Ragdoll } from './ragdoll';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** How much more than all their health somebody can take before they die of it. */ const LETHAL = 40;
export type Outcome = 'miss' | 'blocked' | 'turned' | 'hit' | 'down';
export interface Hurt { hurt: number; poise: number; push: number; up?: number; /** Which way it drives the body. */ dir: THREE.Vector3; from: Fighter | null; /** Where it lands. */ at?: THREE.Vector3; sound?: 'punch' | 'cloth' | 'thud'; }
/**
 * A body that can fight, whoever is driving it. The player and everybody else run exactly these rules: the same blows, the same
 * guard, the same falls.
 */
export class Fighter {
  health: number; poise = 100; private calm = 9; blow: { name: BlowName; spec: Blow; t: number; done: boolean; rate: number } | null = null; private queued: BlowName | null = null; private combo = 0; private since = 9;
  guard = false; private guardFor = 0; private dodge = 0; stun = 0; holds: Fighter | null = null; heldBy: Fighter | null = null; private held = 0; private struggle = 0;
  rag: Ragdoll | null = null; private out = 0; private rising = 0; private top = 0; /** Out cold, not just knocked over. */ cold = false; drags = false; aim: number | null = null; private aimFor = 0;
  /** Set by whoever is in charge of everybody. */
  others: () => Fighter[] = () => []; landed: (to: Fighter, what: Outcome, dmg: number) => void = () => {}; suffered: (h: Hurt, o: Outcome) => void = () => {}; fell: () => void = () => {}; rose: () => void = () => {}; crash: (at: THREE.Vector3, v: THREE.Vector3) => void = () => {};
  constructor(public id: string, public name: string, public body: Player, public av: Avatar, private world: RAPIER.World, public max = 100, public strength = .75, public size = 1) { this.health = max; }
  /** Dead: this one does not get up again. */ dead = false; private over = 0; /** Health lost each second to a wound. */ bleed = 0; private bleedFor = 0; /** Seconds of limping, and of an arm that will not hold still. */ hurtLeg = 0; hurtArm = 0; died: () => void = () => {};
  get down() { return this.body.mode === 'down'; }
  /** Free to act: on the ground, on their feet, not being thrown about. */
  get ready() { return this.body.mode === 'ground' && this.stun <= 0 && !this.heldBy && this.body.busy <= 0; }
  get busy() { return !!this.blow || this.dodge > 0; }
  get chest() { return this.rag ? this.rag.chest.p1.clone() : this.body.pos.clone().setY(this.body.pos.y + (this.body.stance === 'stand' ? 1.2 : .7)); }
  dist(o: Fighter) { return Math.hypot(o.body.pos.x - this.body.pos.x, o.body.pos.z - this.body.pos.z); }
  bearing(o: Fighter) { return Math.atan2(o.body.pos.x - this.body.pos.x, o.body.pos.z - this.body.pos.z); }
  sees(o: Fighter) { const a = this.chest, d = o.chest.sub(a), L = d.length(); return L < .3 || !this.world.castRay(new RAPIER.Ray(a, d.divideScalar(L)), L - .2, true, undefined, ALL, this.body.collider, undefined, c => c !== o.body.collider); }

  // ---- giving
  /** Turn to face a way for a while. */
  /** Somebody helps them up. */
  rouse() { if (this.rag && !this.cold) this.out = 0; }
  square(yaw: number, len = .7) { this.aim = yaw; this.aimFor = len; }
  /** The next punch in the run: jab, cross, hook. */
  punch() { if (this.blow) { if (this.blow.t > this.blow.spec.hit * .6) this.queued = 'jab'; return; } this.start((['jab', 'cross', 'hook'] as const)[this.since < .5 ? this.combo : 0]); }
  start(name: BlowName, rate = 1) {
    if (!this.ready || this.blow || this.dodge > 0 || (this.holds && name !== 'low')) return false; const spec = BLOWS[name] as Blow, b = this.body; if (b.stance !== 'stand' && !b.setStance('stand')) return false; const tired = b.stamina < .06; b.stamina = Math.max(0, b.stamina - spec.tire);
    this.guard = false; this.combo = name === 'jab' ? 1 : name === 'cross' ? 2 : 0; this.queued = null; this.blow = { name, spec, t: 0, done: false, rate: rate * (tired ? .65 : 1) }; this.av.gesture(name as MoveName, this.blow.rate); audio.play('whoosh', this.chest, name === 'heavy' || name === 'kick' ? .6 : .35);
    if (!this.holds) { const t = this.target(2.3); if (t) { this.square(this.bearing(t), spec.len / this.blow.rate + .25); const gap = this.dist(t) - .72; if (gap > 0) b.push.copy(V(Math.sin(this.aim!), 0, Math.cos(this.aim!))).multiplyScalar(Math.min(5.5, gap * 5.2 + .3)); } else { this.square(this.aim ?? b.yaw, spec.len / this.blow.rate + .15); b.push.set(Math.sin(this.aim!), 0, Math.cos(this.aim!)).multiplyScalar(spec.step ?? 0); } } return true;
  }
  /** Who a blow would go for: near, and roughly where this one is looking. */
  target(r: number, way = this.aim ?? this.body.yaw, lying = true): Fighter | null { let best: Fighter | null = null, s = 1e9; for (const o of this.others()) { if (o.down && (!lying || !o.rag)) continue; const d = this.dist(o), off = Math.abs(wrap(this.bearing(o) - way)), up = Math.abs(o.body.pos.y - this.body.pos.y); if (d > r || up > 1.1 || (off > 1.15 && d > .5)) continue; const k = d + off * 1.1 + (o.down ? 1.2 : 0); if (k < s && this.sees(o)) { s = k; best = o; } } return best; }
  private land(b: NonNullable<Fighter['blow']>) {
    const f = b.spec, y = this.body.yaw, dir = V(Math.sin(y), 0, Math.cos(y)), k = .62 + this.strength * .5; let o = this.holds; if (!o) { o = this.target(f.reach + .28, y); if (o && Math.abs(wrap(this.bearing(o) - y)) > .95 && this.dist(o) > .45) o = null; } if (!o) return;
    const at = o.rag ? o.chest : o.body.pos.clone().setY(o.body.pos.y + (f.low ? 1.0 : b.name === 'kick' ? 1.05 : 1.45)).addScaledVector(dir, -.12), r = o.take({ hurt: f.hurt * k, poise: f.poise * k * (b.rate < .7 ? .6 : 1), push: f.push * k, up: f.up, dir, from: this, at, sound: f.sound }); this.landed(o, r, f.hurt * k);
    if (r === 'turned') { this.stagger('hitF', .55, dir.clone().multiplyScalar(-2)); this.poise -= 25; }
  }
  // ---- taking
  /** Places where nobody can be hurt, or hurt anybody. */ static peace: (p: THREE.Vector3) => boolean = () => false;
  take(h: Hurt): Outcome {
    if (Fighter.peace(this.body.pos) || h.from && Fighter.peace(h.from.body.pos)) return 'miss';
    const b = this.body, dir = h.dir; this.calm = 0; if (this.dodge > .12) { this.suffered(h, 'miss'); return 'miss'; }
    if (this.rag) { this.rag.shove(dir.clone().multiplyScalar(h.push * .55).setY((h.up ?? .4) * .6), h.at ?? 'chest'); this.lose(h.hurt * .8); if (h.sound) audio.play(h.sound, this.chest, .8); this.out = Math.max(this.out, this.cold ? 0 : 1.2); this.suffered(h, 'hit'); return 'hit'; }
    if (this.down) { this.lose(h.hurt); this.suffered(h, 'hit'); return 'hit'; }
    const away = h.from ? wrap(this.bearing(h.from) - b.yaw) : wrap(Math.atan2(-dir.x, -dir.z) - b.yaw), front = Math.abs(away) < 1.05;
    if (this.guard && front && !this.heldBy) {
      const fresh = this.guardFor < .2 && !!h.from; b.stamina = Math.max(0, b.stamina - (fresh ? .02 : h.poise * .0022)); this.av.gesture('block'); audio.play(fresh ? 'wood' : 'cloth', this.chest, .9); b.push.addScaledVector(dir, h.push * .35);
      if (fresh) { this.suffered(h, 'turned'); return 'turned'; } this.lose(h.hurt * .12); if (b.stamina > 0) { this.suffered(h, 'blocked'); return 'blocked'; } this.guard = false; // worn through
    }
    if (h.sound) audio.play(h.sound, this.chest); this.lose(h.hurt); this.poise -= h.poise / (.55 + this.strength * .6);
    if (this.health <= 0 || this.poise <= 0) { this.fall(dir.clone().multiplyScalar(h.push * .55), dir.clone().multiplyScalar(1.2 + h.push * .75).setY((h.up ?? .8)), h.at); this.suffered(h, 'down'); return 'down'; }
    this.stagger(Math.abs(away) < .8 ? 'hitF' : Math.abs(away) > 2.3 ? 'hitB' : away > 0 ? 'hitL' : 'hitR', h.poise > 45 ? .5 : .3, dir.clone().multiplyScalar(h.push)); this.suffered(h, 'hit'); return 'hit';
  }
  /** The player, who can still fall off a school roof. */ static hero: Fighter | null = null;
  lose(n: number) { if (this !== Fighter.hero && Fighter.peace(this.chest)) return; const r = this.health - n; if (this.health > 0) this.over = 0; this.health = Math.max(0, r); this.calm = 0; if (r < 0 && !this.dead) { this.over -= r; if (this.over > LETHAL) this.die(); } }
  private die() { this.dead = true; this.cold = true; this.health = 0; this.bleed = 0; if (!this.rag && this.body.mode !== 'down') this.fall(V()); this.cold = true; this.died(); }
  /** Whole again, and awake. */
  mendAll() { this.health = this.max; this.over = this.bleed = this.bleedFor = this.hurtLeg = this.hurtArm = 0; this.dead = false; }
  /** A bandage: stops the bleeding. */
  bandage(n: number) { this.bleed = this.bleedFor = 0; this.over = 0; this.hurtLeg *= .3; this.hurtArm *= .3; if (this.health > 0) this.health = Math.min(this.max, this.health + n); }
  /** Hit by a bullet. */
  shot(h: { hurt: number; dir: THREE.Vector3; from: Fighter | null; at: THREE.Vector3; zone: 'head' | 'body' | 'arm' | 'leg' }): Outcome {
    if (this.dead) { this.rag?.shove(h.dir.clone().multiplyScalar(1.6), h.at); return 'miss'; } if (Fighter.peace(this.body.pos) || h.from && Fighter.peace(h.from.body.pos)) return 'miss';
    const w: Hurt = { hurt: h.hurt, poise: 0, push: 1, dir: h.dir, from: h.from, at: h.at }; audio.play('cloth', this.chest, 1); this.bleed = Math.min(BLEED.most, this.bleed + h.hurt * BLEED.rate); this.bleedFor = BLEED.lasts; if (h.zone === 'leg') this.hurtLeg = 60; if (h.zone === 'arm') this.hurtArm = 50; const was = this.health; this.lose(h.hurt); if (this.dead) { this.rag?.shove(h.dir.clone().multiplyScalar(2.6).setY(.5), h.at); this.suffered(w, 'down'); return 'down'; }
    if (this.rag) { this.rag.shove(h.dir.clone().multiplyScalar(2), h.at); if (this.health <= 0) this.cold = true; this.suffered(w, 'hit'); return 'hit'; } if (this.down) { this.suffered(w, 'hit'); return 'hit'; }
    if (this.health <= 0 || h.zone === 'leg' && h.hurt > 14 && was < this.max * .8 || h.hurt > this.max * .55) { this.fall(h.dir.clone().multiplyScalar(1.1), h.dir.clone().multiplyScalar(2.2).setY(.6), h.at); this.suffered(w, 'down'); return 'down'; }
    this.stagger(Math.abs(wrap(Math.atan2(-h.dir.x, -h.dir.z) - this.body.yaw)) < 1.4 ? 'hitF' : 'hitB', .28, h.dir.clone().multiplyScalar(.9)); this.suffered(w, 'hit'); return 'hit';
  }
  private stagger(k: MoveName, len: number, push: THREE.Vector3) { this.blow = null; this.queued = null; this.stun = len; this.guard = false; this.body.push.copy(push); this.av.gesture(k); if (this.holds) this.let(); }
  /** Knocked off their feet. */
  fall(v: THREE.Vector3, blow?: THREE.Vector3, at?: THREE.Vector3) {
    if (this.rag) { if (blow) this.rag.shove(blow, 'all'); return; } const b = this.body; this.let(); this.heldBy?.let(); this.blow = null; this.queued = null; this.guard = false; this.stun = 0; this.aim = null; this.dodge = 0; this.rising = 0; const vel = b.vel.clone().add(v).addScaledVector(b.push, .5); if (b.mode === 'ground') vel.y = Math.max(0, vel.y); else vel.y = Math.max(-14, vel.y);
    b.seat = null; b.move = null; b.mode = 'down'; b.face = null; b.push.set(0, 0, 0); b.vel.set(0, 0, 0); b.collider.setEnabled(false); this.top = b.pos.y + 1; this.av.update(b, 1, 0); this.rag = new Ragdoll(this.world, this.av, vel, this.size); if (blow) this.rag.shove(blow, 'chest'); void at; this.cold = this.health <= 0; this.out = this.cold ? 16 : 1.1 + (1 - this.health / this.max) * 1.6; this.fell();
  }
  /** Put on their feet somewhere, whatever they were doing. */
  place(x: number, y: number, z: number, yaw: number) { this.let(); this.heldBy?.let(); this.rag?.end(); this.rag = null; this.cold = this.dead = false; this.over = this.bleed = this.hurtLeg = this.hurtArm = 0; this.blow = null; this.queued = null; this.guard = false; this.stun = this.dodge = this.rising = this.out = 0; this.aim = null; this.av.reset(); this.body.teleport(x, y, z, yaw); }
  private getUp() {
    const r = this.rag!, up = r.faceUp, k = up ? 'riseBack' : 'riseFront', L = this.av.layout(k), hip = r.hips.p1, head = r.head.p1.clone().sub(hip); const yaw = up ? Math.atan2(-head.x, -head.z) : Math.atan2(head.x, head.z), b = this.body, c = Math.cos(yaw), s = Math.sin(yaw), z = L.hips.z, x = L.hips.x;
    const p = V(hip.x - (x * c + z * s), hip.y, hip.z - (-x * s + z * c)), g = (q: THREE.Vector3) => { const h = b.probe.ray(q.x, hip.y + .25, q.z, { x: 0, y: -1, z: 0 }, 1.4, ALL); return h && h.timeOfImpact > 0 ? hip.y + .25 - h.timeOfImpact : null; }, fits = (q: THREE.Vector3, h: number) => { const y = g(q); if (y === null) return false; q.y = y + .02; return b.probe.clear(q, h); };
    let found: THREE.Vector3 | null = null, low = false; for (const h of [STAND, LOW]) { for (const d of [0, .2, .4, .6, .85]) { for (let i = 0; i < (d ? 10 : 1) && !found; i++) { const q = V(p.x + Math.sin(i * .628 + yaw) * d, 0, p.z + Math.cos(i * .628 + yaw) * d); const line = V(q.x - hip.x, 0, q.z - hip.z), l = line.length(); if (l > .05 && b.probe.ray(hip.x, hip.y + .12, hip.z, line.divideScalar(l), l, FIXED)) continue; if (fits(q, h)) { found = q; low = h === LOW; } } if (found) break; } if (found) break; }
    if (!found) found = V(hip.x, (g(hip) ?? hip.y - .1) + .02, hip.z);
    r.end(); this.rag = null; this.av.rise(k); b.pos.copy(found); b.prev.copy(found); b.yaw = b.prevYaw = yaw; b.setStance(low ? 'crouch' : 'stand', true); b.collider.setEnabled(true); b.sync(); this.rising = moveTime(k) - .15; this.poise = 70; if (this.cold) { this.cold = false; this.health = Math.max(this.health, this.max * .3); }
  }
  // ---- holding on to people
  grab(o: Fighter | null = this.target(1.25)): boolean {
    if (!this.ready || this.busy || !o || this.holds || o.heldBy) return false; if (Math.abs(wrap(this.bearing(o) - this.body.yaw)) > 1.3 && this.dist(o) > .5) return false; this.body.setStance('stand'); this.guard = false; this.square(this.bearing(o), .4);
    if (o.rag) { this.holds = o; o.heldBy = this; this.drags = true; return true; } if (o.down) return false;
    if (o.guard && o.strength >= this.strength * .9) { audio.play('cloth', o.chest); o.landed(this, 'blocked', 0); this.stagger('hitF', .3, V(-Math.sin(this.body.yaw), 0, -Math.cos(this.body.yaw))); return false; }
    if (o.holds) o.let(); o.blow = null; o.guard = false; o.body.setStance('stand', true); this.holds = o; o.heldBy = this; this.drags = false; this.held = 0; this.struggle = 0; audio.play('cloth', o.chest); o.suffered({ hurt: 0, poise: 0, push: 0, dir: V(), from: this }, 'hit'); return true;
  }
  /** Fight to get loose. */
  wriggle(n: number) { const g = this.heldBy; if (!g || this.rag) return; g.struggle += n * (.5 + this.strength) / (.5 + g.strength); if (g.struggle >= 1) { g.let(); const d = V(Math.sin(this.bearing(g)), 0, Math.cos(this.bearing(g))); g.stagger('hitF', .5, d.multiplyScalar(2.6)); audio.play('cloth', this.chest); } }
  let() { const o = this.holds; if (!o) return; this.holds = null; o.heldBy = null; this.drags = false; this.av.clutch = null; }
  /** Is this a throw that would end, or start, on school grounds? */
  private atSchool() { const y = this.body.yaw, p = this.body.pos; for (let i = 0; i <= 7; i++) if (Fighter.peace(V(p.x + Math.sin(y) * i, p.y, p.z + Math.cos(y) * i))) return true; return false; }
  throwHeld() { const o = this.holds; if (!o || this.stun > 0) return; if (this.atSchool()) { this.let(); return; } const y = this.body.yaw, d = V(Math.sin(y), 0, Math.cos(y)), k = (4.6 + this.strength * 3) / Math.sqrt(o.size); this.av.gesture('throw'); this.let(); this.body.stamina = Math.max(0, this.body.stamina - .12); audio.play('whoosh', o.chest, .7); this.square(y, .4); if (o.rag) { o.rag.shove(d.multiplyScalar(k * .4).setY(1), 'all'); return; } o.lose(3); o.fall(d.clone().multiplyScalar(k).setY(2.3), d.multiplyScalar(.8)); o.suffered({ hurt: 3, poise: 100, push: k, dir: d, from: this }, 'down'); }
  shoveHeld() { const o = this.holds; if (!o || o.rag || this.atSchool()) return this.let(); this.let(); this.start('shove'); }
  /** Slip a blow by stepping aside. `way` is a turn from straight ahead: left is positive. */
  slip(way: number) { const b = this.body; if (!this.ready || this.blow || this.dodge > 0 || b.stamina < .05) return false; b.stamina = Math.max(0, b.stamina - .11); this.dodge = .5; const y = b.yaw + way; b.push.set(Math.sin(y), 0, Math.cos(y)).multiplyScalar(5.4); this.av.gesture(wrap(way) >= 0 ? 'dodgeL' : 'dodgeR'); audio.play('cloth', this.chest, .5); return true; }

  /** Before the physics step: keep joints in range, and pull what is being dragged. */
  pre() { const r = this.rag; if (!r) return; const g = this.heldBy; if (g && r.age > .1) { const y = g.body.yaw, to = V(g.body.pos.x + Math.sin(y) * .5, g.body.pos.y + .62, g.body.pos.z + Math.cos(y) * .5).sub(r.chest.p1), L = to.length(); if (L > 1.8) g.let(); else { to.multiplyScalar(9); if (to.length() > 4) to.setLength(4); r.still = 0; for (const l of [r.chest, r.head]) l.body.setLinvel(to, true); } } r.bend(); }
  /** After the physics step. */
  step(dt: number) {
    const b = this.body; this.calm += dt; this.since += dt; this.stun = Math.max(0, this.stun - dt); this.dodge = Math.max(0, this.dodge - dt); this.guardFor = this.guard ? this.guardFor + dt : 0; if (this.calm > .9) this.poise = Math.min(100, this.poise + dt * 34); if (this.dead && this.rag) { this.out = 9; } this.hurtLeg = Math.max(0, this.hurtLeg - dt); this.hurtArm = Math.max(0, this.hurtArm - dt); b.lame = this.hurtLeg > 0 && !this.rag ? Math.min(1, this.hurtLeg / 6) : 0;
    if (this.bleed > 0 && !this.dead) { if (this.cold) this.lose(Math.max(1.25, this.bleed) * dt); else { this.lose(this.bleed * dt); if ((this.bleedFor -= dt) <= 0) this.bleed = 0; if (this.health <= 0 && !this.dead) { if (this.rag) this.cold = true; else if (!this.down) this.fall(V()); } } if (this.cold) this.out = Math.max(this.out, 4); }
    if (this.calm > 7 && !this.cold) this.health = Math.min(this.max * .7 > this.health ? this.health + dt * 1.4 : this.health, this.max);
    if (this.aimFor > 0 && (this.aimFor -= dt) <= 0) this.aim = null; if (b.crash) { const d = b.crash; b.crash = 0; if (b.mode === 'ground') { this.lose((d - 4) * 11); this.fall(V(0, -1, 0)); audio.play('thud', b.pos, 1.2); this.suffered({ hurt: (d - 4) * 11, poise: 100, push: 0, dir: V(), from: null }, 'down'); } }
    const w = this.blow; if (w) { const was = w.t; w.t += dt * w.rate; if (!w.done && w.t >= w.spec.hit && was < w.spec.hit + .1) { w.done = true; this.land(w); } if (this.blow === w && w.t >= w.spec.len) { this.blow = null; this.since = 0; if (this.queued) { b.busy = 0; this.punch(); } } }
    const o = this.holds; if (o) { if (!this.ready && this.stun > 0) this.let(); else if (!o.rag) {
      // Held at arm's length, facing whoever has hold of them.
      const y = b.yaw, to = V(b.pos.x + Math.sin(y) * .62 - o.body.pos.x, 0, b.pos.z + Math.cos(y) * .62 - o.body.pos.z), L = to.length(); if (L > 1.6 || Math.abs(o.body.pos.y - b.pos.y) > .8 || b.mode !== 'ground') this.let(); else { if (L > .01) o.body.nudge(to.multiplyScalar(Math.min(1, 6.5 * dt / L, 1))); o.body.busy = Math.max(o.body.busy, .05); o.body.face = wrap(y + Math.PI); o.body.fists = true; this.held += dt; this.struggle = Math.max(0, this.struggle - dt * .08); } }
      if (this.holds) { const L = o.av.bone('LeftArm').getWorldPosition(V()), R = o.av.bone('RightArm').getWorldPosition(V()), f = V(Math.sin(b.yaw), 0, Math.cos(b.yaw)), mid = L.clone().add(R).multiplyScalar(.5), left = V(f.z, 0, -f.x); const near = L.clone().sub(mid).dot(left) > 0 ? L : R, far = near === L ? R : L; this.av.clutch = [near.lerp(mid, .25).addScaledVector(f, -.07), far.lerp(mid, .25).addScaledVector(f, -.07)]; } }
    const r = this.rag; if (r) {
      r.step(dt); const h = r.hips.p1; this.top = Math.max(this.top, h.y); const g = b.probe.ray(h.x, h.y + .1, h.z, { x: 0, y: -1, z: 0 }, 3, ALL); b.pos.set(h.x, g && g.timeOfImpact > 0 ? Math.max(h.y - 1, h.y + .1 - g.timeOfImpact) : h.y - 1, h.z); b.yaw = b.prevYaw;
      if (r.speed.length() > 2.6) this.crash(r.chest.p1, r.speed); if (r.knock > 3.2) { audio.play('thud', h, Math.min(1.3, r.knock * .14)); const drop = this.top - h.y; this.top = h.y; if (r.knock > 5.5 || drop > 2.4) { this.lose(Math.max(0, r.knock - 5) * 3 + Math.max(0, drop - 2) * 9); if (this.health <= 0 && !this.cold) { this.cold = true; this.out = 16; } } r.knock = 0; }
      if (this.heldBy) this.out = Math.max(this.out, .8); if (r.still > .25 || r.age > 14) this.out -= dt; if (this.out <= 0 || (r.age > 20 && !this.cold)) { this.heldBy?.let(); this.getUp(); }
    } else if (this.down) { this.rising -= dt; if (this.rising <= 0) { b.mode = 'ground'; b.fallFrom = b.pos.y; b.landed = 0; this.rose(); } }
    this.av.shield = this.guard && !this.blow && this.dodge <= 0 && this.stun <= 0;
  }
  /** Face, fists and feet, handed to the body before it moves. */
  settle(fists: boolean) { const b = this.body; if (this.heldBy) return; b.face = this.aim; b.fists = fists || this.guard || !!this.blow || !!this.holds; if (this.stun > 0 || (this.blow && !this.holds)) b.busy = Math.max(b.busy, .02); }
}
