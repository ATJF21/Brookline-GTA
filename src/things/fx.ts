import * as THREE from 'three';
import { RAPIER, FIXED } from '../core/physics';
/** Broken pieces, running water, and steam. Pieces fall, slide a little, and stay on the floor until swept up. */
const MAX = 420;
interface Bit { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; s: THREE.Vector3; floor: number; c: number; live: boolean; site: number; }
export interface Site { p: number[]; c: number; n: number; s: number; }
export class Fx {
  private bits: Bit[] = []; private im: THREE.InstancedMesh; private o = new THREE.Object3D(); private c = new THREE.Color(); private dirty = false; sites: Site[] = []; private puffs: { m: THREE.Sprite; t: number; v: number }[] = []; private puff: THREE.SpriteMaterial;
  constructor(private scene: THREE.Scene, private world: RAPIER.World) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, .2, .3, 0, .9, 0, .08, 0, 1, .08, .2, .3, .08, .9], 3)); g.setIndex([0, 1, 2, 3, 5, 4, 0, 3, 4, 0, 4, 1, 1, 4, 5, 1, 5, 2, 2, 5, 3, 2, 3, 0]); g.translate(-.43, -.04, -.36); g.computeVertexNormals();
    this.im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: .15, side: THREE.DoubleSide, envMapIntensity: .8 }), MAX); this.im.count = 0; this.im.frustumCulled = false; this.im.receiveShadow = true; this.im.setColorAt(0, this.c.set(0xffffff)); scene.add(this.im);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d')!, r = x.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); this.puff = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: .35, depthWrite: false });
  }
  /** Scatter pieces. `spread` is the size of the thing that broke; `push` sends them one way. */
  shatter(at: THREE.Vector3, spread: THREE.Vector3, color: number, n: number, size: number, push = new THREE.Vector3(), settled = false) {
    if (!settled) { this.sites.push({ p: at.toArray().map(v => +v.toFixed(2)), c: color, n: Math.min(n, 24), s: size }); if (this.sites.length > 24) this.sites.shift(); } const site = this.sites.length, R = Math.random;
    for (let i = 0; i < n; i++) {
      const p = at.clone().add(new THREE.Vector3((R() - .5) * spread.x, (R() - .5) * spread.y, (R() - .5) * spread.z)), v = push.clone().multiplyScalar(.4 + R() * .7).add(new THREE.Vector3((R() - .5) * 1.6, R() * 1.4, (R() - .5) * 1.6)); if (settled) { p.x += v.x * .4; p.z += v.z * .4; }
      const end = p.clone().addScaledVector(v, .35), h = this.world.castRay(new RAPIER.Ray({ x: end.x, y: p.y + .05, z: end.z }, { x: 0, y: -1, z: 0 }), 12, true, undefined, FIXED), h2 = h ?? this.world.castRay(new RAPIER.Ray({ x: p.x, y: p.y, z: p.z }, { x: 0, y: -1, z: 0 }), 12, true, undefined, FIXED), k = size * (.4 + R());
      const b: Bit = { p, v, r: new THREE.Euler(R() * 6, R() * 6, R() * 6), w: new THREE.Vector3((R() - .5) * 18, (R() - .5) * 18, (R() - .5) * 18), s: new THREE.Vector3(k, k * .7, k * (.5 + R() * .7)), floor: h2 ? p.y + (h ? .05 : 0) - h2.timeOfImpact + .006 : p.y - 5, c: color, live: !settled, site };
      if (settled) this.rest(b); this.bits.push(b); if (this.bits.length > MAX) this.bits.shift();
    } this.dirty = true;
  }
  private rest(b: Bit) { b.p.y = b.floor; b.r.set((Math.random() - .5) * .2, b.r.y, (Math.random() - .5) * .2); b.live = false; }
  sweep(at: THREE.Vector3, r: number) { const n = this.bits.length; this.bits = this.bits.filter(b => b.live || b.p.distanceTo(at) > r); this.sites = this.sites.filter(s => Math.hypot(s.p[0] - at.x, s.p[2] - at.z) > r + .3 || Math.abs(s.p[1] - at.y) > 2.5); this.dirty = true; return n - this.bits.length; }
  clear() { this.bits = []; this.sites = []; this.dirty = true; }
  steam(at: THREE.Vector3) { const m = new THREE.Sprite(this.puff.clone()); m.position.copy(at); m.scale.setScalar(.05); this.scene.add(m); this.puffs.push({ m, t: 0, v: .3 + Math.random() * .2 }); }
  /** A little red in the air. */
  mist(at: THREE.Vector3, d: THREE.Vector3) { for (let i = 0; i < 3; i++) { const k = this.puff.clone(); k.color.set(0x7a1512); k.opacity = .55; const m = new THREE.Sprite(k); m.position.copy(at).addScaledVector(d, .05 + i * .09); m.scale.setScalar(.06); this.scene.add(m); this.puffs.push({ m, t: .9 + i * .12, v: -.35 }); } }
  step(dt: number) {
    for (const b of this.bits) if (b.live) { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt; if (b.p.y <= b.floor && b.v.y < 0) { if (b.v.y < -1.2) { b.p.y = b.floor; b.v.y *= -.22; b.v.x *= .4; b.v.z *= .4; b.w.multiplyScalar(.4); } else this.rest(b); } this.dirty = true; }
    this.puffs = this.puffs.filter(p => { p.t += dt; p.m.position.y += p.v * dt; p.m.scale.setScalar(.05 + p.t * .16); (p.m.material as THREE.SpriteMaterial).opacity = .3 * Math.max(0, 1 - p.t / 1.6); if (p.t < 1.6) return true; this.scene.remove(p.m); (p.m.material as THREE.Material).dispose(); return false; });
  }
  draw() { if (!this.dirty) return; this.dirty = false; this.im.count = this.bits.length; this.bits.forEach((b, i) => { this.o.position.copy(b.p); this.o.rotation.copy(b.r); this.o.scale.copy(b.s); this.o.updateMatrix(); this.im.setMatrixAt(i, this.o.matrix); this.im.setColorAt(i, this.c.set(b.c)); }); this.im.instanceMatrix.needsUpdate = true; if (this.im.instanceColor) this.im.instanceColor.needsUpdate = true; }
  get count() { return this.bits.length; }
}
