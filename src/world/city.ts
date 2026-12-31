import * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import data from '../data/city.json';
import { SHOPS } from '../data/shops';
import { Builder } from './builder';
import { woodHouse } from './houses';
import { lamp, rng, tree } from './street';
import type { MatKey } from './materials';

type P2 = [number, number]; type V3 = [number, number, number];
export interface CityBuilding { p: P2[]; f: number; h: number; s: string; e: string; shop: number; near: number; id?: string; }
interface Block { k: string; all: P2[][][]; walk?: P2[][][]; lot?: P2[][][]; grass?: P2[][][]; }
export const CITY = data as unknown as { /** Where the player can go: Coolidge Corner, and the streets round the high school. */ play: [number, number, number, number][]; roads: { n: string; h: number; p: P2[] }[]; tracks: P2[][]; blocks: Block[]; buildings: CityBuilding[] };
const KERB = .15;
/** The box round everywhere the player can go. */
export const AREA = CITY.play.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]) as [number, number, number, number];
/** Inside the part of town the player can go to, and at least so far from its edge. */
export const inPlay = (x: number, z: number, m = 0) => CITY.play.some(b => x > b[0] + m && x < b[2] - m && z > b[1] + (b[1] === 206 ? -9 : m) && z < b[3] - (b[3] === 206 && x < -72 ? -9 : m));
/** The nearest place that is. */
export const back = (x: number, z: number): [number, number] => { let best = 1e9, r: [number, number] = [x, z]; for (const b of CITY.play) { const X = Math.max(b[0], Math.min(b[2], x)), Z = Math.max(b[1], Math.min(b[3], z)), d = Math.hypot(X - x, Z - z); if (d < best) { best = d; r = [X, Z]; } } return r; };
export interface Style { wall: MatKey; tint: number; trim: number; up: MatKey; upTint: number; }
const STYLE: Record<string, Style> = {
  brick: { wall: 'brick', tint: 0xf4e8df, trim: 0xd9d2c4, up: 'brick', upTint: 0xf4e8df }, brickDark: { wall: 'brickDark', tint: 0xf6e4d6, trim: 0xcfc8ba, up: 'brickDark', upTint: 0xf6e4d6 }, cream: { wall: 'brick', tint: 0xfff3d6, trim: 0xe8e0cc, up: 'stucco', upTint: 0xe6d9ba }, limestone: { wall: 'granite', tint: 0xe6dfcf, trim: 0xf1ecdf, up: 'granite', upTint: 0xe6dfcf },
  tudor: { wall: 'brickDark', tint: 0xf0dccb, trim: 0x4a3527, up: 'stucco', upTint: 0xe9dfc6 }, theatre: { wall: 'stucco', tint: 0xe2d2a8, trim: 0xf0e8d2, up: 'stucco', upTint: 0xe2d2a8 }, caststone: { wall: 'granite', tint: 0xe9e2d0, trim: 0xf6f0e2, up: 'granite', upTint: 0xe9e2d0 }, deco: { wall: 'granite', tint: 0xdcd5c4, trim: 0x55585c, up: 'granite', upTint: 0xdcd5c4 }, grey: { wall: 'granite', tint: 0xcfcfca, trim: 0xe4e3dc, up: 'granite', upTint: 0xcfcfca },
};
const SIGN = [[0x1d3a2f, '#f2ead2'], [0x7a1f1f, '#fff4e0'], [0x22304a, '#f4f0e4'], [0x2b2b2e, '#f0d9a0'], [0xe9e0c8, '#2b2723'], [0x5a4526, '#f7ecd0'], [0x14555a, '#ffffff'], [0xd9b44a, '#2a2118']] as const;
/** All the lettering in town, on one sheet. */
class Signs {
  private c = document.createElement('canvas'); private g: CanvasRenderingContext2D; private at = new Map<string, number>(); private pos: number[] = []; private uv: number[] = []; private nor: number[] = []; private idx: number[] = [];
  constructor() { this.c.width = 2048; this.c.height = 2048; this.g = this.c.getContext('2d')!; this.g.fillStyle = '#333'; this.g.fillRect(0, 0, 2048, 2048); }
  /** Draws a sign if it is new, and hangs it between two bottom corners. */
  hang(text: string, look: number, a: V3, b: V3, h: number, n: V3) {
    const key = look + text; let i = this.at.get(key); if (i === undefined) { i = this.at.size; if (i >= 128) return; this.at.set(key, i); const X = i % 4 * 512, Y = Math.floor(i / 4) * 64, g = this.g, [bg, fg] = SIGN[look % SIGN.length]; g.fillStyle = '#' + bg.toString(16).padStart(6, '0'); g.fillRect(X, Y, 512, 64); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const f = ['600 40px Georgia, serif', '700 38px Inter, Arial, sans-serif', 'italic 600 42px Georgia, serif', '500 36px "Trebuchet MS", sans-serif'][(look + text.length) % 4]; g.font = f; g.fillText(text, X + 256, Y + 34, 480); }
    const w = Math.hypot(b[0] - a[0], b[2] - a[2]), k = Math.min(1, w / (h * 8)), u0 = (i % 4) / 4 + .125 * (1 - k), u1 = (i % 4 + 1) / 4 - .125 * (1 - k), v1 = 1 - Math.floor(i / 4) / 32, v0 = v1 - 1 / 32, B = this.pos.length / 3; this.pos.push(...a, ...b, b[0], b[1] + h, b[2], a[0], a[1] + h, a[2]); this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1); for (let j = 0; j < 4; j++) this.nor.push(...n); this.idx.push(B, B + 1, B + 2, B, B + 2, B + 3);
  }
  finish(scene: THREE.Scene) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx); const t = new THREE.CanvasTexture(this.c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: .6 })); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'signs'; scene.add(m); }
}
/** A wall: `u` metres along it, `v` up, `d` out of it. */
export class Wall {
  L: number; n: V3; flip = true; constructor(private b: Builder, public a: P2, public c: P2) { this.L = Math.hypot(c[0] - a[0], c[1] - a[1]); this.dir = [(c[0] - a[0]) / this.L, (c[1] - a[1]) / this.L]; this.n = [this.dir[1], 0, -this.dir[0]]; } dir: P2;
  /** Something solid standing out of the wall. */ b2(u0: number, u1: number, v0: number, v1: number, d0: number, d1: number) { this.b.hull([u0, u1].flatMap(u => [v0, v1].flatMap(v => [this.at(u, v, d0), this.at(u, v, d1)]))); }
  at(u: number, v: number, d = 0): V3 { return [this.a[0] + this.dir[0] * u + this.n[0] * d, v, this.a[1] + this.dir[1] * u + this.n[2] * d]; }
  quad(m: MatKey | 'glass', u0: number, u1: number, v0: number, v1: number, d = 0, tint = 0xffffff) { if (u1 - u0 < .01 || v1 - v0 < .01) return; this.b.poly(m, [this.at(u1, v0, d), this.at(u0, v0, d), this.at(u0, v1, d), this.at(u1, v1, d)], tint, [this.dir[0], 0, this.dir[1]], [0, 1, 0]); }
  /** A box standing out of the wall. No back. */
  box(m: MatKey, u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, tint = 0xffffff) {
    this.quad(m, u0, u1, v0, v1, d1, tint); const A = this.at.bind(this), up: V3 = [0, 1, 0], out: V3 = [this.n[0], 0, this.n[2]], al: V3 = [this.dir[0], 0, this.dir[1]];
    this.b.poly(m, [A(u0, v0, d0), A(u0, v0, d1), A(u0, v1, d1), A(u0, v1, d0)].reverse(), tint, out, up); this.b.poly(m, [A(u1, v0, d1), A(u1, v0, d0), A(u1, v1, d0), A(u1, v1, d1)].reverse(), tint, out, up);
    this.b.poly(m, [A(u0, v1, d1), A(u1, v1, d1), A(u1, v1, d0), A(u0, v1, d0)].reverse(), tint, al, out); this.b.poly(m, [A(u0, v0, d0), A(u1, v0, d0), A(u1, v0, d1), A(u0, v0, d1)].reverse(), tint, al, out);
  }
}
const area = (p: P2[]) => { let a = 0; p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; }); return a / 2; };
/** The same outline, moved inwards. */
export function inset(p: P2[], d: number): P2[] { const n = p.length, s = Math.sign(area(p)); return p.map((q, i) => { const a = p[(i + n - 1) % n], c = p[(i + 1) % n], n1 = [-(q[1] - a[1]), q[0] - a[0]], n2 = [-(c[1] - q[1]), c[0] - q[0]], l1 = Math.hypot(n1[0], n1[1]) || 1, l2 = Math.hypot(n2[0], n2[1]) || 1, x = n1[0] / l1 + n2[0] / l2, y = n1[1] / l1 + n2[1] / l2, k = 2 / Math.max(.5, x * x + y * y); return [q[0] + s * x * k * d, q[1] + s * y * k * d]; }); }

export class City {
  chunks = new Map<string, Builder>(); private spare = 0; signs = new Signs(); stats = { triangles: 0, meshes: 0 };
  constructor(private physics: RAPIER.World, private scene: THREE.Scene) {}
  /** Everything near a place is drawn, and skipped, together. */
  at(x: number, z: number) { const S = 64, k = `${Math.floor(x / S)},${Math.floor(z / S)}`; let b = this.chunks.get(k); if (!b) this.chunks.set(k, b = new Builder(this.physics, this.scene)); return b; }
  build() {
    const far = new Builder(this.physics, this.scene); for (let x = -430; x < 240; x += 134) for (let z = -250; z < 560; z += 135) far.solidBox(x, -1, z, x + 134, 0, z + 135); /* one huge box is too coarse to stand on exactly */ far.box('asphalt', -430, -1, -250, 240, 0, 560, { solid: false, faces: { px: null, nx: null, pz: null, nz: null, ny: null } });
    for (const k of CITY.blocks) this.block(k); this.rails(); this.paint(); this.furniture(); for (const [i, b] of CITY.buildings.entries()) if (b.near) this.building(b, i); else this.plain(far, b, i);
    // The shops along the Harvard Street end of the flats on Larkin Street.
    for (const [z0, z1, names] of [[-35.9, -8.8, SHOPS.larkin], [-53.9, -41.1, SHOPS.larkinN], [8.8, 21.8, SHOPS.larkinS]] as [number, number, string[]][]) { const w = new Wall(this.at(-36, (z0 + z1) / 2), [-34.02, z1], [-34.02, z0]); this.shops(w, 4.1, STYLE.limestone, names, 3, .34); w.box('granite', 0, w.L, 4.1, 4.3, 0, .5, 0xe6dfcf); w['b'].solidBox(-34.36, 0, z0, -34, 4.3, z1); }
    for (const b of [...this.chunks.values(), far]) { const s = b.finish(); this.stats.triangles += s.triangles; this.stats.meshes += s.meshes; } this.signs.finish(this.scene);
  }

  // ---- ground
  private ring(b: Builder, r: P2[], y0: number, y1: number, m: MatKey, tint: number, out = 1) { const s = Math.sign(area(r)) * out; r.forEach((a, i) => { const c = r[(i + 1) % r.length], q: V3[] = [[c[0], y0, c[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [c[0], y1, c[1]]], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, u: V3 = [(c[0] - a[0]) / L, 0, (c[1] - a[1]) / L]; b.poly(m, s > 0 ? q : q.reverse(), tint, u, [0, 1, 0]); }); }
  /** A kerb round the edge, sloping very slightly so that it catches the light. */
  private block(k: Block) {
    if (k.k === 'rail') { for (const r of k.all) this.at(-200, 460).floor('ballast', r, .03, 0xffffff, true); return; }
    for (const rings of k.all) {
      const r = rings[0], x = r.reduce((s, p) => s + p[0], 0) / r.length, z = r.reduce((s, p) => s + p[1], 0) / r.length, b = this.at(x, z), inn = inset(r, .17); this.ring(b, r, 0, KERB, 'granite', 0xc8c6c2);
      b.floor('granite', [r, inn], KERB + .003, 0xc8c6c2); if (k.k === 'median') { this.ring(b, inn, .03, KERB, 'granite', 0xb5b3ae, -1); b.floor('ballast', [inn], .03, 0xffffff); const v = [...r.map(p => [p[0], KERB, p[1]] as V3), ...inn.map(p => [p[0], KERB, p[1]] as V3), ...inn.map(p => [p[0], .03, p[1]] as V3), ...r.map(p => [p[0], 0, p[1]] as V3)], n = r.length, I: number[] = []; const strip = (o: number, q: number) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(o + i, o + j, q + j, o + i, q + j, q + i); } }; strip(0, n); strip(n, 2 * n); strip(3 * n, 0); b.solidTris(v, I); const V = inn.map(p => new THREE.Vector2(...p)), cw = THREE.ShapeUtils.isClockWise(V), T = THREE.ShapeUtils.triangulateShape(cw ? V.slice().reverse() : V, []); b.solidTris((cw ? inn.slice().reverse() : inn).map(p => [p[0], .03, p[1]] as V3), T.flat()); continue; }
      if (k.k === 'island') b.floor('sidewalk', [r], KERB, 0xffffff);
      // Solid: the top, and a skirt all round.
      const S = [r, ...rings.slice(1)].map(q => q.map(p => new THREE.Vector2(...p))), out = THREE.ShapeUtils.isClockWise(S[0]) ? S[0].reverse() : S[0], T = THREE.ShapeUtils.triangulateShape(out, []); b.solidTris(out.map(p => [p.x, KERB, p.y] as V3), T.flatMap(t => [t[0], t[2], t[1]])); out.forEach((p, i) => { const q = out[(i + 1) % out.length]; b.solidTris([[p.x, -.2, p.y], [q.x, -.2, q.y], [q.x, KERB, q.y], [p.x, KERB, p.y]], [0, 1, 2, 0, 2, 3]); });
    }
    const lay = (L: P2[][][] | undefined, m: MatKey, tint: number, y: number) => { for (const r of L ?? []) { const c = r[0]; this.at(c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length).floor(m, r, y, tint); } }; lay(k.walk, 'sidewalk', 0xffffff, KERB); lay(k.lot, 'asphalt', 0xc4c0ba, KERB); lay(k.grass, 'grass', 0xffffff, KERB);
  }
  private rails() {
    for (const t of CITY.tracks) for (let i = 0; i + 1 < t.length; i++) { const [a, c] = [t[i], t[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) continue; const steps = Math.max(1, Math.ceil(L / 40)); for (let q = 0; q < steps; q++) { const A: P2 = [a[0] + (c[0] - a[0]) * q / steps, a[1] + (c[1] - a[1]) * q / steps], C: P2 = [a[0] + (c[0] - a[0]) * (q + 1) / steps, a[1] + (c[1] - a[1]) * (q + 1) / steps], b = this.at(A[0], A[1]), w = new Wall(b, A, C); for (const s of [-.7175, .7175]) { const R = (d: number, y: number, m: MatKey, tint: number, h: number) => b.poly(m, [w.at(0, y, s + d - h), w.at(w.L, y, s + d - h), w.at(w.L, y, s + d + h), w.at(0, y, s + d + h)].reverse(), tint); R(0, .052, 'steel', 0xffffff, .035); w.quad('iron', 0, w.L, .02, .052, s + .035, 0x7a5a48); b.poly('iron', [w.at(0, .02, s - .035), w.at(w.L, .02, s - .035), w.at(w.L, .052, s - .035), w.at(0, .052, s - .035)].reverse(), 0x7a5a48); } } }
    // Sleepers, only where the track lies in ballast.
    const med = CITY.blocks.flatMap(k => k.k === 'median' ? [k.all[0][0]] : k.k === 'rail' ? k.all.map(r => r[0]) : []); for (const t of CITY.tracks) { let left = 0; for (let i = 0; i + 1 < t.length; i++) { const [a, c] = [t[i], t[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), d = [(c[0] - a[0]) / L, (c[1] - a[1]) / L]; let s = left; for (; s < L; s += .65) { const x = a[0] + d[0] * s, z = a[1] + d[1] * s; if (!med.some(p => within(p, x, z))) continue; const b = this.at(x, z), q = (f: number, r: number, y: number): V3 => [x + d[0] * f - d[1] * r, y, z + d[1] * f + d[0] * r]; b.poly('planks', [q(-.11, -1.25, .042), q(-.11, 1.25, .042), q(.11, 1.25, .042), q(.11, -1.25, .042)], 0x6d6257); } left = s - L; } }
  }
  /** Lines on the road: yellow down the middle, white at the crossings. */
  private paint() {
    const strip = (a: P2, c: P2, w: number, tint: number) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < .05) return; const n = [-(c[1] - a[1]) / L * w / 2, (c[0] - a[0]) / L * w / 2], y = .006; this.at(a[0], a[1]).poly('line', [[a[0] - n[0], y, a[1] - n[1]], [a[0] + n[0], y, a[1] + n[1]], [c[0] + n[0], y, c[1] + n[1]], [c[0] - n[0], y, c[1] - n[1]]], tint); };
    const roads = CITY.roads; for (const r of roads) { const one = r.n === 'Beacon Street', others = roads.filter(o => o !== r); for (let i = 0; i + 1 < r.p.length; i++) { const a = r.p[i], c = r.p[i + 1], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / 3)); for (let k = 0; k < n; k++) { const A: P2 = [a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n], C: P2 = [a[0] + (c[0] - a[0]) * (k + (one ? .55 : 1)) / n, a[1] + (c[1] - a[1]) * (k + (one ? .55 : 1)) / n]; if (one && k % 2) continue; if (others.some(o => near(o.p, A) < o.h + 5.5) || Math.abs(A[0]) < 34 && Math.abs(A[1]) < 9) continue; const d = [(c[1] - a[1]) / L * .12, -(c[0] - a[0]) / L * .12]; if (one) strip(A, C, .1, 0xd9d9d2); else for (const s of [-1, 1]) strip([A[0] + d[0] * s, A[1] + d[1] * s], [C[0] + d[0] * s, C[1] + d[1] * s], .1, 0xd8a62c); } } }
    for (const w of CROSSINGS) { const [a, c, wide] = w, L = Math.hypot(c[0] - a[0], c[1] - a[1]), d = [(c[0] - a[0]) / L, (c[1] - a[1]) / L]; for (let s = .5; s < L - .3; s += .95) if (CITY.blocks.some(k => k.k !== 'block' && within(k.all[0][0], a[0] + d[0] * s, a[1] + d[1] * s))) continue; else strip([a[0] + d[0] * s + d[1] * wide / 2, a[1] + d[1] * s - d[0] * wide / 2], [a[0] + d[0] * s - d[1] * wide / 2, a[1] + d[1] * s + d[0] * wide / 2], .5, 0xe6e6e0); }
  }

  /** Lamps, trees, trolley shelters. */
  private furniture() {
    for (const [x, z, s, a] of CITY_LAMPS) lamp(this.at(x, z), x, z, s, a); CITY_TREES.forEach(([x, z], i) => tree(this.at(x, z), x, z, i + 20, 5));
    for (const s of STOPS) this.shelter(s);
  }
  /** A 1901 shelter: open sides, a long tiled canopy on iron posts. The platform is one step up from the track. */
  private shelter(s: Stop) {
    const b = this.at(s.x, s.z), dx = Math.cos(s.a), dz = Math.sin(s.a), nx = -dz * s.side, nz = dx * s.side, P = (u: number, y: number, v: number): V3 => [s.x + dx * u + nx * v, y, s.z + dz * u + nz * v], face = (m: MatKey, q: V3[], n: V3, t = 0xffffff) => { const a = new THREE.Vector3(...q[1]).sub(new THREE.Vector3(...q[0])).cross(new THREE.Vector3(...q[2]).sub(new THREE.Vector3(...q[0]))); b.poly(m, a.dot(new THREE.Vector3(...n)) > 0 ? q : q.slice().reverse(), t, [dx, 0, dz], Math.abs(n[1]) > .5 ? [nx, 0, nz] : [0, 1, 0]); };
    const L = s.long / 2, W = 1.35, H = PLATFORM; face('sidewalk', [P(-L, H, -W), P(L, H, -W), P(L, H, W), P(-L, H, W)], [0, 1, 0]); face('line', [P(-L, H + .004, -W + .02), P(L, H + .004, -W + .02), P(L, H + .004, -W + .32), P(-L, H + .004, -W + .32)], [0, 1, 0], 0xd9a92c);
    for (const [v, o] of [[-W, -1], [W, 1]]) face('granite', [P(-L, 0, v), P(L, 0, v), P(L, H, v), P(-L, H, v)], [nx * o, 0, nz * o], 0xc8c6c2); for (const [u, o] of [[-L, -1], [L, 1]]) face('granite', [P(u, 0, -W), P(u, 0, W), P(u, H, W), P(u, H, -W)], [dx * o, 0, dz * o], 0xc8c6c2); b.hull([-L, L].flatMap(u => [-W, W].flatMap(v => [P(u, -.1, v), P(u, H, v)])));
    // Ramps at both ends.
    for (const o of [-1, 1]) { const e = L * o, f = (L + 1.6) * o; face('sidewalk', [P(e, H, -W), P(e, H, W), P(f, .03, W), P(f, .03, -W)], [0, 1, 0]); b.hull([P(e, 0, -W), P(e, 0, W), P(e, H, -W), P(e, H, W), P(f, 0, -W), P(f, 0, W), P(f, .03, -W), P(f, .03, W)]); }
    const w = 5.6; for (const u of [-w + .6, -w / 3, w / 3, w - .6]) { const [x, , z] = P(u, 0, .75); b.pole('iron', x, z, H, H + .5, .1, .08, 0x3c5a48); b.pole('iron', x, z, H + .5, 3.1, .06, .05, 0x3c5a48); for (const d of [-1, 1]) b.tube('iron', [x, 2.5, z], P(u, 3.02, .75 + d * .7) as V3, .025, .02, 0x3c5a48); }
    const y = 3.05, t = .95, v0 = -.75, v1 = 1.3, m = (v0 + v1) / 2, hip = 1; face('shingle', [P(-w, y, v0), P(w, y, v0), P(w - hip, y + t, m), P(-w + hip, y + t, m)], [-nx, 1, -nz], 0xd98a6a); face('shingle', [P(-w, y, v1), P(w, y, v1), P(w - hip, y + t, m), P(-w + hip, y + t, m)], [nx, 1, nz], 0xd98a6a); for (const o of [-1, 1]) face('shingle', [P(w * o, y, v0), P(w * o, y, v1), P((w - hip) * o, y + t, m)], [dx * o, 1, dz * o], 0xd98a6a);
    face('planks', [P(-w, y, v0), P(w, y, v0), P(w, y, v1), P(-w, y, v1)], [0, -1, 0], 0xb9c4b4); for (const v of [v0, v1]) face('planks', [P(-w, y - .14, v), P(w, y - .14, v), P(w, y, v), P(-w, y, v)], [nx * (v > 0 ? 1 : -1), 0, nz * (v > 0 ? 1 : -1)], 0x3c5a48); b.hull([P(-w, y, v0), P(w, y, v0), P(w, y, v1), P(-w, y, v1), P(-w + hip, y + t, m), P(w - hip, y + t, m)]);
    const a = P(-1.5, 0, v0 - .02), c = P(1.5, 0, v0 - .02); this.signs.hang(s.name, 2, s.side > 0 ? a.with(1, 2.62) as V3 : c.with(1, 2.62) as V3, s.side > 0 ? c.with(1, 2.62) as V3 : a.with(1, 2.62) as V3, .28, [-nx, 0, -nz]);
  }

  // ---- buildings
  /** A building far enough away that only its outline matters. */
  private plain(b: Builder, B: CityBuilding, i: number) {
    if (B.s === 'house') { woodHouse(b, B, i, (a, c) => new Wall(b, a, c), () => {}, false); return; }
    const st = STYLE[B.s] ?? STYLE.brick, r = rng(i * 31 + 7), H = B.h; B.p.forEach((a, k) => { const c = B.p[(k + 1) % B.p.length], w = new Wall(b, a, c); w.quad(st.wall, 0, w.L, 0, H, 0, st.tint); if (B.e[k] === 'w' || w.L < 3) return; const n = Math.floor(w.L / 3), s = w.L / n; for (let f = 0; f < B.f; f++) for (let j = 0; j < n; j++) { const u = s * (j + .5), v = 1.4 + f * (H - 1.4) / B.f; w.quad(r() < .3 ? 'lit' : 'paint', u - .5, u + .5, v, v + 1.6, .03, 0x5a6066); } }); b.floor('concrete', [B.p], H, 0x8a8783);
  }
  private building(B: CityBuilding, i: number) {
    if (B.s === 'house') { const b = this.at(B.p[0][0], B.p[0][1]); woodHouse(b, B, i, (a, c) => new Wall(b, a, c), (w, tint, st, y0, sh, floors, front, r) => { this.windows(w, 'clapboard', tint, st, y0, sh, floors, false, r, 'house'); void front; }, true); return; }
    const cx = B.p.reduce((s, p) => s + p[0], 0) / B.p.length, cz = B.p.reduce((s, p) => s + p[1], 0) / B.p.length, b = this.at(cx, cz), st = STYLE[B.s] ?? STYLE.brick, H = B.h, r = rng(i * 131 + 5), ground = B.shop ? 4.2 : 1.35, sh = (H - ground - (B.shop ? .7 : .5)) / Math.max(1, B.shop ? B.f - 1 : B.f), names = [...(B.id ? SHOPS[B.id] ?? [] : B.shop && this.spare < SHOPS.any.length ? [SHOPS.any[this.spare++]] : [])];
    B.p.forEach((a, k) => {
      const c = B.p[(k + 1) % B.p.length], w = new Wall(b, a, c), kind = B.e[k]; const solid = (u0: number, u1: number, v0: number) => b.solidTris([w.at(u0, v0), w.at(u1, v0), w.at(u1, H + .9), w.at(u0, H + .9)], [0, 2, 1, 0, 3, 2]); if (B.id === 'theatre' && kind === 'f' && w.L > 30) { const m = w.L / 2; solid(0, m - 3.6, -.2); solid(m + 3.6, w.L, -.2); solid(m - 3.6, m + 3.6, 2.7); } else solid(0, w.L, -.2);
      const top = H + .9; if (kind === 'w') { w.quad(st.wall, 0, w.L, 0, top, 0, st.tint); return; } const front = kind === 'f', shop = front && !!B.shop && w.L > 2.2; if (shop) { const n = Math.max(1, Math.round(w.L / 7.5)); if (B.id === 'theatre') this.theatre(w, ground, st); else this.shops(w, ground, st, names.splice(0, n), i + k); } else w.quad(st.wall, 0, w.L, 0, ground, 0, st.tint);
      const wall = front ? st.up : st.wall, tint = front ? st.upTint : st.tint, floors = B.shop ? B.f - 1 : B.f; this.windows(w, wall, tint, st, ground, sh, floors, front, r, B.s); w.quad(wall, 0, w.L, ground + sh * floors, top, 0, tint);
      if (front) { w.box('granite', 0, w.L, H - .1, H + .22, 0, .28, st.trim); if (B.shop && B.s !== 'tudor') w.box('granite', 0, w.L, ground - .16, ground + .06, 0, .14, st.trim); if (B.s === 'tudor') this.timber(w, ground, H, st); } w.box('granite', 0, w.L, top, top + .1, -.34, front ? .06 : .02, st.trim);
    });
    // Roof, and the inside of the wall that runs round it.
    b.floor('concrete', [B.p], H, 0x8a8783); { const V = B.p.map(p => new THREE.Vector2(...p)), cw = THREE.ShapeUtils.isClockWise(V), q = cw ? B.p.slice().reverse() : B.p, T = THREE.ShapeUtils.triangulateShape(cw ? V.slice().reverse() : V, []); b.solidTris(q.map(p => [p[0], H, p[1]] as V3), T.flatMap(t => [t[0], t[2], t[1]])); } const inn = inset(B.p, .3); this.ring(b, inn, H, H + .9, st.wall, st.tint, -1); inn.forEach((a, k) => { const c = inn[(k + 1) % inn.length], o = B.p[k], q = B.p[(k + 1) % inn.length]; b.solidTris([[a[0], H, a[1]], [c[0], H, c[1]], [c[0], H + 1, c[1]], [a[0], H + 1, a[1]], [o[0], H + 1, o[1]], [q[0], H + 1, q[1]]], [0, 1, 2, 0, 2, 3, 3, 2, 5, 3, 5, 4]); });
    if (B.id === 'pierce') this.pierce(b, B, st);
  }
  private windows(w: Wall, wall: MatKey, tint: number, st: Style, y0: number, sh: number, floors: number, front: boolean, r: () => number, style: string) {
    const n = w.L < 1.9 ? 0 : Math.max(1, Math.round(w.L / (front ? 2.9 : 4.2))), s = w.L / Math.max(1, n), ww = front ? Math.min(1.25, s - .5) : .95, wh = Math.min(sh - 1.05, front ? 1.85 : 1.5), d = -.16, fr = style === 'tudor' ? 0x3d2c20 : 0xe9e6dd;
    for (let f = 0; f < floors; f++) {
      const y = y0 + sh * f, lo = y + (sh - wh) * .55, hi = lo + wh; w.quad(wall, 0, w.L, y, lo, 0, tint); w.quad(wall, 0, w.L, hi, y + sh, 0, tint); let u = 0;
      for (let i = 0; i < n; i++) {
        const c = s * (i + .5), a = c - ww / 2, e = c + ww / 2; w.quad(wall, u, a, lo, hi, 0, tint); u = e; const b = w['b'], A = (q: number, v: number, z: number) => w.at(q, v, z), jamb = (q: V3[]) => b.poly(wall, q, tint, [w.n[0], 0, w.n[2]], [0, 1, 0]);
        jamb([A(a, lo, 0), A(a, lo, d), A(a, hi, d), A(a, hi, 0)]); jamb([A(e, lo, d), A(e, lo, 0), A(e, hi, 0), A(e, hi, d)]); b.poly('paint', [A(a, hi, 0), A(a, hi, d), A(e, hi, d), A(e, hi, 0)], fr);
        const drop = [1, 1, .55, .8, .45][Math.floor(r() * 5)], shade = [0xcfc6b2, 0xd9d5ca, 0xb9b2a3, 0xc6cbd0][Math.floor(r() * 4)], m: MatKey = r() < .36 ? 'lit' : 'curtain'; w.quad(m, a, e, hi - wh * drop, hi, d - .05, shade); if (drop < 1) w.quad(m === 'lit' ? 'lit' : 'curtain', a, e, lo, hi - wh * drop, d - .06, m === 'lit' ? 0x8a8074 : 0x23262a); w.quad('glass', a, e, lo, hi, d + .02);
        const F = (u0: number, u1: number, v0: number, v1: number) => w.quad('paint', u0, u1, v0, v1, d + .05, fr); F(a, a + .06, lo, hi); F(e - .06, e, lo, hi); F(a, e, hi - .07, hi); F(a, e, lo, lo + .07); F(a, e, (lo + hi) / 2 - .03, (lo + hi) / 2 + .03); if (style === 'tudor' || style === 'theatre') F(c - .02, c + .02, lo, hi);
        w.box('granite', a - .1, e + .1, lo - .12, lo, d, .07, st.trim); if (front && style !== 'tudor') w.box('granite', a - .1, e + .1, hi, hi + .18, 0, .04, st.trim);
      }
      w.quad(wall, u, w.L, lo, hi, 0, tint);
    }
  }
  /** Shopfronts. Every one is shut: lights off, blind down, grille across the door, and a sign that says so. */
  private shops(w: Wall, h: number, st: Style, names: string[], seed: number, out = 0) {
    const n = Math.max(1, Math.round(w.L / 7.5)), s = w.L / n, dark = 0x1b1d20, b = w['b']; for (let i = 0; i < n; i++) {
      const u0 = s * i, u1 = u0 + s, look = (seed * 3 + i * 5) % SIGN.length, col = SIGN[look][0], p = .32, side = (seed + i) % 2, dw = Math.min(1.25, s * .3), da = side ? u1 - p - dw - .12 : u0 + p + .12, de = da + dw, frame = [0x2a2d30, 0x5b4630, 0xb9bcbf, 0x3b2a24][(seed + i) % 4], top = 2.95, B = (m: MatKey, a: number, e: number, v0: number, v1: number, d0: number, d1: number, t: number) => w.box(m, a, e, v0, v1, d0 + out, d1 + out, t), Q = (m: MatKey | 'glass', a: number, e: number, v0: number, v1: number, d: number, t = 0xffffff) => w.quad(m, a, e, v0, v1, d + out, t);
      Q(st.wall, u0, u0 + p, 0, h, 0, st.tint); Q(st.wall, u1 - p, u1, 0, h, 0, st.tint); const a = u0 + p, e = u1 - p; Q(st.wall, a, e, 3.75, h, 0, st.tint); if (a > 0) for (const [x, d] of [[a, 1], [e, 0]]) { const q = [w.at(x, 0, out), w.at(x, 0, out - .5), w.at(x, 3.75, out - .5), w.at(x, 3.75, out)]; b.poly(st.wall, d ? q : q.reverse(), st.tint); }
      // The room behind, too dark to see much of, with a blind half way down.
      const g = -.22, parts: [number, number][] = side ? [[a, da - .06]] : [[de + .06, e]]; Q('curtain', a, e, 0, top, -.5 + (out ? .2 : 0), dark); for (const [x0, x1] of parts) { B('paint', x0, x1, 0, .5, g, g + .1, frame); Q('glass', x0, x1, .5, top, g + .04); const m = Math.max(1, Math.round((x1 - x0) / 1.7)); for (let k = 0; k <= m; k++) { const x = x0 + (x1 - x0) * k / m; B('paint', x - .035, x + .035, .5, top, g, g + .08, frame); } const drop = .35 + ((seed * 7 + i * 3) % 5) * .13; Q('curtain', x0 + .05, x1 - .05, top - (top - .5) * drop, top, g - .1, [0xcfc6b2, 0xb8b2a4, 0x9aa1a5][(seed + i) % 3]); }
      B('paint', da - .06, da, 0, top, g, g + .1, frame); B('paint', de, de + .06, 0, top, g, g + .1, frame); B('paint', da, de, 0, .3, g, g + .06, frame); B('paint', da, de, 2.2, 2.3, g, g + .06, frame); Q('glass', da, de, .3, top, g + .03); if (side ? de + .06 < e : a < da - .06) B('paint', side ? de + .06 : a, side ? e : da - .06, 0, top, g, g + .06, frame);
      for (let x = da + .06; x < de; x += .13) Q('iron', x, x + .016, .02, 2.2, g + .1, 0x8a8d90); for (let y = .18; y < 2.2; y += .2) Q('iron', da, de, y, y + .016, g + .104, 0x8a8d90);
      B('paint', a, e, top, 3.75, -.3, .1, col); const nm = names[i] ?? ''; const hang = (t: string, l: number, x0: number, x1: number, y: number, hh: number, d: number) => this.signs.hang(t, l, w.at(x1, y, d + out), w.at(x0, y, d + out), hh, w.n); if (nm) { const m = (a + e) / 2, W = Math.min(e - a - .3, 4.8); hang(nm, look, m - W / 2, m + W / 2, 3.06, .58, .125); } const m = (da + de) / 2; hang('CLOSED', 1, m - .24, m + .24, 1.45, .14, g + .12);
    }
  }
  /** The Art Deco front: shops at both ends, and the marquee and doors in the middle. */
  private theatre(w: Wall, h: number, st: Style) {
    const b = w['b'], q = (u: number): P2 => { const p = w.at(u, 0); return [p[0], p[2]]; }, m = w.L / 2, e = 5.2, B = (k: MatKey, a: number, c: number, v0: number, v1: number, d0: number, d1: number, t: number) => w.box(k, m + a, m + c, v0, v1, d0, d1, t); this.shops(new Wall(b, q(0), q(m - e)), h, st, ['Simons Shoes', ''], 3); this.shops(new Wall(b, q(m + e), q(w.L)), h, st, ['The Upper Crust Pizzeria', ''], 6);
    B('granite', -e, -e + .5, 0, h, 0, .12, 0x2b2f36); B('granite', e - .5, e, 0, h, 0, .12, 0x2b2f36); w.quad('stucco', m - e, m - 3.6, 0, h, 0, st.tint); w.quad('stucco', m + 3.6, m + e, 0, h, 0, st.tint); w.quad('stucco', m - 3.6, m + 3.6, 2.7, h, 0, st.tint);
    // The way in is set back a little: the cheeks and the head of the opening.
    for (const [u, o] of [[m - 3.6, 1], [m + 3.6, 0]]) { const p = [w.at(u, 0, 0), w.at(u, 0, -.6), w.at(u, 2.7, -.6), w.at(u, 2.7, 0)]; b.poly('stucco', o ? p : p.reverse(), st.tint, [w.n[0], 0, w.n[2]], [0, 1, 0]); } b.poly('stucco', [w.at(m - 3.6, 2.7, 0), w.at(m - 3.6, 2.7, -.6), w.at(m + 3.6, 2.7, -.6), w.at(m + 3.6, 2.7, 0)], st.tint);
    // The marquee: letters on the front and both ends, bulbs underneath.
    const y = 3.35, t = 1.15, d = 2.5, W = 4.7; B('paint', -W, W, y, y + t, 0, d, 0xefe6cc); B('paint', -W - .08, W + .08, y + t, y + t + .14, 0, d + .08, 0x7a1f1f); B('paint', -W - .08, W + .08, y - .1, y, 0, d + .08, 0x7a1f1f); w.b2(m - W, m + W, y - .1, y + t, 0, d); for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) B('lit', -W + .6 + i * 1.06, -W + .78 + i * 1.06, y - .16, y - .1, .7 + k * 1.1, .88 + k * 1.1, 0xfff2d8);
    const f = (text: string, l: number, a: number, c: number, v: number, hh: number) => this.signs.hang(text, l, w.at(m + c, v, d + .012), w.at(m + a, v, d + .012), hh, w.n); f('Coolidge Corner Theatre', 1, -W + .3, W - .3, y + .56, .54); f('Popcorn, and a picture to go with it', 4, -W + .3, W - .3, y + .06, .46);
    B('stucco', -1.1, 1.1, h + .3, 11.9, 0, .5, 0xf0e4c2); for (const u of [-.75, -.05, .65]) B('stucco', u, u + .1, h + .6, 11.6, .5, .6, 0x9a7b3c);
  }
  private timber(w: Wall, y0: number, H: number, st: Style) { const T = st.trim, B = (a: number, e: number, v0: number, v1: number) => w.box('planks', a, e, v0, v1, 0, .045, T); B(0, w.L, y0 - .1, y0 + .2); const f = (H - y0 - .7) / 2; for (const y of [y0 + f, H - .75]) B(0, w.L, y - .09, y + .11); const n = Math.max(1, Math.round(w.L / 2.9)), s = w.L / n; for (let i = 0; i <= n; i++) { const u = Math.max(.08, Math.min(w.L - .08, i * s)); B(u - .08, u + .08, y0 + .2, H - .2); } for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) if ((i + k) % 2 === 0) { const a = i * s + .1, e = (i + 1) * s - .1, y = y0 + f * k + .2; for (const [u0, u1] of [[a, a + .55], [e, e - .55]]) { const p = [w.at(u0, y, .04), w.at(u0, y + .16, .04), w.at(u1, y + .72, .04), w.at(u1, y + .56, .04)]; const nrm = new THREE.Vector3(...p[1]).sub(new THREE.Vector3(...p[0])).cross(new THREE.Vector3(...p[2]).sub(new THREE.Vector3(...p[0]))); w['b'].poly('planks', nrm.dot(new THREE.Vector3(...w.n)) > 0 ? p : p.reverse(), T); } } }
  /** The S.S. Pierce building: half-timbering, a steep slate roof with gables, and the corner tower with its rebuilt cap. */
  private pierce(b: Builder, B: CityBuilding, st: Style) {
    const H = B.h + .3, up = 5.2, deep = 4.4, inn = inset(B.p, deep); B.p.forEach((a, k) => { if (B.e[k] !== 'f') return; const c = B.p[(k + 1) % B.p.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), w = new Wall(b, a, c), E = .55, i0 = inn[k], i1 = inn[(k + 1) % inn.length], q: V3[] = [w.at(L, H, E), w.at(0, H, E), [i0[0], H + up, i0[1]], [i1[0], H + up, i1[1]]]; b.poly('shingle', q, 0xffffff, [w.dir[0], 0, w.dir[1]], [0, 1.2, 0]); b.solidTris(q, [0, 1, 2, 0, 2, 3]); b.poly('planks', [w.at(0, H, E), w.at(L, H, E), w.at(L, H, 0), w.at(0, H, 0)].reverse(), st.trim); b.poly('concrete', [[i1[0], H + up, i1[1]], [i0[0], H + up, i0[1]], [i0[0], B.h, i0[1]], [i1[0], B.h, i1[1]]], 0x77746f);
      if (L > 9) { const n = Math.floor(L / 8.4), s = L / n; for (let j = 0; j < n; j++) { const m = s * (j + .5), g = 2.35, hh = 4.1, y = H - .5, d = .3, A = w.at(m - g, y, d), C = w.at(m + g, y, d), T = w.at(m, y + hh, d), back = (u: number) => w.at(u, y + hh, -deep * (hh / up) - .2); b.poly('stucco', [C, A, T], st.upTint, [w.dir[0], 0, w.dir[1]], [0, 1, 0]); const roof = (p: V3, o: number) => { const e = w.at(m + o * (g + .3), y - .45, d + .35), t = w.at(m, y + hh + .25, d + .35), r = back(m), z = w.at(m + o * (g + .3), y - .45, -.3), poly = o > 0 ? [e, t, r, z] : [t, e, z, r]; void p; b.poly('shingle', poly, 0xffffff, [w.n[0], 0, w.n[2]], [w.dir[0], .8, w.dir[1]]); b.solidTris(poly, [0, 1, 2, 0, 2, 3]); }; roof(A, -1); roof(C, 1); for (const o of [-1, 1]) { const p = [w.at(m + o * g, y, d + .05), w.at(m + o * (g - .28), y, d + .05), w.at(m, y + hh - .45, d + .05), w.at(m, y + hh, d + .05)]; b.poly('planks', o > 0 ? p : p.reverse(), st.trim); } w.box('planks', m - g, m + g, y, y + .2, d, d + .06, st.trim); w.quad('lit', m - .55, m + .55, y + .75, y + 2, d + .03, 0xcfc6b2); w.quad('glass', m - .55, m + .55, y + .75, y + 2, d + .045); for (const x of [-.6, -.02, .55]) w.quad('planks', m + x, m + x + .06, y + .7, y + 2.05, d + .06, st.trim); w.quad('planks', m - .6, m + .6, y + 1.98, y + 2.1, d + .06, st.trim); w.quad('planks', m - .6, m + .6, y + .66, y + .78, d + .06, st.trim); } } });
    const x = -63.2, z = 57.2, R = 4.3, n = 10, y1 = H + 5.6, tip = H + 13.5, P = (i: number, rr: number, y: number): V3 => [x + Math.cos(i / n * 6.2832) * rr, y, z + Math.sin(i / n * 6.2832) * rr]; for (let i = 0; i < n; i++) { const A = P(i, R, 0), C = P(i + 1, R, 0), w = new Wall(b, [A[0], A[2]], [C[0], C[2]]), Y = B.h - .4; w.quad('stucco', 0, w.L, Y, y1, 0, st.upTint); w.box('planks', 0, .12, Y, y1, 0, .06, st.trim); w.box('planks', w.L - .12, w.L, Y, y1, 0, .06, st.trim); for (const y of [H + .7, H + 3.1, y1 - .25]) w.box('planks', 0, w.L, y, y + .22, 0, .07, st.trim); w.quad('lit', .5, w.L - .5, H + 3.5, H + 5.1, .02, 0xcfc6b2); w.quad('glass', .5, w.L - .5, H + 3.5, H + 5.1, .035); w.quad('planks', w.L / 2 - .03, w.L / 2 + .03, H + 3.5, H + 5.1, .05, st.trim); const t: V3[] = [P(i + 1, R + .7, y1 - .1), P(i, R + .7, y1 - .1), [x, tip, z]]; b.poly('shingle', t, 0xffffff, [w.dir[0], 0, w.dir[1]], [0, 1.1, 0]); b.solidTris([w.at(0, Y), w.at(w.L, Y), w.at(w.L, y1), w.at(0, y1), ...t], [0, 2, 1, 0, 3, 2, 4, 5, 6]); b.poly('planks', [P(i, R + .7, y1 - .1), P(i + 1, R + .7, y1 - .1), P(i + 1, R, y1 - .1), P(i, R, y1 - .1)], st.trim); } b.tube('iron', [x, tip - .3, z], [x, tip + 1.6, z], .06, .02);
  }
}
const seg = (p: P2, a: P2, c: P2) => { const x = c[0] - a[0], z = c[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - z * t); };
/** How far a place is from a line. */
export const near = (L: P2[], p: P2) => { let d = 1e9; for (let i = 0; i + 1 < L.length; i++) d = Math.min(d, seg(p, L[i], L[i + 1])); return d; };
export const within = (p: P2[], x: number, z: number) => { let r = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; };
/** Painted crossings: from kerb to kerb, and how wide. */
export const CROSSINGS: [P2, P2, number][] = ([['Harvard Street', -45.4, -131], ['Harvard Street', -45.2, -113], ['Harvard Street', -46, -7.6], ['Harvard Street', -46, 7.6], ['Harvard Street', -51.5, 71.4], ['Harvard Street', -75.2, 118.8], ['Larkin Street', -36.7, 0], ['Larkin Street', 81.4, -3.5], ['Larkin Street', 97, -5.2], ['Babcock Street', -36, -122], ['Babcock Street', 66.5, -124.7], ['John Street', 75.3, -115], ['John Street', 88.9, -14.5], ['John Street', 93.3, 6.8],
  ['Beacon Street', -68, 71.7, 24], ['Beacon Street', -41, 88.7, 26], ['Pleasant Street', 97, 118.9], ['John Street', 112, 106], ['Centre Street', -167.6, -18.8], ['Beacon Street', 31, 132.8, 28.5],
  ['Greenough Street', -237.5, 393], ['Greenough Street', -205, 312], ['Greenough Street', -181.5, 247], ['Tappan Street', -229.5, 400], ['Tappan Street', -118, 400], ['Cypress Street', -90, 391.5], ['Davis Avenue', -99, 313.3], ['Stanton Road', -174, 253.8], ['Cypress Street', -90, 322]] as [string, number, number, number?][]).map(([n, x, z, across]) => {
  let best = 1e9, out: [P2, P2, number] = [[0, 0], [0, 0], 3]; for (const r of CITY.roads) if (r.n === n) for (let i = 0; i + 1 < r.p.length; i++) { const d = seg([x, z], r.p[i], r.p[i + 1]); if (d >= best) continue; best = d; const [a, c] = [r.p[i], r.p[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L, t = ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / L / L, p: P2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], s = nz > 0 ? 1 : -1, w = across ? across + r.h : r.h; out = [[p[0] - nx * s * r.h, p[1] - nz * s * r.h], [p[0] + nx * s * w, p[1] + nz * s * w], 3]; } return out; });

export const PLATFORM = .32;
/** A trolley platform: its middle, the way the track runs past, and which side of the track it is on. */
export interface Stop { id: string; name: string; x: number; z: number; a: number; side: number; long: number; track: number; }
const along = (L: P2[], x: number, z: number) => { let best = 1e9, r = { x, z, a: 0 }; for (let i = 0; i + 1 < L.length; i++) { const [a, c] = [L[i], L[i + 1]], d = seg([x, z], a, c); if (d < best) { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), t = Math.max(0, Math.min(1, ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) / l / l)); best = d; r = { x: a[0] + (c[0] - a[0]) * t, z: a[1] + (c[1] - a[1]) * t, a: Math.atan2(c[1] - a[1], c[0] - a[0]) }; } } return r; };
export const STOPS: Stop[] = ([['west', -92, 73, 1, 1, 'Coolidge Corner'], ['east', -11, 122, 0, -1, 'Coolidge Corner'], ['hillsW', -118, 452, 2, -1, 'Brookline Hills'], ['hillsE', -118, 455, 3, 1, 'Brookline Hills']] as [string, number, number, number, number, string][]).map(([id, x, z, track, side, name]) => { const p = along(CITY.tracks[track], x, z), o = 1.42 + 1.35; return { id, name, x: p.x - Math.sin(p.a) * side * o, z: p.z + Math.cos(p.a) * side * o, a: p.a, side, long: 24, track }; });
/** Everything that is walked on: pavements and crossings. */
const WALKS = CITY.blocks.flatMap(k => k.walk ?? []); const boxes = WALKS.map(r => { const X = r[0].map(p => p[0]), Z = r[0].map(p => p[1]); return [Math.min(...X), Math.min(...Z), Math.max(...X), Math.max(...Z)]; });
export const onWalk = (x: number, z: number) => WALKS.some((r, i) => { const b = boxes[i]; return x > b[0] && x < b[2] && z > b[1] && z < b[3] && within(r[0], x, z) && !r.slice(1).some(h => within(h, x, z)); });
/** Other open ground that people cross: shops, yards. */
export const OPEN: [number, number, number, number][] = [];
/** Where somebody on foot has any business being. */
export const footway = (x: number, z: number) => Math.abs(x) < 34.1 && z > -41.2 && z < 13.8 || OPEN.some(o => x > o[0] && z > o[1] && x < o[2] && z < o[3]) || onWalk(x, z) || onCrossing(x, z) || STOPS.some(s => { const u = ((x - s.x) * Math.cos(s.a) + (z - s.z) * Math.sin(s.a)) * s.side, v = -(x - s.x) * Math.sin(s.a) + (z - s.z) * Math.cos(s.a); return u > -14 && u < 30 && Math.abs(v) < 1.35; });
export const onCrossing = (x: number, z: number) => CROSSINGS.some(([a, c, w]) => seg([x, z], a, c) < w / 2 && ((x - a[0]) * (c[0] - a[0]) + (z - a[1]) * (c[1] - a[1])) > -1 && ((x - c[0]) * (a[0] - c[0]) + (z - c[1]) * (a[1] - c[1])) > -1);
/** Posts along the kerbs, facing the road: lamps, with trees between them. */
export const CITY_LAMPS: [number, number, 1 | -1, number][] = [], CITY_TREES: P2[] = [];
{
  const taken = (x: number, z: number, r: number) => CITY_LAMPS.some(l => Math.hypot(l[0] - x, l[1] - z) < r) || CITY_TREES.some(t => Math.hypot(t[0] - x, t[1] - z) < r); let n = 0;
  for (const r of CITY.roads) for (const s of [-1, 1] as const) { let run = 6; for (let i = 0; i + 1 < r.p.length; i++) { const [a, c] = [r.p[i], r.p[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L; for (let u = 0; u < L; u += .5) { if ((run += .5) < 9.5) continue; const x = a[0] + dx * u - dz * s * (r.h + .75), z = a[1] + dz * u + dx * s * (r.h + .75); if (Math.abs(x + 278) < 6 && Math.abs(z - 400) < 9) continue; /* under the school's footbridge */ if (!inPlay(x, z, 2) || Math.abs(x) < 38 && z > -56 && z < 24) continue; if (!onWalk(x, z) || !onWalk(x - dz * s, z + dx * s) || !onWalk(x + dx * 2, z + dz * 2) || !onWalk(x - dx * 2, z - dz * 2) || CITY.blocks.some(k => k.k !== 'block' && within(k.all[0][0], x, z)) || taken(x, z, 7.5) || CROSSINGS.some(([p, q]) => seg([x, z], p, q) < 3)) continue; run = 0; if (n++ % 2) CITY_TREES.push([x, z]); else CITY_LAMPS.push([x, z, 1, Math.atan2(dz * s, -dx * s)]); } } }
}
