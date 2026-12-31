import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import type { Avatar, Limp } from '../player/avatar';

/**
 * A body with nobody driving it: eleven weighted pieces joined at the joints, started from whatever pose the person was in.
 * Each joint is kept inside the range the movement clips use, so knees and elbows only fold the right way.
 */
interface Piece { bone: string; to: string; parent: string | null; r: number; kg: number; /** Widest bend away from the middle, or the least and most fold of a hinge. */ cone?: number; hinge?: [number, number]; }
const arms = (s: string): Piece[] => [{ bone: s + 'Arm', to: s + 'ForeArm', parent: 'Spine1', r: .047, kg: 2.6, cone: 1.65 }, { bone: s + 'ForeArm', to: s + 'Hand', parent: s + 'Arm', r: .04, kg: 2, hinge: [-.02, 2.45] }];
const legs = (s: string): Piece[] => [{ bone: s + 'UpLeg', to: s + 'Leg', parent: 'Hips', r: .075, kg: 8.5, cone: 1.05 }, { bone: s + 'Leg', to: s + 'Foot', parent: s + 'UpLeg', r: .052, kg: 4.5, hinge: [0, 2.35] }];
const PIECES: Piece[] = [{ bone: 'Hips', to: 'Spine1', parent: null, r: .115, kg: 13 }, { bone: 'Spine1', to: 'Neck', parent: 'Hips', r: .125, kg: 21, cone: .62 }, { bone: 'Neck', to: 'Head', parent: 'Spine1', r: .1, kg: 5.5, cone: .7 }, ...arms('Left'), ...arms('Right'), ...legs('Left'), ...legs('Right')];
const Q = () => new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), LOOSE = groups(G.LIMB, G.WORLD | G.THIN | G.DOOR | G.PART | G.ITEM | G.PLAYER | G.PERSON), a = Q(), b = Q(), c = Q(), u = V();
interface Limb { /** Where it hangs on its parent. */ hang: THREE.Vector3; spec: Piece; body: RAPIER.RigidBody; parent: Limb | null; fp: number; p0: THREE.Vector3; p1: THREE.Vector3; q0: THREE.Quaternion; q1: THREE.Quaternion; }

export class Ragdoll implements Limp {
  limbs: Limb[] = []; private by = new Map<string, Limb>(); /** Seconds since the fall, and seconds of lying still. */ age = 0; still = 0; /** The hardest knock since last asked, metres a second. */ knock = 0; private vel = V(); alive = true;
  constructor(private world: RAPIER.World, private av: Avatar, v: THREE.Vector3, size: number) {
    av.root.updateMatrixWorld(true); const at = (n: string) => av.bone(n).getWorldPosition(V());
    for (const s of PIECES) {
      const hang = V(), p = at(s.bone), q = av.bone(s.bone).getWorldQuaternion(Q()), end = at(s.to), L = p.distanceTo(end), par = s.parent ? this.by.get(s.parent)! : null, kg = s.kg * size;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinvel(v.x, v.y, v.z).setLinearDamping(.08).setAngularDamping(2.2).setCcdEnabled(true).setAdditionalSolverIterations(4));
      const put = (d: RAPIER.ColliderDesc, x: number, y: number, z: number, m: number) => world.createCollider(d.setTranslation(x, y, z).setMass(m).setFriction(.75).setRestitution(.02).setCollisionGroups(LOOSE), body), inv = q.clone().invert(), dir = end.clone().sub(p).applyQuaternion(inv).normalize();
      if (s.bone === 'Hips') put(RAPIER.ColliderDesc.capsule(.07, s.r).setRotation(Q().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)), 0, .01, 0, kg);
      else if (s.bone === 'Neck') put(RAPIER.ColliderDesc.ball(s.r), dir.x * (L + .06), dir.y * (L + .06), dir.z * (L + .06), kg);
      else if (s.bone === 'Spine1') put(RAPIER.ColliderDesc.capsule(.075, s.r).setRotation(Q().setFromAxisAngle(V(0, 0, 1), Math.PI / 2)), dir.x * L * .6, dir.y * L * .6, dir.z * L * .6, kg);
      else { const extra = s.to.endsWith('Hand') ? .1 : 0, len = L + extra; put(RAPIER.ColliderDesc.capsule(Math.max(.02, len / 2 - s.r), s.r).setRotation(Q().setFromUnitVectors(V(0, 1, 0), dir)), dir.x * len / 2, dir.y * len / 2, dir.z * len / 2, kg); if (s.to.endsWith('Foot')) { const t = at(s.to.replace('Foot', 'ToeBase')).sub(p).applyQuaternion(inv); put(RAPIER.ColliderDesc.ball(.04), t.x, t.y, t.z, .4); } }
      if (par) { const o = p.clone().sub(par.p1).applyQuaternion(par.q1.clone().invert()), j = world.createImpulseJoint(RAPIER.JointData.spherical(o, V()), par.body, body, true); j.setContactsEnabled(false); hang.copy(o); }
      const l: Limb = { spec: s, body, hang, parent: par, fp: par ? par.spec.kg / (par.spec.kg + s.kg) : 1, p0: p.clone(), p1: p.clone(), q0: q.clone(), q1: q.clone() }; this.limbs.push(l); this.by.set(s.bone, l);
    }
    this.vel.copy(v); av.drop(this);
  }
  get hips() { return this.by.get('Hips')!; } get chest() { return this.by.get('Spine1')!; } get head() { return this.by.get('Neck')!; }
  /** Hit it somewhere: the chest, the legs, or the piece nearest a point. */
  shove(v: THREE.Vector3, where: 'chest' | 'all' | THREE.Vector3 = 'chest') { this.still = 0; for (const l of this.limbs) { let k = 0; if (where === 'all') k = 1; else if (where === 'chest') k = l === this.chest || l === this.head ? 1 : l === this.hips ? .55 : 0; else k = Math.max(0, 1 - l.p1.distanceTo(where) / .5); if (k) l.body.applyImpulse({ x: v.x * k * l.body.mass(), y: v.y * k * l.body.mass(), z: v.z * k * l.body.mass() }, true); } this.vel.add(v); }
  /** Lying on the back, or on the face. */
  get faceUp() { return this.av.joints.chest.clone().applyQuaternion(this.chest.q1).y > 0; }
  /** Keep the joints within reach of real ones. Runs before the physics step. */
  bend() {
    const J = this.av.joints; for (const l of this.limbs) {
      const p = l.parent; if (!p || l.body.isSleeping()) continue; const qp = p.body.rotation(), qc = l.body.rotation(); a.set(qp.x, qp.y, qp.z, qp.w); b.set(qc.x, qc.y, qc.z, qc.w); const rel = c.copy(a).invert().multiply(b), s = l.spec;
      // `want` is the nearest allowed bend.
      const want = Q(); if (s.hinge) { const k = J.hinge[s.bone], t = Math.atan2(Math.sin(Math.atan2(rel.x, rel.w)), Math.cos(Math.atan2(rel.x, rel.w))) * 2 * k, w = t > Math.PI ? t - 2 * Math.PI : t < -Math.PI ? t + 2 * Math.PI : t; want.setFromAxisAngle(u.set(1, 0, 0), THREE.MathUtils.clamp(w, s.hinge[0], s.hinge[1]) * k); }
      else { const mid = J.middle[s.bone], ang = mid.angleTo(rel); if (ang <= s.cone!) continue; want.copy(mid).rotateTowards(rel, s.cone!); }
      const target = a.clone().multiply(want), d = target.multiply(b.clone().invert()); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w); const ang = 2 * Math.acos(Math.min(1, d.w)); if (ang < .03) continue; u.set(d.x, d.y, d.z).normalize();
      const wc = l.body.angvel(), wp = p.body.angvel(), now = (wc.x - wp.x) * u.x + (wc.y - wp.y) * u.y + (wc.z - wp.z) * u.z, need = Math.min(9, ang * (s.hinge ? 14 : 9)) - now; if (need <= 0) continue; const kc = need * l.fp, kp = need * (1 - l.fp);
      l.body.setAngvel({ x: wc.x + u.x * kc, y: wc.y + u.y * kc, z: wc.z + u.z * kc }, true); p.body.setAngvel({ x: wp.x - u.x * kp, y: wp.y - u.y * kp, z: wp.z - u.z * kp }, true);
    }
  }
  /** Read the bodies back after the physics step. */
  step(dt: number) {
    this.age += dt; let fast = 0; for (const l of this.limbs) { l.p0.copy(l.p1); l.q0.copy(l.q1); const t = l.body.translation(), r = l.body.rotation(), v = l.body.linvel(); /* A crowd standing on somebody must not press them into the road. */ if (t.y < .03) { t.y = .05; l.body.setTranslation(t, true); l.body.setLinvel({ x: v.x * .5, y: Math.max(0, v.y), z: v.z * .5 }, true); } l.p1.set(t.x, t.y, t.z); l.q1.set(r.x, r.y, r.z, r.w);
      // A leg that a crowd has pushed through a floor stays behind when the rest is dragged off: put it back in its joint.
      if (l.parent) { const j = u.copy(l.hang).applyQuaternion(l.parent.q1).add(l.parent.p1); if (j.distanceToSquared(l.p1) > .04) { const w = l.parent.body.linvel(); l.p1.copy(j); l.body.setTranslation({ x: j.x, y: j.y, z: j.z }, true); l.body.setLinvel(w, true); l.body.setAngvel({ x: 0, y: 0, z: 0 }, true); } } fast = Math.max(fast, Math.hypot(v.x, v.y, v.z)); }
    const v = this.chest.body.linvel(), d = Math.hypot(v.x - this.vel.x, v.y - this.vel.y + 9.81 * dt, v.z - this.vel.z); if (this.age > .05) this.knock = Math.max(this.knock, d); this.vel.set(v.x, v.y, v.z); this.still = fast < .35 ? this.still + dt : Math.max(0, this.still - dt * 2);
    if (this.still > 1.2 && !this.chest.body.isSleeping()) for (const l of this.limbs) l.body.sleep();
  }
  get speed() { return this.vel; }
  /** Pose the person to match. */
  apply(av: Avatar, alpha: number) {
    av.root.updateMatrixWorld(true); const h = av.bone('Hips'); for (const l of this.limbs) { a.slerpQuaternions(l.q0, l.q1, alpha); if (l === this.hips) { h.position.copy(h.parent!.worldToLocal(V().lerpVectors(l.p0, l.p1, alpha))); h.updateMatrixWorld(true); } av.aim(l.spec.bone, a.clone()); }
  }
  end() { if (!this.alive) return; this.alive = false; for (const l of this.limbs) this.world.removeRigidBody(l.body); }
}
