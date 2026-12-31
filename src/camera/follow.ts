import * as THREE from 'three';
import { RAPIER, CAMERA, G, groups } from '../core/physics';
import type { Player } from '../player/player';
import type { Input } from '../core/input';
const Q0 = { x: 0, y: 0, z: 0, w: 1 }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/**
 * Third-person camera. It sweeps a small ball from the player's head to the shoulder and back to the camera, so the lens can
 * never end up inside a wall. It pulls in at once and eases out slowly.
 */
export class FollowCamera {
  yaw = 0; pitch = .16; dist = 3; readonly cam: THREE.PerspectiveCamera; private y = 0; private eye = 1.5; private shoulder = .4; private idle = 9; sensitivity = .0023; invertY = false; private ball = new RAPIER.Ball(.16);
  head = new THREE.Vector3(); private init = false; private swing = false;
  constructor(private world: RAPIER.World) { this.cam = new THREE.PerspectiveCamera(62, 1, .06, 420); }
  reset(yaw: number) { this.yaw = yaw; this.pitch = .16; this.init = false; }
  look(input: Input, dt: number) { const l = input.takeLook(dt); this.yaw = wrap(this.yaw - l.x * this.sensitivity); this.pitch = THREE.MathUtils.clamp(this.pitch + l.y * this.sensitivity * (this.invertY ? -1 : 1), -1.15, 1.3); this.idle = l.x || l.y ? 0 : this.idle + dt; }
  private sweep(from: THREE.Vector3, to: THREE.Vector3, self: RAPIER.Collider, g = CAMERA) { const d = to.clone().sub(from), L = d.length(); if (L < 1e-4) return 0; d.divideScalar(L); const h = this.world.castShape(from, Q0, d, this.ball, .0, L, true, undefined, g, self); return h ? Math.max(0, h.time_of_impact - .02) : L; }
  update(p: Player, alpha: number, dt: number) {
    const at = new THREE.Vector3().lerpVectors(p.prev, p.pos, alpha), eye = p.mode === 'hang' || p.mode === 'pole' ? 1.6 : p.stance === 'crawl' ? .55 : p.stance === 'crouch' ? .95 : 1.52;
    if (!this.init) { this.init = true; this.y = at.y; this.eye = eye; this.dist = 3; }
    const e = (r: number) => 1 - Math.exp(-r * dt);
    // Hanging with your back to the view: swing round to see what you hold.
    if ((p.mode === 'hang' || (p.move?.then === 'hang')) && this.idle > .25) { const off = wrap((p.move?.yaw1 ?? p.yaw) - this.yaw); if (Math.abs(off) > 1.2 || this.swing) { this.swing = Math.abs(off) > .5; this.yaw = wrap(this.yaw + off * e(3.2)); } } else this.swing = false; this.y += (at.y - this.y) * e(Math.abs(at.y - this.y) > .6 ? 22 : 14); if (Math.abs(this.y - at.y) > .5) this.y = at.y + Math.sign(this.y - at.y) * .5; this.eye += (eye - this.eye) * e(8);
    // Start from a point that is always inside the body, so it is always in free space.
    const core = new THREE.Vector3(at.x, at.y + (p.stance === 'crawl' ? .32 : p.stance === 'crouch' ? .6 : 1.0), at.z), headTo = new THREE.Vector3(at.x, this.y + this.eye, at.z), hd = headTo.clone().sub(core), hl = this.sweep(core, headTo, p.collider); this.head.copy(core).addScaledVector(hd.normalize(), hl);
    const cp = Math.cos(this.pitch), back = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp), right = new THREE.Vector3(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    // One slanted line from the head to over the shoulder: through a doorway it starts in the middle of the opening, so the frame
    // does not catch it. If the shoulder side is blocked and straight back is clearer, the camera slides in behind the head.
    const want = p.stance === 'stand' ? 2.9 : 2.4, end = (o: number) => this.head.clone().addScaledVector(right, o).addScaledVector(back, want), far = (o: number) => this.sweep(this.head, end(o), p.collider) / Math.hypot(o, want) * want;
    let best = 0, goal = 0; for (const o of [.45, .3, .15, 0]) { const f = far(o); if (f > best * 1.12 + .05) { best = f; goal = o; } }
    this.shoulder += (goal - this.shoulder) * e(goal < this.shoulder ? 12 : 2.5);
    const line = end(this.shoulder).sub(this.head), L = line.length(); line.divideScalar(L); const solid = this.sweep(this.head, end(this.shoulder), p.collider);
    // A rail or post right in front of the lens would fill the view, so come in front of it. Thin things farther off are ignored.
    const thin = this.sweep(this.head.clone().addScaledVector(line, solid), this.head, p.collider, groups(0xffff, G.THIN)), free = solid > 1.1 && thin < .55 ? Math.max(.9, solid - thin - .55) : solid;
    this.dist = free < this.dist ? free : this.dist + (free - this.dist) * e(4.5);
    this.cam.position.copy(this.head).addScaledVector(line, this.dist); this.cam.rotation.set(-this.pitch, this.yaw + Math.PI, 0, 'YXZ');
    const fov = 62 + THREE.MathUtils.clamp((p.speed - 3) * 2.2, 0, 6); if (Math.abs(this.cam.fov - fov) > .02) { this.cam.fov += (fov - this.cam.fov) * e(4); this.cam.updateProjectionMatrix(); }
    /** How much of the player to draw: fades out when the lens is pushed right up to them. */
    const near = this.cam.position.distanceTo(new THREE.Vector3(at.x, Math.min(this.cam.position.y, at.y + 1.55), at.z)); return THREE.MathUtils.clamp((near - .42) / .45, 0, 1);
  }
}
