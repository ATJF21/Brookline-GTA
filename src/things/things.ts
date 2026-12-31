import * as THREE from 'three';
import { RAPIER, G, groups, FIXED } from '../core/physics';
import { audio, type Sound } from '../core/audio';
import { KINDS, type Kind, type ItemDef, type PartDef, type SwitchDef } from '../data/kinds';
import { LAMPS, THINGS, type Placed } from '../data/things';
import type { Lights } from '../world/lights';
import type { Player } from '../player/player';
import type { Door } from '../world/door';
import type { Windows } from '../world/window';
import { loadModel, mesh, move, shape, type Model, type Shape } from './models';
import { MADE } from './made';
import { FITTINGS } from './fittings';
import { SCHOOL } from './schoolmade';
import { GUNMADE } from './gunmade';
import { A0, B0, D, NAMES, W, YARD as SCHOOL_Y } from '../data/school';
import type { Fx } from './fx';
import type { Act, Target } from './types';
import { Reflector } from 'three/addons/objects/Reflector.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0), LOOSE = groups(G.ITEM, G.WORLD | G.THIN | G.DOOR | G.PART | G.ITEM | G.LIMB), BULK = groups(G.THIN | G.ITEM, G.WORLD | G.THIN | G.DOOR | G.PART | G.ITEM | G.LIMB), SURFACE = groups(0xffff, G.WORLD | G.THIN | G.ITEM);
export type Gesture = 'pick' | 'put' | 'throw' | 'swing' | 'use' | 'eat' | 'photo' | 'strum' | 'sweep';
export type Where = 'world' | 'hung' | 'in' | 'pocket' | 'held' | 'gone' | /** On her back, or her head. */ 'worn' | /** In the trunk of a car. */ 'stowed';

/** A drawer, a cupboard door, a lid: it moves, and may have room inside. */
export class Part implements Target {
  t = 0; to = 0; id: string; name: string; at = V(); size = .16; group = new THREE.Group(); locked: boolean; collider: RAPIER.Collider | null = null; private rest = V(); private half: THREE.Vector3; private mid: THREE.Vector3; items: Thing[] = []; private face: THREE.Vector3; stuck = 0;
  constructor(public host: Thing, public def: PartDef, s: Shape, private all: Things) {
    this.id = `${host.id}.${def.id}`; this.name = def.name; this.locked = !!def.lock; if (def.hinge) this.rest.set(...def.hinge.at); this.group.position.copy(this.rest); const m = mesh(s, false); m.position.copy(this.rest).negate(); this.group.add(m); host.root.add(this.group);
    this.half = s.max.clone().sub(s.min).multiplyScalar(.5); this.mid = s.max.clone().add(s.min).multiplyScalar(.5); this.face = this.mid.clone().setZ(s.max.z); this.size = THREE.MathUtils.clamp(Math.min(this.half.x, this.half.y) * .8, .05, .25);
    this.collider = all.world.createCollider(RAPIER.ColliderDesc.cuboid(Math.max(.01, this.half.x - .005), Math.max(.01, this.half.y - .005), Math.max(.01, this.half.z - .005)).setCollisionGroups(groups(G.PART))); this.place();
  }
  own = (h: number) => this.host.own(h); exact = (h: number) => this.t < .3 && this.collider?.handle === h;
  get open() { return this.to > 0; }
  private set(t: number) { const d = this.def; if (d.slide) this.group.position.copy(this.rest).addScaledVector(V(...d.slide), t); else this.group.quaternion.setFromAxisAngle(d.hinge!.axis === 'x' ? V(1, 0, 0) : Y, d.hinge!.turn * t); this.group.updateMatrixWorld(true); }
  private box() { const c = this.mid.clone().sub(this.rest), q = this.group.getWorldQuaternion(new THREE.Quaternion()); return { c: this.group.localToWorld(c), q }; }
  place() { this.set(this.t); const { c, q } = this.box(); this.collider?.setTranslation(c); this.collider?.setRotation(q); this.at.copy(this.group.localToWorld(this.face.clone().sub(this.rest))); }
  /** Set at once, with no movement: used when loading a save. */
  jump(t: number) { this.t = this.to = t; this.place(); this.show(); }
  toggle() { this.to = this.open ? 0 : 1; if (this.open) this.show(true); audio.play(this.def.sound ?? 'door', this.at); this.all.touch(this.host); }
  show(on = this.t > .01 || this.open) { on ||= !!this.def.clear; for (const i of this.items) i.root.visible = on; }
  step(dt: number, p: Player) {
    if (this.t === this.to) return; const was = this.t; this.t = this.to > was ? Math.min(this.to, was + dt * 2.6) : Math.max(this.to, was - dt * 2.6); this.set(this.t); const { c, q } = this.box(); let hit = false;
    this.all.world.intersectionsWithShape(c, q, new RAPIER.Cuboid(this.half.x, this.half.y, this.half.z), k => { if (k.handle === p.collider.handle) { hit = true; return false; } return true; }, undefined, groups(0xffff, G.PLAYER));
    if (hit && this.def.slide && this.stuck > .35) hit = false; // a drawer that has nowhere to push her simply comes past
    else if (!hit) this.stuck = 0;
    if (hit) { const away = p.pos.clone().sub(this.host.root.position).setY(0).normalize(), f = V(0, 0, 1).applyQuaternion(this.host.root.quaternion); away.lerp(f, .6).normalize(); p.nudge(away.multiplyScalar(dt * 1.6)); this.t = was; this.stuck += dt; if (this.stuck > 1.2) { this.to = this.to ? 0 : 1; this.stuck = 0; } } else if (this.t === this.to) this.stuck = 0;
    this.place(); if (this.t === 0) this.show(false);
  }
  acts(): Act[] {
    const A = this.all, L: Act[] = [], n = this.name, held = A.hands.held;
    if (this.locked) { if (this.def.combo && A.known.has(this.def.lock!)) L.push({ label: `Dial ${COMBO[this.def.lock!]}`, run: () => { this.locked = false; audio.play('lock', this.at); A.touch(this.host); setTimeout(() => this.toggle(), 250); } }); else L.push({ label: 'Try the handle', run: () => { audio.play('rattle', this.at); A.note(this.def.combo ? 'It needs a combination. Somebody must have written it down.' : 'Locked.'); } }); return L; }
    const o = { label: `${this.open ? 'Close' : 'Open'} ${n}`, run: () => this.toggle() }; if (this.def.rooms && this.open && held) L.push({ label: `Put ${held.name.toLowerCase()} in`, run: () => { if (this.put(held)) A.hands.release(held); else A.note('No room for that in here.'); } }); L.push(o); return L;
  }
  /** Find a free spot for something and put it there. */
  put(i: Thing, quiet = false): boolean {
    const f = i.fit; for (const [k, r] of (this.def.rooms ?? []).entries()) for (const [q, w, h, d] of f) {
      if (h > r[4] - r[1] || w > r[3] - r[0] || d > r[5] - r[2]) continue;
      for (let x = r[0] + w / 2; x <= r[3] - w / 2 + 1e-6; x += .03) for (let z = r[5] - d / 2 - (r[5] - r[2] - d) * .1; z >= r[2] + d / 2 - 1e-6; z -= .05) { const spot = V(x, r[1] + h / 2 + .002, z); if (this.items.some(o => o.shelf === k && Math.abs(o.inAt.x - x) < (o.inW + w) / 2 && Math.abs(o.inAt.z - z) < (o.inD + d) / 2)) continue; this.take(i, spot, q, k, w, d); if (!quiet) audio.play(i.kind.item!.sound === 'metal' ? 'metal' : i.kind.item!.breaks ? 'china' : 'cloth', this.at, .5); return true; } } return false;
  }
  take(i: Thing, at: THREE.Vector3, q: THREE.Quaternion, shelf: number, w: number, d: number) { i.leave(); i.where = 'in'; i.host = this; i.shelf = shelf; i.inAt.copy(at); i.inW = w; i.inD = d; this.items.push(i); const g = this.def.slide ? this.group : this.host.root; g.add(i.root); i.root.position.copy(at); if (this.def.slide) i.root.position.sub(this.rest); i.root.quaternion.copy(q); i.root.visible = this.t > .01 || this.open || !!this.def.clear; i.root.updateMatrixWorld(true); this.all.touch(i); }
}
/** A lamp switch, a tap, a television: on or off. */
export class Knob implements Target {
  on = false; id: string; at: THREE.Vector3; name: string; size = .1; private loop: { stop(): void } | null = null; private extra: THREE.Mesh | null = null; private clock = 0;
  constructor(public host: Thing, public def: SwitchDef, i: number, private all: Things) { this.id = `${host.id}.s${i}`; this.name = def.name; this.at = host.root.localToWorld(V(...def.at)); if (def.kind === 'light' || def.kind === 'lamp') this.on = !!all.lights.get(host.placed.lights!)?.on; this.look(); }
  own = (h: number) => this.host.own(h);
  acts(): Act[] { if (this.def.kind === 'keypad') return this.all.keypad(); if (this.def.kind === 'tv' && this.host.broken) return []; const k = this.def.kind; return [{ label: k === 'light' ? `${this.on ? 'Turn off' : 'Turn on'} the ${ROOM[this.host.placed.lights!] ?? NAMES[this.host.placed.lights!] ?? ''} light`.replace('  ', ' ') : k === 'flush' || k === 'bell' ? this.def.on : `${this.on ? this.def.off : this.def.on}`, run: () => this.flip() }]; }
  flip() { const k = this.def.kind; if (k === 'flush') { audio.play('flush', this.at); this.all.happened('flush', this.at); return; } if (k === 'bell') { audio.play('bell', this.at.clone().add(V(0, 0, -1.5)), 1.4); this.all.happened('bell', this.at); return; } audio.play(k === 'tap' ? 'click' : 'switch', this.at, .7); this.set(!this.on); this.all.touch(this.host); }
  set(on: boolean) {
    this.on = on; this.loop?.stop(); this.loop = null; const k = this.def.kind; if (k === 'film') this.all.film(on); if (k === 'light' || k === 'lamp') { for (const l of this.all.lights.lamps) if (l.id === this.host.placed.lights || l.id.startsWith(this.host.placed.lights + '#')) l.on = on; for (const o of this.all.knobs) if (o !== this && o.def.kind === k && o.on !== on && o.host.placed.lights === this.host.placed.lights) { o.on = on; o.look(); this.all.touch(o.host); } }
    if (on) { if (k === 'tap') this.loop = audio.loop('water', this.at, .5); if (k === 'tv') this.loop = audio.loop('tv', this.at, .8); if (k === 'juke') this.loop = audio.loop('radio', this.at, .9); if (k === 'burner') this.loop = audio.loop('sizzle', this.at, .5); if (k === 'fan') this.loop = audio.loop('fan', this.all.fanAt, .5); } this.look();
  }
  /** Sounds only exist once the browser allows them, so restart any that should be running. */
  wake() { if (this.on) this.set(true); }
  look() {
    const k = this.def.kind; if (k === 'light' || k === 'fan') { const t = this.host.root.getObjectByName('toggle'); if (t) t.rotation.x = this.on ? -.35 : .35; for (const o of this.all.byLight(this.host.placed.lights)) o.glow(this.on); } if (k === 'lamp') this.host.glow(this.on);
    if (k === 'tap') { if (!this.extra) { const [, y] = this.def.at, h = this.host.kind.model === '#tub' ? .56 : this.host.kind.model === '#basin' ? .3 : this.host.kind.model === '#labBench' ? .35 : .37; this.extra = new THREE.Mesh(new THREE.CylinderGeometry(.009, .012, h, 8).translate(0, -h / 2, 0), WATER); this.extra.position.set(this.def.at[0], y - .0, this.def.at[2]); this.host.root.add(this.extra); } this.extra.visible = this.on; }
    if (k === 'burner') { if (!this.extra) { this.extra = new THREE.Mesh(new THREE.CylinderGeometry(this.def.size!, this.def.size!, .004, 28), new THREE.MeshStandardMaterial({ color: 0x331008, emissive: 0xff3a10, emissiveIntensity: 1.6, roughness: .8 })); this.extra.position.set(...this.def.at); this.host.root.add(this.extra); } this.extra.visible = this.on; }
    if (k === 'tv') { const b = this.host.kind.breaks!; if (!this.extra) { this.extra = new THREE.Mesh(new THREE.PlaneGeometry(...b.size), new THREE.MeshBasicMaterial({ map: this.all.tvPicture(), toneMapped: false })); this.extra.position.set(...b.at); this.host.root.add(this.extra); } this.extra.visible = this.on && !this.host.broken; }
  }
  step(dt: number) { if (!this.on) return; if (this.def.kind === 'tap' && this.extra) this.extra.scale.x = this.extra.scale.z = 1 + Math.sin((this.clock += dt) * 31) * .12; if (this.def.kind === 'fan') this.all.spin(dt); }
}
const COMBO: Record<string, string> = { safe: '19-73', bank: '08-41-08', pawn: '3-3-3' };
const ROOM: Record<string, string> = { hall: 'hall', living: 'living room', dining: 'dining room', kitchen: 'kitchen', study: 'study', landing: 'landing', bath: 'bathroom', bed1: 'bedroom', bed2: 'bedroom', bed3: 'bedroom', porch: 'porch' }, WATER = new THREE.MeshStandardMaterial({ color: 0xcfe6ee, transparent: true, opacity: .55, roughness: .05, envMapIntensity: 1.4 });

export class Thing implements Target {
  id: string; kind: Kind; name: string; root = new THREE.Group(); at = V(); size = .12; parts: Part[] = []; knobs: Knob[] = []; broken = false; dirty = false; cols = new Set<number>();
  // Only for things that can be picked up:
  item?: ItemDef; where: Where = 'world'; body: RAPIER.RigidBody | null = null; ext = V(.05, .05, .05); lie = new THREE.Quaternion(); host: Part | null = null; shelf = 0; inAt = V(); inW = 0; inD = 0; left = 1; vel = V(); loop: { stop(): void; move(p: THREE.Vector3): void } | null = null; on = false; timer = 0; private rest = 0;
  constructor(public placed: Placed, s: Shape, private all: Things) {
    this.id = placed.id; this.kind = KINDS[placed.kind]; this.name = this.kind.name; this.item = this.kind.item; this.left = this.item?.bites ?? 1; this.root.add(mesh(s, !this.item || this.item.size === 'big')); this.ext = s.max.clone().sub(s.min).multiplyScalar(.5);
    if (this.item) { this.size = THREE.MathUtils.clamp((this.ext.x + this.ext.y + this.ext.z) / 3, .03, .2); if (this.item.lie === 'z') this.lie.setFromAxisAngle(V(0, 0, 1), Math.PI / 2); if (this.item.lie === 'x') this.lie.setFromAxisAngle(V(1, 0, 0), Math.PI / 2); }
  }
  own = (h: number): boolean => this.cols.has(h) || !!this.host?.own(h) || this.parts.some(p => p.collider?.handle === h);
  /** Ways this can lie on a shelf: turn, width, height, depth. Upright first, then flat. */
  get fit(): [THREE.Quaternion, number, number, number][] { const e = this.ext, q0 = new THREE.Quaternion(), ry = new THREE.Quaternion().setFromAxisAngle(Y, Math.PI / 2), rx = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2), rz = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2), w = 2.02; const L: [THREE.Quaternion, number, number, number][] = [[q0, e.x * w, e.y * w, e.z * w], [ry, e.z * w, e.y * w, e.x * w], [rx, e.x * w, e.z * w, e.y * w], [rz, e.y * w, e.x * w, e.z * w], [ry.clone().multiply(rx), e.y * w, e.z * w, e.x * w], [ry.clone().multiply(rz), e.z * w, e.x * w, e.y * w]]; return this.item?.lie ? [...L.slice(2), ...L.slice(0, 2)] : L; }
  glow(on: boolean) { this.root.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (!m?.emissive) return; if (!o.userData.own) { (o as THREE.Mesh).material = m.clone(); o.userData.own = true; } const q = (o as THREE.Mesh).material as THREE.MeshStandardMaterial, lamp = this.kind.model === 'modern_ceiling_lamp_01' ? (o as THREE.Mesh).geometry.boundingBox!.max.y < .54 : this.kind.model === '#tube' ? (o as THREE.Mesh).geometry.boundingBox!.min.y < .02 : this.kind.model === 'desk_lamp_arm_01' && (o as THREE.Mesh).geometry.boundingBox!.max.x < .05; if (lamp) { q.emissive.set(0xffd9a0); q.emissiveMap = q.map; q.emissiveIntensity = on ? 1.7 : 0; } }); }

  // ---- being an item
  /** Take it out of wherever it is now. */
  leave() { if (this.body) { this.all.world.removeRigidBody(this.body); this.body = null; this.cols.clear(); } if (this.host) { this.host.items = this.host.items.filter(i => i !== this); this.host = null; } this.root.removeFromParent(); }
  /** Loose in the world, with weight. */
  loosen(p: THREE.Vector3, q: THREE.Quaternion, v?: THREE.Vector3, spin?: THREE.Vector3) {
    this.leave(); this.where = 'world'; this.all.scene.add(this.root); this.root.visible = true; this.root.position.copy(p); this.root.quaternion.copy(q); const w = this.all.world, it = this.item!, e = this.ext, b = this.body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(.15).setAngularDamping(it.shape === 'ball' ? 1.2 : .9).setCcdEnabled(!!v)), m = Math.min(e.x, e.y, e.z);
    const d = it.shape === 'ball' ? RAPIER.ColliderDesc.ball(m) : it.shape === 'cyl' && Math.abs(e.x - e.z) < .04 ? RAPIER.ColliderDesc.cylinder(e.y, (e.x + e.z) / 2) : RAPIER.ColliderDesc.cuboid(Math.max(.011, e.x), Math.max(.011, e.y), Math.max(.011, e.z)); const c = w.createCollider(d.setMass(it.mass).setFriction(.8).setRestitution(it.shape === 'ball' ? .45 : .12).setCollisionGroups(it.size === 'big' ? BULK : LOOSE), b); this.cols.add(c.handle); this.rest = 0;
    if (v) { b.setLinvel(v, true); if (spin) b.setAngvel(spin, true); this.vel.copy(v); } else b.sleep(); this.at.copy(p); this.all.touch(this);
  }
  hang(p: THREE.Vector3, q: THREE.Quaternion) { this.leave(); this.where = 'hung'; this.all.scene.add(this.root); this.root.position.copy(p); this.root.quaternion.copy(q); this.root.visible = true; this.at.copy(p); }
  /** Out of sight, in the trunk of a car. */
  stow() { this.leave(); this.where = 'stowed'; this.stop(); this.root.visible = false; this.all.touch(this); }
  /** As if it had never been broken. */ mend() { this.broken = false; this.all.whole(this); }
  gone() { this.leave(); this.where = 'gone'; this.stop(); this.all.touch(this); }
  stop() { this.on = false; this.loop?.stop(); this.loop = null; this.timer = 0; }
  smash(push = V()) { const it = this.item!, col = it.breaks === 'glass' ? 0xb9cdd2 : TINT[this.placed.kind] ?? 0xe9e6de; const p = this.root.getWorldPosition(V()); this.all.fx.shatter(p, this.ext.clone().multiplyScalar(1.6), col, it.size === 'big' ? 36 : 22, .035 + Math.max(this.ext.x, this.ext.y) * .28, push); audio.play(it.breaks === 'glass' ? 'glass' : 'smash', p); this.all.happened('smash', p); if (this.all.hands.held === this) this.all.hands.held = null; this.gone(); }
  acts(): Act[] {
    const A = this.all, H = A.hands, L: Act[] = []; if (!this.item) { if (this.kind.hide) return [{ label: 'Hide inside', run: () => A.hide(this) }]; if (this.kind.sells) return A.sell(this); return this.seatActs(); }
    const it = this.item, price = A.priced(this), take: Act = { label: price.length ? `Pick it up without paying` : H.held ? `Swap for ${this.name.toLowerCase()}` : `Pick up ${this.name.toLowerCase()}`, run: () => H.take(this) };
    if (it.straight) return [{ label: it.money ? `Take $${this.placed.money ?? it.money}` : `Take ${this.name.toLowerCase()}`, run: () => H.pocket(this) }];
    if (price.length) return [...price, ...(it.use === 'read' ? [A.useAct(this)!] : []), take];
    if (it.sound === 'cloth' && this.where === 'world') { const s = this.all.under(this); if (s) return [s.seatActs()[0], take]; }
    if (this.kind.seats && this.upright() && this.where === 'world') L.push(...this.seatActs()); if (it.use === 'radio' || it.use === 'ring' || it.use === 'boil') { const u = A.useAct(this); if (u) L.push(u); } if (it.use === 'read') { L.push(A.useAct(this)!, take); if (it.size === 'pocket') L.push({ label: 'Pocket it', run: () => H.pocket(this) }); return L; }
    if (it.use === 'boil' || it.use === 'ring') { L.unshift(take); } else L.push(take); if (it.size === 'pocket') L.push({ label: 'Pocket it', run: () => H.pocket(this) }); if (it.use === 'eat' || it.use === 'drink' || it.use === 'wear') L.push(A.useAct(this)!); return [...new Set(L)];
  }
  upright() { return V(0, 1, 0).applyQuaternion(this.root.quaternion).y > .9; }
  seatActs(): Act[] {
    const s = this.kind.seats; if (!s) return []; const p = this.all.player, L: Act[] = [], near = s.map(k => ({ k, at: this.root.localToWorld(V(...k.at).sub(this.item ? V(0, this.ext.y, 0) : V())) })).sort((a, b) => a.at.distanceTo(p.pos) - b.at.distanceTo(p.pos))[0], yaw = new THREE.Euler().setFromQuaternion(this.root.quaternion, 'YXZ').y;
    if (this.all.busySeat(near.at)) return []; L.push({ label: near.k.lie ? 'Lie down' : 'Sit down', run: () => { this.all.sitting = this; this.all.clear(near.at); p.sit(near.at, yaw + near.k.yaw, !!near.k.lie, this.placed.kind === 'tub'); audio.play('cloth', near.at); } }); return L;
  }
  step(dt: number) {
    const b = this.body; if (!b || b.isSleeping()) return; const t = b.translation(), r = b.rotation(), v = b.linvel(); this.root.position.set(t.x, t.y, t.z); this.root.quaternion.set(r.x, r.y, r.z, r.w); this.at.copy(this.root.position); this.dirty = true;
    const dv = Math.hypot(v.x - this.vel.x, v.y - this.vel.y + 9.81 * dt, v.z - this.vel.z); if (dv > 1.1) this.all.bump(this, dv, this.vel.clone()); if (!this.body) return; const n = this.body.linvel(); this.vel.set(n.x, n.y, n.z); if (t.y < -3) { this.loosen(V(this.root.position.x, 1.2, this.root.position.z), new THREE.Quaternion(), V()); }
    if (this.vel.length() < .06) { this.rest += dt; if (this.rest > .8) { b.sleep(); this.vel.set(0, 0, 0); } } else this.rest = 0;
  }
  save() {
    const o: Record<string, unknown> = {}; if (this.item) { o.w = this.where; if (this.where === 'world' || this.where === 'hung') { o.p = this.root.position.toArray().map(r3); o.q = this.root.quaternion.toArray().map(r3); } if (this.where === 'in') { o.h = this.host!.id; o.p = this.inAt.toArray().map(r3); o.q = this.root.quaternion.toArray().map(r3); o.k = [this.shelf, r3(this.inW), r3(this.inD)]; } if (this.left !== (this.item.bites ?? 1)) o.n = this.left; }
    if (this.parts.length) { o.parts = Object.fromEntries(this.parts.map(p => [p.def.id, [p.to, +p.locked]])); } if (this.knobs.length) o.on = this.knobs.map(k => +k.on); if (this.broken) o.b = 1; return o;
  }
}
/** On different floors of the high school, with a solid floor between. */
const inSchool = (p: THREE.Vector3) => p.x > A0 && p.x < A0 + W && p.z > B0 && p.z < B0 + D && p.y < SCHOOL_Y + 9, apart = (a: THREE.Vector3, b: THREE.Vector3) => inSchool(a) && inSchool(b) && (a.y > SCHOOL_Y + 4.3) !== (b.y > SCHOOL_Y + 4.3) && !(a.x < A0 + 6.2 || a.x > A0 + 45 && a.x < A0 + 56 || b.x < A0 + 6 && b.z > B0 + 26 || b.x > A0 + 46 && b.x < A0 + 52 && b.z > B0 + 26 || a.x < A0 + 30 && a.z < B0 + 22);
const r3 = (x: number) => +x.toFixed(3), TINT: Record<string, number> = { vaseBlue: 0xc9cfe0, clayPot: 0x9a6a55, gnome: 0x9fbf3a, plant: 0xf0efe9, jug: 0xf1eee9 };

/** What the player holds and carries. */
export class Hands {
  held: Thing | null = null; pockets: Thing[] = []; cash = 0; ammo = { bullets: 0, shells: 0 }; swing = 0; private hit = false; grab = 1; from = V();
  constructor(private all: Things) {}
  take(i: Thing) {
    this.all.taken(i); if (this.held) { const h = this.held; if (h.item!.size === 'pocket' && this.pockets.length < 8) { this.held = null; this.stash(h); } else this.drop(); } const low = i.root.getWorldPosition(this.from).y - this.all.player.pos.y < .45; this.from.copy(i.root.getWorldPosition(V())); i.leave(); i.where = 'held'; this.held = i; this.all.scene.add(i.root); i.root.visible = true; this.grab = low ? -1.7 : -.7; this.all.player.laden = i.item!.size === 'big'; this.all.act('pick', low ? .6 : 0); audio.play('cloth', this.from, .6); this.all.touch(i);
  }
  private stash(i: Thing) { i.leave(); i.where = 'pocket'; i.stop(); this.pockets.push(i); this.all.touch(i); }
  pocket(i: Thing) { const it = i.item!; this.all.taken(i, true); if (it.ammo) { const [k, n] = it.ammo; this.ammo[k] += n; if (this.held === i) this.held = null; audio.play('metal', null, .4); this.all.note(`${n} ${k}`); i.gone(); return; } if (it.money) { const n = i.placed.money ?? it.money; this.cash += n; audio.play('coin', null, .5); this.all.note(`$${n}`); i.gone(); return; } if (this.pockets.length >= 8) { this.all.note('Your pockets are full.'); return; } if (this.held === i) this.held = null; this.stash(i); audio.play(it.sound === 'metal' ? 'coin' : 'cloth', null, .5); this.all.note(`${i.name} in your pocket. Tab shows your pockets.`); }
  /** Bring something from a pocket into the hand, and put away what was there if it fits. */
  draw(n: number) { const i = this.pockets[n]; if (!i) return; this.pockets.splice(n, 1); const h = this.held; this.held = null; if (h) { if (h.item!.size === 'pocket') this.stash(h); else { this.held = h; this.drop(); } } i.where = 'held'; this.held = i; this.all.scene.add(i.root); i.root.visible = true; this.grab = 1; this.all.player.laden = false; audio.play('cloth', null, .4); this.all.touch(i); }
  /** It now belongs somewhere else. */
  release(i: Thing) { if (this.held === i) this.held = null; this.all.player.laden = false; }
  hasKey(door: string) { return [...this.pockets, this.held].some(i => i?.item?.opens && door.startsWith(i.item.opens)); }
  /** Somewhere to set things down: a level surface the player is looking at, or the ground just ahead. */
  spot(eye: THREE.Vector3, dir: THREE.Vector3): THREE.Vector3 | null { const p = this.all.player, w = this.all.world, h = w.castRayAndGetNormal(new RAPIER.Ray(eye, dir), 7, true, undefined, SURFACE, p.collider); if (!h || h.normal.y < .85) return null; const at = eye.clone().addScaledVector(dir, h.timeOfImpact), d = at.clone().sub(p.pos); return Math.hypot(d.x, d.z) < 1.35 && d.y < 1.95 && d.y > -.3 ? at : null; }
  putDown(at: THREE.Vector3 | null) {
    const i = this.held; if (!i) return; this.wind = 0; const p = this.all.player, q = new THREE.Quaternion().setFromAxisAngle(Y, p.yaw + (i.item!.size === 'big' ? Math.PI : 0)).multiply(i.lie), e = i.ext.clone().applyQuaternion(i.lie), hy = Math.max(.011, Math.abs(e.y)); if (!at) { const f = p.forward, w = this.all.world, d = i.item!.size === 'big' ? .5 + Math.min(.35, i.ext.z) : .5; for (const k of [d, d * .7, .3]) { const h = w.castRay(new RAPIER.Ray({ x: p.pos.x + f.x * k, y: p.pos.y + 1.1, z: p.pos.z + f.z * k }, { x: 0, y: -1, z: 0 }), 3, true, undefined, SURFACE, p.collider), wall = w.castRay(new RAPIER.Ray({ x: p.pos.x, y: p.pos.y + 1.1, z: p.pos.z }, f), k + .1, true, undefined, FIXED, p.collider); if (h && !wall) { at = V(p.pos.x + f.x * k, p.pos.y + 1.1 - h.timeOfImpact, p.pos.z + f.z * k); break; } } if (!at) at = p.pos.clone(); }
    this.held = null; p.laden = false; i.loosen(at.clone().setY(at.y + hy + .012), q, V(0, -.05, 0)); if (at.y - p.pos.y < .4) this.all.act('put', .4); audio.play(i.item!.breaks ? 'china' : i.item!.sound ?? 'wood', at, .45);
  }
  drop() { this.putDown(null); }
  wind = 0; eye = V();
  /** Draw the arm back. The thing leaves the hand a moment later. */
  throw() { if (!this.held || this.wind > 0 || this.grab < 1 || this.all.player.mode === 'sit') return; this.wind = .26; this.all.act('throw', 0); audio.play('whoosh', this.all.player.pos.clone().setY(this.all.player.pos.y + 1.2), .5); }
  private fling(dir: THREE.Vector3) { const i = this.held; if (!i) return; const p = this.all.player, m = i.item!.mass, v = THREE.MathUtils.clamp(13 - m * 1.35, 5, 12.5), at = i.root.getWorldPosition(V()); const chest = p.pos.clone().setY(p.pos.y + 1.45), d = at.clone().sub(chest), L = d.length(), h = this.all.world.castRay(new RAPIER.Ray(chest, d.normalize()), L + .15, true, undefined, FIXED, p.collider); if (h) at.copy(chest).addScaledVector(d, Math.max(0, h.timeOfImpact - .25)); this.held = null; p.laden = false; // Aim at what the middle of the screen is on, not just along the view, and throw high enough to get there.
    const far = this.all.world.castRay(new RAPIER.Ray(this.eye, dir), 25, true, undefined, groups(0xffff, G.WORLD | G.THIN | G.PERSON), p.collider), goal = this.eye.clone().addScaledVector(dir, far?.timeOfImpact ?? 25), t = goal.sub(at), dist = t.length(); if (t.dot(dir) < .3) t.copy(dir); t.normalize().multiplyScalar(v); t.y += Math.min(3.2, 9.81 * dist / (2 * v)); t.addScaledVector(p.vel, .6); const shot = this.all.aim(i, at, this.eye, dir); if (shot) t.copy(shot); i.loosen(at, i.root.quaternion.clone(), t, V(Math.random() * 8 - 4, Math.random() * 6 - 3, Math.random() * 8 - 4)); }
  startSwing() { if (this.held && this.all.peace(this.all.player.pos)) { if (this.swing <= 0) { this.swing = .62; this.hit = true; this.all.note('Not on school grounds. That stays down.'); } return; } if (this.swing > 0 || !this.held || this.held.item!.size === 'big' || this.all.player.mode !== 'ground') return; this.swing = .62; this.hit = false; this.all.act('swing', 0); audio.play('whoosh', this.all.player.pos.clone().setY(this.all.player.pos.y + 1.2), .6); }
  step(dt: number, dir: THREE.Vector3) { if (this.wind > 0 && (this.wind -= dt) <= 0) { this.wind = 0; this.fling(dir); } this.grab = Math.min(1, this.grab + dt * 5); if (this.swing > 0) { this.swing -= dt; if (!this.hit && this.swing < .36) { this.hit = true; this.all.strike(this.held, dir); } } }
}

export class Things {
  /** Is somebody else sitting or lying here? */ busySeat: (at: THREE.Vector3) => boolean = () => false; /** Start on a lock with the picks. */ pick: (d: Door) => void = () => {}; /** What the alarm's keypad can do. Set by the game. */ keypad: () => Act[] = () => []; wear: (i: Thing) => void = () => {}; hide: (t: Thing) => void = () => {}; /** Something of somebody else's is in her hands, or in her pocket for good. */ taken: (i: Thing, kept?: boolean) => void = () => {};
  get knobs() { return this.switches ??= this.all.flatMap(t => t.knobs); } private switches: Knob[] | null = null;
  all: Thing[] = []; map = new Map<string, Thing>(); parts = new Map<string, Part>(); hands = new Hands(this); known = new Set<string>(); sitting: Thing | null = null; fanAt = V(-1.5, 3.4, -14); private blades: THREE.Group | null = null; private tv: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; n: number } | null = null; saveSoon: () => void = () => {}; note: (t: string) => void = () => {}; read: (t: string) => void = () => {}; act: (what: Gesture, hold: number) => void = () => {}; happened: (what: string, at: THREE.Vector3) => void = () => {}; /** A swing lands on a person first, if one is there. */ struck: (held: Thing, dir: THREE.Vector3) => boolean = () => false; private torch: THREE.SpotLight; private shapes = new Map<string, Shape>(); private models = new Map<string, Model>(); picture: () => void = () => {}; /** What can be bought here now. Set by the game, which knows who is behind the counter. */ sell: (t: Thing) => Act[] = () => [];
  constructor(public world: RAPIER.World, public scene: THREE.Scene, public lights: Lights, public fx: Fx, public player: Player, public doors: Door[], public windows: Windows) { this.torch = new THREE.SpotLight(0xfff0d0, 0, 16, .42, .55, 1.6); scene.add(this.torch, this.torch.target); for (const [id, l] of Object.entries(LAMPS)) lights.add({ id, at: V(...l.at), color: l.color, power: l.power, range: l.range, room: l.room, on: !!l.on }); }
  private mirrors: { t: Thing; m: Reflector }[] = [];
  /** Finds the flat glass in a mirror's model and puts a real reflection on it. It only works while somebody is near. */
  private silver(t: Thing, s: Shape) {
    const by = new Map<number, { area: number; pos: number[] }>(), a = V(), b = V(), c = V(), n = V(); for (const p of s.pieces) { const at = p.geo.attributes.position, ix = p.geo.index!; for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(at, ix.getX(i)); b.fromBufferAttribute(at, ix.getX(i + 1)); c.fromBufferAttribute(at, ix.getX(i + 2)); n.crossVectors(b.clone().sub(a), c.clone().sub(a)); const L = n.length(); if (L < 1e-8 || n.z / L < .99) continue; const k = Math.round(a.z * 250), g = by.get(k) ?? { area: 0, pos: [] }; g.area += L / 2; g.pos.push(a.x, a.y, 0, b.x, b.y, 0, c.x, c.y, 0); by.set(k, g); } }
    const [z, g] = [...by].sort((x, y) => y[1].area - x[1].area)[0], geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); const m = new Reflector(geo, { textureWidth: 512, textureHeight: 512, color: 0x757a7c, clipBias: .002 }); m.position.z = z / 250 + .004; m.visible = false; t.root.add(m); this.mirrors.push({ t, m });
  }
  touch(t: Thing) { t.dirty = true; this.saveSoon(); }
  async load(progress: (f: number) => void) { const names = [...new Set(Object.values(KINDS).map(k => k.model).filter(m => m[0] !== '#'))]; let n = 0; const queue = [...names]; await Promise.all(Array.from({ length: 8 }, async () => { for (let m = queue.pop(); m; m = queue.pop()) { this.models.set(m, await loadModel(m)); progress(++n / names.length); } })); }
  private shapeOf(kind: string): Shape {
    let s = this.shapes.get(kind); if (s) return s; const k = KINDS[kind], m = this.model(k), moving = new Set(k.parts?.flatMap(p => p.nodes)); s = shape(m, n => (!k.nodes || k.nodes.includes(n)) && !k.skip?.includes(n) && !moving.has(n) && n !== 'toggle');
    if (k.model === 'modern_ceiling_lamp_01') { s.max.y = .75; for (const q of s.pieces) { const a = q.geo.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y > 1.1) a.setY(i, y - .42); else if (y > .6) a.setY(i, .6 + (y - .6) * .16); } } } // a shorter cord, for low ceilings
    if (k.item) { const c = s.min.clone().add(s.max).multiplyScalar(-.5); move(s, c.x, c.y, c.z); } this.shapes.set(kind, s); return s;
  }
  private model(k: Kind) { if (k.model === '#none') return MADE.mat(); if (k.model[0] === '#') { let m = this.models.get(k.model); if (!m) this.models.set(k.model, m = (MADE[k.model.slice(1)] ?? FITTINGS[k.model.slice(1)] ?? SCHOOL[k.model.slice(1)] ?? GUNMADE[k.model.slice(1)])()); return m; } return this.models.get(k.model)!; }
  /** Put everything where the data says it starts. */
  build() { for (const p of THINGS) { const t = this.spawn(p); if (p.worn) { t.leave(); t.where = 'worn'; } } this.world.step(); const bad: string[] = []; for (const p of THINGS) if (p.in) { const part = this.parts.get(p.in); if (!part) throw new Error(`${p.id}: no such place as ${p.in}`); const t = this.map.get(p.id)!; if (!part.put(t, true)) bad.push(`${p.id} does not fit in ${p.in} (${t.ext.toArray().map(v => (v * 2).toFixed(2))})`); } if (bad.length) throw new Error(bad.join('\n')); for (const t of this.all) { t.dirty = false; for (const k of t.knobs) k.look(); } }
  spawn(p: Placed): Thing {
    const k = KINDS[p.kind]; if (!k) throw new Error('no kind ' + p.kind); if (this.map.has(p.id)) throw new Error('two things called ' + p.id); const s = k.model === '#none' ? { pieces: [], min: V(), max: V() } : this.shapeOf(p.kind), t = new Thing(p, s, this), yaw = new THREE.Quaternion().setFromAxisAngle(Y, (p.turn ?? 0) * Math.PI / 180); this.all.push(t); this.map.set(p.id, t);
    if (p.kind === 'mirror') this.silver(t, s);
    if (k.item) { if (p.in) return t; const at = V(...p.at!); if (p.hung) { t.hang(at.add(V(0, 0, t.ext.z).applyQuaternion(yaw)), yaw); return t; } const q = yaw.multiply(t.lie), hy = Math.max(.011, Math.abs(t.ext.clone().applyQuaternion(t.lie).y)); this.world.step(); const h = this.world.castRay(new RAPIER.Ray(at, { x: 0, y: -1, z: 0 }), 3, true, undefined, SURFACE); if (h) at.y += hy + .004 - h.timeOfImpact; else if (!p.id.startsWith('extra') && !p.worn) throw new Error(p.id + ' has nothing under it'); t.loosen(at, q); return t; }
    t.root.position.set(...p.at!); t.root.quaternion.copy(yaw); this.scene.add(t.root); t.root.updateMatrixWorld(true); t.at.copy(t.root.position); const g = groups(k.low ? G.THIN : G.WORLD);
    if (Array.isArray(k.solid)) for (const [x0, y0, z0, x1, y1, z1] of k.solid) { const c = t.root.localToWorld(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); t.cols.add(this.world.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(c.x, c.y, c.z).setRotation(yaw).setCollisionGroups(g)).handle); }
    else if (k.solid === 'mesh') { const v: number[] = [], ix: number[] = []; for (const q of s.pieces) { const a = q.geo.attributes.position, base = v.length / 3; v.push(...a.array); for (const i of q.geo.index!.array) ix.push(base + i); } t.cols.add(this.world.createCollider(RAPIER.ColliderDesc.trimesh(new Float32Array(v), new Uint32Array(ix)).setTranslation(p.at![0], p.at![1], p.at![2]).setRotation(yaw).setCollisionGroups(g)).handle); }
    const m = this.model(k); for (const d of k.parts ?? []) { const q = new Part(t, d, shape(m, n => d.nodes.includes(n)), this); t.parts.push(q); this.parts.set(q.id, q); } if (m.has('toggle')) { const g = mesh(shape(m, n => n === 'toggle'), false); g.name = 'toggle'; t.root.add(g); } if (p.kind === 'fan') { this.blades = mesh(shape(m, n => n === 'ceiling_fan_blades')); t.root.add(this.blades); } (k.switches ?? []).forEach((d, i) => t.knobs.push(new Knob(t, d, i, this)));
    if (k.hide) { t.size = .35; t.at.copy(t.root.localToWorld(V(0, k.model === '#dumpster' ? .8 : 1.45, .35))); } if (k.sells) { t.size = .45; t.at.copy(t.root.localToWorld(V(...k.sells.at))); } if (k.seats) t.size = .3; if (k.seats?.length) t.at.copy(t.root.localToWorld(V(...k.seats[0].at))); return t;
  }
  byLight(id?: string) { return id ? this.all.filter(t => (t.placed.kind === 'ceilingLamp' || t.placed.kind === 'tubeLamp') && t.placed.lights === id) : []; }
  spin(dt: number) { if (this.blades) this.blades.rotation.y += dt * 7; }
  /** The one channel on the air: an invented harbor forecast. */
  tvPicture() { if (!this.tv) { const c = document.createElement('canvas'); c.width = 160; c.height = 120; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.tv = { c: c.getContext('2d')!, t, n: 0 }; } return this.tv.t; }
  private paintTv(dt: number) { const v = this.tv; if (!v) return; const was = Math.floor(v.n * 8); v.n += dt; if (Math.floor(v.n * 8) === was) return; const c = v.c, t = v.n; c.fillStyle = '#173a5e'; c.fillRect(0, 0, 160, 120); c.fillStyle = '#2f6d4a'; c.beginPath(); c.moveTo(0, 30); for (let i = 0; i <= 10; i++) c.lineTo(70 + Math.sin(i * 1.7) * 14 + (i > 6 ? 20 : 0), i * 12); c.lineTo(0, 120); c.fill(); c.fillStyle = 'rgba(235,240,250,.8)'; for (let i = 0; i < 5; i++) { const x = (i * 47 + t * 9) % 200 - 20, y = 20 + i * 15; c.beginPath(); c.arc(x, y, 9, 0, 7); c.arc(x + 10, y - 3, 11, 0, 7); c.arc(x + 21, y, 8, 0, 7); c.fill(); } c.fillStyle = '#c8452e'; c.fillRect(0, 98, 160, 22); c.fillStyle = '#fff'; c.font = 'bold 11px sans-serif'; c.fillText('HARBOR WEATHER   Snow is likely.   No parking.   ', 160 - (t * 26) % 460, 113); c.fillText(`${30 + Math.floor(t / 6) % 5}\u00b0`, 128, 18); c.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < 120; y += 3) c.fillRect(0, y, 160, 1); v.t.needsUpdate = true; }
  /** Take something away for good, with whatever it was standing on the ground with. */
  remove(t: Thing) { if (!t.body) for (const h of t.cols) { const c = this.world.getCollider(h); if (c) this.world.removeCollider(c, false); } t.gone(); t.cols.clear(); this.map.delete(t.id); const i = this.all.indexOf(t); if (i >= 0) this.all.splice(i, 1); }
  /** A new thing, straight into the hand. What was held goes down first. */
  give(kind: string) { const t = this.spawnNear(kind), H = this.hands; if (H.held) { if (H.held.item!.size === 'pocket' && H.pockets.length < 8) H.pocket(H.held); else H.drop(); } H.take(t); H.grab = 1; return t; }
  /** A new thing, let go of somewhere. */
  letGo(kind: string, at: THREE.Vector3, v = V()) { const t = this.spawnNear(kind); t.loosen(at.clone(), t.root.quaternion.clone(), v); return t; }
  spawnNear(kind: string) { let n = 1; while (this.map.has(`extra${n}`)) n++; const p = this.player, f = p.forward; return this.spawn({ id: `extra${n}`, kind, at: [p.pos.x + f.x * .8, p.pos.y + 1.2, p.pos.z + f.z * .8] }); }

  /** Put something back where it started the game. */
  putBack(t: Thing) { const p = t.placed; t.stop(); if (this.hands.held === t) this.hands.release(t); this.hands.pockets = this.hands.pockets.filter(i => i !== t); if (p.in) { const h = this.parts.get(p.in); if (h?.put(t, true)) return; } const at = p.at ?? [0, 1.3, -14]; t.loosen(V(...at), new THREE.Quaternion().setFromAxisAngle(Y, (p.turn ?? 0) * Math.PI / 180).multiply(t.lie), V(0, -.05, 0)); }
  /** Bandages: false when there is nothing to mend. */ mend: () => boolean = () => false; /** What can be done with something that has a price on it. */ priced: (t: Thing) => Act[] = () => []; /** The film projector was switched. */ film: (on: boolean) => void = () => {};
  snowy: () => boolean = () => false; dig: () => void = () => {};
  /** The seat a cushion is lying on, if any. */
  under(c: Thing) { for (const t of this.all) if (t !== c && t.kind.seats && !t.item) for (const s of t.kind.seats) { const q = t.root.localToWorld(V(...s.at)); if (Math.hypot(q.x - c.at.x, q.z - c.at.z) < .45 && c.at.y > q.y - .1 && c.at.y < q.y + .6) return t; } return null; }
  /** Push cushions and other small things off a seat before sitting on it. */
  clear(at: THREE.Vector3) { for (const t of this.all) { if (!t.body || t === this.sitting) continue; const d = t.root.position.clone().sub(at); if (Math.hypot(d.x, d.z) > .38 || d.y < -.12 || d.y > .7) continue; d.setY(0).normalize(); t.body.wakeUp(); t.vel.set(d.x * 1.5, 1.4, d.z * 1.5); t.body.setLinvel(t.vel, true); } }
  /** What pressing F does with something. */
  useAct(i: Thing): Act | null {
    const u = i.item?.use, H = this.hands, at = i.root.getWorldPosition(V()); switch (u) {
      case 'eat': case 'drink': return { label: u === 'eat' ? (i.item!.bites ? `Eat a slice (${i.left} left)` : 'Eat it') : `Drink (${i.left} left)`, run: () => { audio.play(u, at); if (H.held === i) this.act('eat', 0); this.player.stamina = Math.min(1, this.player.stamina + i.item!.food!); this.player.tired = false; this.player.fed = Math.min(300, this.player.fed + i.item!.food! * 180); i.left--; if (i.left <= 0) { if (H.held === i) H.release(i); i.gone(); } else this.touch(i); } };
      case 'light': return { label: i.on ? 'Switch off' : 'Switch on', run: () => { i.on = !i.on; audio.play('click', at); } };
      case 'photo': return { label: 'Take a picture', run: () => { audio.play('shutter', at); this.act('photo', 0); this.picture(); } };
      case 'strum': return { label: 'Play a chord', run: () => { audio.play('strum', at); this.act('strum', 0); this.happened('music', at); } };
      case 'squeak': return { label: 'Squeeze', run: () => { audio.play('squeak', at); this.happened('squeak', at); } };
      case 'ring': return i.on || i.timer > 0 ? { label: 'Stop the alarm', run: () => { i.stop(); audio.play('click', at); } } : { label: 'Set to ring in ten seconds', run: () => { i.timer = 10; audio.play('click', at); } };
      case 'radio': return { label: i.on ? 'Turn off music' : 'Play music', run: () => { audio.play('switch', at); if (i.on) i.stop(); else { i.on = true; i.loop = audio.loop('radio', at, .7); } } };
      case 'boil': return { label: i.timer > 0 ? 'Switch off' : 'Boil', run: () => { audio.play('switch', at); if (i.timer > 0) i.stop(); else { i.timer = 14; i.loop = audio.loop('sizzle', at, .6); } } };
      case 'read': return { label: 'Read', run: () => { const k = i.placed.text ?? i.item!.text ?? 'book1'; audio.play('page', at); this.read(k); if (k === 'note') this.known.add('safe'); if (k === 'alarm') this.known.add('alarm'); if (k === 'bankSafe') this.known.add('bank'); if (k === 'pawnSafe') this.known.add('pawn'); this.saveSoon(); } };
      case 'dig': return this.snowy() ? { label: 'Shovel', run: () => { if (this.player.busy > 0) return; this.act('sweep', .5); this.player.busy = .55; audio.play('scrape', at, .35); this.dig(); this.happened('dig', at); } } : null;
      case 'sweep': return { label: 'Sweep up', run: () => { this.act('sweep', .5); audio.play('cloth', at); const n = this.fx.sweep(this.player.pos.clone().addScaledVector(this.player.forward, .7), 1.3); this.note(n ? 'Swept up.' : 'Nothing to sweep here.'); this.saveSoon(); } };
      case 'heal': return { label: `Bandage yourself (${i.left} left)`, run: () => { if (!this.mend()) { this.note('Nothing to bandage.'); return; } audio.play('cloth', at); if (H.held === i) this.act('use', 0); i.left--; if (i.left <= 0) { if (H.held === i) H.release(i); i.gone(); } else this.touch(i); } };
      case 'wear': return { label: 'Put it on', run: () => { audio.play('cloth', at, 1.2); this.wear(i); } };
      default: return null;
    }
  }
  /** Something loose hit something. Decide what breaks and how loud it is. */
  bump(i: Thing, dv: number, was: THREE.Vector3) {
    const p = i.root.position, it = i.item!, speed = was.length(), force = dv * Math.sqrt(it.mass); if (speed > 3.4 && this.breakNear(p, .3, was, it.mass)) { if (it.breaks) { i.smash(was.clone().multiplyScalar(.3)); return; } i.body?.setLinvel(was.clone().multiplyScalar(.55), true); return; }
    if (it.breaks && dv > (it.size === 'big' ? 4 : 3.3)) { i.smash(was.clone().multiplyScalar(.25)); return; } if (dv > 1.1) { audio.play((it.breaks ? 'china' : it.sound ?? 'thud') as Sound, p, Math.min(1, dv * .13)); if (force > 2.5) this.happened('bump', p); }
  }
  /** Break the glass nearest a point, if any is within reach. Returns true if something broke. */
  breakNear(p: THREE.Vector3, r: number, dir: THREE.Vector3, mass: number): boolean {
    if (mass < .12) return false; for (const w of this.windows.all) { const s = w.s, u = s.axis === 'x' ? p.x : p.z, d = (s.axis === 'x' ? p.z : p.x) - s.wall; if (Math.abs(d) > r || u < s.a - .05 || u > s.c + .05 || p.y < s.lo - .05 || p.y > s.hi + .05) continue; const i = w.hit(p.y); if (w.broken[i]) continue; w.smash(i, Math.sign(s.axis === 'x' ? dir.z : dir.x) || 1); this.happened('smash', w.at); return true; }
    for (const d of this.doors) if (d.spec.panes && !d.broken && d.paneAt().distanceTo(p) < r + .35 && p.y > d.spec.y0 + 1) { const at = d.paneAt(); d.break(); this.fx.shatter(at, V(.5, .8, .5), 0xb9cdd2, 26, .08, dir.clone().normalize().multiplyScalar(1.4)); audio.play('glass', at); this.happened('smash', at); this.saveSoon(); return true; }
    for (const t of this.all) if (t.kind.breaks && !t.broken) { const at = t.root.localToWorld(V(...t.kind.breaks.at)); if (at.distanceTo(p) > r + .15) continue; t.broken = true; for (const k of t.knobs) k.set(false); this.fx.shatter(at, V(.3, .25, .1), 0x39444a, 24, .05); audio.play('glass', at); this.happened('smash', at); this.touch(t); this.crack(t); return true; } return false;
  }
  whole(t: Thing) { t.root.getObjectByName('hole')?.removeFromParent(); }
  private crack(t: Thing) { const b = t.kind.breaks!, m = new THREE.Mesh(new THREE.PlaneGeometry(...b.size), new THREE.MeshStandardMaterial({ color: 0x050607, roughness: 1 })); m.position.set(...b.at); m.name = 'hole'; t.root.add(m); }
  /** The held thing comes round: hit whatever is in front. */
  /** Somewhere that nobody may swing at anything. */ peace: (p: THREE.Vector3) => boolean = () => false; /** Where a ball goes when it is thrown at a hoop. */ aim: (i: Thing, at: THREE.Vector3, eye: THREE.Vector3, dir: THREE.Vector3) => THREE.Vector3 | null = () => null;
  strike(held: Thing | null, dir: THREE.Vector3) {
    if (!held) return; const p = this.player, f = p.forward.lerp(dir.clone().setY(0).normalize(), .5).normalize(), o = p.pos.clone().setY(p.pos.y + 1.15), it = held.item!, force = f.clone().multiplyScalar(3 + it.mass * 2); let any = false; if (this.struck(held, f)) return;
    for (const s of [.45, .75, 1.05]) for (const dy of [.35, 0, -.45]) { if (any) break; const at = o.clone().addScaledVector(f, s).setY(o.y + dy); if (this.breakNear(at, .3, f, it.mass)) any = true; }
    const near: [number, Thing][] = []; for (const t of this.all) { if (t === held || !t.item || (t.where !== 'world' && t.where !== 'hung')) continue; const d = t.root.position.clone().sub(o), L = Math.hypot(d.x, d.z), h = Math.abs(d.y), k = d.setY(0).normalize().dot(f); if (L < 1.25 && h < 1.1 && k > .6) near.push([(1 - k) * 2 + h * .3 + L * .2, t]); }
    for (const [, t] of any ? [] : near.sort((a, b) => a[0] - b[0]).slice(0, 1)) { if (t.item!.breaks && it.mass > .2) { t.smash(force.clone().multiplyScalar(.4)); any = true; } else { if (t.where === 'hung') t.loosen(t.root.position.clone(), t.root.quaternion.clone(), V()); t.body!.wakeUp(); t.body!.applyImpulse(force.clone().multiplyScalar(Math.min(1.4, t.item!.mass) * .5).setY(t.item!.mass * .8), true); t.vel.copy(force); audio.play(t.item!.sound ?? "thud", t.root.position); any = true; } if (any) break; }
    if (!any) { const h = this.world.castRay(new RAPIER.Ray(o, f), 1.0, true, undefined, FIXED, p.collider); if (h) { if (it.breaks) held.smash(f.clone().multiplyScalar(-1)); else audio.play(it.sound === 'cloth' ? 'cloth' : it.sound ?? 'thud', o); any = true; this.happened('bump', o); } }
  }
  step(dt: number, dir: THREE.Vector3) {
    const p = this.player; for (const q of this.parts.values()) q.step(dt, p); let tv = false; for (const t of this.all) { for (const k of t.knobs) { k.step(dt); if (k.def.kind === 'tv' && k.on) tv = true; } if (!t.item) continue; if (t.body) t.step(dt);
      if (t.timer > 0) { t.timer -= dt; const at = t.root.getWorldPosition(V()); if (t.item.use === 'boil' && t.timer < 8 && Math.random() < dt * 9) this.fx.steam(at.add(V(0, .12, 0))); if (t.timer <= 0) { if (t.item.use === 'ring') { t.on = true; t.loop = audio.loop('alarm', at, .6); this.happened('alarm', at); } else { t.stop(); audio.play('click', at); } } } if (t.loop) { const at = t.root.getWorldPosition(V()); t.loop.move(at); if (Math.random() < dt) this.happened(t.item.use === 'ring' ? 'ring' : t.item.use === 'radio' ? 'radio' : 'click', at); }
      // Feet push small things along.
      if (t.body && t.item.size !== 'big' && p.mode === 'ground' && p.speed > .4) { const c = t.root.position, dx = c.x - p.pos.x, dz = c.z - p.pos.z, L = Math.hypot(dx, dz); if (L < .33 && c.y - p.pos.y < .5 && c.y > p.pos.y - .1) { const b = t.body, k = p.speed * 1.1; b.wakeUp(); b.setLinvel({ x: dx / (L || 1) * k * .5 + p.vel.x * .8, y: t.item.shape === 'ball' ? .5 : .2, z: dz / (L || 1) * k * .5 + p.vel.z * .8 }, true); const v = b.linvel(); t.vel.set(v.x, v.y, v.z); } } }
    if (tv) this.paintTv(dt); this.hands.step(dt, dir); if (this.sitting && p.mode !== 'sit') this.sitting = null; this.fx.step(dt);
  }
  /** Held things follow the hand, after the body has been posed. */
  /** A copy of a thing for somebody else to carry about. */
  prop(kind: string) { const g = mesh(this.shapeOf(kind)); g.userData.kind = kind; return g; }
  /** A newspaper held up in both hands, or a broom pushed along the ground. Returns where the hands go, and puts the thing there. */
  inHands(g: THREE.Object3D, at: THREE.Vector3, yaw: number, head: number, t: number): [THREE.Vector3, THREE.Vector3] {
    const f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = V(-f.z, 0, f.x), P = (a: number, y: number, b: number) => V(at.x, y, at.z).addScaledVector(f, a).addScaledVector(r, b), basis = (x: THREE.Vector3, y: THREE.Vector3) => { x.addScaledVector(y, -x.dot(y)).normalize(); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y))); };
    if (g.userData.kind === 'broom') { const push = Math.sin(t * 2.4), B = g.userData.low as THREE.Box3 | undefined ?? (g.userData.low = new THREE.Box3().setFromObject(g.clone().rotateX(0))), F = P(.62 + push * .16, at.y + .01, .28), T = P(.2 + push * .07, at.y + 1.32, -.06), u = T.clone().sub(F).normalize(); basis(r.clone(), u.clone()); g.position.copy(F).addScaledVector(u, -B.min.y); return [T.clone().addScaledVector(u, -.1), T.clone().addScaledVector(u, -.48)]; }
    const c = P(.33, head - .33, 0), up = f.clone().multiplyScalar(-.75).add(V(0, .66, 0)).normalize(); basis(r.clone(), up); g.position.copy(c); c.addScaledVector(f, -.1); return [c.clone().addScaledVector(r, -.17), c.clone().addScaledVector(r, .17)];
  }
  /** Keep that copy in their fist. */
  inFist(g: THREE.Object3D, hand: THREE.Object3D, yaw: number) {
    const it = KINDS[g.userData.kind].item!, box = g.userData.ext as THREE.Vector3 | undefined ?? (g.userData.ext = new THREE.Box3().setFromObject(g).getSize(V()).multiplyScalar(.5)), p = hand.getWorldPosition(V()), h = hand.getWorldQuaternion(new THREE.Quaternion()), q = h.clone(), w = it.grip, at = V(...(w?.at ?? [0, 0, 0])); q.multiply(HAND).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(w?.turn ?? [0, 0, 0])))); p.add(PALM.clone().applyQuaternion(h)); if (!w) { q.setFromAxisAngle(Y, yaw); p.y -= box.y > .06 ? box.y * .85 : 0; const o = Math.min(.12, box.x) * .6; p.x -= Math.cos(yaw) * o; p.z += Math.sin(yaw) * o; } p.sub(at.applyQuaternion(q)); g.position.copy(p); g.quaternion.copy(q);
  }
  hold(hand: THREE.Object3D, body: THREE.Object3D, view: THREE.Vector3, dt: number) {
    const i = this.hands.held; const T = this.torch; let lit = false; void dt; if (i) { if (this.hands.grab < 0) return void (T.intensity = 0); const it = i.item!, p = V(), q = new THREE.Quaternion(); if (it.size === 'big') { body.updateMatrixWorld(); p.set(0, 1.02, .24 + Math.min(.4, i.ext.z)); body.localToWorld(p); body.getWorldQuaternion(q); q.multiply(new THREE.Quaternion().setFromAxisAngle(Y, i.kind.seats ? Math.PI : 0)); } else { hand.getWorldPosition(p); hand.getWorldQuaternion(q); const g = it.grip, t = g?.turn, at = V(...(g?.at ?? [0, 0, 0])); q.multiply(HAND).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(...(t ?? [0, 0, 0])))); p.add(PALM.clone().applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()))); if (!g && this.hands.swing <= 0 && this.hands.wind <= 0) { q.setFromAxisAngle(Y, this.player.yaw); p.y -= i.ext.y > .06 ? i.ext.y * .85 : 0; const w = Math.min(.12, i.ext.x) * .6, f = this.player.forward; p.x -= f.z * w; p.z += f.x * w; } else if (!g) p.add(V(0, i.ext.y * .55, 0).applyQuaternion(q)); p.sub(at.applyQuaternion(q)); }
      const k = this.hands.grab, s = k * k * (3 - 2 * k); i.root.position.lerpVectors(this.hands.from, p, s); if (k >= 1) i.root.position.copy(p); i.root.quaternion.slerp(q, k >= 1 ? 1 : .35); i.at.copy(i.root.position); if (it.use === 'light' && i.on) { lit = true; T.position.copy(i.root.position).addScaledVector(view, .12); T.target.position.copy(T.position).addScaledVector(view, 5); } }
    if (!lit) for (const t of this.all) if (t.on && t.item?.use === 'light' && t.where === 'world') { lit = true; const f = V(0, 0, 1).applyQuaternion(t.root.quaternion); T.position.copy(t.root.position).addScaledVector(f, .16); T.target.position.copy(T.position).addScaledVector(f, 5); break; } T.intensity = lit ? 60 : 0;
  }
  draw(eye: THREE.Vector3) { let best: Reflector | null = null, bd = 6.5; for (const { t, m } of this.mirrors) { m.visible = false; const d = t.at.distanceTo(eye), f = V(0, 0, 1).applyQuaternion(t.root.quaternion); if (d < bd && t.root.visible && eye.clone().sub(t.at).dot(f) > 0) { bd = d; best = m; } } if (best) best.visible = true; this.fx.draw(); this.windows.draw(); for (const t of this.all) { if (t.root.parent !== this.scene) continue; const d = t.root.position.distanceTo(eye); if (d > 5 && d < 45 && apart(t.root.position, eye)) { t.root.visible = false; continue; } const near = t.placed.of || t.kind.model === 'modern_ceiling_lamp_01' ? 17 : 40; t.root.visible = d < Math.min(near, t.item ? (t.item.size === 'big' ? 40 : 14) : t.kind.model[0] === '#' || t.kind.low ? 28 : 40); if (t.root.visible) this.shade(t.root, d < 11); if (t.kind.many && t.root.visible && t.parts.every(p => p.t === 0 && !p.open)) { t.root.visible = false; this.crowd(t); } } for (const [k, L] of this.crowds) { const n = this.fill.get(k) ?? 0; for (const m of L) { m.count = n; m.visible = n > 0; if (n) m.instanceMatrix.needsUpdate = true; } } this.fill.clear(); for (const o of this.doors) this.shade(o.group, o.group.position.distanceTo(eye) < 20); }
  private crowds = new Map<string, THREE.InstancedMesh[]>(); private fill = new Map<string, number>();
  /** Lockers, school desks and the like: every one that is at rest is drawn in one go with the others of its kind. */
  private crowd(t: Thing) {
    const kind = t.placed.kind; let L = this.crowds.get(kind); if (!L) { const m = this.model(t.kind), n = this.all.filter(o => o.placed.kind === kind).length; L = shape(m, () => true).pieces.map(p => { const i = new THREE.InstancedMesh(p.geo, p.mat, n); i.frustumCulled = false; i.receiveShadow = true; i.castShadow = kind === 'studentDesk'; this.scene.add(i); return i; }); this.crowds.set(kind, L); }
    const i = this.fill.get(kind) ?? 0; for (const m of L) if (i < m.instanceMatrix.count) m.setMatrixAt(i, t.root.matrixWorld); this.fill.set(kind, i + 1);
  }
  /** Small things far off, and nearly everything indoors, go without a shadow from the sun. */
  private shade(g: THREE.Object3D, on: boolean) { if (g.userData.shade === on) return; g.userData.shade = on; g.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.userData.cast ??= m.castShadow; m.castShadow = on && m.userData.cast; }); }
  /** Everything that can be looked at near a point. */
  *targets(p: THREE.Vector3, r: number): Iterable<Target> { for (const t of this.all) { if (t.item) { if (t.where === 'gone' || t.where === 'stowed' || t.where === 'held' || t.where === 'pocket' || t.where === 'worn') continue; if (t.where === 'in') { if (t.host!.t < .5) continue; t.root.getWorldPosition(t.at); } if (t.at.distanceTo(p) < r) yield t; continue; } if (t.root.position.distanceTo(p) > r + 2) continue; if (t.kind.sells?.wide) { const q = t.root.worldToLocal(p.clone()), w = t.kind.sells.wide; t.at.copy(t.root.localToWorld(V(THREE.MathUtils.clamp(q.x, -w, w), t.kind.sells.at[1], t.kind.sells.at[2]))); } if ((t.kind.hide || t.kind.sells) && t.at.distanceTo(p) < r) yield t; if (t.kind.seats && t.at.distanceTo(p) < r + .8) { let best = 9; for (const s of t.kind.seats) { const q = t.root.localToWorld(V(...s.at)), d = q.distanceTo(p); if (d < best) { best = d; t.at.copy(q); } } yield t; } for (const q of t.parts) if (q.at.distanceTo(p) < r) yield q; for (const k of t.knobs) if (k.at.distanceTo(p) < r) yield k; } for (const w of this.windows.all) if (w.at.distanceTo(p) < r) yield w; }
  wakeSounds() { for (const t of this.all) { for (const k of t.knobs) k.wake(); if (t.on && t.item?.use === 'radio' && t.loop) { t.loop.stop(); t.loop = audio.loop('radio', t.at, .7); } } }

  /** `full` remembers everything, so that `restore` can undo whatever happens next. */
  save(full = false) { return { ...(full ? { clean: this.all.filter(t => !t.dirty).map(t => t.id) } : {}), things: Object.fromEntries(this.all.filter(t => full || t.dirty || t.id.startsWith('extra')).map(t => [t.id, t.id.startsWith('extra') ? { ...t.save(), kind: t.placed.kind } : t.save()])), pockets: this.hands.pockets.map(i => i.id), held: this.hands.held?.id ?? null, ammo: this.hands.ammo, cash: this.hands.cash, known: [...this.known], glass: this.fx.sites, windows: Object.fromEntries(this.windows.all.map(w => [w.id, w.save()])), doors: Object.fromEntries(this.doors.map(d => [d.spec.id, d.save()])) }; }
  restore(d: ReturnType<Things['save']> & { clean?: string[] }) {
    const H = this.hands, clean = new Set(d.clean ?? []); H.pockets = []; H.held = null; H.swing = 0; this.player.laden = false; if (d.clean) for (const t of [...this.all]) if (t.id.startsWith('extra') && !d.things[t.id]) this.remove(t);
    for (const [id, s0] of Object.entries(d.things)) { const s = s0 as { w?: Where; p?: number[]; q?: number[]; h?: string; k?: number[]; n?: number; parts?: Record<string, number[]>; on?: number[]; b?: number; kind?: string }; let t = this.map.get(id); if (!t && s.kind && KINDS[s.kind]) t = this.spawn({ id, kind: s.kind, at: [0, 1, 0] }); if (!t) continue; /* something this version no longer has */ if (clean.has(id) && !t.dirty) continue;
      if (t.item && s.w) { if (s.n !== undefined) t.left = s.n; const p = V(...(s.p ?? [0, 0, 0]) as [number, number, number]), q = new THREE.Quaternion(...(s.q ?? [0, 0, 0, 1]) as [number, number, number, number]); if (s.w === 'world') t.loosen(p, q); else if (s.w === 'hung') t.hang(p, q); else if (s.w === 'gone') t.gone(); else if (s.w === 'stowed') t.stow(); else if (s.w === 'worn') { t.leave(); t.where = 'worn'; } else if (s.w === 'in') { const h = this.parts.get(s.h!); if (h) h.take(t, p, q, s.k![0], s.k![1], s.k![2]); } }
      if (s.parts) for (const p of t.parts) { const v = s.parts[p.def.id]; if (v) { p.locked = !!v[1]; p.jump(v[0]); } } if (s.b && !t.broken) { t.broken = true; this.crack(t); } if (s.on) t.knobs.forEach((k, i) => k.set(!!s.on![i])); t.dirty = !clean.has(id); if (!s.b && t.broken && !t.item) t.mend(); }
    for (const id of d.pockets) { const t = this.map.get(id); if (t) { t.leave(); t.where = 'pocket'; H.pockets.push(t); t.dirty = true; } } if (d.held) { const t = this.map.get(d.held); if (t) { t.leave(); t.where = 'held'; H.held = t; this.scene.add(t.root); H.grab = 1; this.player.laden = t.item!.size === 'big'; t.dirty = true; } } H.cash = d.cash; H.ammo = d.ammo ?? { bullets: 0, shells: 0 }; for (const k of d.known) this.known.add(k);
    for (const w of this.windows.all) if (d.windows[w.id]) w.load(d.windows[w.id]); for (const o of this.doors) if (d.doors[o.spec.id]) o.load(d.doors[o.spec.id]); this.world.step(); for (const s of d.glass) this.fx.shatter(V(...s.p as [number, number, number]), V(.5, .1, .5), s.c, s.n, s.s, V(), true); this.fx.sites = d.glass;
  }
}
/** From the hand bone to the middle of the palm, and how a held thing stands in it. */
const PALM = V(0, .09, .035), HAND = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
