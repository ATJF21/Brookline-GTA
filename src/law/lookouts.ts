import * as THREE from 'three';
import { ALARMING } from '../data/law';
import { STREET } from '../data/street';
import { flatWindows, type FlatWindow } from '../world/street';
import type { Clock } from '../world/clock';
import type { Crime, Law, Noise } from './law';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), hash = (n: number) => { const s = Math.sin(n * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };
interface Post { w: FlatWindow; n: number; eye: THREE.Vector3; up: number; wake: number; notice: number; phone: number; knows: Crime[]; gap: number; look: string | null; sees: boolean; }
/**
 * The neighbours in the flats. Their lamps go on in the evening and off at bedtime. A loud noise brings some of them to the
 * window, and from there they can see the street, the yard and the roof. They reach for the phone if they do not like what they see.
 */
export class Lookouts {
  windows: FlatWindow[]; posts: Post[] = []; private glow: THREE.InstancedMesh; private shade: THREE.InstancedMesh; private o = new THREE.Object3D(); private stamp = ''; private tick = 0; private tired = 0;
  constructor(scene: THREE.Scene, private law: Law, private clock: Clock) {
    const F = Object.fromEntries(STREET.flats.map(f => [f.id, f])), side = (id: string, axis: 'x' | 'z', out: 1 | -1) => { const f = F[id], [a, b] = axis === 'x' ? f.x : f.z, at = axis === 'x' ? f.z[out > 0 ? 1 : 0] : f.x[out > 0 ? 1 : 0]; return flatWindows(f, axis, at, out, a, b); };
    this.windows = [...side('west', 'x', 1), ...side('west', 'z', 1), ...side('east', 'x', 1), ...side('east', 'z', -1), ...side('southwest', 'x', -1), ...side('southeast', 'x', -1), ...side('rear', 'x', 1), ...side('west', 'x', -1), ...side('east', 'x', -1)];
    // Somebody is home and curious behind a few of the windows that look onto the house, front, sides and back.
    const want: [number, number, number][] = [[-9.8, 5, -12], [-9.8, 8, -20], [-9.8, 5, -28], [9.8, 5, -13], [9.8, 8, -22], [9.8, 5, -30], [-14, 5, 8.6], [-5, 5, 8.6], [4, 5, 8.6], [13, 8, 8.6], [24, 5, 8.6], [-24, 8, 8.6], [-12, 5, -41], [0, 5, -41], [10, 8, -41], [-26, 5, -41]];
    for (const [x, y, z] of want) { let n = -1, d = 99; this.windows.forEach((w, i) => { const k = w.at.distanceTo(V(x, y, z)); if (k < d && !this.posts.some(p => p.n === i)) { d = k; n = i; } }); const w = this.windows[n], eye = w.at.clone().setY(w.at.y + .05); if (w.axis === 'x') eye.z += w.out * .32; else eye.x += w.out * .32; const p: Post = { w, n, eye, up: 0, wake: 0, notice: 0, phone: 0, knows: [], gap: 0, look: null, sees: false }; this.posts.push(p); law.ears.push({ id: 'flat' + n, ear: () => eye, keen: .8, hear: s => this.hear(p, s) }); }
    const g = new THREE.PlaneGeometry(1, 1), m = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.glow = new THREE.InstancedMesh(g, m, this.windows.length); const head = new THREE.Shape(); head.moveTo(-.3, -.8); head.lineTo(-.29, -.2); head.quadraticCurveTo(-.27, .02, -.08, .06); head.lineTo(-.07, .13); head.absellipse(0, .25, .115, .15, Math.PI * 1.3, -Math.PI * .3, true, 0); head.lineTo(.07, .13); head.lineTo(.08, .06); head.quadraticCurveTo(.27, .02, .29, -.2); head.lineTo(.3, -.8); this.shade = new THREE.InstancedMesh(new THREE.ShapeGeometry(head, 10), new THREE.MeshBasicMaterial({ color: 0x120e0b }), this.posts.length); for (const k of [this.glow, this.shade]) { k.frustumCulled = false; k.matrixAutoUpdate = false; scene.add(k); }
    const c = new THREE.Color(); this.windows.forEach((_, i) => { const h = hash(i + 400); c.setHex(h < .5 ? 0xe0a860 : h < .8 ? 0xd9b27c : h < .93 ? 0xc8b08e : 0x7f9cc4).multiplyScalar(.55 + hash(i + 77) * .45); this.glow.setColorAt(i, c); }); this.paint();
  }
  private hear(p: Post, s: Noise) { if (s.by && !ALARMING.has(s.what) && s.what !== 'bark') return; const loud = ALARMING.has(s.what); if (!loud && (s.k < 1.25 || !this.law.night)) return; if (p.up > 0) { p.up = Math.max(p.up, 14); return; } p.wake += loud ? .5 + (s.k - 1) * .5 : .22; if (p.wake < 1 || this.posts.filter(q => q.up > 0).length > 4) return; p.wake = 0; p.up = 22 + hash(p.n + this.clock.time) * 12; p.notice = 0; }
  crime(c: Crime) { for (const p of this.posts) if (p.up > 0 && !c.reported && !p.knows.includes(c) && this.see(p) > .1) { p.knows.push(c); p.notice = 1; p.look = this.law.clothes(); } }
  private see(p: Post) { const w = p.w, q = this.law.eyeOn, d = (w.axis === 'x' ? q.z - p.eye.z : q.x - p.eye.x) * w.out; return d < .2 ? 0 : this.law.sight(p.eye, null, 1.25); }
  /** Rattle one of them awake, for the debug menu and the tests. */
  rouse(i: number) { this.posts[i].up = 25; }
  step(dt: number) {
    this.tick += dt; this.tired = Math.max(0, this.tired - dt); if (this.tick < .15) return; const t = this.tick; this.tick = 0; const L = this.law; for (const p of this.posts) {
      p.wake = Math.max(0, p.wake - t * .05); p.gap = Math.max(0, p.gap - t); if (p.up <= 0) continue; p.up -= t; p.knows = p.knows.filter(c => !c.reported); const v = this.see(p), odd = L.place || p.knows.length || L.known; p.sees = v > 0; if (v > 0 && odd) { p.notice = Math.min(1.2, p.notice + (.1 + v) * t * .8); L.seen = Math.max(L.seen, Math.min(1, p.notice)); if (p.notice >= 1 && !p.phone && p.gap <= 0) { p.phone = .01; p.look = L.clothes(); } } else p.notice = Math.max(0, p.notice - t * .12);
      if (p.phone > 0) { p.up = Math.max(p.up, 5); p.phone += t; if (p.phone > 7) { p.phone = 0; p.gap = 30; p.up = 14; const c = p.knows.length ? p.knows : [L.commit(L.place ?? 'prowl', L.eyeOn)]; L.report(c, L.eyeOn, p.look); } }
    }
  }
  /** Lamps by the hour. */
  private lit(i: number) { const p = this.posts.find(p => p.n === i); if (p && p.up > 0) return this.clock.dark > .3; const h = this.clock.hour, k = this.clock.dark < .4 ? 0 : h > 15 && h < 21.5 ? .46 : h >= 21.5 && h < 23.3 ? .22 : h > 5.3 && h < 9 ? .25 : .05; return hash(i + 11) < k; }
  private paint() { const on = this.windows.map((_, i) => this.lit(i)), key = on.map(Number).join('') + this.posts.map(p => +(p.up > 0)).join(''); if (key === this.stamp) return; this.stamp = key; const o = this.o, set = (m: THREE.InstancedMesh, i: number, w: FlatWindow, back: number, s: [number, number], dy = 0) => { o.position.copy(w.at); o.position.y += dy; if (w.axis === 'x') { o.position.z += (.2 - .16 - back) * w.out; o.rotation.y = w.out > 0 ? 0 : Math.PI; } else { o.position.x += (.2 - .16 - back) * w.out; o.rotation.y = w.out > 0 ? Math.PI / 2 : -Math.PI / 2; } o.scale.set(s[0], s[1], 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); };
    this.windows.forEach((w, i) => set(this.glow, i, w, .038, on[i] ? [w.w - .1, w.h - .12] : [0, 0])); this.posts.forEach((p, i) => set(this.shade, i, p.w, .02, p.up > 0 ? [1, 1] : [0, 0])); this.glow.instanceMatrix.needsUpdate = this.shade.instanceMatrix.needsUpdate = true; }
  draw() { this.paint(); }
  quiet() { for (const p of this.posts) { p.up = p.phone = p.notice = p.wake = 0; p.knows = []; } }
}
