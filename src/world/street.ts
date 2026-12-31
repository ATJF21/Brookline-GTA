import * as THREE from 'three';
import { STREET, YARD, type FlatsSpec } from '../data/street';
import { HOUSE } from '../data/house';
import type { Builder } from './builder';
import { rail } from './house';


type V3 = [number, number, number];
export const rng = (seed: number) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

export function buildStreet(b: Builder) {
  const S = STREET, [X0, X1] = S.road.x, R = S.road.half, W = R + S.walk, L = S.lot;
  // Ground. One thick slab under everything, then the raised walks and yards on top.
  b.box('asphalt', X0 - 4, -1, -R, X1 + 4, 0, R);
  for (const s of [-1, 1]) {
    const c0 = Math.min(s * R, s * (R + .16)), c1 = Math.max(s * R, s * (R + .16));
    b.box('granite', X0 - 4, -.5, c0, X1 + 4, YARD, c1, { tint: 0xc8c6c2 });
    const w0 = Math.min(s * (R + .16), s * W), w1 = Math.max(s * (R + .16), s * W); b.box('sidewalk', X0 - 4, -.5, w0, X1 + 4, YARD, w1);
  }
  // Yards: strip in front of the flats, the house lot, and the walk to the steps.
  const g = (x0: number, z0: number, x1: number, z1: number, m: 'grass' | 'concrete' | 'asphalt' = 'grass', tint = 0xffffff) => b.box(m, x0, -.5, z0, x1, YARD, z1, { tint });
  g(X0, -8.6, L.x[0], -W); g(L.x[1], -8.6, X1, -W); g(X0, W, X1, 8.6);
  const hx = HOUSE.x, walk = [1.6, 3.1], drive = [5.5, 8.9];
  g(L.x[0] - .2, -36, hx[0], -W); g(hx[0], -9.35, walk[0], -W); g(walk[0], -9.35, walk[1], -W, 'concrete', 0xf2efe8); g(walk[1], -9.35, hx[1], -W); g(hx[0], -24.5, hx[1], -9.35);
  g(hx[1], -36, drive[0], -W); g(drive[0], -27, drive[1], -W, 'concrete', 0xb9b6b0); g(drive[1], -27, L.x[1] + .2, -W); g(hx[0], -36, hx[1], -24.5); g(drive[0], -36, L.x[1] + .2, -27, 'concrete', 0xa9a6a0);
  b.box('asphalt', X0 - 4, -.5, S.alley.z[0], X1 + 4, YARD - .02, S.alley.z[1], { tint: 0xbdb9b2 });
  // Ground seen beyond the block. Visual only.
  b.box('asphalt', -120, -.6, -110, 120, -.12, 90, { solid: false, faces: { px: null, nx: null, pz: null, nz: null, ny: null }, tint: 0x9a9894 });
  for (const f of S.flats) flats(b, f);
  for (const d of S.distance) distant(b, d.x, d.z, d.y);
  // Boards across the street and alley ends.
  for (const x of [X0, X1]) { boards(b, x, -4.5, 4.5, S.boards); boards(b, x, S.alley.z[0], S.alley.z[1], S.boards); for (const s of [-1, 1] as const) corner(b, x, s, S.boards); }
  // Back fence, with an open gap to the alley.
  fence(b, L.x[0] - .2, -7.6, L.back, 1.85); fence(b, -6.5, L.x[1] + .2, L.back, 1.85);
  shed(b); for (const [x, z, seed] of S.trees) tree(b, x, z, seed);
  for (const [x, z, s] of S.lamps) lamp(b, x, z, s);
  utility(b); hydrant(b, ...S.hydrant); fireEscape(b);
}

/** One window of the flats: the middle of its glass, and which way it faces. */
export interface FlatWindow { at: THREE.Vector3; axis: 'x' | 'z'; out: 1 | -1; w: number; h: number; storey: number; }
/** The windows along one side of a block of flats, by the same sums that draw them. */
export function flatWindows(f: FlatsSpec, axis: 'x' | 'z', at: number, out: 1 | -1, from: number, to: number): FlatWindow[] { const n = Math.max(1, Math.round((to - from) / 2.7)), step = (to - from) / n, L: FlatWindow[] = []; for (let s = 0; s < f.storeys; s++) for (let i = 0; i < n; i++) { const u = from + step * (i + .5), v = YARD + f.first + s * 3.05 + .75 + .825, d = at - .2 * out; L.push({ at: axis === 'x' ? new THREE.Vector3(u, v, d) : new THREE.Vector3(d, v, u), axis, out, w: 1.05, h: 1.65, storey: s }); } return L; }
function flats(b: Builder, f: FlatsSpec) {
  const [x0, x1] = f.x, [z0, z1] = f.z, sh = 3.05, top = YARD + f.first + f.storeys * sh + .25, tr = f.trim;
  b.solidBox(x0, -.5, z0, x1, top, z1);
  // A dark core, so daylight does not shine through the building from window to window.
  b.box('curtain', x0 + .3, 0, z0 + .3, x1 - .3, top - .1, z1 - .3, { solid: false, tint: 0x17191c });
  // Roof with a parapet.
  b.box('concrete', x0, top - .02, z0, x1, top + .001, z1, { solid: false, tint: 0x8a8783, faces: { px: null, nx: null, pz: null, nz: null, ny: null } });
  const p = .9, w = .3, P = (a: number, c: number, d: number, e: number) => { b.box(f.brick, a, top, c, d, top + p, e, { tint: f.tint }); b.box('granite', a - .05, top + p, c - .05, d + .05, top + p + .09, e + .05, { tint: tr }); };
  P(x0, z0, x1, z0 + w); P(x0, z1 - w, x1, z1); P(x0, z0 + w, x0 + w, z1 - w); P(x1 - w, z0 + w, x1, z1 - w);
  const side = (axis: 'x' | 'z', at: number, out: 1 | -1, from: number, to: number) => {
    const q = (u: number, v: number, d: number): V3 => axis === 'x' ? [u, v, at + d * out] : [at + d * out, v, u];
    const flip = axis === 'x' ? out > 0 : out < 0;
    const quad = (m: Parameters<Builder['poly']>[0], u0: number, u1: number, v0: number, v1: number, d: number, tint: number) => { const a = [q(u0, v0, d), q(u1, v0, d), q(u1, v1, d), q(u0, v1, d)]; b.poly(m, flip ? a : a.reverse(), tint); };
    const part = (m: 'granite' | 'paint', u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, tint = tr) => { const lo = Math.min(d0 * out, d1 * out), hi = Math.max(d0 * out, d1 * out); axis === 'x' ? b.box(m, u0, v0, at + lo, u1, v1, at + hi, { solid: false, tint }) : b.box(m, at + lo, v0, u0, at + hi, v1, u1, { solid: false, tint }); };
    const n = Math.max(1, Math.round((to - from) / 2.7)), step = (to - from) / n, ww = 1.05, wh = 1.65, rand = rng(Math.round(from * 7 + at * 13 + to));
    let v = -.3;
    for (let s = 0; s < f.storeys; s++) {
      const lo = YARD + f.first + s * sh + .75, hi = lo + wh; quad(f.brick, from, to, v, lo, 0, f.tint);
      let u = from;
      for (let i = 0; i < n; i++) {
        const c = from + step * (i + .5), a = c - ww / 2, e = c + ww / 2, r = .16; quad(f.brick, u, a, lo, hi, 0, f.tint); u = e;
        // Reveal, sash, glass, and a drawn blind or curtain behind it.
        const rv = (u0: number, v0: number, u1: number, v1: number) => { const a2 = [q(u0, v0, 0), q(u1, v1, 0), q(u1, v1, -r), q(u0, v0, -r)]; b.poly(f.brick, flip ? a2.reverse() : a2, f.tint); };
        rv(a, hi, a, lo); rv(e, lo, e, hi); rv(e, hi, a, hi);
        const mid = (lo + hi) / 2, fr = 0xe9e6dd; part('paint', a, a + .06, lo, hi, -r, -r + .06, fr); part('paint', e - .06, e, lo, hi, -r, -r + .06, fr); part('paint', a, e, hi - .07, hi, -r, -r + .06, fr); part('paint', a, e, lo, lo + .07, -r, -r + .06, fr); part('paint', a, e, mid - .03, mid + .03, -r, -r + .06, fr);
        const drop = [1, 1, .55, .8, .45][Math.floor(rand() * 5)], shade = [0xcfc6b2, 0xd9d5ca, 0xb9b2a3, 0xc6cbd0][Math.floor(rand() * 4)];
        quad('curtain', a, e, hi - wh * drop, hi, -r - .05, shade); if (drop < 1) quad('curtain', a, e, lo, hi - wh * drop, -r - .06, 0x23262a); quad('glass', a, e, lo, hi, -r + .02, 0xffffff);
        part('granite', a - .1, e + .1, lo - .13, lo, -r, .06); part('granite', a - .1, e + .1, hi, hi + .2, -.01, .025);
      }
      quad(f.brick, u, to, lo, hi, 0, f.tint); v = hi;
    }
    quad(f.brick, from, to, v, top, 0, f.tint);
    part('granite', from, to, YARD + f.first - .1, YARD + f.first + .12, 0, .05); part('granite', from, to, top - .35, top - .05, 0, .1); part('granite', from, to, -.3, YARD + .35, 0, .05);
  };
  side('x', z0, -1, x0, x1); side('x', z1, 1, x0, x1); side('z', x0, -1, z0, z1); side('z', x1, 1, z0, z1);
}

function distant(b: Builder, [x0, x1]: [number, number], [z0, z1]: [number, number], y: number) {
  b.box('brick', x0, -.2, z0, x1, y, z1, { solid: false, tint: 0xcabeb6, faces: { ny: null, py: 'concrete' }, tints: { py: 0x6a6764 } });
  const o = .06;
  for (let v = 2.4; v < y - 1.5; v += 3.05) {
    for (let x = x0 + 1.5; x < x1 - 1; x += 2.8) for (const [z, s] of [[z0, -1], [z1, 1]]) b.box('paint', x, v, Math.min(z, z + s * o), x + 1.05, v + 1.6, Math.max(z, z + s * o), { solid: false, tint: 0x565e66 });
    for (let z = z0 + 1.5; z < z1 - 1; z += 2.8) for (const [x, s] of [[x0, -1], [x1, 1]]) b.box('paint', Math.min(x, x + s * o), v, z, Math.max(x, x + s * o), v + 1.6, z + 1.05, { solid: false, tint: 0x565e66 });
  }
}
function boards(b: Builder, x: number, z0: number, z1: number, h: number) {
  const s = Math.sign(x); b.box('planks', x - .04, -.05, z0, x + .04, h, z1, { tint: 0x8fae96 }); b.solidBox(x + s * .04, h, z0, x + s * .5, h + 6, z1);
  for (let z = z0 + .1; z < z1; z += 1.2) b.box('planks', x + s * .04, 0, z, x + s * .13, h - .1, z + .09, { solid: false });
}
/** The way round the corner, for people on foot: through a gap in the boards, along the end of the flats, and out of sight. */
function corner(b: Builder, x: number, s: 1 | -1, h: number) {
  const o = Math.sign(x), box = (x0: number, z0: number, x1: number, z1: number) => { b.box('planks', Math.min(x0, x1), -.05, Math.min(z0, z1), Math.max(x0, x1), h, Math.max(z0, z1), { tint: 0x8fae96 }); b.solidBox(Math.min(x0, x1), h, Math.min(z0, z1), Math.max(x0, x1), h + 6, Math.max(z0, z1)); };
  b.box('sidewalk', Math.min(x, x + o * 8), -.5, Math.min(s * 4.3, s * 14), Math.max(x, x + o * 8), YARD - .004, Math.max(s * 4.3, s * 14), { tint: 0xe4e1da });
  box(x - o * .04, s * 7.02, x + o * .04, s * 8.62); box(x, s * 4.42, x + o * 2.9, s * 4.5); box(x + o * 2.9, s * 4.42, x + o * 2.98, s * 11); box(x + o * 2.9, s * 11, x + o * 8, s * 10.92); box(x, s * 13.9, x + o * 8, s * 13.98);
}
function fence(b: Builder, x0: number, x1: number, z: number, h: number) {
  const n = Math.round((x1 - x0) / .14), w = (x1 - x0) / n, r = rng(Math.round(x0 * 10));
  for (let i = 0; i < n; i++) { const k = .9 + r() * .2, c = Math.round(200 * k); b.box('planks', x0 + i * w + .004, YARD, z - .012, x0 + (i + 1) * w - .004, YARD + h - .06, z + .012, { solid: false, tint: (Math.min(255, c + 30) << 16) | (Math.min(255, c + 22) << 8) | Math.min(255, c + 8) }); }
  b.box('planks', x0, YARD + h - .06, z - .06, x1, YARD + h, z + .06, { solid: false }); for (const y of [.35, 1.4]) b.box('planks', x0, YARD + y, z - .05, x1, YARD + y + .09, z - .012, { solid: false });
  b.solidBox(x0, YARD - .1, z - .06, x1, YARD + h, z + .06);
  for (let x = x0; x <= x1 + .01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 2.4))) b.box('planks', x - .05, YARD, z - .1, x + .05, YARD + h + .06, z + .06, { thin: true });
}
/** An open cart shed at the back of the drive. It has no door, so nothing about it is locked away. */
function shed(b: Builder) {
  const { x: [x0, x1], z: [z0, z1], h: [h0, h1] } = STREET.shed, y = YARD, t = .1, c = HOUSE.siding, T = HOUSE.trim;
  const f = (a: number, d: number, e: number, g: number, top: number) => b.box('clapboard', a, y, d, e, y + top, g, { tint: c, faces: { ny: null } });
  f(x0, z0, x0 + t, z1, h0); f(x1 - t, z0, x1, z1, h0); f(x0 + t, z0, x1 - t, z0 + t, h0);
  for (const x of [x0, x1 - .16]) b.box('paint', x, y, z1 - .1, x + .16, y + h0, z1 + .03, { tint: T });
  b.box('paint', x0, y + h0 - .25, z1 - .1, x1, y + h0, z1 + .03, { tint: T });
  // Roof slopes up towards the back of the lot.
  const X0 = x0 - .15, X1 = x1 + .1, Z0 = z0 - .15, Z1 = z1 + .25, a = y + h0, d = y + h1, th = .14;
  b.poly('shingle', [[X0, a + th, Z1], [X1, a + th, Z1], [X1, d + th, Z0], [X0, d + th, Z0]]); b.poly('planks', [[X0, a, Z1], [X0, d, Z0], [X1, d, Z0], [X1, a, Z1]]);
  b.poly('paint', [[X0, a, Z1], [X1, a, Z1], [X1, a + th, Z1], [X0, a + th, Z1]], T); b.poly('paint', [[X1, d, Z0], [X0, d, Z0], [X0, d + th, Z0], [X1, d + th, Z0]], T);
  b.poly('paint', [[X0, d, Z0], [X0, a, Z1], [X0, a + th, Z1], [X0, d + th, Z0]], T); b.poly('paint', [[X1, a, Z1], [X1, d, Z0], [X1, d + th, Z0], [X1, a + th, Z1]], T);
  b.hull([[X0, a, Z1], [X1, a, Z1], [X0, a + th, Z1], [X1, a + th, Z1], [X0, d, Z0], [X1, d, Z0], [X0, d + th, Z0], [X1, d + th, Z0]]);
  for (const x of [x0, x1 - t]) { const p = [[x, z0], [x + t, z0], [x, z1], [x + t, z1]]; b.hull([...p.map(q => [q[0], a, q[1]] as V3), [x, d, z0], [x + t, d, z0]]); for (const [xx, fl] of [[x, 1], [x + t, 0]]) { const tri: V3[] = [[xx, a, z0], [xx, a, z1], [xx, d, z0]]; b.poly('clapboard', fl ? tri : tri.reverse(), c); } }
  b.box('clapboard', x0, a, z0, x1, d, z0 + t, { tint: c });
}
function tree(b: Builder, x: number, z: number, seed: number) {
  const r = rng(seed * 977), H = 3 + r() * .7, r0 = .17 + r() * .06; b.pole('bark', x, z, YARD - .1, H, r0 * 1.12, r0 * .82, 0xffffff, 10);
  b.box('grass', x - .6, YARD - .01, z - .55, x + .6, YARD + .006, z + .55, { solid: false, tint: 0x8d8576 });
  const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
    const e = p.clone().addScaledVector(d, len); b.tube('bark', p.toArray() as V3, e.toArray() as V3, rad, rad * .68, 0xffffff, depth > 3 ? 7 : depth > 1 ? 4 : 3); if (!depth) return;
    const n = depth > 3 ? 3 : r() < .45 ? 3 : 2, ph = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = ph + i * 6.28 / n + (r() - .5) * .7, tilt = i === 0 && depth < 4 ? .18 : .42 + r() * .35, side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); side.addScaledVector(d, -side.dot(d)).normalize();
      const nd = d.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(side, Math.sin(tilt)); nd.y += .12; nd.normalize(); grow(e, nd, len * (.68 + r() * .16), rad * (i === 0 ? .68 : .55), depth - 1);
    }
  };
  grow(new THREE.Vector3(x, H - .02, z), new THREE.Vector3((r() - .5) * .1, 1, (r() - .5) * .1).normalize(), 1.35, r0 * .82, 6);
}
function lamp(b: Builder, x: number, z: number, s: 1 | -1) {
  b.pole('iron', x, z, YARD, YARD + .5, .11, .09); b.pole('iron', x, z, YARD + .5, 6.4, .065, .05);
  for (let i = 0; i < 6; i++) { const a = i / 6 * 1.4, c = (i + 1) / 6 * 1.4, p = (t: number): V3 => [x, 6.4 + Math.sin(t) * .45, z + s * (1 - Math.cos(t)) * 1.3]; b.tube('iron', p(a), p(c), .035, .032); }
  b.box('iron', x - .13, 6.78, z + s * 1.35 - .3, x + .13, 6.9, z + s * 1.35 + .3, { solid: false }); b.box('paint', x - .09, 6.76, z + s * 1.35 - .24, x + .09, 6.78, z + s * 1.35 + .24, { solid: false, tint: 0xf3ead2 });
}
function utility(b: Builder) {
  const H = 9.4, ps = STREET.poles;
  for (const [x, z] of ps) { b.pole('bark', x, z, -.2, H, .16, .11, 0xa08e80, 12); b.box('planks', x - .06, H - .7, z - 1.1, x + .06, H - .58, z + 1.1, { solid: false, tint: 0x8a7c70 }); for (const d of [-1, -.4, .4, 1]) b.tube('iron', [x, H - .58, z + d], [x, H - .42, z + d], .03, .03); }
  b.pole('iron', ps[0][0] + .34, ps[0][1], H - 1.9, H - 1.0, .2, .2, 0x9a9c9e, 14, false);
  const wire = (a: V3, c: V3, sag: number, r = .012) => { let p = a; for (let i = 1; i <= 14; i++) { const t = i / 14, q: V3 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(Math.PI * t) * sag, a[2] + (c[2] - a[2]) * t]; b.tube('iron', p, q, r, r, 0xffffff, 3); p = q; } };
  for (const d of [-1, -.4, .4, 1]) { const y = H - .42; wire([ps[0][0], y, ps[0][1] + d], [ps[1][0], y, ps[1][1] + d], .6); wire([-70, y, ps[0][1] + d], [ps[0][0], y, ps[0][1] + d], .9); wire([ps[1][0], y, ps[1][1] + d], [70, y, ps[1][1] + d], .9); }
  wire([ps[0][0], 6.9, ps[0][1]], [ps[1][0], 6.9, ps[1][1]], .5, .025); wire([ps[0][0], 7.6, ps[0][1]], [HOUSE.x[0] - .02, 6.1, HOUSE.z[1] - 1.2], .35);
}
function hydrant(b: Builder, x: number, z: number) {
  const y = YARD, c = 0xa8261d, k = 0xd9d4c8;
  b.pole('paint', x, z, y, y + .06, .17, .17, c, 14, false); b.pole('paint', x, z, y + .06, y + .55, .115, .105, c, 14, false); b.pole('paint', x, z, y + .55, y + .6, .145, .145, c, 14, false); b.pole('paint', x, z, y + .6, y + .72, .12, .05, k, 14, false); b.pole('paint', x, z, y + .72, y + .78, .03, .03, k, 6, false);
  for (const [dx, dz, r, l] of [[1, 0, .05, .2], [-1, 0, .05, .2], [0, 1, .07, .22]]) b.tube('paint', [x, y + .42, z], [x + dx * l, y + .42, z + dz * l], r, r, k, 10);
  b.solidBox(x - .14, y, z - .14, x + .14, y + .74, z + .14);
}
/** Iron fire escape on the alley side of the west flats: ladders, landings, and a last ladder over the parapet. */
function fireEscape(b: Builder) {
  const f = STREET.flats.find(q => q.id === STREET.fireEscape.flats)!, X = STREET.fireEscape.x, wall = f.z[0], d = 1.15, sh = 3.05, L = 4.6, notch = 1, lv = [0, 1, 2].map(i => YARD + f.first + (i + 1) * sh + .1), I = { tint: 0xffffff };
  const ladder = (x: number, y0: number, y1: number) => { // Climbed facing along the wall.
    const z = wall - d / 2; for (const s of [-1, 1]) b.box('iron', x - .025, y0, z + s * .22 - .015, x + .025, y1, z + s * .22 + .015, { ...I, thin: true });
    for (let y = y0 + .15; y < y1 - .02; y += .3) b.box('iron', x - .014, y - .014, z - .22, x + .014, y + .014, z + .22, { ...I, thin: true });
  };
  lv.forEach((y, i) => {
    const odd = i % 2 === 0, a = odd ? X + notch : X, c = odd ? X + L : X + L - notch; // each landing stops short where the ladder to it comes up
    b.box('iron', a, y - .05, wall - d, c, y, wall, I); b.box('iron', a, y - .14, wall - d, c, y - .05, wall - d + .05, { ...I, solid: false });
    rail(b, 'x', wall - d + .04, a, c, y, .95, 0xffffff, 'iron'); if (odd) rail(b, 'z', c - .04, wall - d + .08, wall, y, .95, 0xffffff, 'iron'); else rail(b, 'z', a + .04, wall - d + .08, wall, y, .95, 0xffffff, 'iron');
    for (const x of [a + .1, c - .1]) b.tube('iron', [x, y - .06, wall - d + .1], [x, y - .95, wall], .02, .02);
    ladder(odd ? a - .05 : c + .05, i === 0 ? 1.0 : lv[i - 1] + .1, y - .02);
  });
  // Last ladder, flat on the wall, up over the parapet.
  const top = YARD + f.first + f.storeys * sh + .25 + .99, x = X + 2.6, y0 = lv[2] + .15, z = wall - .16;
  for (const s of [-1, 1]) b.box('iron', x + s * .22 - .015, y0, z - .025, x + s * .22 + .015, top, z + .025, { ...I, thin: true });
  for (let y = y0 + .15; y < top - .05; y += .3) b.box('iron', x - .22, y - .014, z - .014, x + .22, y + .014, z + .014, { ...I, thin: true });
}

/** Fallen leaves on yards, gutters, and walks. */
export function scatterLeaves(scene: THREE.Scene) {
  const r = rng(42), N = 2600, geo = new THREE.PlaneGeometry(.075, .095, 2, 1), p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) * .35); geo.rotateX(-Math.PI / 2); geo.computeVertexNormals();
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }), im = new THREE.InstancedMesh(geo, m, N), o = new THREE.Object3D(), c = new THREE.Color(), cols = [0x8a5a2b, 0x9c6b2f, 0x6b4526, 0xa9812f, 0x7d3b22, 0x5c4a33];
  let i = 0; while (i < N) {
    let x = -34 + r() * 68, z: number, y = YARD; const k = r();
    if (k < .4) { const s = r() < .5 ? -1 : 1; z = s * (4.3 - Math.pow(r(), 2.2) * 1.6); y = 0; } else if (k < .62) { z = (r() < .5 ? -1 : 1) * (4.5 + r() * 4); } else { x = -9.4 + r() * 18.8; z = -36 + r() * 29; }
    if (x > -4.6 && x < 4.6 && z < -7.9 && z > -26.9) continue; if (x > 5.3 && z < -26.8 && z > -33) continue; if (Math.abs(z) > 8.5 && (x < -9.7 || x > 9.7 || z > 0)) continue;
    o.position.set(x, y + .012 + r() * .01, z); o.rotation.set((r() - .5) * .5, r() * 6.28, (r() - .5) * .5); o.scale.setScalar(.7 + r() * .7); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(cols[Math.floor(r() * 6)]).multiplyScalar(.7 + r() * .5)); i++;
  }
  im.receiveShadow = true; scene.add(im);
}
