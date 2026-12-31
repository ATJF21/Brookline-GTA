import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { MATS, material, glass, type MatKey, type MatDef } from './materials';

type V3 = [number, number, number];
class Batch { pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; }
export interface BoxOpts { tint?: number; solid?: boolean; thin?: boolean; faces?: Partial<Record<'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz', MatKey | null>>; tints?: Partial<Record<'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz', number>>; }
const FACES = [
  { k: 'px', n: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] }, { k: 'nx', n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
  { k: 'py', n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] }, { k: 'ny', n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { k: 'pz', n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] }, { k: 'nz', n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
] as const;
const tmp = new THREE.Color();

/** Turns world data into merged meshes and matching colliders. Nothing else in the game creates fixed colliders. */
export class Builder {
  private batches = new Map<MatKey | 'glass', Batch>();
  constructor(public physics: RAPIER.World, public scene: THREE.Scene) {}
  private batch(k: MatKey | 'glass') { let b = this.batches.get(k); if (!b) this.batches.set(k, b = new Batch()); return b; }

  /** A flat convex polygon, wound counter-clockwise seen from its front. */
  poly(mat: MatKey | 'glass', pts: V3[], tint = 0xffffff, uAxis?: V3, vAxis?: V3) {
    const b = this.batch(mat), base = b.pos.length / 3;
    const a = new THREE.Vector3(...pts[0]), n = new THREE.Vector3(...pts[1]).sub(a).cross(new THREE.Vector3(...pts[2]).sub(a)).normalize();
    const size = mat === 'glass' ? 1 : (MATS[mat] as MatDef).size ?? 1;
    if (!uAxis || !vAxis) {
      if (Math.abs(n.x) > 0.7) { uAxis = [0, 0, 1]; vAxis = [0, 1, 0]; } else if (Math.abs(n.y) > 0.7) { uAxis = [1, 0, 0]; vAxis = [0, 0, 1]; } else { uAxis = [1, 0, 0]; vAxis = [0, 1, 0]; }
    }
    tmp.set(tint);
    for (const p of pts) {
      b.pos.push(...p); b.nor.push(n.x, n.y, n.z); b.col.push(tmp.r, tmp.g, tmp.b);
      b.uv.push((p[0] * uAxis[0] + p[1] * uAxis[1] + p[2] * uAxis[2]) / size, (p[0] * vAxis[0] + p[1] * vAxis[1] + p[2] * vAxis[2]) / size);
    }
    for (let i = 2; i < pts.length; i++) b.idx.push(base, base + i - 1, base + i);
  }
  /** An axis-aligned box from min to max corner. Solid unless told otherwise. */
  box(mat: MatKey, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: BoxOpts = {}) {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    const lo = [x0, y0, z0], hi = [x1, y1, z1];
    for (const f of FACES) {
      const m = o.faces?.[f.k]; if (m === null) continue;
      this.poly(m ?? mat, f.c.map(c => c.map((v, i) => v ? hi[i] : lo[i]) as V3), o.tints?.[f.k] ?? o.tint);
    }
    if (o.solid !== false) this.solidBox(x0, y0, z0, x1, y1, z1, o.thin);
  }
  solidBox(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, thin = false) {
    this.physics.createCollider(RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setCollisionGroups(groups(thin ? G.THIN : G.WORLD)));
  }
  hull(pts: V3[], thin = false) {
    const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts.flat())); if (!d) throw new Error('bad hull');
    this.physics.createCollider(d.setCollisionGroups(groups(thin ? G.THIN : G.WORLD)));
  }
  /** A round upright pole: pipes, posts, trunks. */
  pole(mat: MatKey, x: number, z: number, y0: number, y1: number, r0: number, r1 = r0, tint = 0xffffff, sides = 10, solid = true) {
    this.tube(mat, [x, y0, z], [x, y1, z], r0, r1, tint, sides);
    if (solid) this.physics.createCollider(RAPIER.ColliderDesc.cylinder((y1 - y0) / 2, Math.max(r0, r1)).setTranslation(x, (y0 + y1) / 2, z).setCollisionGroups(groups(Math.max(r0, r1) > 0.2 ? G.WORLD : G.THIN)));
  }
  tube(mat: MatKey, a: V3, c: V3, r0: number, r1: number, tint = 0xffffff, sides = 6) {
    const b = this.batch(mat), A = new THREE.Vector3(...a), C = new THREE.Vector3(...c), d = C.clone().sub(A), L = d.length(); d.normalize();
    const s = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), u = s.cross(d).normalize(), v = d.clone().cross(u), base = b.pos.length / 3;
    const size = (MATS[mat] as MatDef).size ?? 1; tmp.set(tint);
    const rep = Math.max(1, Math.round(2 * Math.PI * r0 / size));
    for (let i = 0; i <= sides; i++) {
      const t = i / sides * Math.PI * 2, n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t));
      for (const [P, r, w] of [[A, r0, 0], [C, r1, L]] as const) { b.pos.push(P.x + n.x * r, P.y + n.y * r, P.z + n.z * r); b.nor.push(n.x, n.y, n.z); b.uv.push(i / sides * rep, w / size); b.col.push(tmp.r, tmp.g, tmp.b); }
      if (i < sides) { const q = base + i * 2; b.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
    }
  }
  finish() {
    const stats = { triangles: 0, meshes: 0 };
    for (const [k, b] of this.batches) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setIndex(b.idx);
      const m = new THREE.Mesh(g, k === 'glass' ? glass() : material(k)); m.name = k; m.castShadow = k !== 'glass' && k !== 'asphalt' && k !== 'grass'; m.receiveShadow = k !== 'glass'; m.matrixAutoUpdate = false;
      if (k === 'glass') m.renderOrder = 2;
      this.scene.add(m); stats.triangles += b.idx.length / 3; stats.meshes++;
    }
    this.batches.clear(); return stats;
  }
}
