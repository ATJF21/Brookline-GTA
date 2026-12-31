import * as THREE from 'three';
import type { People } from '../people/people';
/**
 * Still figures of people sitting down with their hands on the wheel, made once from the real ones, for whoever is driving past.
 * Their hips are at the origin and they face +z.
 */
export function figures(people: People): { geo: THREE.BufferGeometry; mat: THREE.Material }[] {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), out: { geo: THREE.BufferGeometry; mat: THREE.Material }[] = [], who = [...people.people.filter(p => p.stranger && !p.runner), ...people.officers.slice(0, 1)];
  for (const p of who) { const far = p.av.far as THREE.SkinnedMesh | null; if (!far) continue; const at = V(0, 60, 0); p.body.teleport(0, 60, 0, 0); p.body.sit(at, 0, false); p.av.tool = [V(.165, 60.36, .44), V(-.165, 60.36, .44)]; for (let i = 0; i < 24; i++) p.av.update(p.body, 1, .1); p.av.root.updateMatrixWorld(true); far.skeleton.update();
    const src = far.geometry, pos = src.attributes.position, n = pos.count, a = new Float32Array(n * 3), v = V(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i); far.applyBoneTransform(i, v); v.applyMatrix4(far.matrixWorld).sub(at); a.set([v.x, v.y, v.z], i * 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); for (const k of ['uv', 'color']) if (src.attributes[k]) g.setAttribute(k, src.attributes[k].clone()); if (src.index) g.setIndex(src.index.clone()); g.computeVertexNormals(); const m = (far.material as THREE.MeshStandardMaterial).clone(); m.colorWrite = m.depthWrite = true; out.push({ geo: g, mat: m }); p.av.reset(); p.body.teleport(p.spec.start[0], .4, p.spec.start[1], 0); if (p.duty) (p as typeof people.officers[number]).leaveNow(); else p.leave(); }
  return out;
}
