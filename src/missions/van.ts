import * as THREE from 'three';
import { audio } from '../core/audio';
import { RAPIER, G, groups } from '../core/physics';
import { VAN } from '../data/missions';
import { YARD_LOT as Y } from '../data/ban';
import { Driver } from '../vehicles/driver';
import type { Car } from '../vehicles/car';
import type { Missions, Mission } from './missions';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), LAMP = V(50, 6.4, 56.5), R = 3.1, BLOCK = groups(0xffff, G.WORLD | G.CAR | G.DOOR);
/** Where the light goes on its own, round and round. */
const LOOP: [number, number][] = [[42.5, 81], [46, 74], [44.5, 65], [50, 62.5], [50.2, 72], [54, 80], [59, 79], [59.5, 70], [54, 64.5], [50, 68], [46, 82]];
/** The other cars he is keeping, standing in rows with gaps between. */
const ROWS: [string, number, number, number, number][] = [['sedan', 0x55606a, 48.2, 80.2, 0], ['suv', 0x2f3a33, 48.1, 74.4, 0], ['hatch', 0x8c8f92, 48.3, 68.6, 3.14], ['suv', 0x6b2a2a, 52.3, 77.6, 3.14], ['sedan', 0x24364a, 52.2, 71.6, 0], ['sedan', 0xb9b4a6, 56, 72.6, 0], ['van', 0xd8d5cc, 40.6, 71.7, 1.571], ['sedan', 0x394a3f, 40.6, 78.9, 1.571], ['hatch', 0x7a6a3c, 40.6, 65.4, 1.571], ['suv', 0x9aa0a4, 51.2, 59.6, 0]];
const BOARD = V(62.85, 1.45, 74.5), NUMBERS = ['417', '471', '147', '741', '714', '174', '411', '717'];
interface D { loop: number; at: THREE.Vector3; look: { at: THREE.Vector3; t: number } | null; seen: number; van: Car; cone: THREE.Mesh; pool: THREE.Mesh; truck: Driver | null; lost: number; hook: number; soon: number; health: number; out: number }
let d: D, d0: THREE.Object3D;
/** Is this place in the light, with nothing between? */
function lit(M: Missions, p: THREE.Vector3, h: number, at = d.at) { if (Math.hypot(p.x - at.x, p.z - at.z) > R + .1) return false; const to = V(p.x, p.y + h, p.z).sub(LAMP), L = to.length(); return !M.W.physics.castRay(new RAPIER.Ray(LAMP, to.divideScalar(L)), L - .35, true, undefined, BLOCK); }
export const van: Mission & { foresee: typeof foresee } = {
  foresee,
  text: VAN,
  setup(M) {
    const W = M.W; W.traffic.clear = true; for (const c of [...W.cars.all]) if (c.pos.x > Y.x[0] && c.pos.x < Y.x[1] && c.pos.z > Y.z[0] && c.pos.z < Y.z[1] && c !== W.traffic.truck && !c.spec.gear) c.hide(true); ROWS.forEach(([k, p, x, z, a], i) => M.car('row' + i, k, p, x, z, a)); const T = W.traffic.truck; T.unhook(); T.hide(false); T.place(Y.truck[0], 0, Y.truck[1], Y.truck[2]); T.locked = true;
    const v = M.car('van', 'van', 0x8a3f24, 40.6, 60.9, 1.571); M.data.tag ??= NUMBERS[Math.floor(Math.random() * NUMBERS.length)];
    const pole = M.prop(new THREE.Group()), steel = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: .6, metalness: .5 }); { const a = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 6.4, 10), steel); a.position.set(LAMP.x, 3.2, LAMP.z - .3); const h = new THREE.Mesh(new THREE.BoxGeometry(.5, .34, .34), steel); h.position.set(LAMP.x, 6.5, LAMP.z - .15); pole.add(a, h); }
    const glow = (o: number) => new THREE.MeshBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); const cone = M.prop(new THREE.Mesh(new THREE.ConeGeometry(1, 1, 28, 1, true).translate(0, -.5, 0), glow(.05))), pool = M.prop(new THREE.Mesh(new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), glow(.13)));
    { const m = M.prop(tag(M.data.tag as string)), p = v.world3(.25, 1.42, 1.28); m.position.copy(p); m.rotation.set(-.7, v.yaw, 0, 'YXZ'); m.scale.setScalar(1.5); d0 = m; }
    // The board with the keys on it.
    { const b = M.prop(new THREE.Group()), wood = new THREE.Mesh(new THREE.BoxGeometry(.05, .62, .95), new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: .9 })); b.add(wood); NUMBERS.forEach((n, i) => { const m = tag(n); m.rotation.y = -Math.PI / 2; m.position.set(-.03, i < 4 ? .13 : -.16, -.33 + (i % 4) * .22); b.add(m); }); b.position.copy(BOARD); }
    for (const [i, [x, z]] of ([[57.2, 85.4], [39.5, 85.4], [62.4, 85.4]] as const).entries()) M.target('bang' + i, 'Fence', V(x, 1.2, z), () => M.W.player.pos.z > Y.z[1] + .1 ? [{ label: 'Bang on it', run: () => { audio.play('wood', V(x, 1.2, z), 1.2); audio.play('rattle', V(x, 1.2, z)); hear(V(x, 0, z - 2.5), 4.5); } }] : [], .5, true);
    d = { loop: 0, at: V(LOOP[0][0], 0, LOOP[0][1]), look: null, seen: 0, van: v, cone, pool, truck: null, lost: 0, hook: 0, soon: 0, health: v.health, out: 0 };
    M.place('nell', [52, .2, 90.6, Math.PI], [57.6, .2, 87.4, Math.PI]);
  },
  always(M, dt) {
    if (M.at >= 4) { d.pool.visible = d.cone.visible = false; M.W.cars.lantern = null; return; }
    // The lamp follows its loop, or whatever it heard.
    sweep(d, dt);
    const P = M.W.player, c = M.W.cars.car; if (!c && P.mode === 'ground' && P.speed > 3 && P.pos.z < Y.z[1] + 5 && P.pos.z > Y.z[0] - 4 && (d.soon -= dt) <= 0) { d.soon = .8; hear(P.pos, 1.6); M.tip = 'It heard you. Walk, do not run.'; }
    let in1 = false; for (const f of [M.W.people.player, M.W.crew.partner.f]) { const p = f.body.pos, low = f.body.stance; if (lit(M, p, low === 'crawl' ? .3 : low === 'crouch' ? .7 : 1.25) && !(f === M.W.people.player && c && c !== d.van)) in1 = true; } if (c === d.van && lit(M, c.pos, 1.6)) in1 = true;
    d.seen = Math.max(0, Math.min(1, d.seen + (in1 ? dt / (P.stance === 'stand' ? .75 : 1.15) : -dt * .7))); if (d.seen > .5) M.lose('dark'); M.bar = { label: in1 ? 'In the light' : 'In the dark', v: d.seen, hot: d.seen > .02 }; M.heat = d.seen; if (d.seen >= 1) return 'The light found you, and it stayed.';
  },
  draw(M) { d0.visible = M.at < 3;
    if (M.at >= 4) return; const y = .2, L = LAMP.distanceTo(d.at); d.pool.position.set(d.at.x, y, d.at.z); d.pool.scale.setScalar(R); d.cone.position.copy(LAMP); d.cone.scale.set(R, L, R); d.cone.quaternion.setFromUnitVectors(V(0, -1, 0), d.at.clone().sub(LAMP).normalize()); (d.pool.material as THREE.MeshBasicMaterial).color.setHex(d.look ? 0xff9a6b : 0xffe9b8); if (!M.W.cars.car) M.W.cars.lantern = { from: LAMP, to: d.at, angle: Math.atan(R / L) * 1.12, power: 900 }; else M.W.cars.lantern = null;
  },
  stages: [
    { id: 'in', begin(M) { M.aim(50, 84, 'The yard', 2.6); }, step(M) { return inside(M.W.player.pos) || undefined; } },
    { id: 'tag', begin(M) { if (M.fresh) M.place('nell', [45, .2, 83.4, Math.PI], [57.6, .2, 87.4, Math.PI]); M.aim(43, 60.9, 'The van', 2.3); M.target('tag', 'Tag on the windshield', d.van.world3(0, 1.35, 1.35), () => [{ label: 'Read it', run: () => { M.data.read = true; audio.play('page', d.van.pos); M.note(`Tag number ${M.data.tag}.`); } }], .6); }, step(M) { return M.data.read ? true : undefined; } },
    { id: 'key', begin(M) { M.data.read = true; if (M.fresh) M.place('nell', [44.2, .2, 62.4, Math.PI / 2], [57.6, .2, 87.4, Math.PI]); M.aim(BOARD.x - .4, BOARD.z, 'Keys', 2);
      NUMBERS.forEach((n, i) => M.target('key' + n, `Key ${n}`, BOARD.clone().add(V(-.05, i < 4 ? .13 : -.16, -.33 + (i % 4) * .22)), () => [{ label: 'Take it', run: () => { if (n === M.data.tag) { M.data.key = true; audio.play('keys', BOARD); M.note(`Key ${n}. It has our tape on it.`); } else { M.lose('key'); audio.play('metal', BOARD, 1.3); audio.play('rattle', BOARD); hear(V(BOARD.x - 1.6, 0, BOARD.z), 3.2); M.note(`${n} is somebody else's. The whole board rattles.`); } } }], .07)); },
      step(M) { return M.data.key ? true : M.W.cars.car === d.van ? true : undefined; } },
    { id: 'go', begin(M) { M.data.key = true; if (M.fresh) M.place('nell', [61.4, .2, 76.6, -Math.PI / 2], [57.6, .2, 87.4, Math.PI]); M.W.crew.partner.f.place(60.4, .2, 86.6, Math.PI); d.van.mine = true; M.aim(42.6, 62.6, 'The van', 2.3); d.health = d.van.health; },
      step(M) { const c = M.W.cars.car; if (c && c !== d.van) return 'Wrong car, right yard. He heard it start.'; if (c === d.van && !M.data.gate) { M.data.gate = true; for (const g of M.W.doors.filter(g => g.spec.id.startsWith('yard.'))) { g.locked = false; if (!g.open) g.toggle(); } audio.play('rattle', V(57.2, 1.3, 85)); M.aim(57.2, 86, 'The gate', 2.4); M.W.crew.partner.speak(M.W.crew.partner.who === 'dez' ? 'Gate is open! Go, go, go!' : 'Open! Drive it like you stole it!'); } return c === d.van && d.van.pos.z > 88.5 || undefined; } },
    { id: 'lose', begin(M) { const W = M.W, v = d.van; v.mine = true; if (M.fresh) { M.place('nell', [57.4, .2, 91, 0], [60.4, .2, 86.6, Math.PI]); v.place(57.9, .01, 97, .1); v.locked = false; W.cars.enter(v, 0); d.health = v.health; for (const g of W.doors.filter(g => g.spec.id.startsWith('yard.'))) { g.locked = false; if (!g.open) g.toggle(); } } M.tune = 'drive'; M.goals = []; W.crew.partner.f.place(60.4, .2, 86.6, Math.PI); W.crew.partner.speak('Truck! He is awake! Go!'); W.traffic.clear = false; const T = W.traffic.truck; T.place(Y.truck[0], 0, 70, 0); T.wake(); d.truck = new Driver(T, 'towtruck', W.traffic.street); d.truck.wild = true; d.truck.hurry = 1.5; d.truck.trail([[60, 70], [57.4, 79], [57.2, 88], [57.9, 97]]); d.lost = 0; d.hook = -3; d.soon = 0; d.out = 0; },
      step(M, dt) {
        const W = M.W, v = d.van, D = d.truck!, T = D.car, c = W.cars.car; if (v.dead) return 'The van is finished.'; if (v.health < d.health - .02) M.lose('clean'); if (c !== v) { d.out += dt; M.tip = 'Get back in the van.'; if (d.out > 9) return 'You left the van, and he took it.'; } else d.out = 0;
        D.step(dt); const far = T.pos.distanceTo(v.pos); if ((d.soon -= dt) <= 0 && T.pos.z > 90 || D.done) { d.soon = 1.1; if (far < 13) D.trail([[T.pos.x, T.pos.z], [v.pos.x, v.pos.z], [v.pos.x + v.forward.x * 7, v.pos.z + v.forward.z * 7]]); else D.goTo(v.pos.x, v.pos.z); }
        const see = far < 62 && W.law.spotClear(T.pos.clone().setY(1.9), v.pos.clone().setY(1.6)); d.lost = Math.max(0, Math.min(1, d.lost + dt * (far > 85 ? .3 : !see ? .14 : far > 48 ? .06 : -.25))); if (far < 6.6 && Math.abs(v.speed) < 1.8) d.hook += dt; else d.hook = Math.max(Math.min(d.hook, 0), d.hook - dt); M.heat = see ? Math.max(.3, 1 - far / 60) : .2; M.bar = { label: see ? 'He sees you' : 'Losing him', v: d.lost, hot: see }; M.goals = [{ x: T.pos.x, z: T.pos.z, kind: 'police', keep: true }]; if (d.hook > 1.5) return 'He has the hook under you.'; return d.lost >= 1 || undefined;
      } },
  ],
  reward(M) { const C = M.W.cars; if (!C.byId('ourvan')) { const v = C.add('ourvan', 'van', 0x8a3f24); v.mine = true; v.owner = 'player'; v.locked = true; v.touched = true; v.place(-14, .02, -38.4, Math.PI / 2); } M.W.people.facts.add('van'); },
};
/** A cardboard tag with a number on it. */
export function tag(n: string) { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#e9d9a4'; g.fillRect(0, 0, 96, 64); g.fillStyle = '#1b1a17'; g.font = '700 42px Georgia'; g.textAlign = 'center'; g.fillText(n, 48, 48); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(.17, .115), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .3, side: THREE.DoubleSide })); }
const inside = (p: THREE.Vector3) => p.x > Y.x[0] + .3 && p.x < Y.x[1] - .3 && p.z > Y.z[0] + .3 && p.z < Y.z[1] - .4 && p.y < 1.2;
/** Moves the lamp on: round its loop, or over to whatever it heard. */
function sweep(s: Pick<D, 'at' | 'look' | 'loop'>, dt: number) { const goal = V(); let v = 4.1; if (s.look) { goal.copy(s.look.at); v = 11; if ((s.look.t -= dt) <= 0) s.look = null; } else { const g = LOOP[s.loop]; goal.set(g[0], 0, g[1]); if (s.at.distanceTo(goal) < .25) s.loop = (s.loop + 1) % LOOP.length; } const to = goal.sub(s.at).setY(0), L = to.length(); if (L > .01) s.at.addScaledVector(to, Math.min(1, v * dt / L)); }
/** For the play-test, which reads the light the way someone does who has watched it go round once: would this walk be safe, starting now? */
export function foresee(M: Missions, path: [number, number][], speed: number, rest = 0) { const s = { at: d.at.clone(), look: d.look && { at: d.look.at, t: d.look.t }, loop: d.loop }, p = V(path[0][0], .2, path[0][1]); let i = 1, bad = 0; for (let t = 0; t < 30; t += .1) { sweep(s, .1); if (i < path.length) { const [x, z] = path[i], L = Math.hypot(x - p.x, z - p.z); if (L < speed * .1) i++; else { p.x += (x - p.x) / L * speed * .1; p.z += (z - p.z) / L * speed * .1; } } else if ((rest -= .1) < 0) return true; bad = lit(M, p, .7, s.at) ? bad + .1 : 0; if (bad > .35) return false; } return true; }
/** Something made a noise: the lamp swings round to it. */
function hear(at: THREE.Vector3, t: number) { d.look = { at: V(Math.max(Y.x[0] + 2, Math.min(Y.x[1] - 2, at.x)), 0, Math.max(Y.z[0] + 3, Math.min(Y.z[1] - 1, at.z))), t }; audio.play('squeak', LAMP, .7); }
