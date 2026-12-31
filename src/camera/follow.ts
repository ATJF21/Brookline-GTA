import * as THREE from 'three';
import { RAPIER, CAMERA, G, groups } from '../core/physics';
const CARS = CAMERA | groups(0xffff, G.CAR);
import type { Player } from '../player/player';
import type { Input } from '../core/input';
const Q0 = { x: 0, y: 0, z: 0, w: 1 }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Directions to feel in: turn, tilt, and how much farther than the obstacle the camera may still be. */
const FEEL: [number, number, number][] = [...[.12, .25, .4, .56, .74, .95].flatMap(a => [[a, 0, a * 2.4], [-a, 0, a * 2.4]]), ...[.14, .3, .5, .75].flatMap(a => [[0, a, a * 2.8], [0, -a, a * 2.8]])] as [number, number, number][], feel = new THREE.Vector3(), ahead = new THREE.Vector3();
const along = (k: { t: number; p: THREE.Vector3 }[], t: number) => { let i = 0; while (i < k.length - 2 && t > k[i + 1].t) i++; return new THREE.Vector3().lerpVectors(k[i].p, k[i + 1].p, THREE.MathUtils.clamp((t - k[i].t) / (k[i + 1].t - k[i].t), 0, 1)); };
/**
 * Third-person camera. It sweeps a small ball from the player's head to the shoulder and back to the camera, so the lens can
 * never end up inside a wall. It also feels ahead, so it has
 * usually eased closer before a wall arrives; it only moves in at once when it would otherwise be inside something.
 */
export class FollowCamera {
  yaw = 0; pitch = .16; dist = 3; readonly cam: THREE.PerspectiveCamera; /** Looking down a gun: 0 to 1. */ zoom = 0; /** Chosen in the settings. */ fov = 62; private y = 0; private eye = 1.5; private shoulder = .4; private idle = 9; sensitivity = .0023; invertY = false; private ball = new RAPIER.Ball(.16);
  head = new THREE.Vector3(); private init = false; private swing = false; private want = 2.9; private duck = 0;
  /** Somebody she is talking to: stand so that both faces show, unless the mouse says otherwise. */ mate: THREE.Vector3 | null = null;
  /** Riding in something: watch it from behind and above, and drift round to follow where it goes. */ ride: { at: THREE.Vector3; yaw: number; speed: number; far: number; up: number } | null = null; private lift = 0;
  /** Set by the game: cars that do not count, because she is in them. Cars that are driving past do not count either, or the view would jump. */ mine: (b: RAPIER.RigidBody) => boolean = () => false;
  private counts = (c: RAPIER.Collider) => { const b = c.parent(); if (!b || !(c.collisionGroups() >>> 16 & G.CAR) || c.collisionGroups() >>> 16 & G.WORLD) return true; if (this.mine(b)) return false; const v = b.linvel(); return v.x * v.x + v.z * v.z < 2; };
  constructor(private world: RAPIER.World) { this.cam = new THREE.PerspectiveCamera(62, 1, .06, 420); }
  reset(yaw: number) { this.yaw = yaw; this.pitch = .16; this.init = false; }
  look(input: Input, dt: number) { const l = input.takeLook(dt); const s = this.sensitivity * (1 - .45 * this.zoom); this.yaw = wrap(this.yaw - l.x * s); this.pitch = THREE.MathUtils.clamp(this.pitch + l.y * s * (this.invertY ? -1 : 1), -1.15, 1.3); this.idle = l.x || l.y ? 0 : this.idle + dt; }
  private sweep(from: THREE.Vector3, to: THREE.Vector3, self: RAPIER.Collider, g = CARS) { const d = to.clone().sub(from), L = d.length(); if (L < 1e-4) return 0; d.divideScalar(L); const h = this.world.castShape(from, Q0, d, this.ball, .0, L, true, undefined, g, self, undefined, this.counts); return h ? Math.max(0, h.time_of_impact - .02) : L; }
  private follow(r: NonNullable<FollowCamera['ride']>, p: Player, dt: number) {
    const e = (k: number) => 1 - Math.exp(-k * dt); if (this.idle > 1.1 && Math.abs(r.speed) > 1.5) { const off = wrap((r.speed < -1.5 ? r.yaw + Math.PI : r.yaw) - this.yaw); this.yaw = wrap(this.yaw + off * e(Math.min(3.2, .8 + Math.abs(r.speed) * .16))); this.pitch += (.2 - this.pitch) * e(1.4); } this.pitch = Math.max(-.12, this.pitch);
    this.lift += (r.up - this.lift) * e(6); this.head.set(r.at.x, r.at.y + this.lift, r.at.z); this.y = r.at.y; const cp = Math.cos(this.pitch), back = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp), far = r.far + Math.min(1.6, Math.abs(r.speed) * .07), free = this.sweep(this.head, this.head.clone().addScaledVector(back, far), p.collider); this.dist = free < this.dist ? free : this.dist + (free - this.dist) * e(3); this.cam.position.copy(this.head).addScaledVector(back, this.dist); this.cam.rotation.set(-this.pitch, this.yaw + Math.PI, 0, 'YXZ'); const fov = this.fov + Math.min(12, Math.abs(r.speed) * .45); if (Math.abs(this.cam.fov - fov) > .02) { this.cam.fov += (fov - this.cam.fov) * e(3); this.cam.updateProjectionMatrix(); } return 1;
  }
  update(p: Player, alpha: number, dt: number) {
    if (this.ride) return this.follow(this.ride, p, dt); this.lift = 1.5;
    const at = new THREE.Vector3().lerpVectors(p.prev, p.pos, alpha), eye = p.mode === 'hang' || p.mode === 'pole' ? 1.6 : p.stance === 'crawl' || p.mode === 'down' ? .55 : p.stance === 'crouch' ? .95 : 1.52;
    if (!this.init) { this.init = true; this.y = at.y; this.eye = eye; this.dist = 3; }
    const e = (r: number) => 1 - Math.exp(-r * dt);
    // Hanging with your back to the view: swing round to see what you hold.
    if ((p.mode === 'hang' || (p.move?.then === 'hang')) && this.idle > .25) { const off = wrap((p.move?.yaw1 ?? p.yaw) - this.yaw); if (Math.abs(off) > 1.2 || this.swing) { this.swing = Math.abs(off) > .5; this.yaw = wrap(this.yaw + off * e(3.2)); } } else this.swing = false; if (this.mate && this.idle > .35) { const off = wrap(Math.atan2(this.mate.x - at.x, this.mate.z - at.z) + .62 - this.yaw); this.yaw = wrap(this.yaw + off * e(3.4)); this.pitch += ((this.mate.y < at.y + 1.3 ? .2 : .07) - this.pitch) * e(3); } this.y += (at.y - this.y) * e(Math.abs(at.y - this.y) > .6 ? 22 : 14); if (Math.abs(this.y - at.y) > .5) this.y = at.y + Math.sign(this.y - at.y) * .5; this.eye += (eye - this.eye) * e(8);
    // Start from a point that is always inside the body, so it is always in free space.
    const core = new THREE.Vector3(at.x, at.y + (p.stance === 'crawl' || p.mode === 'down' ? .32 : p.stance === 'crouch' ? .6 : 1.0), at.z), headTo = new THREE.Vector3(at.x, this.y + this.eye, at.z), hd = headTo.clone().sub(core), hl = this.sweep(core, headTo, p.collider); this.head.copy(core).addScaledVector(hd.normalize(), hl);
    const cp = Math.cos(this.pitch), back = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp), right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // One slanted line from the head to over the shoulder: through a doorway it starts in the middle of the opening, so the frame
    // does not catch it. If the shoulder side is blocked and straight back is clearer, the camera slides in behind the head.
    this.want += ((this.zoom ? 1.35 : p.stance === 'stand' ? (p.fists ? 3.2 : this.mate ? 2.2 : 2.9) : 2.4) - this.want) * e(this.zoom ? 12 : 6); const want = this.want, end = (o: number) => this.head.clone().addScaledVector(right, o).addScaledVector(back, want), far = (o: number) => this.sweep(this.head, end(o), p.collider) / Math.hypot(o, want) * want;
    let best = 0, goal = 0; for (const o of this.zoom ? [.52, .34, .16, 0] : p.fists || this.mate ? [.8, .45, .2, 0] : [.45, .3, .15, 0]) { const f = far(o); if (f > best * 1.12 + .05) { best = f; goal = o; } }
    this.shoulder += (goal - this.shoulder) * e(goal < this.shoulder ? 12 : this.zoom ? 9 : 2.5);
    // Jumping under a lintel: keep the view a little lower than her head, instead of being pushed up against it.
    { let low = 0; if (p.mode === 'air' || this.duck > .01) { const h = this.head.y, need = Math.min(this.dist, 2.6) - .25; for (const d of [0, .12, .24, .36, .5, .64]) { this.head.y = h - d; if (this.sweep(this.head, end(this.shoulder), p.collider) >= need) { low = d; break; } } this.head.y = h; } this.duck += (low - this.duck) * e(low > this.duck ? 90 : 6); if (this.duck > .001) this.head.y -= this.duck; }
    const line = end(this.shoulder).sub(this.head), L = line.length(); line.divideScalar(L); const solid = this.sweep(this.head, end(this.shoulder), p.collider);
    // A rail or post right in front of the lens would fill the view, so come in front of it. Thin things farther off are ignored.
    const thin = this.sweep(this.head.clone().addScaledVector(line, solid), this.head, p.collider, groups(0xffff, G.THIN)), free = solid > 1.1 && thin < .55 ? Math.max(.9, solid - thin - .55) : solid;
    // Feel to the sides, above and below. The farther off an obstacle is, the less it counts, so the camera has already come
    // closer by the time a wall edge reaches it, and does not have to jump.
    let ease = free; for (const [dy, dp, give] of FEEL) { if (give >= ease) continue; const p2 = THREE.MathUtils.clamp(this.pitch + dp, -1.4, 1.4), c2 = Math.cos(p2), y2 = this.yaw + dy; feel.set(-Math.sin(y2) * c2 * want - Math.cos(y2) * this.shoulder, Math.sin(p2) * want, -Math.cos(y2) * c2 * want + Math.sin(y2) * this.shoulder).add(this.head); ease = Math.min(ease, this.sweep(this.head, feel, p.collider) + give); }
    // Feel from where the head is about to be, too: over a fence, past the edge of a porch.
    for (const t of [.12, .25, .4, .6]) {
      const m = p.move, give = t * 2.5, up = this.head.y - at.y; if (give >= ease) continue; if (m) ahead.copy(along(m.keys, Math.min(1, m.t + t / m.dur))); else ahead.copy(at).addScaledVector(p.vel, t); ahead.y += m ? eye : up;
      if (!m) { const go = ahead.clone().sub(this.head), l = go.length(); if (l < .05) continue; ahead.copy(this.head).addScaledVector(go.divideScalar(l), this.sweep(this.head, ahead, p.collider)); }
      ease = Math.min(ease, this.sweep(ahead, feel.copy(ahead).addScaledVector(line, L), p.collider) + give);
    }
    this.dist = Math.min(solid, this.dist + Math.max(-11 * dt, (ease - this.dist) * e(ease < this.dist ? 14 : 4.5)));
    this.cam.position.copy(this.head).addScaledVector(line, this.dist); this.cam.rotation.set(-this.pitch, this.yaw + Math.PI, 0, 'YXZ');
    const fov = this.fov + THREE.MathUtils.clamp((p.speed - 3) * 2.2, 0, 6) - this.zoom * 17; if (Math.abs(this.cam.fov - fov) > .02) { this.cam.fov += (fov - this.cam.fov) * e(this.zoom ? 12 : 4); this.cam.updateProjectionMatrix(); }
    /** How much of the player to draw: fades out when the lens is pushed right up to them. */
    const near = this.cam.position.distanceTo(new THREE.Vector3(at.x, Math.min(this.cam.position.y, at.y + 1.55), at.z)); return THREE.MathUtils.clamp((near - .42) / .45, 0, 1);
  }
}
