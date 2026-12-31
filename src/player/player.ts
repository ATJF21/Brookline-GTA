import * as THREE from 'three';
import { RAPIER, G, groups, ALL, SOLID } from '../core/physics';
import type { Keys } from '../core/input';
import { Probe, R, STAND, LOW, type Ledge, type Pole, type Spot } from './probe';

export type Mode = 'ground' | 'air' | 'hang' | 'pole' | 'move' | 'sit' | /** Knocked over: the body goes where the ragdoll goes. */ 'down';
export interface Seat { /** Where the hips go. */ at: THREE.Vector3; yaw: number; lie: boolean; /** The floor is level with the seat, as in a bath. */ deep: boolean; from: THREE.Vector3; /** In something that moves: getting up is not just a matter of walking off. */ ride?: boolean; /** Standing up, holding on. */ stand?: boolean; }
export type Stance = 'stand' | 'crouch' | 'crawl';
export type MoveKind = 'vault' | 'step' | 'mantle' | 'grab' | 'lower';
interface Key { t: number; p: THREE.Vector3 }
export interface Move { kind: MoveKind; t: number; dur: number; keys: Key[]; yaw0: number; yaw1: number; then: Mode; low: boolean; ledge?: Ledge; tight?: boolean; }
export const HANG = 1.98, REACH = 2.72;
const HEIGHT: Record<Stance, number> = { stand: STAND, crouch: LOW, crawl: .6 }, SPEED = { walk: 1.6, run: 4.9, crouch: 1.0, crawl: .65 };
const v = new THREE.Vector3(), smooth = (x: number) => x * x * (3 - 2 * x), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The player's body: a capsule that walks, crouches, crawls, jumps and falls, plus scripted climbing moves checked before they start. */
export class Player {
  pos = new THREE.Vector3(); prev = new THREE.Vector3(); vel = new THREE.Vector3(); yaw = 0; prevYaw = 0;
  mode: Mode = 'air'; stance: Stance = 'stand'; move: Move | null = null; ledge: Ledge | null = null; pole: Pole | null = null;
  collider: RAPIER.Collider; probe: Probe; private kcc: RAPIER.KinematicCharacterController; private height = STAND;
  airTime = 0; fallFrom = 0; landed = 0; shimmy = 0; climbing = 0; jumpBuffer = 0; coyote = 0; private regrab = 0; private letUp = false; private wedged = 0; turnRate = 0; seat: Seat | null = null; /** 0 to 1. Running uses it up. */ stamina = 1; /** Seconds left of running further after a meal. */ fed = 0; tired = false; /** Carrying something big. */ laden = false; /** Seconds the feet are planted, while picking something up. */ busy = 0;
  /** Keep looking this way and step sideways, as in a fight. */ face: number | null = null; /** Fists up. */ fists = false; /** Slowed by hauling somebody along. */ haul = 1; /** How well feet grip: 1 on dry ground. */ slick = 1; /** Being shoved, or lunging: metres a second, dying away. */ push = new THREE.Vector3(); /** Natural speed of this person. */ pace = 1; /** Slowed by snow. */ wade = 1; /** A bad leg, 0 to 1. */ lame = 0; /** Metres fallen in a landing too hard to stay standing. */ crash = 0;
  constructor(world: RAPIER.World, group = G.PLAYER) {
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(STAND / 2 - R, R).setCollisionGroups(groups(group, 0xffff)));
    const k = this.kcc = world.createCharacterController(.015); k.setUp({ x: 0, y: 1, z: 0 }); k.setMaxSlopeClimbAngle(.87); k.setMinSlopeSlideAngle(.9); k.enableAutostep(.3, .1, false); k.enableSnapToGround(.3); k.setSlideEnabled(true);
    this.probe = new Probe(world, () => this.collider);
  }
  private sole = 0;
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get forward() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  teleport(x: number, y: number, z: number, yaw = 0) { this.pos.set(x, y, z); this.prev.copy(this.pos); this.vel.set(0, 0, 0); this.yaw = this.prevYaw = yaw; this.mode = 'air'; this.move = null; this.seat = null; this.busy = 0; this.face = null; this.fists = false; this.push.set(0, 0, 0); this.crash = 0; this.collider.setEnabled(true); this.setStance('stand', true); this.fallFrom = y; this.airTime = 0; this.sync(); }
  sync() { this.collider.setTranslation({ x: this.pos.x, y: this.pos.y + this.height / 2, z: this.pos.z }); }
  setStance(s: Stance, force = false) {
    const h = HEIGHT[s]; if (!force && h > this.height && !this.probe.clear(this.pos, h)) return false;
    this.stance = s; this.height = h; this.collider.setHalfHeight(Math.max(.005, h / 2 - R)); this.sync(); return true;
  }
  step(dt: number, input: Keys, camYaw: number) {
    this.prev.copy(this.pos); this.prevYaw = this.yaw; this.regrab = Math.max(0, this.regrab - dt); this.landed = Math.max(0, this.landed - dt); this.shimmy = 0; this.climbing = 0;
    const f = (input.held('KeyW', 'ArrowUp') ? 1 : 0) - (input.held('KeyS', 'ArrowDown') ? 1 : 0), s = (input.held('KeyD', 'ArrowRight') ? 1 : 0) - (input.held('KeyA', 'ArrowLeft') ? 1 : 0);
    const want = new THREE.Vector3(Math.sin(camYaw) * f - Math.cos(camYaw) * s, 0, Math.cos(camYaw) * f + Math.sin(camYaw) * s); if (want.lengthSq() > 0) want.normalize();
    if (input.take('Space')) this.jumpBuffer = .14; else this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    const crouch = input.take('KeyC'), crawl = input.take('KeyZ');
    switch (this.mode) {
      case 'move': this.stepMove(dt); break;
      case 'hang': this.stepHang(dt, f, s, crouch, want); break;
      case 'sit': if (this.seat?.ride) { this.jumpBuffer = 0; break; } this.vel.set(0, 0, 0); if (f < 0 || s !== 0 || f > 0 || this.jumpBuffer > 0 || crouch) { this.jumpBuffer = 0; this.stand(); } break;
      case 'pole': this.stepPole(dt, f, crouch); break;
      case 'down': this.vel.set(0, 0, 0); this.jumpBuffer = 0; break;
      default: this.stepFree(dt, input, want, crouch, crawl);
    }
    // A crowd can press somebody a few centimetres into the ground, and the mover cannot get them out again.
    if (this.mode === 'ground' && ++this.sole % 8 === 0) { const g = this.probe.ray(this.pos.x, this.pos.y + .42, this.pos.z, { x: 0, y: -1, z: 0 }, .42); if (g && g.normal.y > .9 && g.timeOfImpact > .1 && g.timeOfImpact < .4) this.pos.y += .42 - g.timeOfImpact + .012; }
    this.turnRate = wrap(this.yaw - this.prevYaw) / dt; this.sync();
  }

  sit(at: THREE.Vector3, yaw: number, lie: boolean, deep = false) { this.seat = { at: at.clone(), yaw, lie, deep, from: this.pos.clone() }; this.mode = 'sit'; this.vel.set(0, 0, 0); this.setStance('stand', true); this.pos.set(at.x, at.y - .45, at.z); this.prev.copy(this.pos); this.yaw = this.prevYaw = yaw; this.sync(); }
  /** Get up: in front of the seat if there is room, or beside it, or back where you came from. */
  stand() {
    const s = this.seat; if (!s) return; const f = new THREE.Vector3(Math.sin(s.yaw), 0, Math.cos(s.yaw)), r = new THREE.Vector3(f.z, 0, -f.x), spots = (s.lie ? [r.clone().multiplyScalar(.95), r.clone().multiplyScalar(-.95), r.clone().multiplyScalar(1.3), f.clone().multiplyScalar(1.4)] : [f.clone().multiplyScalar(.62), f.clone().multiplyScalar(.85), r.clone().multiplyScalar(.7), r.clone().multiplyScalar(-.7)]).map(d => d.add(s.at));
    for (const p of [...spots, s.from]) { const g = p === s.from ? null : this.probe.ray(p.x, s.at.y + .35, p.z, { x: 0, y: -1, z: 0 }, 1.6); if (p !== s.from) { if (!g || g.timeOfImpact === 0 || g.timeOfImpact < .3) continue; p.y = s.at.y + .35 - g.timeOfImpact + .02; } if (!this.probe.clear(p, STAND) && p !== s.from) continue; this.pos.copy(p); break; }
    this.seat = null; this.mode = 'ground'; this.prev.copy(this.pos); this.fallFrom = this.pos.y; this.landed = 0; this.sync();
  }
  /** Moved aside by a door or drawer. Returns false if there is no room to give way. */
  nudge(d: THREE.Vector3) { if (this.mode === 'sit' || this.mode === 'move' || this.mode === 'down') return false; this.kcc.computeColliderMovement(this.collider, { x: d.x, y: 0, z: d.z }, undefined, ALL); const m = this.kcc.computedMovement(); this.pos.x += m.x; this.pos.z += m.z; this.sync(); return Math.hypot(m.x, m.z) > d.length() * .3; }

  // ---- walking, jumping, falling
  private stepFree(dt: number, input: Keys, want: THREE.Vector3, crouch: boolean, crawl: boolean) {
    const ground = this.mode === 'ground', moving = this.busy <= 0 && want.lengthSq() > 0, sprint = input.held('ShiftLeft', 'ShiftRight') && !this.tired && !this.laden && this.face === null; this.busy = Math.max(0, this.busy - dt); this.fed = Math.max(0, this.fed - dt);
    if (sprint && moving && ground && this.speed > 2.5) this.stamina = Math.max(0, this.stamina - dt / (this.fed > 0 ? 90 : 35)); else this.stamina = Math.min(1, this.stamina + dt / (moving ? 16 : 9)); if (this.stamina === 0) this.tired = true; else if (this.stamina > .25) this.tired = false;
    if (ground) {
      if (crouch) this.setStance(this.stance === 'crouch' ? 'stand' : 'crouch') || this.setStance('crouch'); if (crawl) this.setStance(this.stance === 'crawl' ? 'crouch' : 'crawl');
      if (sprint && moving && this.stance === 'crouch') this.setStance('stand');
    }
    if (this.jumpBuffer > 0 && this.busy <= 0 && (ground || this.coyote > 0)) {
      if (this.stance === 'crawl') { this.jumpBuffer = 0; this.setStance('crouch'); }
      else if (this.stance === 'stand' || this.setStance('stand')) { this.jumpBuffer = 0; if (this.tryClimb(moving ? want : this.forward, moving)) return; if (this.landed < .12) { this.vel.y = 4.7; this.mode = 'air'; this.coyote = 0; this.airTime = 0; this.fallFrom = this.pos.y; } }
    }
    const top = this.stance === 'crawl' ? SPEED.crawl : this.stance === 'crouch' ? SPEED.crouch : sprint ? SPEED.run * this.pace : SPEED.walk, slow = (this.landed > .05 ? .35 : 1) * this.haul * this.wade * (1 - .42 * this.lame), acc = this.mode === 'ground' ? (moving ? 16 : 22) * this.slick : 5;
    if (this.face !== null && this.mode === 'ground') { const d = wrap(this.face - this.yaw); this.yaw = wrap(this.yaw + THREE.MathUtils.clamp(d, -13 * dt, 13 * dt)); }
    else if (moving) { const a = Math.atan2(want.x, want.z), rate = this.stance === 'crawl' ? 3 : this.mode === 'air' ? 4 : 11, d = wrap(a - this.yaw); this.yaw = wrap(this.yaw + THREE.MathUtils.clamp(d, -rate * dt, rate * dt)); }
    const face = moving && this.mode === 'ground' && this.face === null ? this.forward.lerp(want, .55).normalize() : want, tx = face.x * top * slow, tz = face.z * top * slow, dx = tx - this.vel.x, dz = tz - this.vel.z, dl = Math.hypot(dx, dz), k = dl > 0 ? Math.min(1, acc * dt / dl) : 0;
    if (this.mode === 'ground' || moving) { this.vel.x += dx * k; this.vel.z += dz * k; }
    this.vel.y = this.mode === 'ground' ? -2 : Math.max(-28, this.vel.y - 12.5 * dt);
    let mx = (this.vel.x + this.push.x) * dt, mz = (this.vel.z + this.push.z) * dt; this.push.multiplyScalar(Math.exp(-5.5 * dt)); if (this.push.lengthSq() < .01) this.push.set(0, 0, 0);
    if (this.mode === 'ground' && this.stance !== 'stand' && Math.hypot(mx, mz) > 1e-5) { // Low and slow: never walk off an edge by accident.
      const d = v.set(mx, 0, mz).normalize().clone(), ahead = this.probe.ray(this.pos.x + d.x * .2, this.pos.y + .3, this.pos.z + d.z * .2, { x: 0, y: -1, z: 0 }, .95);
      if (!ahead) { if (this.stance === 'crouch' && this.tryLower(d)) return; if (this.probe.clear(this.pos, STAND)) { mx = mz = 0; this.vel.x = this.vel.z = 0; } }
    }
    if (this.stance === 'crawl') { const p = this.crawlPush(); mx += p.x; mz += p.z; }
    // Follow the slope underfoot, so stairs and roofs are walked at walking speed.
    let my = -.004, deck: number | null = null, deck2 = -1, deckY = 0; if (this.mode === 'ground' && this.vel.y <= 0) { // Things that move have flat tops that the sweep would catch on: leave them out of it, and stand on them directly.
      const h = this.probe.ray(this.pos.x, this.pos.y + .3, this.pos.z, { x: 0, y: -1, z: 0 }, .5, ALL); if (h && h.timeOfImpact > 0 && h.normal.y > .97 && (h.collider.collisionGroups() >>> 16) & G.CAR) { deck = h.collider.handle; deckY = this.pos.y + .3 - h.timeOfImpact; my = 0; const L = Math.hypot(mx, mz); if (L > 1e-5) { const n = this.probe.ray(this.pos.x + mx / L * .55, this.pos.y + .3, this.pos.z + mz / L * .55, { x: 0, y: -1, z: 0 }, .5, ALL); if (n && n.normal.y > .97 && Math.abs(this.pos.y + .3 - n.timeOfImpact - deckY) < .06 && (n.collider.collisionGroups() >>> 16) & G.CAR) deck2 = n.collider.handle; } } }
    if (deck === null && this.mode === 'ground') { const g = this.probe.ray(this.pos.x, this.pos.y + .3, this.pos.z, { x: 0, y: -1, z: 0 }, .7, ALL); if (g && g.timeOfImpact > 0 && g.normal.y > .65 && g.normal.y < .995) { const y = -(g.normal.x * mx + g.normal.z * mz) / g.normal.y, k = 1 / Math.hypot(1, y / Math.max(1e-5, Math.hypot(mx, mz))), f = .5 + .5 * k; mx *= f; mz *= f; my = y * f - .003; } }
    this.kcc.computeColliderMovement(this.collider, { x: mx, y: this.mode === 'ground' ? my : this.vel.y * dt, z: mz }, undefined, SOLID, deck === null ? undefined : c => c.handle !== deck && c.handle !== deck2);
    const m = this.kcc.computedMovement(), was = this.mode, on = deck !== null || this.kcc.computedGrounded() && this.vel.y <= .01; this.pos.x += m.x; this.pos.y += m.y; this.pos.z += m.z; if (deck !== null) this.pos.y = Math.max(this.pos.y, deckY + .012);
    if (this.mode === 'air' && this.vel.y > 0 && m.y < this.vel.y * dt * .5) this.vel.y = 0; // bumped a ceiling
    if (Math.hypot(this.vel.x, this.vel.z) > .1) { const r = Math.min(1, Math.hypot(m.x, m.z) / Math.max(1e-5, Math.hypot(mx, mz))); if (r < .6 && this.mode === 'ground') { this.vel.x *= .6 + r * .4; this.vel.z *= .6 + r * .4; } }
    if (on) { this.wedged = 0; if (was === 'air') this.land(); this.mode = 'ground'; this.coyote = .1; this.airTime = 0; this.fallFrom = this.pos.y; }
    else if (was === 'air' && this.airTime > .15 && Math.hypot(m.x, m.y, m.z) < .001) { // Wedged between two things: stand on them.
      this.wedged += dt; if (this.wedged > .15) { this.land(); this.mode = 'ground'; this.coyote = .1; this.airTime = 0; this.vel.set(0, 0, 0); if (moving) this.squeeze(want); }
    }
    else { if (was === 'ground') { this.vel.y = 0; this.fallFrom = this.pos.y; } this.mode = 'air'; this.coyote = Math.max(0, this.coyote - dt); this.airTime += dt; this.fallFrom = Math.max(this.fallFrom, this.pos.y); if (this.stance === 'crawl' && this.airTime > .15) this.setStance('crouch'); if (moving && this.regrab === 0 && this.airTime > .08) this.tryAirGrab(want); }
  }
  private exit: THREE.Vector3 | null = null; private feel = 0;
  /** If something has been pushed into this body, such as a chair or a door, ease it out to the nearest clear spot. */
  free(dt: number) {
    if (this.mode !== 'ground') { this.exit = null; return; } if (!this.exit) { if ((this.feel += dt) < .1) return; this.feel = 0; if (this.probe.clear(this.pos, this.height, .16)) return;
      out: for (const r of [.12, .22, .34, .48, .64, .8]) for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + this.yaw, d = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), p = this.pos.clone().addScaledVector(d, r); if (!this.probe.clear(p, this.height) || this.probe.ray(this.pos.x, this.pos.y + .9, this.pos.z, d, r + .1) || !this.probe.ray(p.x, p.y + .3, p.z, { x: 0, y: -1, z: 0 }, .7, ALL)) continue; this.exit = p; break out; }
      if (!this.exit) { if (this.stance === 'stand' && (this.probe.clear(this.pos, LOW) || this.probe.ray(this.pos.x, this.pos.y + .7, this.pos.z, { x: 0, y: 1, z: 0 }, 1))) this.setStance('crouch', true); return; } }
    const d = this.exit.clone().sub(this.pos).setY(0), L = d.length(); if (L < .02 || L > 1) { this.exit = null; return; } this.pos.addScaledVector(d, Math.min(1, 1.8 * dt / L)); this.sync();
  }
  /** Works the body out of a tight corner: the nearest clear spot, preferring the way the player is pushing. */
  private squeeze(want: THREE.Vector3) {
    for (const r of [.15, .3, .45, .6]) for (const a of [0, .6, -.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, 3.14]) for (const h of [0, .3, -.3]) { const c = Math.cos(a), s = Math.sin(a), p = new THREE.Vector3(this.pos.x + (want.x * c + want.z * s) * r, this.pos.y + h, this.pos.z + (want.z * c - want.x * s) * r); const d = p.clone().sub(this.pos), L = d.length(); if (this.probe.ray(this.pos.x, this.pos.y + 1.2, this.pos.z, d.divideScalar(L), L + .1, ALL) || !this.probe.clear(p, this.height)) continue; this.pos.copy(p); this.wedged = 0; this.mode = 'air'; return; }
  }
  private land() { const drop = this.fallFrom - this.pos.y; if (drop > 4.8) this.crash = drop; if (drop > 3.2) { this.landed = .75; this.vel.x *= .2; this.vel.z *= .2; } else if (drop > 1.2) this.landed = .16; else this.landed = .05; }
  /** Crawling bodies are long. Keep the head and feet out of walls by nudging the middle back. */
  private crawlPush() { const out = new THREE.Vector3(), f = this.forward; for (const [s, len] of [[1, .78], [-1, .72]]) { const h = this.probe.ray(this.pos.x, this.pos.y + .32, this.pos.z, { x: f.x * s, y: 0, z: f.z * s }, len, ALL); if (h) out.addScaledVector(f, -s * Math.min(.03, len - h.timeOfImpact)); } return out; }

  // ---- climbing decisions
  private tryClimb(dir: THREE.Vector3, moving: boolean): boolean {
    const ground = this.mode === 'ground', reach = R + .42 + Math.min(.5, this.speed * .12);
    const all = this.probe.ledges(this.pos, dir, reach, .3, REACH);
    for (const l of all) {
      const h = l.y - this.pos.y; if (h < .36) continue;
      if (h <= 1.28 && l.thick < .5) { const o = this.probe.over(l, h + 1.0); if (o) return this.begin('vault', l, o); }
      if (h <= 1.28) { const s = this.probe.stand(l); if (s) return this.begin('step', l, s); continue; }
      const s = l.thick >= .3 ? this.probe.stand(l) : this.probe.over(l, Math.max(1.35, h + .6)) ?? this.probe.stand(l);
      if (h <= 2.12 && s) return this.begin('mantle', l, s);
    }
    const pole = this.probe.pole(this.pos, dir, R + .7); if (pole && this.startPole(pole)) return true;
    // A gap in the wall a little to one side, such as an open window approached at an angle.
    const wall = this.probe.ray(this.pos.x, this.pos.y + .9, this.pos.z, dir, reach + .5); if (wall && Math.abs(wall.normal.y) < .3) {
      const into = new THREE.Vector3(-wall.normal.x, 0, -wall.normal.z).normalize(), side = new THREE.Vector3(-into.z, 0, into.x);
      for (const o of [0, .15, -.15, .3, -.3, .45, -.45, .6, -.6]) for (const l of this.probe.ledges(this.pos.clone().addScaledVector(side, o), into, reach, .5, 2.3)) { const h = l.y - this.pos.y; if (h > 2.12 || l.thick > .5) continue; const s = this.probe.over(l, Math.max(1.35, h + .6)); if (s?.tight) return this.begin(h <= 1.28 ? 'vault' : 'mantle', l, s); }
    }
    for (const l of all) { const h = l.y - this.pos.y; if (h < 1.75 || l.thick < .06 || !(ground || h < HANG + .3)) continue; const p = this.probe.hangPos(l, HANG); if (this.probe.clear(p, STAND, R - .05)) return this.grab(l, p); }
    const dirs = [dir, ...[0, 1, 2, 3].map(i => new THREE.Vector3(Math.round(Math.sin(i * Math.PI / 2)), 0, Math.round(Math.cos(i * Math.PI / 2))))], o = this.probe.overhang(this.pos, moving ? dirs : dirs, REACH, HANG); if (o) return this.grab(o.ledge, o.hang);
    return false;
  }
  private tryAirGrab(dir: THREE.Vector3) {
    if (this.vel.y > 3.2) return;
    for (const l of this.probe.ledges(this.pos, dir, R + .28, .5, HANG + .25)) {
      const h = l.y - this.pos.y; if (l.thick < .06) continue; if (h > HANG - .5) { const p = this.probe.hangPos(l, HANG); if (this.probe.clear(p, STAND, R - .05)) { this.grab(l, p); return; } }
      else if (this.vel.y < 1) { const s = l.thick >= .3 ? this.probe.stand(l) : this.probe.over(l, 1.35); if (s) { this.begin(h > 1.28 ? 'mantle' : 'step', l, s); return; } }
    }
  }
  private yawOf(d: THREE.Vector3) { return Math.atan2(d.x, d.z); }
  private start(m: Omit<Move, 't' | 'yaw0'>) { this.move = { ...m, t: 0, yaw0: this.yaw }; this.mode = 'move'; this.vel.set(0, 0, 0); this.jumpBuffer = 0; this.stance = 'stand'; return true; }
  private begin(kind: 'vault' | 'step' | 'mantle', l: Ledge, to: Spot) {
    const a = this.pos.clone(), h = l.y - a.y, near = l.edge.clone().addScaledVector(l.into, -(R + .03)); near.y = a.y; const yaw1 = this.yawOf(l.into);
    if (to.tight) { // Through on the belly: up to the sill, along it until the hips are inside, then down.
      const up = near.clone(), on = l.edge.clone().addScaledVector(l.into, -.12), thru = to.pos.clone(); up.y = Math.max(a.y, l.y - .5); on.y = thru.y = l.y - .15; const dur = kind === 'mantle' ? 1.9 : 1.5;
      return this.start({ kind, dur, yaw1, then: 'ground', low: to.low, tight: true, ledge: l, keys: [{ t: 0, p: a }, { t: .36, p: up }, { t: .5, p: on }, { t: .8, p: thru }, { t: 1, p: to.pos }] });
    }
    const top = l.edge.clone().addScaledVector(l.into, l.thick < .3 ? l.thick / 2 : .16); top.y = l.y + .02;
    if (kind === 'vault') { const fast = this.speed > 3; const dur = (fast ? .62 : .85) + Math.max(0, h - .9) * .3, up = near.clone(); up.y = Math.max(a.y, l.y - .45); return this.start({ kind, dur, yaw1, then: 'ground', low: to.low, tight: to.tight, ledge: l, keys: [{ t: 0, p: a }, { t: .28, p: up }, { t: .55, p: top }, { t: 1, p: to.pos }] }); }
    if (kind === 'step') { const up = near.clone(); up.y = l.y - .2; return this.start({ kind, dur: .5 + h * .3, yaw1, then: 'ground', low: to.low, tight: to.tight, ledge: l, keys: [{ t: 0, p: a }, { t: .4, p: up }, { t: .75, p: top }, { t: 1, p: to.pos }] }); }
    const up = near.clone(); up.y = l.y - .3; const from = this.mode === 'hang' ? 0 : .25;
    return this.start({ kind, dur: 1.15 + from, yaw1, then: 'ground', low: to.low, tight: to.tight, ledge: l, keys: [{ t: 0, p: a }, { t: .5, p: up }, { t: .78, p: top }, { t: 1, p: to.pos }] });
  }
  private grab(l: Ledge, p: THREE.Vector3, kind: 'grab' | 'lower' = 'grab') { const a = this.pos.clone(), d = a.distanceTo(p), keys: Key[] = [{ t: 0, p: a }]; if (kind === 'lower') { const m = p.clone(); m.y = a.y - .25; keys.push({ t: .5, p: m }); this.letUp = true; } keys.push({ t: 1, p: p.clone() }); return this.start({ kind, dur: kind === 'lower' ? .8 : Math.min(.55, .16 + d * .3), yaw1: this.yawOf(l.into), then: 'hang', low: false, ledge: l, keys }); }
  /** Crouched at an edge: turn round and hang from it. */
  private tryLower(d: THREE.Vector3) {
    const out = this.pos.clone().addScaledVector(d, .85); out.y -= HANG; if (this.probe.ray(this.pos.x, this.pos.y + .5, this.pos.z, d, .85)) return false;
    for (const l of this.probe.ledges(out, d.clone().negate(), .85, HANG - .3, HANG + .2)) { const p = this.probe.hangPos(l, HANG); if (this.probe.clear(p, STAND, R - .05)) return this.grab(l, p, 'lower'); } return false;
  }
  private stepMove(dt: number) {
    const m = this.move!; m.t = Math.min(1, m.t + dt / m.dur); let i = 0; while (i < m.keys.length - 2 && m.t > m.keys[i + 1].t) i++;
    const a = m.keys[i], c = m.keys[i + 1]; this.pos.lerpVectors(a.p, c.p, smooth((m.t - a.t) / (c.t - a.t))); this.yaw = wrap(m.yaw0 + wrap(m.yaw1 - m.yaw0) * smooth(Math.min(1, m.t * 3)));
    if (m.t < 1) return; this.move = null; this.fallFrom = this.pos.y; this.airTime = 0; this.mode = m.then; this.regrab = .25;
    if (m.then === 'hang') { this.ledge = m.ledge!; this.setStance('stand', true); } else { this.setStance(m.low ? 'crouch' : 'stand', true); this.landed = 0; }
  }
  private stepHang(dt: number, f: number, s: number, drop: boolean, want: THREE.Vector3) {
    const l = this.ledge!; this.yaw = this.yawOf(l.into); this.vel.set(0, 0, 0);
    if (drop || f < 0) { this.release(); return; }
    if (f <= 0) this.letUp = false; // after lowering yourself off an edge, a held key does not climb straight back
    if (this.jumpBuffer > 0 || (f > 0 && !this.letUp)) {
      const jump = this.jumpBuffer > 0; this.jumpBuffer = 0; const to = l.thick >= .3 ? this.probe.stand(l) : null; if (to) { this.begin('mantle', l, to); return; }
      // A lip with a railing or parapet just behind it: go over that instead. Otherwise look for the next hold up.
      const lip = this.pos.clone(); lip.y = l.y - .02; for (const n of this.probe.ledges(lip, l.into, R + .55, .12, 1.4)) { const o = this.probe.over(n, 1.4) ?? this.probe.stand(n); if (o) { this.begin('mantle', { ...l, thick: l.thick }, o); this.move!.keys.splice(2, 1, { t: .62, p: l.edge.clone().addScaledVector(l.into, -.12).setY(l.y + .02) }, { t: .82, p: n.edge.clone().addScaledVector(n.into, n.thick / 2).setY(n.y + .02) }); this.move!.dur += .45; return; } }
      const over = this.probe.over(l, 1.35); if (over) { this.begin('mantle', l, over); return; }
      if (jump) for (const n of this.probe.ledges(this.pos, l.into, R + .4, HANG + .2, HANG + 1)) { const p = this.probe.hangPos(n, HANG); if (this.probe.clear(p, STAND, R - .05)) { this.grab(n, p); return; } }
    }
    if (s !== 0 && f === 0) { const side = new THREE.Vector3(-l.into.z, 0, l.into.x).multiplyScalar(Math.sign(want.dot(new THREE.Vector3(-l.into.z, 0, l.into.x))) || 0), next = this.pos.clone().addScaledVector(side, .85 * dt), feel = next.clone().addScaledVector(side, .22);
      if (this.probe.clear(next, STAND, R - .05) && this.probe.ledges(feel, l.into, R + .3, HANG - .15, HANG + .15).length) { const n = this.probe.ledges(next, l.into, R + .3, HANG - .15, HANG + .15)[0]; if (n && n.into.dot(l.into) > .9) { this.ledge = n; this.pos.copy(this.probe.hangPos(n, HANG)); this.shimmy = side.dot(new THREE.Vector3(-l.into.z, 0, l.into.x)); } } }
  }
  private release(push = 0) { const back = this.forward; this.mode = 'air'; this.regrab = .6; this.airTime = 0; this.fallFrom = this.pos.y; this.vel.set(-back.x * push, 0, -back.z * push); }

  // ---- pipes and ladders
  private startPole(p: Pole) { const at = new THREE.Vector3(p.x - p.into.x * (R + .05), this.pos.y + (this.mode === 'ground' ? .12 : 0), p.z - p.into.z * (R + .05)); if (!this.probe.clear(at, STAND, R - .07)) return false; this.pole = p; this.start({ kind: 'grab', dur: .28, yaw1: this.yawOf(p.into), then: 'pole', low: false, keys: [{ t: 0, p: this.pos.clone() }, { t: 1, p: at }] }); return true; }
  private stepPole(dt: number, f: number, drop: boolean) {
    const p = this.pole!; this.yaw = this.yawOf(p.into); this.vel.set(0, 0, 0); if (drop) { this.release(); return; }
    if (this.jumpBuffer > 0) { this.jumpBuffer = 0; if (!this.topOut()) this.release(2.2); return; }
    const up = f; if (!up) return;
    if (up < 0) { const g = this.probe.ray(this.pos.x, this.pos.y + .3, this.pos.z, { x: 0, y: -1, z: 0 }, .36, ALL); if (g) { this.mode = 'ground'; return; } if (!this.probe.holds(p, this.pos.x, this.pos.y + .5, this.pos.z)) return; this.pos.y -= (p.ladder ? 1.5 : 1.7) * dt; this.climbing = -1; return; }
    const head = !this.probe.clear(v.copy(this.pos).setY(this.pos.y + .08), STAND, R - .06);
    if (!head && this.probe.holds(p, this.pos.x, this.pos.y + 1.55, this.pos.z)) { this.pos.y += (p.ladder ? 1.45 : 1.25) * dt; this.climbing = 1; return; }
    this.topOut();
  }
  private topOut() {
    const p = this.pole!;
    for (const l of this.probe.ledges(this.pos, p.into, R + .5, .3, 2.45)) { const s = l.thick >= .3 ? this.probe.stand(l) : this.probe.over(l, 1.35); if (s) return this.begin('mantle', l, s); }
    const back = p.into.clone().negate(), side = new THREE.Vector3(p.into.z, 0, -p.into.x), o = this.probe.overhang(this.pos, [back, side, side.clone().negate()], REACH, HANG); if (o) return this.grab(o.ledge, o.hang);
    // Or lean out round the side of the post to the edge beyond it.
    for (const s of [1, -1]) { const from = this.pos.clone().addScaledVector(side, s * .38); if (this.probe.ray(this.pos.x, this.pos.y + 1.4, this.pos.z, side.clone().multiplyScalar(s), .4)) continue; const e = this.probe.overhang(from, [p.into], REACH, HANG); if (e) return this.grab(e.ledge, e.hang); }
    return false;
  }
}
