import type { Builder } from './builder';
import { Door } from './door';
import { CITY_LAMPS, OPEN, type City } from './city';
import { YARD_LOT as Y } from '../data/ban';

const K = .15, H = 2.35;
OPEN.push([Y.x[0] + .4, Y.z[0] + .4, Y.x[1] - .4, Y.z[1] + 1.4]);
for (const [x, z] of Y.lamps) CITY_LAMPS.push([x, z, 1, z > 70 ? -2.4 : .8]);
/** Carmody's yard: a board fence, a pair of gates, painted bays, and a box to put your money in. */
export function buildYard(city: City, doors: Door[]) {
  const [x0, x1] = Y.x, [z0, z1] = Y.z, b: Builder = city.at(50, 70), g0 = Y.gate.at - Y.gate.w / 2, g1 = Y.gate.at + Y.gate.w / 2, tone = 0x8b8475, post = 0x5c564b;
  b.box('asphalt', x0, K - .1, z0, x1, K + .012, z1, { solid: false, tint: 0xb4b0a9 });
  const run = (a: [number, number], c: [number, number]) => { const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / 2.4)), ax = Math.abs(c[0] - a[0]) > .1; b.box('planks', Math.min(a[0], c[0]) - (ax ? 0 : .025), K, Math.min(a[1], c[1]) - (ax ? .025 : 0), Math.max(a[0], c[0]) + (ax ? 0 : .025), K + H, Math.max(a[1], c[1]) + (ax ? .025 : 0), { tint: tone }); for (let i = 0; i <= n; i++) { const x = a[0] + (c[0] - a[0]) * i / n, z = a[1] + (c[1] - a[1]) * i / n; b.box('planks', x - .07, K, z - .07, x + .07, K + H + .1, z + .07, { tint: post }); } for (const y of [.45, 1.95]) b.box('planks', Math.min(a[0], c[0]) - (ax ? 0 : .06), K + y, Math.min(a[1], c[1]) - (ax ? .06 : 0), Math.max(a[0], c[0]) + (ax ? 0 : .06), K + y + .1, Math.max(a[1], c[1]) + (ax ? .06 : 0), { tint: post, solid: false }); };
  run([x0, z0], [x1, z0]); run([x0, z0], [x0, z1]); run([x1, z0], [x1, z1]); run([x0, z1], [g0 - .12, z1]); run([g1 + .12, z1], [x1, z1]);
  for (const x of [g0 - .12, g1 + .12]) b.box('planks', x - .12, K, z1 - .12, x + .12, K + 3.2, z1 + .12, { tint: post }); b.box('planks', g0 - .24, K + 3.2, z1 - .12, g1 + .24, K + 3.45, z1 + .12, { tint: post });
  city.signs.hang('Carmody & Daughters Towing', 3, [g0, K + 3.45, z1 + .13], [g1, K + 3.45, z1 + .13], .62, [0, 0, 1]); b.box('planks', g0 - .05, K + 3.45, z1 + .02, g1 + .05, K + 4.1, z1 + .12, { tint: 0x2b2b2e, solid: false });
  const leaf = (id: string, at: number, hinge: 1 | -1) => doors.push(new Door(b, { id, axis: 'x', wall: z1, at, w: Y.gate.w / 2, y0: K, y1: K + H - .1, hinge, swing: -1, color: 0x38473d, panes: false, out: 1, locked: true })); leaf('yard.gateL', Y.gate.at - Y.gate.w / 4, -1); leaf('yard.gateR', Y.gate.at + Y.gate.w / 4, 1);
  // Bays.
  for (const [x, z, a] of Y.slots) { const e = 2.75, w = 1.6; for (const s of [-1, 1]) if (a) b.box('line', x - e, K, z + s * w - .05, x + e, K + .016, z + s * w + .05, { solid: false, tint: 0xd8d4c4 }); else b.box('line', x + s * w - .05, K, z - e, x + s * w + .05, K + .016, z + e, { solid: false, tint: 0xd8d4c4 }); }
  // The money box, and what it says.
  const [bx, bz] = Y.box; b.box('paint', bx - .2, K + .95, bz - .1, bx + .2, K + 1.5, bz + .12, { tint: 0xc7862a }); b.box('iron', bx - .09, K + 1.36, bz + .12, bx + .09, K + 1.385, bz + .13, { solid: false, tint: 0x15171a }); b.box('planks', bx - .75, K + 1.6, bz + .02, bx + .75, K + 2.05, bz + .06, { tint: 0x7a1f1f, solid: false }); city.signs.hang('Pay here. No checks.', 1, [bx - .7, K + 1.66, bz + .065], [bx + .7, K + 1.66, bz + .065], .32, [0, 0, 1]);
  // The kerb is dropped where the trucks go over it.
  b.hull([[g0 + .2, -.05, 89.9], [g1 - .2, -.05, 89.9], [g0 + .2, .005, 91.2], [g1 - .2, .005, 91.2], [g0 + .2, K, 89.2], [g1 - .2, K, 89.2], [g0 + .2, -.05, 89.2], [g1 - .2, -.05, 89.2]]); b.poly('sidewalk', [[g0 + .2, .008, 91.2], [g1 - .2, .008, 91.2], [g1 - .2, K + .006, 89.1], [g0 + .2, K + .006, 89.1]]);
}
