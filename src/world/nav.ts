import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import type { Door } from './door';
/**
 * Where people can walk, found once at the start by feeling the floor outward from the street, up stairs and through every
 * doorway. Nothing in it is placed by hand. Doors count as open here; each walker says which ones they can get through.
 */
const S = .3, UP = .42, STEP = .28, TALL = 1.7, WIDE = .2, FLOOR = groups(0xffff, G.WORLD | G.THIN), BLOCK = groups(0xffff, G.WORLD | G.THIN), Q0 = { x: 0, y: 0, z: 0, w: 1 };
const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
export class Nav {
  x: number[] = []; y: number[] = []; z: number[] = []; /** Eight neighbours each, or -1. */ next: Int32Array = new Int32Array(0); /** The door in the way at this point, or -1. */ door: Int16Array = new Int16Array(0);
  private at = new Map<number, number[]>(); private g = new Float32Array(0); private came = new Int32Array(0); private mark = new Uint32Array(0); private run = 0; private body = new RAPIER.Capsule((TALL - .3) / 2 - WIDE, WIDE);
  constructor(private world: RAPIER.World, private doors: Door[]) {}
  private key(i: number, k: number) { return (i + 2000) * 4000 + k + 2000; }
  private floor(x: number, from: number, z: number, down: number) { const h = this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), down, true, undefined, FLOOR); return h && h.timeOfImpact > 0 && h.normal.y > .7 ? from - h.timeOfImpact : null; }
  private fits(x: number, y: number, z: number) { return !this.world.intersectionWithShape({ x, y: y + .3 + (TALL - .3) / 2, z }, Q0, this.body, undefined, BLOCK); }
  build(x0: number, z0: number, x1: number, z1: number, seeds: [number, number, number][], ok: (x: number, z: number) => boolean = () => true) {
    const may = new Map<number, boolean>(), allowed = (i: number, k: number) => { const K = this.key(i, k); let r = may.get(K); if (r === undefined) may.set(K, r = ok(i * S, k * S)); return r; };
    const links: number[] = [], open: number[] = [], add = (i: number, k: number, y: number) => { const n = this.x.length, K = this.key(i, k); this.x.push(i * S); this.y.push(y); this.z.push(k * S); for (let d = 0; d < 8; d++) links.push(-1); const L = this.at.get(K); if (L) L.push(n); else this.at.set(K, [n]); open.push(n); return n; };
    for (const [x, y, z] of seeds) { const i = Math.round(x / S), k = Math.round(z / S), f = this.floor(i * S, y + 1, k * S, 2); if (f !== null) add(i, k, f); }
    /** More than one step's height at once is fine on stairs, where there is a tread between, and not up the side of them. */
    const climbs = (ax: number, az: number, bx: number, bz: number, y0: number, y1: number) => { if (Math.abs(y1 - y0) <= STEP) return true; const m = this.floor((ax + bx) / 2, Math.max(y0, y1) + .05, (az + bz) / 2, UP + .1); return m !== null && Math.abs(m - y0) <= STEP && Math.abs(m - y1) <= STEP; };
    const bad = new Set<string>(); for (let h = 0; h < open.length; h++) { const n = open[h], i = Math.round(this.x[n] / S), k = Math.round(this.z[n] / S), y = this.y[n]; for (let d = 0; d < 4; d++) { const [a, b] = DIRS[d], X = (i + a) * S, Z = (k + b) * S; if (X < x0 || X > x1 || Z < z0 || Z > z1 || !allowed(i + a, k + b)) continue; const old = (this.at.get(this.key(i + a, k + b)) ?? []).find(m => Math.abs(this.y[m] - y) <= UP); if (old !== undefined && !climbs(this.x[n], this.z[n], X, Z, y, this.y[old])) continue; if (old !== undefined) { links[n * 8 + d] = old; continue; }
      const f = this.floor(X, y + UP + .05, Z, UP * 2 + .1); if (f === null || Math.abs(f - y) > UP || !climbs(this.x[n], this.z[n], X, Z, y, f)) continue; const tag = `${i + a},${k + b},${f.toFixed(1)}`; if (bad.has(tag)) continue; if (!this.fits(X, f, Z)) { bad.add(tag); continue; } links[n * 8 + d] = add(i + a, k + b, f); } }
    const L = this.next = Int32Array.from(links), n = this.x.length; for (let m = 0; m < n; m++) for (const [d, a, b] of [[4, 0, 1], [5, 2, 1], [6, 2, 3], [7, 0, 3]]) { const p = L[m * 8 + a], q = L[m * 8 + b]; if (p < 0 || q < 0) continue; const r = L[p * 8 + b]; if (r >= 0 && r === L[q * 8 + a]) L[m * 8 + d] = r; }
    this.door = new Int16Array(n).fill(-1); this.doors.forEach((o, i) => { const s = o.spec; for (let m = 0; m < n; m++) { const u = s.axis === 'x' ? this.x[m] : this.z[m], v = s.axis === 'x' ? this.z[m] : this.x[m]; if (Math.abs(u - s.at) < s.w / 2 && Math.abs(v - s.wall) < .32 && Math.abs(this.y[m] - s.y0) < .4) this.door[m] = i; } });
    this.g = new Float32Array(n); this.came = new Int32Array(n); this.mark = new Uint32Array(n); return n;
  }
  /** The walkable point nearest to a place, or -1. */
  near(p: { x: number; y: number; z: number }, r = 2.4) { const i = Math.round(p.x / S), k = Math.round(p.z / S), R = Math.ceil(r / S); let best = -1, bd = r * r; for (let q = 0; q <= R; q++) { if (best >= 0 && q * S > Math.sqrt(bd) + S) break; for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) { if (Math.max(Math.abs(a), Math.abs(b)) !== q) continue; for (const m of this.at.get(this.key(i + a, k + b)) ?? []) { const dy = this.y[m] - p.y, d = (this.x[m] - p.x) ** 2 + (this.z[m] - p.z) ** 2 + dy * dy * 3; if (d < bd) { bd = d; best = m; } } } } return best; }
  point(n: number) { return new THREE.Vector3(this.x[n], this.y[n], this.z[n]); }
  /** The way from one place to another, or null. `pass` says which doors this walker can get through. */
  path(from: THREE.Vector3, to: THREE.Vector3, pass: (d: Door) => boolean = () => true): THREE.Vector3[] | null {
    const a = this.near(from, 1.6), b = this.near(to); if (a < 0 || b < 0) return null; const can = this.doors.map(pass), R = ++this.run, { x, y, z, next, g, came, mark, door } = this, heap: number[] = [], cost: number[] = [], h = (n: number) => Math.hypot(x[n] - x[b], z[n] - z[b]) * 1.15 + Math.abs(y[n] - y[b]) * 1.5;
    const push = (n: number, c: number) => { let i = heap.length; heap.push(n); cost.push(c); while (i) { const p = (i - 1) >> 1; if (cost[p] <= c) break; heap[i] = heap[p]; cost[i] = cost[p]; i = p; } heap[i] = n; cost[i] = c; }, pop = () => { const top = heap[0], n = heap.pop()!, c = cost.pop()!; if (heap.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && cost[k + 1] < cost[k]) k++; if (cost[k] >= c) break; heap[i] = heap[k]; cost[i] = cost[k]; i = k; } heap[i] = n; cost[i] = c; } return top; };
    const DONE = R * 2 + 1, SEEN = R * 2; g[a] = 0; came[a] = -1; mark[a] = SEEN; push(a, h(a)); let end = -1; while (heap.length) { const n = pop(); if (mark[n] === DONE) continue; mark[n] = DONE; if (n === b) { end = n; break; } for (let d = 0; d < 8; d++) { const m = next[n * 8 + d]; if (m < 0 || mark[m] === DONE || (door[m] >= 0 && !can[door[m]])) continue; let edge = 0; for (let e = 0; e < 4; e++) if (next[m * 8 + e] < 0) edge++; const c = g[n] + (d < 4 ? 1 : 1.42) * S * (1 + edge * .35) + Math.abs(y[m] - y[n]) * .5; if (mark[m] === SEEN && c >= g[m]) continue; mark[m] = SEEN; g[m] = c; came[m] = n; push(m, c + h(m)); } }
    if (end < 0) return null; const out: THREE.Vector3[] = []; for (let n = end; n >= 0; n = came[n]) out.push(this.point(n)); return out.reverse();
  }
  /** Somewhere to look, around a place. */
  around(p: THREE.Vector3, r: number, rnd: () => number): THREE.Vector3 | null { for (let i = 0; i < 14; i++) { const a = rnd() * 6.283, d = r * Math.sqrt(rnd()), m = this.near({ x: p.x + Math.cos(a) * d, y: p.y + (rnd() < .2 ? 2.9 : 0), z: p.z + Math.sin(a) * d }, 1); if (m >= 0) return this.point(m); } return null; }
  /** The rest of a path with corners cut where the straight line stays on open floor. */
  get size() { return this.x.length; }
}
