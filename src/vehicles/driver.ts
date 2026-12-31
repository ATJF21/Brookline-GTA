import * as THREE from 'three';
import { audio } from '../core/audio';
import { along, nearest, type P, type Roads, type Track } from './roads';
import type { Car } from './car';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp;
/** Anything a driver has to stop for: where it is, how big, and how fast it is going. */
export interface Thing2 { x: number; z: number; r: number; /** Corners, for long things. */ pts?: P[]; v: number; who: string; }
export interface Street { roads: Roads; around: (c: Car) => Thing2[]; time: () => number; ice: number; /** Is the trolley about to cross here? */ rail: (node: number) => boolean; }
/** Somebody at the wheel who knows the way. Follows a line, keeps a gap, takes turns at corners, and leans on the horn. */
export class Driver {
  path: (Track & { gates: { a: number; b: number; node: number }[] }) | null = null; s = 0; side = 0; private look = 0; private gap = 1e9; private gapV = 0; private who = ''; stuck = 0; /** Seconds since it last got anywhere, however much it has shuffled about. */ jam = 0; private from = { x: 1e9, z: 0 }; private hooted = 0; done = false; hurry = 1; wild = false; private aside = 0; private shift = 2.7; private back = 0; crash = 0;
  constructor(public car: Car, public name: string, private st: Street) { car.driver = name; car.engine = true; car.lights = true; }
  follow(ids: number[], start = 0, end = 1e9) { this.path = this.st.roads.line(ids, start, end); this.s = 0; this.done = false; this.stuck = 0; }
  /** Drive to a place on the street. Returns false if there is no way there. */
  goTo(x: number, z: number, yaw?: number) { const R = this.st.roads, c = this.car, a = R.locate(c.pos.x, c.pos.z, c.yaw), b = R.locate(x, z, yaw), w = R.way(a.lane.id, b.lane.id, a.s, b.s); if (!w) return false; this.follow(w, a.s, b.s); return true; }
  /** A line that is not a street. */
  trail(p: P[]) { const at = [0]; for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.path = { pts: p, at, len: at[at.length - 1], gates: [] }; this.s = 0; this.done = false; this.stuck = 0; }
  /** Set down somewhere else on its line: forget what was in the way. */
  free() { this.jam = this.stuck = this.back = this.aside = this.crash = 0; this.gap = 1e9; this.look = 0; this.from = { x: 1e9, z: 0 }; }
  release() { for (const n of this.st.roads.nodes) if (n.holder === this.name) n.holder = ''; }
  quit() { this.release(); const c = this.car; if (c.driver === this.name) c.driver = ''; c.pedals.gas = 0; c.pedals.steer = 0; c.pedals.brake = 1; }
  step(dt: number) {
    const c = this.car, t = this.path, P = c.pedals; P.hand = false; if (!t || this.done || c.dead || c.towed) { P.gas = 0; P.brake = 1; P.steer = 0; return; } if (this.crash > 0) { this.crash -= dt; P.gas = 0; P.brake = 1; return; }
    if (Math.hypot(c.pos.x - this.from.x, c.pos.z - this.from.z) > 4) { this.from = { x: c.pos.x, z: c.pos.z }; this.jam = 0; } else this.jam += dt;
    const v = c.speed, n = nearest(t, c.pos.x, c.pos.z, this.s - 3, this.s + 14); this.s = Math.max(this.s - .5, n.s); if (this.s > t.len - 1.2 || t.len < 1) { this.done = true; this.release(); P.gas = 0; P.brake = 1; return; }
    if (this.back > 0) { this.back -= dt; P.gas = -.6; P.brake = 0; P.steer = -this.lean; return; }
    const ahead = 3.6 + Math.abs(v) * .55, q = along(t, Math.min(t.len, this.s + ahead)), k = this.side + (this.aside > 0 ? this.shift : 0); this.aside = Math.max(0, this.aside - dt * Math.max(.3, v) / 14); q.x += Math.cos(q.yaw) * k; q.z -= Math.sin(q.yaw) * k; const off = wrap(Math.atan2(q.x - c.pos.x, q.z - c.pos.z) - c.yaw), turn = Math.atan(2 * (c.spec.axles[0] - c.spec.axles[1]) * Math.sin(off) / ahead), max = c.spec.steer / (1 + Math.max(0, Math.abs(v) - 3) * .115); P.steer = clamp(turn / max, -1, 1);
    // How fast is sensible: the bend coming up, the corner, and whatever is in front.
    let want = 10 * this.hurry * (1 - this.st.ice * .45); for (const d of [4, 9, 15]) { const b = Math.abs(wrap(along(t, Math.min(t.len, this.s + d)).yaw - along(t, this.s).yaw)); if (b > .22) want = Math.min(want, Math.max(3.4, 9.5 - b * 5.2) * (this.wild ? 1.5 : 1) + d * .12); } want = Math.min(want, Math.sqrt(2 * 2.2 * Math.max(0, t.len - this.s - .6)) + .5);
    const now = this.st.time(); for (const g of t.gates) { const N = this.st.roads.nodes[g.node], front = this.s + c.spec.L / 2; if (this.s > g.b + 2.5) { if (N.holder === this.name) N.holder = ''; continue; } if (g.a > front + 26) break; if (front > g.a + 1) { if (N.holder !== this.name && !N.holder) N.holder = this.name; N.until = now + 9; continue; } const mine = N.holder === this.name; if (this.wild) continue; if (!mine && front > g.a - 11 && (!N.holder || N.until < now) && !this.st.rail(g.node)) { N.holder = this.name; N.until = now + 9; } else if (mine && this.st.rail(g.node) && front < g.a - .3) N.holder = ''; if (N.holder !== this.name) want = Math.min(want, Math.sqrt(2 * 2.6 * Math.max(0, g.a - front - .8))); break; }
    if ((this.look -= dt) <= 0) { this.look = .1; this.sense(t, n.s, k); if (this.name === 'towtruck' && this.gap < 13 && this.gapV < .2 && this.shift !== 1.22 || this.shift === 1.22 && this.aside < .5) { const g = this.gap, w = this.who; this.sense(t, n.s, this.side); if (this.gap < 13) { this.sense(t, n.s, this.side + 1.22); if (this.gap > 11) { this.shift = 1.22; this.aside = 1.2; } else { this.gap = g; this.who = w; if (this.aside <= 0) this.shift = 2.7; } } else if (this.aside <= 0) this.shift = 2.7; } }
    if (this.gap < 40) want = Math.min(want, this.gap < .6 ? 0 : Math.sqrt(2 * 3 * Math.max(0, this.gap - .9)) + Math.max(0, this.gapV) * .8);
    if (want < .3 && this.gap > 3 && Math.abs(v) < .3 && this.gap < 40) want = .8; const e = want - v; if (e > 0) { P.gas = clamp(e * .5, .12, 1); P.brake = 0; } else { P.gas = 0; P.brake = clamp(-e * .42, 0, 1); } if (want < .2 && Math.abs(v) < .8) { P.gas = 0; P.brake = 1; }
    // Not getting anywhere.
    if (Math.abs(v) < .35) { this.stuck += dt; if (this.gap < 4) { if (this.stuck > 3.5 && this.hooted <= 0) { this.hooted = 5 + this.stuck * .4; audio.by = this.name; audio.play('horn', c.pos, .8); audio.by = ''; c.horn = 1; } if (this.stuck > 9 && this.aside <= 0 && this.gapV < .3) { this.aside = 1.4; this.shift = 2.7; this.look = 0; } } if (this.stuck > 14 && this.gap > 2 && want > 1 || this.stuck > 24) { this.back = 1.3; this.lean = P.steer; this.stuck = 6; } } else if (v > 1) this.stuck = 0; this.hooted -= dt;
  }
  private lean = 0;
  private sense(t: Track, s: number, side: number) { const c = this.car, half = c.spec.W / 2 + .22, H = c.spec.L / 2; this.gap = 1e9; this.gapV = 0; for (const o of this.st.around(c)) { for (const p of o.pts ?? [[o.x, o.z] as P]) { if (Math.hypot(p[0] - c.pos.x, p[1] - c.pos.z) > 26) continue; const n = nearest(t, p[0], p[1], s, s + 26); if (n.s <= s + .1 || n.s > s + 25.9) continue; const w = along(t, n.s), lat = (p[0] - w.x) * Math.cos(w.yaw) - (p[1] - w.z) * Math.sin(w.yaw); if (Math.abs(lat - side) > half + o.r) continue; const g = n.s - s - H - o.r; if (g < -H) continue; if (g < this.gap) { this.gap = g; this.gapV = o.v; this.who = o.who; } } } }
  get blockedBy() { return this.gap < 5 ? this.who : ''; }
}
