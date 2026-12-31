import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadBytes } from '../core/bytes';
import { material, type MatKey } from '../world/materials';
/** A model split into named parts. Every part is plain geometry in the model's own space, so parts can be hung on hinges and slides. */
export interface Piece { geo: THREE.BufferGeometry; mat: THREE.Material; }
export type Model = Map<string, Piece[]>;
export interface Shape { pieces: Piece[]; min: THREE.Vector3; max: THREE.Vector3; }

function plain(m: THREE.Mesh, flip: boolean) { // compact numbers back to ordinary ones, with the node's own transform applied
  const g = new THREE.BufferGeometry(), src = m.geometry; for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2]] as const) { const a = src.attributes[n]; if (!a) continue; const o = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) { o[i * k] = a.getX(i); o[i * k + 1] = a.getY(i); if (k > 2) o[i * k + 2] = a.getZ(i); } g.setAttribute(n, new THREE.BufferAttribute(o, k)); }
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
  g.setIndex(src.index ? Array.from(src.index.array) : [...Array(src.attributes.position.count).keys()]); g.applyMatrix4(m.matrixWorld); void flip; return g;
}
export async function loadModel(name: string): Promise<Model> {
  const s = (await new GLTFLoader().parseAsync(await loadBytes(`./things/${name}.glb`), '')).scene, out: Model = new Map(); s.updateMatrixWorld(true);
  s.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; let n: THREE.Object3D = m; while (n.parent && n.parent !== s) n = n.parent; const mat = m.material as THREE.MeshStandardMaterial; mat.envMapIntensity = .75; if (mat.transparent) mat.depthWrite = false; if (!out.has(n.name)) out.set(n.name, []); out.get(n.name)!.push({ geo: plain(m, false), mat }); });
  return out;
}
/** Gathers parts by name (or all but some) into one shape, one mesh per material. */
export function shape(m: Model, pick: (n: string) => boolean): Shape {
  const by = new Map<THREE.Material, THREE.BufferGeometry[]>(); for (const [n, ps] of m) if (pick(n)) for (const p of ps) { if (!by.has(p.mat)) by.set(p.mat, []); by.get(p.mat)!.push(p.geo); }
  const pieces = [...by].map(([mat, gs]) => ({ mat, geo: gs.length > 1 ? mergeGeometries(gs) : gs[0].clone() })), box = new THREE.Box3(); for (const p of pieces) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!); }
  return { pieces, min: box.min.clone(), max: box.max.clone() };
}
export function move(s: Shape, x: number, y: number, z: number, k = 1): Shape { for (const p of s.pieces) { p.geo.translate(x, y, z); if (k !== 1) p.geo.scale(k, k, k); p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); } const v = new THREE.Vector3(x, y, z); s.min.add(v).multiplyScalar(k); s.max.add(v).multiplyScalar(k); return s; }
export function mesh(s: Shape, shadows = true) { const g = new THREE.Group(); for (const p of s.pieces) { const m = new THREE.Mesh(p.geo, p.mat); m.castShadow = shadows; m.receiveShadow = true; g.add(m); } return g; }

/** Makes simple models in code: boxes, tubes and turned shapes, using the game's own surfaces. */
export class Kit {
  parts: Model = new Map(); private node = 'body';
  part(n: string) { this.node = n; return this; }
  private put(g: THREE.BufferGeometry, mat: MatKey | THREE.Material, tint: number, size = 1) {
    const q = g.index ? g : g, n = q.attributes.position.count, c = new THREE.Color(tint), col = new Float32Array(n * 3), uv = q.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); uv.setXY(i, uv.getX(i) * size, uv.getY(i) * size); }
    q.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (!this.parts.has(this.node)) this.parts.set(this.node, []); this.parts.get(this.node)!.push({ geo: q, mat: typeof mat === 'string' ? material(mat) : mat }); return this;
  }
  box(mat: MatKey | THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tint = 0xffffff) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv as THREE.BufferAttribute, nor = g.attributes.normal; for (let i = 0; i < uv.count; i++) { const ax = Math.abs(nor.getX(i)) > .5, ay = Math.abs(nor.getY(i)) > .5; uv.setXY(i, uv.getX(i) * (ax ? d : w) / 1.2, uv.getY(i) * (ay ? d : h) / 1.2); }
    return this.put(g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), mat, tint);
  }
  tube(mat: MatKey | THREE.Material, a: [number, number, number], b: [number, number, number], r: number, tint = 0xffffff, r2 = r, n = 12) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.put(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), mat, tint); }
  /** A turned shape from a list of radius, height pairs. It can be squashed into an oval. */
  turn(mat: MatKey | THREE.Material, pts: [number, number][], x: number, z: number, tint = 0xffffff, sx = 1, sz = 1, n = 28) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), n); g.scale(sx, 1, sz); g.computeVertexNormals(); return this.put(g.translate(x, 0, z), mat, tint); }
}
