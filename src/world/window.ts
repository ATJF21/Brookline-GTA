import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { audio } from '../core/audio';
import { glass, material } from './materials';
import type { Fx } from '../things/fx';
import type { Act, Target } from '../things/types';
/** Double-hung sash windows. The lower half slides up, latches from inside, and either pane can be broken. Drawn as three shared meshes. */
export interface WindowSpec { id: string; axis: 'x' | 'z'; wall: number; a: number; c: number; lo: number; hi: number; out: 1 | -1; latched: boolean; /** Plate glass. */ fixed?: boolean; mid?: number; }
export class Pane implements Target {
  open = false; latched: boolean; broken = [false, false]; t = 0; at: THREE.Vector3; size = .3; name = 'Window'; cols: (RAPIER.Collider | null)[] = [null, null]; mid: number; loose: boolean;
  constructor(public s: WindowSpec, public id: string, private set: Windows) { this.latched = s.latched; this.loose = !s.latched; this.mid = s.mid ?? (s.lo + s.hi) / 2; const u = (s.a + s.c) / 2; this.at = s.axis === 'x' ? new THREE.Vector3(u, s.lo + (s.fixed ? .8 : .3), s.wall) : new THREE.Vector3(s.wall, s.lo + (s.fixed ? .8 : .3), u); }
  own = (h: number) => this.cols.some(c => c?.handle === h);
  outside(p: THREE.Vector3) { return ((this.s.axis === 'x' ? p.z : p.x) - this.s.wall) * this.s.out > 0; }
  acts(): Act[] {
    const who = this.set.who(), out = this.outside(who), L: Act[] = [], reach = this.broken[0] || this.broken[1]; if (this.s.fixed) return this.broken[0] ? [] : [{ label: 'Break with your elbow', run: () => this.smash(0, out ? -this.s.out : this.s.out) }];
    if (this.open) L.push({ label: 'Close window', run: () => this.toggle() }); else if (!this.latched) L.push({ label: 'Open window', run: () => this.toggle() });
    if (!this.open && (!out || reach)) L.push({ label: this.latched ? (out ? 'Reach in and unlatch' : 'Unlatch') : 'Latch', run: () => { this.latched = !this.latched; audio.play('latch', this.at); this.set.changed(this.id); } });
    if (this.latched && !out && !this.open) L.unshift({ label: 'Open window', run: () => { this.latched = false; audio.play('latch', this.at); this.toggle(); } }); if (this.latched && out && !reach) L.push({ label: 'Try the window', run: () => audio.play('rattle', this.at) });
    if (!this.broken[0]) L.push({ label: 'Break with your elbow', run: () => this.smash(0, out ? -this.s.out : this.s.out) }); return L;
  }
  toggle() { this.open = !this.open; audio.play('slide', this.at); if (this.open) this.solid(0, false); this.set.changed(this.id); }
  smash(i: 0 | 1, dir: number) {
    if (this.broken[i]) return; this.broken[i] = true; const y = i ? (this.mid + this.s.hi) / 2 : (this.s.lo + this.mid) / 2 + this.t * (this.mid - this.s.lo), p = this.at.clone().setY(y), w = this.s.c - this.s.a, h = this.mid - this.s.lo, x = this.s.axis === 'x';
    this.set.fx.shatter(p, new THREE.Vector3(x ? w : .03, h, x ? .03 : w), 0xb9cdd2, 34, .09, new THREE.Vector3(x ? 0 : dir * 1.8, 0, x ? dir * 1.8 : 0)); audio.play('glass', p); this.solid(i, false); this.set.dirty = true; this.set.changed(this.id); this.set.onBreak?.(p);
  }
  /** The pane at this height, for something that hits the window. */
  hit(y: number): 0 | 1 { return y > this.mid ? 1 : 0; }
  solid(i: number, on: boolean) {
    const w = this.set.world, s = this.s; if (!on) { if (this.cols[i]) w.removeCollider(this.cols[i]!, false); this.cols[i] = null; return; } if (this.cols[i] || this.broken[i]) return;
    const y0 = i ? this.mid : s.lo, y1 = i ? s.hi : this.mid, hx = (s.c - s.a) / 2, u = (s.a + s.c) / 2, d = s.axis === 'x' ? RAPIER.ColliderDesc.cuboid(hx, (y1 - y0) / 2, .05).setTranslation(u, (y0 + y1) / 2, s.wall) : RAPIER.ColliderDesc.cuboid(.05, (y1 - y0) / 2, hx).setTranslation(s.wall, (y0 + y1) / 2, u); this.cols[i] = w.createCollider(d.setCollisionGroups(groups(G.WORLD)));
  }
  save() { return { o: +this.open, l: +this.latched, b: this.broken.map(Number) }; }
  load(d: { o: number; l: number; b: number[] }) { this.open = !!d.o; this.latched = !!d.l; this.broken = d.b.map(Boolean); this.t = this.open ? 1 : 0; for (const i of [0, 1]) this.solid(i, !this.broken[i] && !(i === 0 && this.open)); this.set.dirty = true; }
}
export class Windows {
  all: Pane[] = []; dirty = true; fx!: Fx; who!: () => THREE.Vector3; changed: (id: string) => void = () => {}; onBreak?: (p: THREE.Vector3) => void; private sash!: THREE.InstancedMesh; private pane!: THREE.InstancedMesh; private o = new THREE.Object3D();
  constructor(public world: RAPIER.World, private scene: THREE.Scene) {}
  add(s: WindowSpec) { const p = new Pane(s, s.id, this); this.all.push(p); p.solid(0, true); p.solid(1, true); }
  finish(tint: number) {
    // One bar, stretched to make every rail and stile of every sash.
    const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count, c = new THREE.Color(tint), col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.sash = new THREE.InstancedMesh(g, material('paint'), this.all.length * 4); this.pane = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, .004), glass(), this.all.length * 2); this.pane.renderOrder = 2; for (const m of [this.sash, this.pane]) { m.frustumCulled = false; this.scene.add(m); } this.sash.castShadow = this.sash.receiveShadow = true;
  }
  step(dt: number, body: (min: number[], max: number[]) => boolean) {
    for (const p of this.all) { const to = p.open ? 1 : 0; if (p.t !== to) { p.t = to > p.t ? Math.min(1, p.t + dt * 2.4) : Math.max(0, p.t - dt * 2.4); this.dirty = true; } if (!p.open && !p.cols[0] && !p.broken[0] && p.t === 0) { const s = p.s, r = .3, m = s.axis === 'x' ? body([s.a, s.lo, s.wall - r], [s.c, p.mid, s.wall + r]) : body([s.wall - r, s.lo, s.a], [s.wall + r, p.mid, s.c]); if (!m) p.solid(0, true); else { p.open = true; } } }
  }
  draw() {
    if (!this.dirty) return; this.dirty = false; let k = 0, j = 0; const put = (im: THREE.InstancedMesh, i: number, p: Pane, u: number, y: number, d: number, w: number, h: number, t: number) => { const x = p.s.axis === 'x'; this.o.position.set(x ? u : p.s.wall + d, y, x ? p.s.wall + d : u); this.o.rotation.set(0, x ? 0 : Math.PI / 2, 0); this.o.scale.set(w, h, t); this.o.updateMatrix(); im.setMatrixAt(i, this.o.matrix); };
    for (const p of this.all) { const { a, c, lo, hi } = p.s, q = .05, up = p.t * (p.mid - lo - .02), d = -.022 * p.s.out, w = c - a, u = (a + c) / 2, h = p.mid + .03 - lo; // the lower sash sits on the inner track
      put(this.sash, k++, p, a + q / 2 + .004, lo + up + h / 2, d, q, h, .035); put(this.sash, k++, p, c - q / 2 - .004, lo + up + h / 2, d, q, h, .035); put(this.sash, k++, p, u, lo + up + .035, d, w - .01, .07, .035); put(this.sash, k++, p, u, lo + up + h - .025, d, w - .01, .05, .035);
      put(this.pane, j++, p, u, lo + up + h / 2, d, p.broken[0] ? 1e-5 : w - 2 * q, h - .1, 1); put(this.pane, j++, p, u, (p.mid + hi) / 2, .02 * p.s.out, p.broken[1] ? 1e-5 : w - 2 * q, hi - p.mid - q, 1); }
    this.sash.instanceMatrix.needsUpdate = this.pane.instanceMatrix.needsUpdate = true;
  }
}
