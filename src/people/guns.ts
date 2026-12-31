import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { audio } from '../core/audio';
import type { Input } from '../core/input';
import { GUNS, POLICE_FIRE, type GunSpec } from '../data/guns';
import type { FollowCamera } from '../camera/follow';
import type { Cars } from '../vehicles/cars';
import type { Thing } from '../things/things';
import { Fighter } from './fighter';
import type { People } from './people';
import type { Person } from './person';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), ANY = groups(0xffff, G.WORLD | G.THIN | G.DOOR | G.ITEM | G.PERSON | G.LIMB | G.CAR | G.PLAYER), FWD = V(0, 0, 1), R = Math.random;
/** What a bullet met last. */
interface End { at: THREE.Vector3; n: THREE.Vector3; hit: Fighter | null; car: boolean; }
/** Where the hands go, and how the gun lies, for somebody pointing one. */
export function gunPose(b: { pos: THREE.Vector3; yaw: number }, head: number, at: THREE.Vector3, long: boolean) {
  const c = V(b.pos.x, head - (long ? .17 : .1), b.pos.z), d = at.clone().sub(c).normalize(), flat = V(d.x, 0, d.z).normalize(), right = V(-flat.z, 0, flat.x), pos = c.addScaledVector(d, long ? .33 : .5).addScaledVector(right, long ? .11 : .05), up = V(0, 1, 0), quat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(d, V(), up));
  const grip = pos.clone().addScaledVector(d, long ? -.2 : -.035).add(V(0, -.05, 0)), hands: [THREE.Vector3, THREE.Vector3] = [long ? pos.clone().addScaledVector(d, .1).addScaledVector(right, -.03).add(V(0, -.07, 0)) : grip.clone().addScaledVector(d, -.055).addScaledVector(right, -.05).add(V(0, -.025, 0)), grip.clone().addScaledVector(d, -.082).addScaledVector(right, .028).add(V(0, .012, 0))];
  return { pos, quat, hands, dir: d };
}
/** Round marks left behind: bullet holes and drops of blood. The oldest go first. */
class Marks {
  private im: THREE.InstancedMesh; private n = 0; private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor(scene: THREE.Scene, private max = 160) { const k = document.createElement('canvas'); k.width = k.height = 32; const x = k.getContext('2d')!, r = x.createRadialGradient(16, 16, 1, 16, 16, 15); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.55, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32);
    this.im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(k), transparent: true, depthWrite: false, roughness: .6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), max); this.im.count = 0; this.im.frustumCulled = false; this.im.receiveShadow = true; this.im.setColorAt(0, this.c.set(0)); scene.add(this.im); }
  add(at: THREE.Vector3, n: THREE.Vector3, size: number, color: number) { const i = this.n++ % this.max; this.o.position.copy(at).addScaledVector(n, .004); this.o.quaternion.setFromUnitVectors(FWD, n); this.o.rotateZ(R() * 6); this.o.scale.set(size, size * (.8 + R() * .4), 1); this.o.updateMatrix(); this.im.setMatrixAt(i, this.o.matrix); this.im.setColorAt(i, this.c.set(color)); this.im.count = Math.min(this.max, this.n); this.im.instanceMatrix.needsUpdate = true; this.im.instanceColor!.needsUpdate = true; }
}
/**
 * Guns, for the player and for anybody else holding one. A bullet is a straight line: it goes through glass, stops in anything
 * solid, and hurts according to where it lands.
 */
export class Guns {
  /** 0 to 1: how far the gun is up. */ up = 0; aiming = false; target: Person | null = null; reload = 0; private cool = 0; private kick = 0; private shake = 0; private wide = 0; private slow = 0; private marks: Marks; private lines: { m: THREE.Mesh; t: number }[] = []; private flashes: { s: THREE.Sprite; t: number }[] = []; private glow: THREE.SpriteMaterial; private point = V(); private pointed = new Map<string, number>(); note: (t: string) => void = () => {}; turkeys: (at: THREE.Vector3) => void = () => {}; private drip = 0; private time = 0; /** Shots fired by the player. */ fired = 0; /** Somewhere guns stay away, and why. */ banned: () => string = () => '';
  constructor(private world: RAPIER.World, private scene: THREE.Scene, private people: People, private cam: FollowCamera, private cars: Cars) {
    this.marks = new Marks(scene); const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d')!; x.translate(32, 32); const r = x.createRadialGradient(0, 0, 1, 0, 0, 30); r.addColorStop(0, '#fff6d8'); r.addColorStop(.3, '#ffc861'); r.addColorStop(1, 'rgba(255,120,20,0)'); x.fillStyle = r; for (let i = 0; i < 7; i++) { x.rotate(.898); x.beginPath(); x.moveTo(0, -30); x.lineTo(7, 0); x.lineTo(-7, 0); x.fill(); } x.beginPath(); x.arc(0, 0, 13, 0, 7); x.fill();
    this.glow = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(k), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); people.shoot = (p, at) => this.npc(p, at); people.guns = this;
  }
  get gun(): Thing | null { const h = this.people.things.hands; return h.held?.item?.gun && h.grab >= 1 ? h.held : null; }
  get spec(): GunSpec | null { const g = this.people.things.hands.held?.item?.gun; return g ? GUNS[g] : null; }
  get spare() { const s = this.spec; return s ? this.people.things.hands.ammo[s.ammo] : 0; }
  /** Before anything else reads the buttons. */
  control(input: Input, dt: number) {
    const f = this.people.player, b = f.body, g = this.gun, s = this.spec, H = this.people.things.hands; this.cool = Math.max(0, this.cool - dt); this.wide = Math.max(0, this.wide - dt * .09); this.time += dt; if (!s) { this.lower(dt); return; }
    if (g && Fighter.peace(b.pos) && b.mode === 'ground') { this.away(g); return; } const no = this.banned(), can = !!g && !f.down && !f.heldBy && f.stun <= 0 && b.mode === 'ground' && b.stance !== 'crawl' && !no; if (no && (input.take('Mouse0') || input.take('Mouse2'))) { this.note(no); } const want = can && input.held('Mouse2'); input.take('Mouse2');
    if (this.reload > 0) { this.reload -= dt; if (this.reload <= 0 && g) { const n = Math.min(s.mag - g.left, H.ammo[s.ammo]); g.left += n; H.ammo[s.ammo] -= n; audio.play('cock', b.pos, .7); this.people.mark(); } }
    if (can && input.take('KeyR')) this.fill(g!, s); this.aiming = want; this.cam.zoom = want ? this.up : 0; this.up += ((want ? 1 : 0) - this.up) * Math.min(1, dt * (want ? 13 : 8)); if (!want && this.up < .02) this.up = 0;
    if (want) { f.square(this.cam.yaw, .12); b.fists = false; b.haul = .62; input.down.delete('ShiftLeft'); this.look(dt); if (input.take('Mouse0')) this.pull(g!, s); } else { this.target = null; if (input.take('Mouse0') && can) { f.square(this.cam.yaw, .5); this.up = Math.max(this.up, .75); this.look(dt); this.pull(g!, s); } }
    f.settle(false);
  }
  /** Nothing to shoot with where nobody can be hurt: it goes back in the pocket, or stays outside. */
  private away(g: Thing) { const H = this.people.things.hands; if (g.item!.size === 'pocket' && H.pockets.length < 8) H.pocket(g); else H.drop(); this.note(`Not on school grounds. The ${g.name.toLowerCase()} ${g.where === 'pocket' ? 'goes back in your pocket' : 'stays outside'}.`); this.up = 0; }
  private lower(dt: number) { this.aiming = false; this.cam.zoom = 0; this.target = null; this.reload = 0; this.up = Math.max(0, this.up - dt * 6); }
  private fill(g: Thing, s: GunSpec) { if (this.reload > 0 || g.left >= s.mag) return; if (!this.people.things.hands.ammo[s.ammo]) { this.note(`No ${s.ammo}.`); return; } this.reload = s.reload; audio.play('lock', this.people.player.body.pos, .8); this.people.player.av.touch('Left', 'chest', s.reload); }
  private pull(g: Thing, s: GunSpec) { if (this.cool > 0 || this.reload > 0) return; if (g.left <= 0) { audio.play('click', this.people.player.chest); this.cool = .25; this.fill(g, s); return; }
    g.left--; g.dirty = true; this.cool = s.rate; this.fired++; const f = this.people.player, p = this.pose(), muzzle = p.pos.clone().add(V(...s.muzzle).applyQuaternion(p.quat)), shake = (f.hurtArm > 0 ? .035 : 0) + (f.body.speed > .5 ? .018 : 0) + this.wide + (this.up < .8 ? .03 : 0);
    this.fire(f, f.chest.setY(p.pos.y), muzzle, this.point, s, shake); this.wide = Math.min(.06, this.wide + s.kick * .7); this.cam.pitch -= s.kick * (.8 + R() * .5); this.cam.yaw += (R() - .5) * s.kick * .7; this.kick = 1; this.people.gunfire(f.chest, f); }
  /** What the middle of the screen is on. */
  private look(dt: number) {
    const c = this.cam.cam.position, d = this.cam.cam.getWorldDirection(V()), f = this.people.player, skip = Math.max(0, f.chest.sub(c).dot(d)) + .1, from = c.clone().addScaledVector(d, skip); if (f.hurtArm > 0) { this.shake += dt; d.x += Math.sin(this.shake * 5.1) * .012; d.y += Math.sin(this.shake * 6.7) * .012; }
    const e = this.trace(from, d, 160, f); this.point.copy(e.at); this.target = null; const who = this.people.here.find(p => p.f === e.hit) ?? this.near(from, d); if (who && who.f.dist(f) < 14) { this.target = who; this.menace(who, dt); }
  }
  /** Pointing near somebody counts as pointing at them. */
  private near(from: THREE.Vector3, d: THREE.Vector3) { let best: Person | null = null, k = .1; for (const p of this.people.here) { if (p.f.down) continue; const to = p.f.chest.sub(from), L = to.length(); if (L > 12 || L < .3) continue; const off = Math.acos(THREE.MathUtils.clamp(to.dot(d) / L, -1, 1)); if (off < k && p.f.sees(this.people.player)) { k = off; best = p; } } return best; }
  private menace(p: Person, dt: number) { const me = this.people.player; if ((this.slow += dt) < .15) return; this.slow = 0; if (p === this.people.partner) { p.gunpoint(this.time - (this.pointed.get(p.id) ?? -99) > 9); this.pointed.set(p.id, this.time); return; } if (p.duty) { this.people.town.law.armed = true; return; } if (p.watch.asleep || p.f.down || !p.f.sees(me)) return; const before = this.pointed.get(p.id) ?? -99; if (this.time - before > 12) { this.people.town.law.commit('threat', p.f.chest, p.id); p.heart.learn('threat', p.id, this.people.now); p.gunpoint(true); } else p.gunpoint(false); this.pointed.set(p.id, this.time); }
  /** One straight line, through glass and past anybody it only just misses. */
  private trace(from: THREE.Vector3, d: THREE.Vector3, max: number, by: Fighter, hurt?: (f: Fighter, at: THREE.Vector3, zone: 'head' | 'body' | 'arm' | 'leg') => boolean): End {
    const at = from.clone(), done = new Set<number>([by.body.collider.handle]); let left = max; const P = this.people; for (let i = 0; i < 12; i++) {
      const h = this.world.castRayAndGetNormal(new RAPIER.Ray(at, d), left, true, undefined, ANY, undefined, undefined, c => !done.has(c.handle)); if (!h) break; const id = h.collider.handle, p = at.clone().addScaledVector(d, h.timeOfImpact), n = V(h.normal.x, h.normal.y, h.normal.z); if (by.rag?.limbs.some(l => l.body.handle === h.collider.parent()?.handle)) { done.add(id); continue; }
      let who: Fighter | null = null, zone: 'head' | 'body' | 'arm' | 'leg' = 'body'; for (const f of P.all) { if (f === by) continue; if (f.rag) { const l = f.rag.limbs.find(l => l.body.handle === h.collider.parent()?.handle); if (l) { who = f; zone = l.spec.bone === 'Neck' ? 'head' : /Leg/.test(l.spec.bone) ? 'leg' : /Arm/.test(l.spec.bone) ? 'arm' : 'body'; } } else if (f.body.collider.handle === id) { // How near the middle of the body it passes, and how high up.
          const c = f.body.pos, k = ((c.x - at.x) * d.x + (c.z - at.z) * d.z) / Math.max(1e-6, d.x * d.x + d.z * d.z), q = at.clone().addScaledVector(d, k), side = Math.hypot(q.x - c.x, q.z - c.z), y = (q.y - c.y) / (f.body.stance === 'stand' ? 1 : f.body.stance === 'crouch' ? .62 : .35); if (y > 1.47 ? side > .15 : side > .27 || y < .75 && side > .2) { done.add(id); who = null; zone = 'body'; at.copy(p); left -= h.timeOfImpact; break; } who = f; zone = y > 1.47 ? 'head' : y < .85 ? 'leg' : side > .17 ? 'arm' : 'body'; } if (who) break; }
      if (done.has(id)) continue; if (who) { if (hurt && hurt(who, p, zone)) { done.add(id); at.copy(p); left -= h.timeOfImpact; continue; } return { at: p, n, hit: who, car: false }; }
      if (this.glass(p, id, d, !!hurt)) { done.add(id); at.copy(p); left -= h.timeOfImpact; continue; } if (hurt) this.struck(p, n, d, id, h.collider, by); return { at: p, n, hit: null, car: this.isCar(h.collider) };
    } return { at: at.addScaledVector(d, left), n: V(0, 1, 0), hit: null, car: false };
  }
  private isCar(c: RAPIER.Collider) { const b = c.parent()?.handle; return (this.cars.all.find(k => k.body.handle === b) ) !== undefined; }
  /** Is this a pane? Then it breaks, and lets the bullet by. */
  private glass(p: THREE.Vector3, id: number, d: THREE.Vector3, real: boolean) {
    const T = this.people.things; for (const w of T.windows.all) if (w.own(id)) { if (real) { const x = w.s.axis === 'x'; w.smash(w.hit(p.y), Math.sign(x ? d.z : d.x) || 1); } return true; }
    for (const o of T.doors) if (o.collider.handle === id && o.spec.panes && p.y > o.spec.y0 + 1.02 && p.y < o.spec.y1 - .1) { if (real && !o.broken) T.breakNear(o.paneAt(), .1, d, 1); return true; } return false;
  }
  private struck(p: THREE.Vector3, n: THREE.Vector3, d: THREE.Vector3, id: number, c: RAPIER.Collider, by: Fighter) {
    const T = this.people.things, car = this.cars.all.find(k => k.body.handle === c.parent()?.handle); if (car) { audio.play('ping', p); T.fx.shatter(p, V(.05, .05, .05), 0x8a8f94, 4, .02, n.clone().multiplyScalar(1.5)); if (by === this.people.player && !car.mine) { this.people.town.law.commit('wreck', p, car.owner); if (!car.driver && R() < .35) this.cars.wail(car); } return; }
    for (const t of T.all) if (t.item && t.where === 'world' && t.own(id)) { if (t.item.breaks) t.smash(d.clone().multiplyScalar(2)); else { t.body?.wakeUp(); t.body?.applyImpulseAtPoint(d.clone().multiplyScalar(1.6), p, true); audio.play(t.item.sound ?? 'wood', p, .8); } return; }
    if (T.breakNear(p, .1, d, 1)) return; this.marks.add(p, n, .035, 0x17130f); T.fx.shatter(p, V(.03, .03, .03), 0x9a8f80, 3, .016, n.clone().multiplyScalar(1.1)); audio.play(R() < .3 ? 'ping' : 'wood', p, .7); this.turkeys(p);
  }
  /** Fire: every pellet its own line. `spread` is the tangent of the widest miss. */
  private fire(by: Fighter, from: THREE.Vector3, muzzle: THREE.Vector3, at: THREE.Vector3, s: GunSpec, more = 0, hurt = s.hurt) {
    const P = this.people, aim = at.clone().sub(from).normalize(), side = V(-aim.z, 0, aim.x).normalize(), over = V().crossVectors(side, aim), sum = new Map<Fighter, { n: number; at: THREE.Vector3; zone: 'head' | 'body' | 'arm' | 'leg' }>();
    for (let i = 0; i < s.pellets; i++) { const r = Math.sqrt(R()) * (s.spread + more), a = R() * 6.283, d = aim.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(over, Math.sin(a) * r).normalize(); const e = this.trace(from, d, 160, by, (f, p, zone) => { const o = sum.get(f), k = zone === 'head' ? 3.2 : zone === 'leg' ? .5 : zone === 'arm' ? .55 : 1; if (o) { o.n += k; if (zone === 'head') o.zone = zone; } else sum.set(f, { n: k, at: p, zone }); if (s.pellets === 1 || i % 3 === 0) this.blood(p, d); return false; }); if (s.pellets === 1 || i % 2 === 0) this.line(muzzle, e.at); }
    for (const [f, h] of sum) { const falloff = s.pellets > 1 ? THREE.MathUtils.clamp(1.25 - f.dist(by) / 22, .25, 1) : 1, n = h.n * hurt * falloff; const out = f.shot({ hurt: n, dir: V(aim.x, 0, aim.z).normalize(), from: by, at: h.at, zone: h.zone }); void out; }
    this.flash(muzzle, s.long ? .55 : .32); audio.by = by === P.player ? '' : by.id; audio.play(s.long ? 'boom' : 'shot', from, s.long ? 1.2 : 1); audio.by = '';
  }
  /** Somebody other than the player pulls the trigger. */
  npc(p: Person, at: THREE.Vector3) { const s = GUNS.pistol, g = gunPose(p.body, p.f.chest.y + .38, at, false), far = p.body.pos.distanceTo(at), t = this.people.player.body, more = POLICE_FIRE.spread + Math.min(.05, t.speed * .009) + (t.stance === 'crouch' ? .012 : 0) - (far < 6 ? .012 : 0); this.fire(p.f, p.f.chest.setY(g.pos.y), g.pos.clone().addScaledVector(g.dir, .13), at, s, more, POLICE_FIRE.hurt); this.people.gunfire(p.f.chest, p.f); }
  private line(a: THREE.Vector3, b: THREE.Vector3) { const L = a.distanceTo(b); if (L < .8) return; let l = this.lines.find(l => l.t <= 0); if (!l) { if (this.lines.length > 14) return; const m = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, 1), new THREE.MeshBasicMaterial({ color: 0xffdf9a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.scene.add(m); this.lines.push(l = { m, t: 0 }); } l.t = .07; l.m.visible = true; l.m.position.lerpVectors(a, b, .5); l.m.lookAt(b); l.m.scale.set(1, 1, L); }
  private flash(at: THREE.Vector3, size: number) { let f = this.flashes.find(f => f.t <= 0); if (!f) { const s = new THREE.Sprite(this.glow.clone()); this.scene.add(s); this.flashes.push(f = { s, t: 0 }); } f.t = .05; f.s.visible = true; f.s.position.copy(at); f.s.scale.setScalar(size * (.8 + R() * .5)); (f.s.material as THREE.SpriteMaterial).rotation = R() * 6; }
  private blood(p: THREE.Vector3, d: THREE.Vector3) { const T = this.people.things.fx; T.mist(p, d); const h = this.world.castRayAndGetNormal(new RAPIER.Ray(p.clone().addScaledVector(d, .4), V(d.x * .6, d.y * .4 - .5, d.z * .6).normalize()), 3, true, undefined, groups(0xffff, G.WORLD | G.DOOR)); if (h && h.timeOfImpact > .02) this.marks.add(p.clone().addScaledVector(d, .4).addScaledVector(V(d.x * .6, d.y * .4 - .5, d.z * .6).normalize(), h.timeOfImpact), V(h.normal.x, h.normal.y, h.normal.z), .05 + R() * .1, 0x4a0d0c); }
  /** Everything that goes on by itself: drips, fading light. */
  step(dt: number) {
    for (const l of this.lines) if (l.t > 0 && (l.t -= dt) <= 0) l.m.visible = false; for (const f of this.flashes) if (f.t > 0 && (f.t -= dt) <= 0) f.s.visible = false; this.kick = Math.max(0, this.kick - dt * 7);
    if ((this.drip += dt) > .55) { this.drip = 0; for (const f of this.people.all) if (f.bleed > 0) { const c = f.rag ? f.rag.hips.p1 : f.body.pos, h = this.world.castRay(new RAPIER.Ray({ x: c.x + (R() - .5) * .25, y: c.y + .3, z: c.z + (R() - .5) * .25 }, { x: 0, y: -1, z: 0 }), 2.5, true, undefined, groups(0xffff, G.WORLD)); if (h && h.timeOfImpact > 0) this.marks.add(V(c.x + (R() - .5) * .25, c.y + .3 - h.timeOfImpact, c.z + (R() - .5) * .25), V(0, 1, 0), f.rag ? .16 + R() * .16 : .05 + R() * .05, 0x4a0d0c); } }
  }
  private pose() { const f = this.people.player, s = this.spec!, far = this.point.distanceTo(f.chest) < 1.2 ? f.chest.addScaledVector(this.cam.cam.getWorldDirection(V()), 8) : this.point; return gunPose(f.body, f.body.pos.y + (f.body.stance === 'stand' ? 1.57 : 1.12), far, !!s.long); }
  /** Where the player's hands go, for the picture. */
  get hands(): [THREE.Vector3, THREE.Vector3] | null { const av = this.people.player.av; if (this.up < .5 || !this.spec || !this.gun) { av.grasp = null; return null; } const p = this.pose(); av.grasp = { dir: p.dir, long: !!this.spec.long }; const k = this.kick * this.kick * (this.spec.long ? .06 : .045); for (const h of p.hands) h.addScaledVector(p.dir, -k).y += k * .7; return p.hands; }
  /** Put the gun where the hands are, after the body has been drawn. */
  place() {
    const s = this.spec, g = this.gun; if (s && g && this.up >= .5) { const p = this.pose(), av = this.people.player.av, hand = av.bone('RightHand').getWorldPosition(V()), want = p.hands[1], k = THREE.MathUtils.smoothstep(this.up, .5, .95), kick = this.kick * this.kick; const at = p.pos.clone().add(hand.sub(want)).add(V(0, -.028, 0)); g.root.position.lerp(at, k); if (kick) p.quat.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -kick * .22)); g.root.quaternion.slerp(p.quat, k); }
  }
}
