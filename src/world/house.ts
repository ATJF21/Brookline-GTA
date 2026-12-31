import type { HouseSpec, Opening, WallSpec } from '../data/house';
import { PAINT } from '../data/house';
import type { Builder } from './builder';
import type { MatKey } from './materials';
import { Door } from './door';
import type { Windows } from './window';

type V3 = [number, number, number];
/** Builds a house from its data: walls with real openings, floors, stairs, porches, roof, trim, and working doors. */
export function buildHouse(b: Builder, h: HouseSpec, yard: number, doors: Door[], wins: Windows) {
  const [X0, X1] = h.x, [Z0, Z1] = h.z, F = h.floors.map(f => ({ y: f.y + yard, ceil: f.ceil + yard })), eave = h.eave + yard;
  // Foundation, slightly inside the walls so the siding overhangs it.
  b.box('granite', X0 + .02, yard - .3, Z0 + .02, X1 - .02, F[0].y - .02, Z1 - .02, { tint: 0xb9b4aa });
  // Floors. The upstairs floor leaves out the stairwell.
  const st = h.stairs, hole = { x: [st.x[0], st.x[1]], z: [st.z1, st.z0] };
  for (const r of h.rooms) {
    const y = F[r.floor].y, slab = r.floor === 0 ? .02 : F[1].y - F[0].ceil;
    const rects: number[][] = [];
    if (r.id === 'landing') rects.push([r.x[0], r.z[0], r.x[1], hole.z[0]], [r.x[0], hole.z[0], hole.x[0], hole.z[1]], [r.x[0], hole.z[1], r.x[1], r.z[1]]);
    else rects.push([r.x[0], r.z[0], r.x[1], r.z[1]]);
    for (const [x0, z0, x1, z1] of rects) b.box(r.surface, x0, y - slab, z0, x1, y, z1, { faces: { ny: 'plaster', px: 'paintIn', nx: 'paintIn', pz: 'paintIn', nz: 'paintIn' }, tints: { ny: PAINT.white, px: PAINT.trim, nx: PAINT.trim, pz: PAINT.trim, nz: PAINT.trim } });
  }
  b.box('plaster', X0 + .1, F[1].ceil, Z0 + .1, X1 - .1, F[1].ceil + .06, Z1 - .1, { tint: PAINT.white });
  for (const w of h.walls) wall(b, h, w, yard, doors, wins);
  // Corner boards, the belt between floors, and the frieze under the eave.
  const t = .025, cb = .14, T = { solid: false, tint: h.trim };
  for (const [x, sx] of [[X0, -1], [X1, 1]]) for (const [z, sz] of [[Z0, -1], [Z1, 1]]) {
    b.box('paint', Math.min(x + sx * t, x - sx * cb), F[0].y - .05, Math.min(z, z + sz * t), Math.max(x + sx * t, x - sx * cb), eave, Math.max(z, z + sz * t), T);
    b.box('paint', Math.min(x, x + sx * t), F[0].y - .05, Math.min(z, z - sz * cb), Math.max(x, x + sx * t), eave, Math.max(z, z - sz * cb), T);
  }
  for (const [y0, y1, p] of [[F[0].y - .16, F[0].y + .02, .035], [F[1].y - .2, F[1].y - .02, .03], [eave - .22, eave, .03]]) {
    b.box('paint', X0 - p, y0, Z1, X1 + p, y1, Z1 + p, T); b.box('paint', X0 - p, y0, Z0 - p, X1 + p, y1, Z0, T);
    b.box('paint', X0 - p, y0, Z0, X0, y1, Z1, T); b.box('paint', X1, y0, Z0, X1 + p, y1, Z1, T);
  }
  stairs(b, 'z', st.x[0], st.x[1], st.z0, st.z1, F[0].y, F[1].y, st.steps, 'floorWood', 'paintIn', PAINT.trim);
  // Rail around the stairwell: along the open side and across the front.
  rail(b, 'z', st.x[0] - .04, st.z1 + .1, st.z0, F[1].y, .95, PAINT.trim, 'paintIn'); rail(b, 'x', st.z0 + .04, st.x[0] - .04, st.x[1], F[1].y, .95, PAINT.trim, 'paintIn');
  // Rail beside the flight itself.
  for (let i = 1; i < st.steps; i++) {
    const z = st.z0 + (st.z1 - st.z0) * (i - .5) / st.steps, y = F[0].y + (F[1].y - F[0].y) * i / st.steps, top = y + .88;
    if (top < F[0].ceil - .02) b.box('paintIn', st.x[0] + .01, y, z - .016, st.x[0] + .042, top, z + .016, { tint: PAINT.trim, solid: false });
  }
  const rise = (F[1].y - F[0].y) / (st.z1 - st.z0), zr = (y: number) => st.z0 + (y - F[0].y) / rise;
  const yTop = F[0].ceil - .05, za = st.z0, zb = zr(yTop - .95), ya = F[0].y + .95 + .1;
  railBar(b, 'paintIn', st.x[0] + .026, ya, za, yTop, zb, 0x5b3a26);
  b.hull([[st.x[0], F[0].y, za], [st.x[0] + .05, F[0].y, za], [st.x[0], ya, za], [st.x[0] + .05, ya, za], [st.x[0], yTop, zb], [st.x[0] + .05, yTop, zb], [st.x[0], yTop - .95, zb], [st.x[0] + .05, yTop - .95, zb]], true);
  b.box('paintIn', st.x[0] - .03, F[0].y, st.z0 - .02, st.x[0] + .08, F[0].y + 1.12, st.z0 + .09, { tint: PAINT.trim, thin: true });
  porches(b, h, yard); roof(b, h, yard);
  // Rain pipes from the eave to the ground, on the west side at the back and the east side at the front.
  for (const [x, z] of [[X0 - .1, Z0 + .45], [X1 + .1, Z1 - .5]]) {
    b.pole('paint', x, z, yard, eave - .02, .05, .05, h.trim, 10);
    for (const y of [yard + 1.4, yard + 3.2, yard + 5]) b.box('paint', x - .07, y, z - .06, x + .07, y + .04, z + .06, { solid: false, tint: h.trim });
  }
}

export interface WallStyle { id: string; floors: { y: number; ceil: number }[]; eave: number; wall: number; partition: number; siding: number; trim: number; skin?: MatKey; }
export function wall(b: Builder, h: WallStyle, w: WallSpec, yard: number, doors: Door[], wins: Windows) {
  const f = h.floors[w.floor], y0 = f.y + yard - (w.outside ? .05 : 0), top = w.top !== undefined ? w.top + yard : w.outside ? (w.floor === 0 ? h.floors[1].y - .05 : h.eave) + yard : f.ceil + yard, fy = f.y + yard;
  const t = (w.outside ? h.wall : h.partition) / 2, plus: MatKey = w.outside === 1 ? h.skin ?? 'clapboard' : 'plaster', minus: MatKey = w.outside === -1 ? h.skin ?? 'clapboard' : 'plaster';
  const tp = w.outside === 1 ? h.siding : w.paint![0], tm = w.outside === -1 ? h.siding : w.paint![1];
  const piece = (u0: number, u1: number, v0: number, v1: number, mid = false) => {
    if (w.axis === 'x') b.box('paintIn', u0, v0, w.at - t, u1, v1, w.at + t, { tint: PAINT.trim, faces: { pz: plus, nz: minus, ...(mid ? { px: null, nx: null } : ends(u0, u1, 'nx', 'px')) }, tints: { pz: tp, nz: tm } });
    else b.box('paintIn', w.at - t, v0, u0, w.at + t, v1, u1, { tint: PAINT.trim, faces: { px: plus, nx: minus, ...(mid ? { pz: null, nz: null } : ends(u0, u1, 'nz', 'pz')) }, tints: { px: tp, nx: tm } });
  };
  // Ends of wall pieces are drawn only where they show: free ends, and the sides of openings (below).
  function ends(u0: number, u1: number, lo: 'nx' | 'nz', hi: 'px' | 'pz') { return { ...(u0 > w.from + 1e-3 ? { [lo]: null } : {}), ...(u1 < w.to - 1e-3 ? { [hi]: null } : {}) }; }
  /** A box given along the wall (u), up (v), and out from the wall centre (d). */
  const part = (mat: MatKey, u0: number, u1: number, v0: number, v1: number, d0: number, d1: number, tint: number, solid = false) => {
    if (w.axis === 'x') b.box(mat, u0, v0, w.at + d0, u1, v1, w.at + d1, { tint, solid }); else b.box(mat, w.at + d0, v0, u0, w.at + d1, v1, u1, { tint, solid });
  };
  const ops = [...(w.openings ?? [])].sort((a, c) => a.at - c.at), dims = (o: Opening) => {
    const lo = o.kind === 'window' ? fy + (o.sill ?? .7) : fy, hi = o.kind === 'window' ? lo + (o.h ?? 1.55) : fy + (o.h ?? 2.08); return { a: o.at - o.w / 2, c: o.at + o.w / 2, lo, hi };
  };
  let u = w.from;
  const base = (a: number, c: number) => { for (const s of [1, -1] as const) if (w.outside !== s && c - a > .03) part('paintIn', a, c, fy, fy + .14, s > 0 ? t : -t - .018, s > 0 ? t + .018 : -t, PAINT.trim); };
  for (const o of ops) {
    const { a, c, lo, hi } = dims(o);
    piece(u, a, y0, top); piece(a, c, hi, top, true); if (lo > y0) piece(a, c, y0, lo, true);
    part('paintIn', a - .003, a, lo, hi, -t, t, PAINT.trim); part('paintIn', c, c + .003, lo, hi, -t, t, PAINT.trim);
    if (o.kind === 'window') base(u, c); else base(u, a - .09);
    u = c;
    // Casing on both sides.
    for (const s of [1, -1] as const) {
      const out = w.outside === s, mat: MatKey = out ? 'paint' : 'paintIn', tint = out ? h.trim : PAINT.trim, d0 = s > 0 ? t : -t - .025, d1 = s > 0 ? t + .025 : -t;
      part(mat, a - .1, a, lo, hi, d0, d1, tint); part(mat, c, c + .1, lo, hi, d0, d1, tint); part(mat, a - .13, c + .13, hi, hi + .13, d0 * 1.0, d1, tint);
      if (o.kind === 'window') part(mat, a - .14, c + .14, lo - .05, lo, s > 0 ? t : -t - .07, s > 0 ? t + .07 : -t, tint);
    }
    if (o.kind === 'window') {
      const mid = o.fixed ? lo + (hi - lo) * .78 : (lo + hi) / 2, q = .05, tr = h.trim; // the frame and the fixed upper sash; the lower sash and all glass belong to Windows
      part('paint', a, a + .015, lo, hi, -.06, .06, tr); part('paint', c - .015, c, lo, hi, -.06, .06, tr); part('paint', a, c, lo, lo + .015, -.06, .06, tr);
      const s = w.outside ?? 1, d0 = Math.min(.004 * s, .04 * s), d1 = Math.max(.004 * s, .04 * s); part('paint', a, a + q, mid, hi, d0, d1, tr); part('paint', c - q, c, mid, hi, d0, d1, tr); part('paint', a, c, hi - q, hi, d0, d1, tr); part('paint', a, c, mid - .03, mid + .02, d0, d1, tr); part('paint', o.at - .012, o.at + .012, mid, hi, d0, d1, tr);
      wins.add({ id: `${h.id}.w${wins.all.length + 1}`, axis: w.axis, wall: w.at, a, c, lo, hi, out: s, latched: !o.loose, fixed: o.fixed, mid });
    }
    if (o.kind === 'door') doors.push(new Door(b, { id: `${h.id}.${o.id}`, axis: w.axis, wall: w.at, at: o.at, w: o.w, y0: fy, y1: hi, hinge: o.hinge, swing: o.swing, color: o.color, panes: !!o.front, out: w.outside, locked: !!o.locked }));
  }
  piece(u, w.to, y0, top); base(u, w.to);
}

/** A straight flight rising from z0 to z1. Feet follow a smooth slope just under the step edges. */
export function stairs(b: Builder, _axis: 'z', x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, n: number, tread: MatKey, riser: MatKey, tint: number) {
  const dz = (z1 - z0) / n, dy = (y1 - y0) / n, s = Math.sign(dz);
  for (let i = 0; i < n; i++) {
    const a = z0 + dz * i, c = z1, y = y0 + dy * (i + 1);
    b.box(riser, x0, y - dy, Math.min(a, c), x1, y, Math.max(a, c), { tint, solid: false });
    b.box(tread, x0 - .012, y - .03, Math.min(a - s * .025, a + dz), x1 + .012, y + .001, Math.max(a - s * .025, a + dz), { solid: false });
  }
  const lip = dy * .55; // the slope starts at a low lip and meets the top step exactly
  b.hull([[x0, y0, z0], [x1, y0, z0], [x0, y0 + lip, z0], [x1, y0 + lip, z0], [x0, y1, z1], [x1, y1, z1], [x0, y0, z1], [x1, y0, z1]]);
}

/** A railing: top bar, bottom bar and balusters, with one thin solid panel to match. */
export function rail(b: Builder, axis: 'x' | 'z', at: number, from: number, to: number, y: number, height: number, tint: number, mat: MatKey = 'paint') {
  const put = (u0: number, u1: number, v0: number, v1: number, d: number) => axis === 'x' ? b.box(mat, u0, v0, at - d, u1, v1, at + d, { tint, solid: false }) : b.box(mat, at - d, v0, u0, at + d, v1, u1, { tint, solid: false });
  put(from, to, y + height - .06, y + height, .045); put(from, to, y + .08, y + .13, .025);
  const n = Math.max(1, Math.round((to - from) / .125));
  for (let i = 0; i < n; i++) { const u = from + (to - from) * (i + .5) / n; put(u - .016, u + .016, y + .13, y + height - .06, .016); }
  if (axis === 'x') b.solidBox(from, y + .02, at - .045, to, y + height, at + .045, true); else b.solidBox(at - .045, y + .02, from, at + .045, y + height, to, true);
}
function railBar(b: Builder, mat: MatKey, x: number, ya: number, za: number, yb: number, zb: number, tint: number) {
  const w = .03, t = .05;
  const A: V3[] = [[x - w, ya - t, za], [x + w, ya - t, za], [x + w, ya, za], [x - w, ya, za]], C: V3[] = [[x - w, yb - t, zb], [x + w, yb - t, zb], [x + w, yb, zb], [x - w, yb, zb]];
  b.poly(mat, A, tint); b.poly(mat, [C[1], C[0], C[3], C[2]], tint);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.poly(mat, [A[j], A[i], C[i], C[j]], tint); }
}

function porches(b: Builder, h: HouseSpec, yard: number) {
  const [X0, X1] = h.x, z0 = h.z[1], z1 = z0 + 2.15, T = h.trim, f0 = h.floors[0].y + yard - .03, f1 = h.floors[1].y + yard - .03, top = h.eave + yard - .16;
  const posts = [X0 + .16, -1.3, 1.42, 3.28, X1 - .16], zp = z1 - .16, stepX: [number, number] = [1.55, 3.15];
  // Lower deck on brick piers, with a dark crawl space closed by lattice boards.
  b.box('deck', X0, f0 - .06, z0, X1, f0, z1); b.box('paint', X0 + .03, f0 - .26, z0, X1 - .03, f0 - .06, z1 - .04, { tint: T });
  b.box('planks', X0 + .08, yard - .05, z0, X1 - .08, f0 - .26, z1 - .1, { tint: 0x6f6a62 });
  for (const x of posts) b.box('brick', x - .17, yard - .05, zp - .17, x + .17, f0 - .26, zp + .13);
  stairs(b, 'z', stepX[0], stepX[1], z1 + 1.35, z1, yard, f0, 5, 'deck', 'paint', T);
  for (const x of [stepX[0] + .04, stepX[1] - .04]) {
    b.box('paint', x - .05, yard, z1 + 1.2, x + .05, yard + 1.02, z1 + 1.3, { tint: T, thin: true });
    railBar(b, 'paint', x, yard + 1.0, z1 + 1.25, f0 + .93, z1 - .12, T);
    for (let i = 0; i < 5; i++) { const z = z1 + .15 + i * .22, k = (z1 + 1.25 - z) / 1.37, y = yard + 1.0 + (f0 + .93 - yard - 1.0) * k - .05; b.box('paint', x - .016, y - .93, z - .016, x + .016, y, z + .016, { tint: T, solid: false }); }
    b.hull([[x - .03, yard, z1 + 1.3], [x + .03, yard, z1 + 1.3], [x - .03, yard + 1, z1 + 1.3], [x + .03, yard + 1, z1 + 1.3], [x - .03, f0 + .93, z1 - .1], [x + .03, f0 + .93, z1 - .1], [x - .03, yard, z1 - .1], [x + .03, yard, z1 - .1]], true);
  }
  // Upper deck and porch roof.
  b.box('deck', X0 - .03, f1 - .06, z0, X1 + .03, f1, z1 + .03); b.box('paint', X0, f1 - .3, z0, X1, f1 - .06, z1, { tint: T });
  b.box('paint', X0, top - .24, z0, X1, top, z1, { tint: T });
  b.box('shingle', X0 - .22, top, z0 - .05, X1 + .22, top + .1, z1 + .25, { faces: { px: 'paint', nx: 'paint', pz: 'paint', nz: 'paint', ny: 'paint' }, tints: { px: T, nx: T, pz: T, nz: T, ny: T } });
  for (const [y0, y1] of [[f0, f1 - .3], [f1, top - .24]]) for (const x of posts) {
    b.box('paint', x - .075, y0, zp - .075, x + .075, y1, zp + .075, { tint: T, thin: true });
    b.box('paint', x - .11, y0, zp - .11, x + .11, y0 + .12, zp + .11, { tint: T, solid: false }); b.box('paint', x - .11, y1 - .1, zp - .11, x + .11, y1, zp + .11, { tint: T, solid: false });
  }
  for (const [y, skip] of [[f0, 2], [f1, -1]]) {
    for (let i = 0; i < posts.length - 1; i++) if (i !== skip) rail(b, 'x', zp, posts[i] + .075, posts[i + 1] - .075, y, .95, T);
    rail(b, 'z', posts[0], z0, zp - .075, y, .95, T); rail(b, 'z', posts[4], z0, zp - .075, y, .95, T);
  }
  // Back stoop off the kitchen.
  const bz = h.z[0], bx: [number, number] = [-3.7, -2.1];
  b.box('deck', bx[0], f0 - .06, bz - 1.3, bx[1], f0, bz); b.box('planks', bx[0] + .04, yard - .05, bz - 1.26, bx[1] - .04, f0 - .06, bz, { tint: 0x8a857b });
  stairs(b, 'z', bx[0] + .1, bx[1] - .1, bz - 1.3 - 1.35, bz - 1.3, yard, f0, 5, 'deck', 'paint', T);
  rail(b, 'z', bx[0] + .05, bz - 1.3, bz, f0, .95, T); rail(b, 'z', bx[1] - .05, bz - 1.3, bz, f0, .95, T);
}

function roof(b: Builder, h: HouseSpec, yard: number) {
  const o = h.overhang, x0 = h.x[0] - o, x1 = h.x[1] + o, z0 = h.z[0] - o, z1 = h.z[1] + o, y0 = h.eave + yard, y1 = y0 + .16, half = (x1 - x0) / 2, ry = y1 + half * h.pitch, cx = (x0 + x1) / 2;
  const R0: V3 = [cx, ry, z0 + half], R1: V3 = [cx, ry, z1 - half], a: V3 = [x0, y1, z0], c: V3 = [x1, y1, z0], d: V3 = [x1, y1, z1], e: V3 = [x0, y1, z1], k = Math.hypot(1, h.pitch), up = (nx: number, nz: number): V3 => [nx / k, h.pitch / k, nz / k];
  b.poly('shingle', [e, d, R1], 0xffffff, [1, 0, 0], up(0, -1)); b.poly('shingle', [c, a, R0], 0xffffff, [1, 0, 0], up(0, 1));
  b.poly('shingle', [d, c, R0, R1], 0xffffff, [0, 0, 1], up(-1, 0)); b.poly('shingle', [a, e, R1, R0], 0xffffff, [0, 0, 1], up(1, 0));
  b.box('paint', x0, y0, z0, x1, y1, z1, { tint: h.trim, solid: false, faces: { py: null } });
  const base = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([x, z]) => [[x, y0, z], [x, y1, z]] as V3[]);
  b.hull([...base, R0, R1]);
  // Ridge cap and chimney.
  b.box('shingle', cx - .1, ry - .03, R0[2], cx + .1, ry + .03, R1[2], { solid: false });
  b.box('brick', .7, y1, -20.4, 1.5, ry + 1.15, -19.5); b.box('granite', .64, ry + 1.15, -20.46, 1.56, ry + 1.25, -19.44, { tint: 0xc9c3b8 });
}
