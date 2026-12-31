import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import type { Builder } from './builder';
import { material } from './materials';

export interface DoorSpec { id: string; axis: 'x' | 'z'; wall: number; at: number; w: number; y0: number; y1: number; hinge: 1 | -1; swing: 1 | -1; color: number; panes: boolean; /** A cell door. */ bars?: boolean; /** Direction that faces outdoors, for outside doors. These have a lock. */ out?: 1 | -1; locked?: boolean; }
const T = 0.045, OPEN = 1.65, SPEED = 3.4;
/** A hinged door. It swings, stops against people instead of passing through them, and stays how you leave it. */
export class Door {
  group = new THREE.Group(); body: RAPIER.RigidBody; collider: RAPIER.Collider; angle = 0; target = 0; prev = 0; blocked = false; locked: boolean; broken = false; forced = false; /** Why nobody gets in just now, whatever tools they have. */ barred = ''; private glass: THREE.Mesh | null = null;
  readonly centre: THREE.Vector3; private hinge: THREE.Vector3; private base: number; private half: THREE.Vector3;
  constructor(b: Builder, public spec: DoorSpec) {
    this.locked = !!spec.locked; const s = spec, L = s.w - .012, H = s.y1 - s.y0 - .015, h = s.at + s.hinge * (s.w / 2 - .006);
    this.hinge = s.axis === 'x' ? new THREE.Vector3(h, s.y0 + .008, s.wall) : new THREE.Vector3(s.wall, s.y0 + .008, h);
    this.centre = s.axis === 'x' ? new THREE.Vector3(s.at, s.y0 + 1.05, s.wall) : new THREE.Vector3(s.wall, s.y0 + 1.05, s.at);
    // Closed, the slab's local +x runs from the hinge to the latch.
    this.base = s.axis === 'x' ? (s.hinge > 0 ? Math.PI : 0) : (s.hinge > 0 ? Math.PI / 2 : -Math.PI / 2);
    this.half = new THREE.Vector3(L / 2, H / 2, T / 2);
    const parts: { min: number[]; max: number[]; c: number }[] = [], add = (x0: number, y0: number, z: number, x1: number, y1: number, c: number) => parts.push({ min: [x0, y0, -z], max: [x1, y1, z], c });
    const c = s.color, dark = new THREE.Color(c).multiplyScalar(.82).getHex(), st = .12, mid = H * .42;
    if (s.bars) { const r = .013; for (let x = .03; x < L; x += (L - .06) / 7) add(x - r, 0, r, x + r, H, c); for (const y of [.02, H * .5, H - .06]) add(0, y, .02, L, y + .04, c); add(L - .17, H * .5 - .12, .04, L - .02, H * .5 + .1, dark); } else {
    add(0, 0, T / 2, st, H, c); add(L - st, 0, T / 2, L, H, c); add(st, 0, T / 2, L - st, .22, c); add(st, H - st, T / 2, L - st, H, c); add(st, mid, T / 2, L - st, mid + st, c);
    add(st, .22, T / 2 - .012, L - st, mid, dark);
    if (!s.panes) add(st, mid + st, T / 2 - .012, L - st, H - st, dark);
    else { add(L / 2 - .012, mid + st, .012, L / 2 + .012, H - st, c); add(st, (mid + st + H - st) / 2 - .012, .012, L - st, (mid + st + H - st) / 2 + .012, c); } }
    const geo = new THREE.BufferGeometry(), pos: number[] = [], nor: number[] = [], col: number[] = [], tc = new THREE.Color();
    const push = (g: THREE.BufferGeometry, color: number) => { const q = g.toNonIndexed(), p = q.attributes.position, n = q.attributes.normal; tc.set(color); for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(tc.r, tc.g, tc.b); } };
    for (const p of parts) push(new THREE.BoxGeometry(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]).translate((p.min[0] + p.max[0]) / 2, (p.min[1] + p.max[1]) / 2, 0), p.c);
    for (const z of [1, -1]) { push(new THREE.SphereGeometry(.03, 12, 8).translate(L - .065, 1.0, z * (T / 2 + .045)), 0xb08d4a); push(new THREE.CylinderGeometry(.012, .012, .04, 8).rotateX(Math.PI / 2).translate(L - .065, 1.0, z * (T / 2 + .02)), 0xb08d4a); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    const mesh = new THREE.Mesh(geo, material('paint')); mesh.castShadow = mesh.receiveShadow = true; this.group.add(mesh);
    if (s.panes) { const g = new THREE.Mesh(new THREE.BoxGeometry(L - 2 * st, H - 2 * st - mid, .006).translate(L / 2, (mid + H) / 2, 0), new THREE.MeshStandardMaterial({ color: 0x9fb0b8, roughness: .05, transparent: true, opacity: .25, depthWrite: false })); g.renderOrder = 2; this.group.add(g); this.glass = g; }
    this.group.position.copy(this.hinge); b.scene.add(this.group);
    this.body = b.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = b.physics.createCollider(RAPIER.ColliderDesc.cuboid(this.half.x, this.half.y, this.half.z).setTranslation(this.half.x, this.half.y, 0).setCollisionGroups(groups(G.DOOR)), this.body);
    this.apply(0, true); this.draw(1);
  }
  outside(p: THREE.Vector3) { return !!this.spec.out && ((this.spec.axis === 'x' ? p.z : p.x) - this.spec.wall) * this.spec.out > 0; }
  /** The middle of the glass, wherever the door has swung to. */
  paneAt() { const r = this.rot(this.angle), d = this.spec.w / 2; return new THREE.Vector3(this.hinge.x + Math.cos(r) * d, this.spec.y0 + 1.5, this.hinge.z - Math.sin(r) * d); }
  handleAt() { const r = this.rot(this.angle), d = this.spec.w - .1; return new THREE.Vector3(this.hinge.x + Math.cos(r) * d, this.spec.y0 + 1.05, this.hinge.z - Math.sin(r) * d); }
  break() { if (!this.glass || this.broken) return false; this.broken = true; this.glass.visible = false; return true; }
  save() { return { o: this.target, l: +this.locked, b: +this.broken, f: +this.forced }; }
  load(d: { o: number; l: number; b: number; f: number }) { this.target = this.angle = this.prev = d.o; this.locked = !!d.l; this.broken = !!d.b; this.forced = !!d.f; if (this.glass) this.glass.visible = !this.broken; this.apply(this.angle, true); }
  get open() { return this.target !== 0; }
  toggle() { this.target = this.open ? 0 : 1; }
  private rot(a: number) { return this.base + a * OPEN * this.spec.swing * this.spec.hinge * (this.spec.axis === 'x' ? 1 : -1); }
  private quat(a: number) { const r = this.rot(a) / 2; return { x: 0, y: Math.sin(r), z: 0, w: Math.cos(r) }; }
  private apply(a: number, now = false) { const q = this.quat(a); if (now) { this.body.setTranslation(this.hinge, true); this.body.setRotation(q, true); } else { this.body.setNextKinematicTranslation(this.hinge); this.body.setNextKinematicRotation(q); } }
  /** True if the slab at this angle would touch the given body. */
  private hits(world: RAPIER.World, a: number, who: RAPIER.Collider) {
    const r = this.rot(a), c = Math.cos(r), s = Math.sin(r), p = { x: this.hinge.x + c * this.half.x, y: this.hinge.y + this.half.y, z: this.hinge.z - s * this.half.x };
    let hit = false; world.intersectionsWithShape(p, this.quat(a), new RAPIER.Cuboid(this.half.x, this.half.y, this.half.z + .02), c2 => { if (c2.handle === who.handle) { hit = true; return false; } return true; }, undefined, groups(0xffff, G.PLAYER)); return hit;
  }
  step(world: RAPIER.World, dt: number, who: RAPIER.Collider) {
    this.prev = this.angle; if (this.angle === this.target) return;
    const next = this.target > this.angle ? Math.min(this.target, this.angle + SPEED * dt / OPEN) : Math.max(this.target, this.angle - SPEED * dt / OPEN);
    this.blocked = this.hits(world, next, who); if (this.blocked) return;
    this.angle = next; this.apply(next);
  }
  draw(alpha: number) { const e = (x: number) => x; this.group.rotation.y = this.rot(e(this.prev + (this.angle - this.prev) * alpha)); }
}
