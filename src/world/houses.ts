import * as THREE from 'three';
import { audio } from '../core/audio';
import type { Act, Target } from '../things/types';
import type { Builder } from './builder';
import type { CityBuilding, Style, Wall } from './city';
import { rng } from './street';

type P2 = [number, number]; type V3 = [number, number, number];
const PAINTS: [number, number][] = [[0xe9e2cf, 0xffffff], [0x9fb0b4, 0xf4f1e8], [0x8a6f5a, 0xefe6d2], [0xb9c0a4, 0xf6f2e4], [0xd9c79a, 0xffffff], [0x6f7f8c, 0xeceae2], [0xc98f74, 0xf5ecdc], [0xf2efe6, 0x3e5147], [0x7f8d74, 0xf1ecd9]];
const DOORS = [0x7a1f1f, 0x22304a, 0x2f4a3f, 0x3b2a24, 0xc9962e, 0x40304a];
export interface Porch { at: THREE.Vector3; hinge: V3; id: number; }
/** Every front door on the streets round the school. Nobody lets you in, but somebody is usually home. */
export const PORCHES: Porch[] = [];

/** A wooden house: clapboards, a pitched roof, a chimney, and a porch with a door on the street side. */
export function woodHouse(b: Builder, B: CityBuilding, i: number, make: (a: P2, c: P2) => Wall, windows: (w: Wall, tint: number, st: Style, y0: number, sh: number, floors: number, front: boolean, r: () => number) => void, near: boolean) {
  const r = rng(i * 97 + 13), [side, trim] = PAINTS[Math.floor(r() * PAINTS.length)], H = B.h, y0 = .75, st: Style = { wall: 'clapboard', tint: side, trim, up: 'clapboard', upTint: side }, n = B.p.length, W = B.p.map((a, k) => make(a, B.p[(k + 1) % n])), long = W[0].L > W[1].L ? 0 : 1, sh = (H - y0) / B.f, f = B.e.indexOf('f');
  for (const [k, w] of W.entries()) {
    w.quad('granite', 0, w.L, 0, y0 - .1, -.03, 0xb9b4aa); w.box('paint', 0, w.L, y0 - .12, y0 + .06, 0, .035, trim); b.solidTris([w.at(0, -.2), w.at(w.L, -.2), w.at(w.L, H), w.at(0, H)], [0, 2, 1, 0, 3, 2]);
    if (near) windows(w, side, st, y0, sh, B.f, k === f, r); else { w.quad('clapboard', 0, w.L, y0 - .1, H, 0, side); const m = Math.max(1, Math.round(w.L / 3.4)); for (let j = 0; j < m; j++) for (let q = 0; q < B.f; q++) { const u = w.L * (j + .5) / m, v = y0 + sh * q + .85; w.quad('paint', u - .6, u + .6, v - .1, v + 1.55, .02, trim); w.quad(r() < .3 ? 'lit' : 'paint', u - .48, u + .48, v, v + 1.45, .03, 0x5a6066); } }
    for (const [u, o] of [[0, 1], [w.L, -1]] as const) w.box('paint', Math.min(u, u + o * .14), Math.max(u, u + o * .14), y0, H, 0, .03, trim); w.box('paint', 0, w.L, H - .22, H, 0, .035, trim);
  }
  // The roof: a ridge along the longer way, hipped on some houses.
  const A = W[long], E = W[1 - long], o = .42, half = E.L / 2 + o, L = A.L, up = half * (.72 + r() * .28), hip = r() < .35 ? half * .8 : 0, at = (u: number, v: number, y: number): V3 => { const p = A.at(u, 0, 0); return [p[0] - A.n[0] * v, y, p[2] - A.n[2] * v]; }, D = E.L, y = H - .02, e = y - .1;
  const c = [at(-o, -o, e), at(L + o, -o, e), at(L + o, D + o, e), at(-o, D + o, e)], R0 = at(-o + hip, D / 2, y + up), R1 = at(L + o - hip, D / 2, y + up), roof = (p: V3[]) => { const a = new THREE.Vector3(...p[0]), m = new THREE.Vector3(...p[1]).sub(a).cross(new THREE.Vector3(...p[2]).sub(a)); b.poly('shingle', m.y > 0 ? p : p.slice().reverse(), [0x8d8a86, 0x6c6a70, 0x9b7f70, 0x707a78][i % 4]); };
  roof([c[0], c[1], R1, R0]); roof([c[3], c[2], R1, R0]); b.hull([...c, R0, R1]); { const under = c.map(p => [p[0], p[1], p[2]] as V3), a = new THREE.Vector3(...under[0]), m = new THREE.Vector3(...under[1]).sub(a).cross(new THREE.Vector3(...under[2]).sub(a)); b.poly('paint', m.y < 0 ? under : under.reverse(), trim); }
  if (hip) { roof([c[0], c[3], R0]); roof([c[1], c[2], R1]); }
  else for (const s of [0, 1]) { const u = s ? L + .001 : -.001, g = [at(u, 0, H - .1), at(u, D, H - .1), at(u, D / 2, y + up * (D / 2) / half - .02)], out: V3 = [A.dir[0] * (s ? 1 : -1), 0, A.dir[1] * (s ? 1 : -1)], a = new THREE.Vector3(...g[0]), m = new THREE.Vector3(...g[1]).sub(a).cross(new THREE.Vector3(...g[2]).sub(a)), face = (p: V3[], mat: 'clapboard' | 'paint' | 'curtain', t: number) => b.poly(mat, m.x * out[0] + m.z * out[2] > 0 ? p : p.slice().reverse(), t, [A.n[0], 0, A.n[2]], [0, 1, 0]); face(g, 'clapboard', side);
    const q = (v0: number, v1: number, a0: number, a1: number, d: number): V3[] => { const U = u + (s ? d : -d); return [at(U, D / 2 + v0, a0), at(U, D / 2 + v1, a0), at(U, D / 2 + v1, a1), at(U, D / 2 + v0, a1)]; }, k = H + up * .22; face(q(-.62, .62, k - .12, k + 1.42, .02), 'paint', trim); face(q(-.48, .48, k, k + 1.3, .03), 'curtain', 0x3a4046);
    // Boards along the slopes, so that the edge of the roof has a thickness.
    for (const w of [-1, 1]) { const U = s ? L + o : -o, a = at(U, D / 2 + w * half, e), t = at(U, D / 2, y + up), p: V3[] = [a, t, [t[0], t[1] - .24, t[2]], [a[0], a[1] - .2, a[2]]], N = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])).cross(new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[0]))); b.poly('paint', N.x * out[0] + N.z * out[2] > 0 ? p : p.slice().reverse(), trim); b.poly('paint', N.x * out[0] + N.z * out[2] > 0 ? p.slice().reverse() : p, trim); } }
  { const p = at(L * (.3 + r() * .4), D / 2 - 1.1, 0), s = .38, top = y + up + .7; b.box('brick', p[0] - s, H, p[2] - s, p[0] + s, top, p[2] + s); b.box('granite', p[0] - s - .05, top, p[2] - s - .05, p[0] + s + .05, top + .1, p[2] + s + .05, { tint: 0xc9c3b8 }); }
  if (f < 0) return;
  // The porch.
  const w = W[f], P = w.L, deep = 1.9, nw = Math.max(1, Math.round(P / 4.2)), m = nw > 1 ? P / nw * (1 + Math.floor(r() * (nw - 1))) : 1.1, a0 = Math.max(.25, m - (r() < .5 ? 1.3 : 3.4)), a1 = Math.min(P - .25, m + (a0 > m - 2 ? 3.4 : 1.4)), fy = y0 - .06, roofY = y0 + 2.75, slab = (u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, mat: 'deck' | 'paint' | 'planks', t: number, thin = false) => { w.box(mat, u0, u1, v0, v1, d0, d1, t); void thin; };
  slab(a0, a1, fy - .1, fy, 0, deep, 'deck', 0xd8d4cc); w.quad('planks', a0, a1, 0, fy - .1, deep - .08, 0x8a857b); for (const u of [a0, a1]) w.box('planks', u - (u === a1 ? .04 : 0), u + (u === a0 ? .04 : 0), 0, fy - .1, 0, deep - .08, 0x8a857b);
  const top = (v: number, d0: number, d1: number, u0: number, u1: number, mat: 'deck' | 'shingle', t: number, v2 = v) => { const p = [w.at(u0, v, d0), w.at(u1, v, d0), w.at(u1, v2, d1), w.at(u0, v2, d1)], a = new THREE.Vector3(...p[0]), q = new THREE.Vector3(...p[1]).sub(a).cross(new THREE.Vector3(...p[2]).sub(a)); b.poly(mat, q.y > 0 ? p : p.reverse(), t, [w.dir[0], 0, w.dir[1]], [w.n[0], 0, w.n[2]]); };
  top(fy + .001, 0, deep, a0, a1, 'deck', 0xffffff); w.b2(a0, a1, 0, fy, 0, deep);
  // Steps, with a slope underneath the feet.
  const s0 = m - .75, s1 = m + .75, N = 4; for (let k = 0; k < N; k++) { const v = fy * (N - k) / (N + 1), d = deep + k * .3; w.box('deck', s0, s1, 0, v, d, d + .3, 0xc9c4ba); top(v + .001, d, d + .3, s0, s1, 'deck', 0xffffff); } b.hull([s0, s1].flatMap(u => [w.at(u, 0, deep), w.at(u, fy, deep), w.at(u, 0, deep + N * .3 + .05), w.at(u, .1, deep + N * .3 + .05)]));
  for (const u of [a0 + .1, ...(a1 - a0 > 5 ? [(a0 + a1) / 2 + (m < (a0 + a1) / 2 ? .6 : -.6)] : []), a1 - .1]) { const p = w.at(u, 0, deep - .12); b.pole('paint', p[0], p[2], fy, roofY, .075, .065, trim, 8); }
  slab(a0 - .1, a1 + .1, roofY, roofY + .22, 0, deep + .1, 'paint', trim); top(roofY + .82, 0, deep + .32, a0 - .3, a1 + .3, 'shingle', 0x8d8a86, roofY + .2); w.b2(a0 - .1, a1 + .1, roofY, roofY + .24, 0, deep + .15); b.hull([a0 - .3, a1 + .3].flatMap(u => [w.at(u, roofY + .1, 0), w.at(u, roofY + .82, 0), w.at(u, roofY + .1, deep + .32), w.at(u, roofY + .2, deep + .32)])); { const q = [w.at(a0 - .1, roofY, 0), w.at(a1 + .1, roofY, 0), w.at(a1 + .1, roofY, deep + .1), w.at(a0 - .1, roofY, deep + .1)]; const a = new THREE.Vector3(...q[0]), v = new THREE.Vector3(...q[1]).sub(a).cross(new THREE.Vector3(...q[2]).sub(a)); b.poly('paint', v.y < 0 ? q : q.reverse(), 0xa9c0c4); }
  for (const [u0, u1] of [[a0 + .1, s0], [s1, a1 - .1]]) if (u1 - u0 > .4) { slab(u0, u1, fy + .82, fy + .9, deep - .16, deep - .08, 'paint', trim); for (let u = u0 + .1; u < u1; u += .16) w.quad('paint', u - .02, u + .02, fy, fy + .82, deep - .12, trim); for (let u = u0 + .1; near && u < u1; u += .16) { const q = [w.at(u - .02, fy, deep - .125), w.at(u + .02, fy, deep - .125), w.at(u + .02, fy + .82, deep - .125), w.at(u - .02, fy + .82, deep - .125)]; b.poly('paint', q, trim); } w.b2(u0, u1, fy, fy + .9, deep - .16, deep - .08); }
  const col = DOORS[Math.floor(r() * DOORS.length)], dv = y0; w.box('paint', m - .62, m + .62, dv, dv + 2.3, 0, .05, trim); w.box('paint', m - .48, m + .48, dv + .02, dv + 2.14, .05, .075, col); for (const v of [.22, 1.12]) for (const q of [-.36, .06]) w.box('paint', m + q, m + q + .3, dv + v, dv + v + .72, .075, .09, col); w.box('steel', m + .36, m + .43, dv + .98, dv + 1.05, .075, .13, 0xe0b860); w.box('lit', m + .78, m + .92, dv + 1.55, dv + 1.8, .03, .14, 0xffe2b0);
  if (near) PORCHES.push({ at: new THREE.Vector3(...w.at(m, dv + 1.25, .08)), hinge: w.n, id: i });
}
const DAY = ['"Not today, thank you."', '"We already give to the library."', '"If it is about the turkey, he comes back on his own."', '"Leave it on the porch."', '"I am on a call with the town."', '"Nobody parks in my spot. Tell them that."', '"Is this about the leaf blower?"', '"The meeting is Thursday."'], NIGHT = ['"Do you know what time it is?"', '"I have the police on the other line."', '"Go home."', '"Is it the tow truck? Is it here?"'];
/** Knocking on the doors. */
export class Knocks {
  private wait: { t: number; p: Porch } | null = null; private had = new Map<number, number>(); note: (t: string) => void = () => {}; private L: Target[];
  constructor(private hour: () => number) {
    this.L = PORCHES.map(p => ({ id: 'porch' + p.id, name: 'Front door', at: p.at, size: .5, own: () => false, acts: (): Act[] => this.wait ? [] : [{ label: 'Knock', run: () => { audio.play('knock', p.at, .9); this.wait = { t: 1.8, p }; } }] }));
  }
  *targets(head: THREE.Vector3): Iterable<Target> { for (const t of this.L) if (t.at.distanceToSquared(head) < 5) yield t; }
  step(dt: number) { const w = this.wait; if (!w || (w.t -= dt) > 0) return; this.wait = null; const n = (this.had.get(w.p.id) ?? 0) + 1, h = this.hour(), night = h < 6.5 || h > 22, L = night ? NIGHT : DAY; this.had.set(w.p.id, n); this.note((w.p.id + Math.floor(h / 6)) % 4 === 0 ? 'Nobody answers.' : n > 3 ? 'Nobody answers any more.' : `A voice, through the door: ${L[(w.p.id * 3 + n) % L.length]}`); }
}
