import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { audio } from '../core/audio';
import type { CarSpec } from '../data/cars';
import { BOOM, carMaterial, type CarBody } from './body';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
/** Feet and hands on the controls. Steer is to the left when it is above zero. */
export interface Pedals { gas: number; steer: number; brake: number; hand: boolean; }
/** What a car's body runs into. People are handled apart, because they get out of the way or go flying. */
const HITS = groups(G.CAR, 0xffff & ~(G.PLAYER | G.PERSON | G.PART)), ROAD = groups(0xffff, G.WORLD | G.THIN), SAG = 9.81 / 4 / 30;
export interface Dent { x: number; y: number; z: number; d: number; }
/** The close-up model: doors, lid, wheels and glass that move, and dents that stay. */
export class Rig {
  root = new THREE.Group(); mat: THREE.MeshStandardMaterial; doors: THREE.Group[] = []; lid: THREE.Group | null = null; wheels: THREE.Group[] = []; boom: THREE.Group | null = null; blade: THREE.Group | null = null; private soft: { m: THREE.Mesh; at: THREE.Vector3; own: boolean }[] = []; dents = 0; car: Car | null = null; panes: { m: THREE.Mesh; id: string }[] = [];
  constructor(public spec: CarSpec, body: CarBody, glow: { value: THREE.Vector3 }, glass: THREE.Material) {
    this.mat = carMaterial(glow); const put = (p: { geo: THREE.BufferGeometry; glass: THREE.BufferGeometry | null }, at: THREE.Vector3, id: string) => { const h = new THREE.Group(), a = new THREE.Mesh(p.geo, this.mat); a.castShadow = a.receiveShadow = true; h.position.copy(at); a.position.copy(at).negate(); h.add(a); this.soft.push({ m: a, at, own: false }); if (p.glass) { const g = new THREE.Mesh(p.glass, glass); g.position.copy(a.position); g.renderOrder = 2; h.add(g); this.panes.push({ m: g, id }); } this.root.add(h); return h; };
    put(body.shell, V(), 'shell'); body.doors.forEach((d, i) => this.doors.push(put(d.panel, V(...d.hinge), 'd' + i))); if (body.lid) this.lid = put(body.lid.panel, V(...body.lid.hinge), 'lid');
    for (const a of spec.axles) for (const o of [1, -1]) { const w = new THREE.Group(), m = new THREE.Mesh(body.wheel, this.mat), spin = new THREE.Group(); m.castShadow = true; if (o < 0) m.rotation.y = Math.PI; spin.add(m); w.add(spin); w.position.set(o * (spec.W / 2 - (spec.gear ? .145 : .11)), spec.wheel, a); this.root.add(w); this.wheels.push(w); }
    if (body.gear.boom) { this.boom = new THREE.Group(); const m = new THREE.Mesh(body.gear.boom, this.mat); m.rotation.y = Math.PI; m.castShadow = true; this.boom.add(m); this.boom.position.set(0, BOOM[0], BOOM[1]); this.root.add(this.boom); } if (body.gear.blade) { this.blade = new THREE.Group(); const m = new THREE.Mesh(body.gear.blade, this.mat); m.castShadow = true; this.blade.add(m); this.blade.position.z = spec.L / 2 + .32; this.root.add(this.blade); }
  }
  wear(c: Car) { this.car = c; (this.mat.userData.paint.value as THREE.Color).setHex(c.paint); for (const s of this.soft) if (s.own) { s.m.geometry.dispose(); s.m.geometry = s.m.userData.was as THREE.BufferGeometry; s.own = false; } this.dents = 0; this.crumple(); }
  /** Pushes the metal in round every new dent. */
  crumple() { const c = this.car!; if (this.dents >= c.dents.length) return; const fresh = c.dents.slice(this.dents); this.dents = c.dents.length; for (const s of this.soft) { if (!s.own) { s.m.userData.was = s.m.geometry; s.m.geometry = s.m.geometry.clone(); s.own = true; } const p = s.m.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); for (const d of fresh) { const L = Math.hypot(x - d.x, (y - d.y) * .8, z - d.z), R = .55 + d.d * 1.1; if (L > R) continue; const k = (1 - L / R) ** 1.4 * d.d * (.75 + .5 * Math.abs(Math.sin(x * 23 + y * 31 + z * 17))), n = Math.hypot(d.x * .8, d.z) || 1; x -= d.x * .8 / n * k; z -= d.z / n * k; y -= k * .15; } p.setXYZ(i, x, y, z); } p.needsUpdate = true; s.m.geometry.computeVertexNormals(); } }
}

export class Car {
  body: RAPIER.RigidBody; private ctl: RAPIER.DynamicRayCastVehicleController; pos = V(); quat = new THREE.Quaternion(); prevPos = V(); prevQuat = new THREE.Quaternion(); vel = V(); private before = V(); cols: number[] = [];
  /** Forward speed, metres a second. */ speed = 0; pedals: Pedals = { gas: 0, steer: 0, brake: 0, hand: false }; steer = 0; roll = 0; /** Settled, and out of the reckoning until something hits it. */ still = true; private rest = 0; health = 100; dents: Dent[] = []; engine = false; lights = false; siren = false; horn = 0;
  locked = false; owner = ''; hot = false; /** The player may drive it by right. */ mine = false; opened: number[]; opening: number[]; lidAt = 0; lidTo = 0; trunk: string[] = []; broken = new Set<string>(); rig: Rig | null = null; /** Somebody else at the wheel. */ driver = ''; ticket = 0; /** Hooked up behind this truck. */ towed: Car | null = null; hauling: Car | null = null; boom = 0; blade = 0; touched = false; alarm = 0; gone = false; fell = 0; skid = 0; contact = 0; hits = 0; lastHit = 0; private joint: RAPIER.ImpulseJoint | null = null;
  constructor(private world: RAPIER.World, public id: string, public spec: CarSpec, public info: CarBody, public paint: number) {
    const s = spec, b = this.body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setLinearDamping(.05).setAngularDamping(.4).setCanSleep(true)), I = s.mass / 12; b.setAdditionalMassProperties(s.mass, { x: 0, y: s.wheel + .12, z: .05 }, { x: I * (s.L ** 2 + 1.6) * .9, y: I * (s.L ** 2 + s.W ** 2) * .95, z: I * (s.W ** 2 + 1.6) * 1.5 }, { x: 0, y: 0, z: 0, w: 1 }, true);
    const low = s.sill + .1, belt = Math.min(...s.belt.map(p => p[1])) + .12, box = (x: number, y0: number, y1: number, z0: number, z1: number) => { const c = world.createCollider(RAPIER.ColliderDesc.cuboid(x, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation(0, (y0 + y1) / 2, (z0 + z1) / 2).setDensity(0).setFriction(.35).setRestitution(.12).setCollisionGroups(HITS), b); this.cols.push(c.handle); };
    box(s.W / 2 - .02, low, belt, -s.L / 2, s.L / 2); const top = info.eaves; if (s.gear) box(s.W / 2 - .12, belt, top, .06, 1.45); else box(s.W / 2 * (s.narrow + .1), belt, top, s.back ? s.back[0] - .12 : -s.L / 2 + .06, s.screen[1] + .18); box(s.W / 2 - .1, belt - .05, s.belt[Math.floor(s.belt.length / 2)][1], -s.L / 2 + .08, s.screen[0] + .5);
    const c = this.ctl = world.createVehicleController(b); c.indexUpAxis = 1; c.setIndexForwardAxis = 2; s.axles.forEach((z, i) => [1, -1].forEach((o, k) => { const n = i * 2 + k; c.addWheel({ x: o * (s.W / 2 - .13), y: s.wheel + .28, z }, { x: 0, y: -1, z: 0 }, { x: 1, y: 0, z: 0 }, .28 + SAG, s.wheel); c.setWheelSuspensionStiffness(n, 30); c.setWheelSuspensionCompression(n, 3.4); c.setWheelSuspensionRelaxation(n, 4.6); c.setWheelMaxSuspensionTravel(n, .24); c.setWheelMaxSuspensionForce(n, s.mass * 40); }));
    b.recomputeMassPropertiesFromColliders(); // Otherwise it weighs nothing until the next step, and the wheels divide by that.
    this.opened = info.doors.map(() => 0); this.opening = info.doors.map(() => 0);
  }
  place(x: number, y: number, z: number, yaw: number) { this.set(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw)); }
  set(p: THREE.Vector3, q: THREE.Quaternion) { this.body.setTranslation(p, true); this.body.setRotation(q, true); this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true); this.pos.copy(p); this.prevPos.copy(p); this.quat.copy(q); this.prevQuat.copy(q); this.vel.set(0, 0, 0); this.before.set(0, 0, 0); this.speed = 0; this.settle(); }
  /** Take it off the road, or put it back. Switching bodies off upsets the ones left on, so it waits far below instead. */
  hide(on: boolean) { this.gone = on; if (on) { this.unhook(); this.settle(); this.body.setTranslation({ x: this.pos.x, y: -60, z: this.pos.z }, true); } }
  private settle() { this.still = true; this.rest = 0; this.body.setGravityScale(0, false); this.body.setLinvel({ x: 0, y: 0, z: 0 }, false); this.body.setAngvel({ x: 0, y: 0, z: 0 }, false); }
  wake() { if (!this.still) return; this.still = false; this.rest = 0; this.body.setGravityScale(1, true); this.body.wakeUp(); }
  get yaw() { const f = V(0, 0, 1).applyQuaternion(this.quat); return Math.atan2(f.x, f.z); } get forward() { return V(0, 0, 1).applyQuaternion(this.quat); }
  world3(x: number, y: number, z: number) { return V(x, y, z).applyQuaternion(this.quat).add(this.pos); } local(p: THREE.Vector3) { return p.clone().sub(this.pos).applyQuaternion(this.quat.clone().invert()); }
  get upright() { return V(0, 1, 0).applyQuaternion(this.quat).y > .4; } get dead() { return this.health <= 0; }
  /** Before the physics step. `ice` is 0 on dry road and 1 on sheet ice. */
  pre(dt: number, ice: number, active: boolean) {
    if (this.gone) return; if (this.still) { if (!active && !this.towed) { const v = this.body.linvel(); if (v.x * v.x + v.y * v.y + v.z * v.z > .01) this.wake(); else return; } else this.wake(); }
    const s = this.spec, c = this.ctl, P = this.pedals, v = this.speed, fast = Math.abs(v) / s.top, max = s.steer / (1 + Math.max(0, Math.abs(v) - 3) * .115), rate = Math.abs(P.steer) < .01 ? 5 : 3.2; this.steer += clamp(P.steer * max - this.steer, -rate * dt, rate * dt); const grip = s.grip * 1.9 * (1 - .8 * ice), load = this.hauling ? .75 : 1; let force = 0, brake = P.brake * s.mass * .012;
    if (this.engine && P.gas > 0) force = v < -1 ? 0 : P.gas * s.power * Math.max(0, 1 - fast ** 2) * load * (v < 7 ? 1.25 : 1); if (this.engine && P.gas < 0) force = v > 1 ? 0 : P.gas * s.power * .55 * Math.max(0, 1 + v / 8); if (P.gas > 0 && v < -1 || P.gas < 0 && v > 1) brake = Math.max(brake, s.mass * .017); if (!P.gas && !P.brake) brake = Math.max(brake, s.mass * (Math.abs(v) < .6 ? .02 : this.towed ? 0 : .0006)); if (this.towed) brake = 0; const slide = this.driver === 'player' ? 1 - .85 * ice : 1; brake *= slide;
    for (let i = 0; i < 4; i++) { const front = i < 2; c.setWheelSteering(i, front ? this.steer : 0); c.setWheelEngineForce(i, -force / 4); c.setWheelBrake(i, P.hand && !front ? s.mass * .02 * slide : brake); c.setWheelFrictionSlip(i, grip * (front ? 1 : P.hand ? .45 : 1.04)); c.setWheelSideFrictionStiffness(i, front ? .85 : P.hand ? .4 : .88); }
    c.updateVehicle(dt, undefined, ROAD); this.contact = 0; for (let i = 0; i < 4; i++) if (c.wheelIsInContact(i)) this.contact++;
    // Arcade help: stay upright in the air, and do not lean over in a turn.
    const up = V(0, 1, 0).applyQuaternion(this.quat), w = this.body.angvel(); if (this.contact < 3 && up.y > .1) { const t = up.cross(V(0, 1, 0)).multiplyScalar(6 * dt); this.body.setAngvel({ x: w.x * .985 + t.x, y: w.y, z: w.z * .985 + t.z }, true); }
    const side = V(1, 0, 0).applyQuaternion(this.quat).dot(this.vel); this.skid = this.contact > 1 && Math.abs(v) + Math.abs(side) > 3 ? clamp((Math.abs(side) - 1.6) / 3 + (P.hand && Math.abs(v) > 4 ? .5 : 0) + (P.brake > .8 && v > 6 ? .3 : 0), 0, 1) * (1 - ice * .7) : 0; if (this.contact > 2) { const k = side * Math.min(1, dt * (P.hand ? .4 : 2.6) * (1 - ice * .9)), r = V(1, 0, 0).applyQuaternion(this.quat); const l = this.body.linvel(); this.body.setLinvel({ x: l.x - r.x * k, y: l.y, z: l.z - r.z * k }, true); }
  }
  /** After it. Returns how hard the car has just been hit, in metres a second, or 0. */
  post(dt: number): number {
    for (let i = 0; i < this.opened.length; i++) this.opened[i] += clamp(this.opening[i] - this.opened[i], -dt * 2.8, dt * 2.8); this.lidAt += clamp(this.lidTo - this.lidAt, -dt * 1.9, dt * 1.9); if (this.gone) return 0; this.prevPos.copy(this.pos); this.prevQuat.copy(this.quat); if (this.still) return 0;
    const p = this.body.translation(), q = this.body.rotation(), v = this.body.linvel(); this.pos.set(p.x, p.y, p.z); this.quat.set(q.x, q.y, q.z, q.w); this.before.copy(this.vel); this.vel.set(v.x, v.y, v.z); this.speed = this.vel.dot(this.forward); this.roll += this.speed * dt / this.spec.wheel; if (this.contact) this.fell = 0; else this.fell += dt;
    const idle = this.vel.lengthSq() < .003 && this.contact > 2 && !this.pedals.gas && !this.towed && !this.hauling; this.rest = idle ? this.rest + dt : 0; if (this.rest > .7) this.settle();
    const dv = this.vel.clone().sub(this.before); dv.y *= .5; const hit = dv.length(); if (hit < 1.1) return 0;
    const l = dv.clone().applyQuaternion(this.quat.clone().invert()).normalize().negate(), s = this.spec, k = Math.min(Math.abs(s.W / 2 / (l.x || 1e-6)), Math.abs(s.L / 2 / (l.z || 1e-6))); if (Math.abs(l.y) < .8 && this.dents.length < 14 && hit > 1.6) { this.dents.push({ x: +(l.x * k).toFixed(2), y: +(s.sill + .35).toFixed(2), z: +(l.z * k).toFixed(2), d: +Math.min(.34, (hit - 1) * .05).toFixed(3) }); this.touched = true; this.rig?.crumple(); }
    this.health = Math.max(0, this.health - (hit - 1) * 5.2 / s.tough); this.lastHit = hit; this.hits++; if (this.dead) this.engine = false; return hit;
  }
  /** Turned back at the edge of the map. */
  turn(inward: THREE.Vector3) { const v = V(this.vel.x, this.vel.y, this.vel.z), n = inward.normalize(), k = v.dot(n); if (k < 1.5) { v.addScaledVector(n, 1.5 - k); this.body.setLinvel(v, true); } }
  /** Already moving. */
  roll2(v: number) { const f = this.forward.multiplyScalar(v); this.wake(); this.body.setLinvel(f, true); this.vel.copy(f); this.before.copy(f); this.speed = v; }
  hook(c: Car) { this.hauling = c; c.towed = this; c.wake(); this.wake(); const a = { x: 0, y: .55, z: -this.spec.L / 2 - .35 }, b = { x: 0, y: .42, z: c.spec.L / 2 + .1 }; this.joint = this.world.createImpulseJoint(RAPIER.JointData.spherical(a, b), this.body, c.body, true); this.joint.setContactsEnabled(false); this.boom = 1; }
  unhook() { const t = this.towed ? this.towed : this; if (!t.hauling) return; if (t.joint) this.world.removeImpulseJoint(t.joint, true); t.joint = null; t.hauling.towed = null; t.hauling.wake(); t.hauling.touched = true; t.hauling = null; t.boom = 0; }
  doorAt(i: number) { const d = this.info.doors[i]; return this.world3(...d.handle); } lidPoint() { return this.world3(...this.info.lid!.handle); } get seatAt() { const s = this.spec.seat; return this.world3(s.x, s.y + .07, s.z + .02); }
  /** The doors people get in by: the front one on each side. */
  get fronts() { const n = this.info.doors.length; return [n - 2, n - 1]; }
  swing(i: number, open: boolean) { if (this.opening[i] === +open) return; this.opening[i] = +open; audio.play(open ? 'latch' : 'thud', this.doorAt(i), .7); }
  flipLid(open = !this.lidTo) { this.lidTo = +open; audio.play(open ? 'latch' : 'thud', this.lidPoint(), .8); }
  draw(alpha: number, dt: number) { const r = this.rig!; r.root.position.lerpVectors(this.prevPos, this.pos, alpha); r.root.quaternion.slerpQuaternions(this.prevQuat, this.quat, alpha); this.info.doors.forEach((d, i) => { r.doors[i].rotation.y = -d.side * this.opened[i] * 1.12; }); if (r.lid) r.lid.rotation.x = -this.lidAt * (this.spec.trunk!.gate ? -1.45 : -1.15) * (this.spec.trunk!.gate ? 1 : 1);
    r.wheels.forEach((w, i) => { const c = this.ctl; w.rotation.y = i < 2 ? this.steer : 0; w.children[0].rotation.x = this.roll; const len = this.still ? .28 : (c.wheelSuspensionLength(i) ?? .28); w.position.y = this.spec.wheel + .28 - clamp(len, .1, .46); }); if (r.boom) r.boom.rotation.x += ((this.hauling ? .34 : .12) - r.boom.rotation.x) * Math.min(1, dt * 2.5); if (r.blade) r.blade.position.y += ((this.blade ? .02 : .42) - r.blade.position.y) * Math.min(1, dt * 4); for (const p of r.panes) p.m.visible = !this.broken.has(p.id);
    (r.mat.userData.glow.value as THREE.Vector3).set(this.lights && !this.dead ? 5 : 0, (this.lights ? 1.1 : 0) + (this.engine && this.pedals.brake > .1 || this.engine && this.pedals.gas < 0 && this.speed > .5 ? 4 : 0), this.beacon ? 3.5 * Math.max(0, Math.sin(performance.now() * .009)) : 0); }
  get beacon() { return !!this.spec.gear && this.engine && !!this.driver || this.siren; }
  save() { const r = (n: number) => +n.toFixed(3); return { k: this.spec.id, c: this.paint, p: this.pos.toArray().map(r), q: this.quat.toArray().map(r), h: r(this.health), d: this.dents.map(d => [d.x, d.y, d.z, d.d]), l: +this.locked, t: this.trunk, b: [...this.broken], o: this.owner, m: +this.mine, w: +this.hot, f: this.ticket, g: +this.gone }; }
  load(d: ReturnType<Car['save']>) { this.set(V(...d.p as [number, number, number]), new THREE.Quaternion(...d.q as [number, number, number, number])); this.health = d.h; this.dents = d.d.map(([x, y, z, k]) => ({ x, y, z, d: k })); this.locked = !!d.l; this.trunk = d.t; this.broken = new Set(d.b); this.owner = d.o; this.mine = !!d.m; this.hot = !!d.w; this.ticket = d.f; this.touched = true; this.hide(!!d.g); if (!this.gone) this.wake(); }
  /** Beaten out, painted, and new glass. */ mend() { this.health = 100; this.dents = []; this.broken.clear(); this.touched = true; this.rig?.wear(this); }
  free() { this.unhook(); this.world.removeVehicleController(this.ctl); this.world.removeRigidBody(this.body); }
}
const UP = new THREE.Vector3(0, 1, 0);
