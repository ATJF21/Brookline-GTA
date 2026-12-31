import * as THREE from 'three';
import type { Actor } from '../people/actor';
import type { Fighter } from '../people/fighter';
import type { Missions } from './missions';

/** A place on somebody's round: x, z, how long they stop, which way they look (degrees), and the height if it is not the street. */
export type Stop = [x: number, z: number, wait?: number, look?: number, y?: number];
export interface Call { to: THREE.Vector3; /** How long they stay once there. */ t: number; say?: string; after?: string; run?: boolean; look?: THREE.Vector3; done?: () => void; there?: boolean; kind?: string }
/** Somebody on a round with a flashlight, who can be sent elsewhere, and who sees what a person would. */
export class Watch {
  i = 0; waited = 0; call: Call | null = null; private cone: THREE.Mesh; /** How far the light reaches, and the edge of it as a cosine. */ far = 13; edge = .8; still = 0; /** Instead of the round: what they do while they are after somebody. */ hunt: ((dt: number) => void) | null = null;
  constructor(public M: Missions, public a: Actor, public round: Stop[], at = 0, public lamp = true) {
    const s = round[at], n = round[(at + 1) % round.length]; this.i = (at + 1) % round.length; a.enter([s[0], s[4] ?? .2, s[1]], Math.atan2(n[0] - s[0], n[1] - s[1])); a.script = dt => this.walk(dt); a.touched = () => M.fail('Hands off. That is how a quiet job turns loud.');
    this.cone = M.prop(new THREE.Mesh(new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -.5, 0).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffefc8, transparent: true, opacity: .05, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); this.cone.visible = false;
  }
  get pos() { return this.a.body.pos; }
  get yaw() { return this.a.f.body.yaw; }
  send(c: Call) { if (c.say) this.a.say(c.say, true); this.call = c; this.waited = 0; }
  private walk(dt: number) {
    const a = this.a, c = this.call; if (this.hunt) return this.hunt(dt); if (this.still > 0) { this.still -= dt; return; } if (c) { if (!c.there) { if (a.travel(c.to, !!c.run, 1)) { c.there = true; this.waited = 0; } } else { if (c.look) a.f.square(Math.atan2(c.look.x - a.body.pos.x, c.look.z - a.body.pos.z), .1); if ((this.waited += dt) > c.t) { this.call = null; this.waited = 0; if (c.after) a.say(c.after, true); c.done?.(); } } return; }
    const s = this.round[this.i %= this.round.length]; if (a.travel(new THREE.Vector3(s[0], s[4] ?? a.body.pos.y, s[1]), false, .5)) { if (s[3] !== undefined) a.f.square(s[3] * Math.PI / 180, .08); if ((this.waited += dt) >= (s[2] ?? 0)) { this.waited = 0; this.i = (this.i + 1) % this.round.length; if (Math.random() < .3) a.say('idle'); } }
  }
  /** Where their eyes are. */ eye() { const p = this.pos; return new THREE.Vector3(p.x, p.y + 1.58, p.z); }
  /** How well they see somebody, 0 to 1: by distance, by the edge of the light, and only with nothing in between. */
  sees(f: Fighter, keen = 1): number {
    if (this.a.away || this.a.f.down) return 0; const e = this.eye(), b = f.body, p = b.pos, h = b.stance === 'crawl' ? .3 : b.stance === 'crouch' ? .75 : 1.35, to = new THREE.Vector3(p.x, p.y + h, p.z).sub(e), L = Math.hypot(to.x, to.z), far = this.far * keen; if (L > far || Math.abs(to.y) > 2.2) return 0;
    const c = (Math.sin(this.yaw) * to.x + Math.cos(this.yaw) * to.z) / (L || 1); if (L > 1.3 && c < this.edge && !(L < 3 && c > .2)) return 0; if (!this.M.W.law.spotClear(e, to.add(e))) return 0; return Math.min(1, 1.25 - L / far);
  }
  /** The flashlight, as the player sees it. Only one can throw real light. */
  draw(real = true) {
    const on = this.lamp && !this.a.away; this.cone.visible = on; if (!on) return; const p = this.pos, y = this.yaw, a = new THREE.Vector3(p.x + Math.sin(y) * .35, p.y + 1.1, p.z + Math.cos(y) * .35), to = new THREE.Vector3(p.x + Math.sin(y) * this.far * .75, p.y + .1, p.z + Math.cos(y) * this.far * .75), L = a.distanceTo(to), r = L * Math.tan(Math.acos(this.edge)) * .8; this.cone.position.copy(a); this.cone.scale.set(r, r, L); this.cone.lookAt(to); if (real && !this.M.W.cars.car) this.M.W.cars.lantern = { from: a, to, angle: Math.acos(this.edge) * .95, power: 260 };
  }
}
