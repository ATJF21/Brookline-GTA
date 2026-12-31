import * as THREE from 'three';
import { RAPIER, FIXED, ALL } from '../core/physics';
/**
 * Finds things to climb by feeling the shape of the world with rays. It never looks anything up: every ledge, gutter, rail,
 * pipe and ladder below is recognised only from where rays hit.
 */
export interface Ledge { edge: THREE.Vector3; /** Level direction from the climber into the ledge. */ into: THREE.Vector3; y: number; dist: number; thick: number; }
export interface Spot { pos: THREE.Vector3; low: boolean; /** A gap to wriggle through, such as an open window. */ tight?: boolean; }
export interface Pole { x: number; z: number; into: THREE.Vector3; ladder: boolean; }
export const R = 0.27, STAND = 1.74, LOW = 0.98;
const UP = { x: 0, y: 1, z: 0 }, DOWN = { x: 0, y: -1, z: 0 }, Q0 = { x: 0, y: 0, z: 0, w: 1 };

export class Probe {
  constructor(private world: RAPIER.World, private self: () => RAPIER.Collider) {}
  ray(x: number, y: number, z: number, d: { x: number; y: number; z: number }, max: number, g = FIXED) { return this.world.castRayAndGetNormal(new RAPIER.Ray({ x, y, z }, d), max, true, undefined, g, this.self()); }
  /** Is there room for a body standing here? */
  clear(p: THREE.Vector3, h: number, r = R - .02) {
    return !this.world.intersectionWithShape({ x: p.x, y: p.y + .06 + (h - .06) / 2, z: p.z }, Q0, new RAPIER.Capsule(Math.max(.01, (h - .06) / 2 - r), r), undefined, ALL, this.self());
  }
  /** Tops of anything solid in front, lowest first. Heights are measured from `feet`. */
  ledges(feet: THREE.Vector3, dir: THREE.Vector3, reach: number, h0: number, h1: number): Ledge[] {
    const step = .05, n = Math.ceil((h1 - h0) / step) + 1, d: number[] = [], nrm: ({ x: number; y: number; z: number } | null)[] = [], out: Ledge[] = [];
    for (let i = 0; i <= n; i++) { const hit = this.ray(feet.x, feet.y + h0 + i * step, feet.z, dir, reach + .5); d.push(hit ? hit.timeOfImpact : Infinity); nrm.push(hit ? hit.normal : null); }
    for (let i = 0; i < n; i++) {
      if (d[i] > reach || d[i] < .005 || !(d[i + 1] > d[i] + .045)) continue;
      const w = nrm[i]!, nl = Math.hypot(w.x, w.z), into = nl > .5 ? new THREE.Vector3(-w.x / nl, 0, -w.z / nl) : dir.clone(); if (into.dot(dir) < .45) continue;
      const px = feet.x + dir.x * (d[i] + .025), pz = feet.z + dir.z * (d[i] + .025), y1 = feet.y + h0 + (i + 1) * step;
      const top = this.ray(px, y1, pz, DOWN, step + .04); if (!top || top.timeOfImpact === 0 || top.normal.y < .65) continue;
      const y = y1 - top.timeOfImpact, edge = new THREE.Vector3(feet.x + dir.x * d[i], y, feet.z + dir.z * d[i]);
      let thick = .05; for (; thick < 1; thick += .05) { const t = this.ray(edge.x + into.x * thick, y + .12 + thick * .5, edge.z + into.z * thick, DOWN, .24 + thick); if (!t || t.timeOfImpact === 0) break; }
      out.push({ edge, into, y, dist: d[i], thick });
    }
    return out;
  }
  /** Somewhere to end up standing on top of a ledge. */
  stand(l: Ledge): Spot | null {
    const narrow = l.thick < .3, k = narrow ? l.thick / 2 : R + .05, x = l.edge.x + l.into.x * k, z = l.edge.z + l.into.z * k;
    if (l.thick < .06) return null;
    const t = this.ray(x, l.y + .35, z, DOWN, .6); if (!t || t.timeOfImpact === 0) return null;
    const pos = new THREE.Vector3(x, l.y + .35 - t.timeOfImpact + .02, z);
    // On a slope the round foot of the body touches uphill first, so sit a little higher.
    const lift = t.normal.y < .99 ? R * (1 / Math.max(.65, t.normal.y) - 1) + .02 : 0; pos.y += lift;
    if (this.clear(pos, STAND)) return { pos, low: false }; if (this.clear(pos, LOW)) return { pos, low: true }; return null;
  }
  /** The far side of something thin, such as a fence or a railing. `drop` limits how far below the top it may land. */
  over(l: Ledge, drop: number): Spot | null {
    if (l.thick > .55) return null;
    const mid = l.edge.clone().addScaledVector(l.into, l.thick / 2); const tight = !this.clear(mid, LOW);
    if (tight) { if (l.thick < .15 || !this.ray(mid.x, l.y + .1, mid.z, UP, 1.1)) return null; // An open window: feel left and right for the middle of the gap, and go through there.
      const side = new THREE.Vector3(-l.into.z, 0, l.into.x), free: number[] = []; for (let s = -.44; s <= .441; s += .08) if (this.clear(mid.clone().addScaledVector(side, s), .56, .2)) free.push(s); if (!free.length) return null; l.edge.addScaledVector(side, (free[0] + free[free.length - 1]) / 2);
    }
    const p = l.edge.clone().addScaledVector(l.into, l.thick + R + .08), t = this.ray(p.x, l.y + .4, p.z, DOWN, drop + .4); if (!t || t.timeOfImpact === 0 || t.normal.y < .65) return null;
    p.y = l.y + .4 - t.timeOfImpact + .02; if (p.y > l.y + .3) return null;
    if (this.clear(p, STAND)) return { pos: p, low: false, tight }; if (this.clear(p, LOW)) return { pos: p, low: true, tight }; return null;
  }
  /** The outer edge of something overhead: a gutter, a deck, a porch roof. Tries the given directions in order. */
  overhang(feet: THREE.Vector3, dirs: THREE.Vector3[], reach: number, hang: number): { ledge: Ledge; hang: THREE.Vector3 } | null {
    const roof = this.ray(feet.x, feet.y + 1, feet.z, UP, reach - 1); if (!roof) return null; const hr = 1 + roof.timeOfImpact;
    for (const d of dirs) for (let s = .3; s <= 1.25; s += .08) {
      const x = feet.x + d.x * s, z = feet.z + d.z * s;
      if (this.ray(feet.x, feet.y + 1.2, feet.z, d, s) || this.ray(feet.x, feet.y + Math.min(hr - .1, 1.75), feet.z, d, s)) break;
      if (this.ray(x, feet.y + 1, z, UP, reach + .3)) continue;
      const out = new THREE.Vector3(x, feet.y, z).addScaledVector(d, .12), back = d.clone().negate();
      for (const l of this.ledges(out, back, .6, hr - .12, reach + .3)) { const h = this.hangPos(l, hang); if (this.clear(h, STAND, R - .05)) return { ledge: l, hang: h }; }
      break;
    }
    return null;
  }
  hangPos(l: Ledge, hang: number) { const p = l.edge.clone().addScaledVector(l.into, -(R + .05)); p.y = l.y - hang; return p; }
  /** A pipe, post, or ladder: something narrow that runs up past the hands. */
  pole(feet: THREE.Vector3, dir: THREE.Vector3, reach: number): Pole | null {
    const sx = -dir.z, sz = dir.x, N = 9, W = .06, prof = (h: number) => { const r: number[] = []; for (let i = -N; i <= N; i++) { const hit = this.ray(feet.x + sx * i * W, feet.y + h, feet.z + sz * i * W, dir, reach + .5); r.push(hit ? hit.timeOfImpact : Infinity); } return r; };
    const bump = (r: number[]) => { let best: { at: number; d: number } | null = null; for (let i = 1; i < r.length - 1; i++) { if (r[i] > reach) continue; let a = i, c = i; while (a > 0 && Math.abs(r[a - 1] - r[i]) < .035) a--; while (c < r.length - 1 && Math.abs(r[c + 1] - r[i]) < .035) c++; if (a === 0 || c === r.length - 1 || (c - a) * W > .22 || r[a - 1] < r[i] || r[c + 1] < r[i]) continue; const at = ((a + c) / 2 - N) * W; if (!best || Math.abs(at) < Math.abs(best.at)) best = { at, d: r[i] }; } return best; };
    const hs = [1.05, 1.3, 1.55, 1.8].map(h => bump(prof(h)));
    if (hs.every(b => b)) { const a = hs[0]!, spread = Math.max(...hs.map(b => Math.abs(b!.at - a.at))), dd = Math.max(...hs.map(b => Math.abs(b!.d - a.d))); if (spread < .1 && dd < .08) return { x: feet.x + dir.x * a.d + sx * a.at, z: feet.z + dir.z * a.d + sz * a.at, into: this.square(feet, dir, a.at, reach), ladder: false }; }
    // A ladder: from some point in front, looking up shows rung, gap, rung, gap.
    for (const i of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) { const x = feet.x + sx * i * W, z = feet.z + sz * i * W, rungs = this.rungs(x, feet.y, z, dir, reach); if (!rungs) continue;
      let a = i, c = i; while (a > -9 && this.rungs(feet.x + sx * (a - 1) * W, feet.y, feet.z + sz * (a - 1) * W, dir, reach)) a--; while (c < 9 && this.rungs(feet.x + sx * (c + 1) * W, feet.y, feet.z + sz * (c + 1) * W, dir, reach)) c++;
      const m = (a + c) / 2 * W; return { x: feet.x + dir.x * rungs + sx * m, z: feet.z + dir.z * rungs + sz * m, into: this.snap(dir), ladder: true }; }
    return null;
  }
  private rungs(x: number, y: number, z: number, dir: THREE.Vector3, reach: number) {
    const d: number[] = []; let d0 = Infinity; for (let h = .25; h < 2.15; h += .024) { const hit = this.ray(x, y + h, z, dir, reach); d.push(hit ? hit.timeOfImpact : Infinity); if (hit) d0 = Math.min(d0, hit.timeOfImpact); }
    let n = 0, was = false; for (const k of d) { const on = k < d0 + .05; if (on && !was) n++; was = on; } return isFinite(d0) && n >= 3 ? d0 : 0;
  }
  private snap(d: THREE.Vector3) { return Math.abs(d.x) > Math.abs(d.z) ? new THREE.Vector3(Math.sign(d.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(d.z)); }
  /** Face the wall behind a pipe squarely; with no wall, keep the way the climber came. */
  private square(feet: THREE.Vector3, dir: THREE.Vector3, at: number, reach: number) { for (const s of [.2, -.2]) { const h = this.ray(feet.x - dir.z * (at + s), feet.y + 1.2, feet.z + dir.x * (at + s), dir, reach + .4); if (h && Math.abs(h.normal.y) < .3) { const v = new THREE.Vector3(-h.normal.x, 0, -h.normal.z).normalize(); if (v.dot(dir) > .5) return v; } } return dir.clone(); }
  /** Is the pole or ladder still there at this height? */
  holds(p: Pole, x: number, y: number, z: number) { if (!p.ladder) return !!this.ray(x, y, z, p.into, .6); for (let o = -.17; o <= .17; o += .025) if (this.ray(x, y + o, z, p.into, .4)) return true; return false; }
}
