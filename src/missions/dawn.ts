import * as THREE from 'three';
import { audio } from '../core/audio';
import { YARD_LOT as Y } from '../data/ban';
import { DAWN } from '../data/missions';
import { Driver } from '../vehicles/driver';
import type { Car } from '../vehicles/car';
import type { Missions, Mission } from './missions';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** What he towed this week and will not give back: kind, paint, and where it stands in the yard. */
const FLEET: [string, number, number, number, number][] = [['hatch', 0x3f6f73, 47.6, 72, 0], ['sedan', 0xc9b27a, 52, 72, 0], ['suv', 0x2f4a3a, 47.6, 64, 0], ['sedan', 0x7a2d2d, 52, 64, 0], ['hatch', 0xd9d4c6, 41, 70, 1.571], ['van', 0x5c6b86, 41, 63, 1.571]];
/** Round the block, by the corners. */
const BEAT: [number, number][] = [[85, 123], [107, 72], [95, 10], [10, -1.5], [-48.3, 36], [-5, 146], [27, 147], [48, 129]];
interface Bay { x: number; z: number; yaw: number; car: Car | null; m: THREE.Mesh }
interface D { bays: Bay[]; cars: Car[]; truck: Driver; leg: number; seen: number; still: number; street: number; t: number; line: number }
let d: D;
/** How a car stands in a bay: along it, across it, and how far it is turned. Nose either way will do. */
export function fit(c: Car, b: { x: number; z: number; yaw: number }) { const x = c.pos.x - b.x, z = c.pos.z - b.z, s = Math.sin(b.yaw), k = Math.cos(b.yaw); let a = Math.abs(wrap(c.yaw - b.yaw)); a = Math.min(a, Math.PI - a); return { along: Math.abs(x * s + z * k), across: Math.abs(x * k - z * s), turn: a }; }
function outline(done: boolean) { const c = document.createElement('canvas'); c.width = 128; c.height = 320; const g = c.getContext('2d')!; g.strokeStyle = done ? '#8fe0a0' : '#fff6da'; g.lineWidth = 9; g.setLineDash(done ? [] : [30, 16]); g.strokeRect(9, 9, 110, 302); if (done) { g.beginPath(); g.moveTo(38, 160); g.lineTo(58, 184); g.lineTo(94, 130); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
let lines: [THREE.CanvasTexture, THREE.CanvasTexture] | null = null;
/** Out of the parked car and over to the yard, where the other one is waiting by the next. */
function next(M: Missions) {
  const i = d.cars.findIndex(c => !d.bays.some(b => b.car === c)); if (i < 0) return; const c = d.cars[i], at = c.doorAt(c.fronts[0]), out = at.clone().sub(c.pos).setY(0).normalize(), p = at.addScaledVector(out, .55), who = M.data.who === 'nell' ? 'dez' : 'nell'; M.data.who = who; c.locked = false; c.mine = true;
  const b = d.bays.filter(b => b.car).at(-1), side = b ? V(b.x + Math.cos(b.yaw) * -2.6, .3, b.z + Math.sin(b.yaw) * 2.6) : V(62, .2, 90.5); M.place(who, [p.x, .2, p.z, Math.atan2(-out.x, -out.z)], [side.x, side.y, side.z, 0]); M.aim(c.pos.x, c.pos.z, 'The next car', 2.2);
}
/** Whoever has the truck tonight: Gus, or the new man if Gus is no longer with us. */
const driver = (M: Missions) => ['gus', 'eddie'].filter(i => !M.W.people.graves.has(i)).map(i => M.W.people.byId(i))[0];
const count = () => d.bays.filter(b => b.car).length;
function mark(M: Missions) { const c = M.W.cars.car; if (!c) return; const T = d.truck.car; M.goals = [...d.bays.filter(b => !b.car).map(b => ({ x: b.x, z: b.z, y: 2.1, kind: 'goal', label: 'A place on his street', keep: true })), { x: T.pos.x, z: T.pos.z, kind: 'police', keep: true }] as unknown as typeof M.goals; }
/** Runs until so many cars stand on the street. */
function until(n: number, soft = false) {
  return (M: Missions, dt: number): true | string | void => {
    const W = M.W, c = W.cars.car; if (d.seen >= 1) { if (soft) { M.note('He has that one. Leave it. Four is plenty.'); return true; } return 'The truck stops. He gets out, puts the hook on, and says nothing at all.'; }
    if (soft && M.left < .3) return true; for (const k of d.cars) if (k.dead) return 'That one will not be driving anywhere again.';
    if (!c) { if (!W.cars.entering) { /* Out of the car halfway: the way back to it. */ const k = d.cars.find(c => !d.bays.some(b => b.car === c)); if (k) M.goals = [{ x: k.pos.x, z: k.pos.z, y: 2.2, kind: 'goal', label: 'Back to the car', keep: true }] as unknown as typeof M.goals; } return; } if (!d.cars.includes(c)) return 'Wrong car. That one belongs to somebody who pays him.'; mark(M);
    let b: Bay | null = null; for (const q of d.bays) if (!q.car) { const f = fit(c, q); if (f.along < 1.25 && f.across < .8 && f.turn < .28) b = q; } if (!b) { d.still = 0; return; } M.tip = 'Between the lines. Stop there.'; if (Math.abs(c.speed) > .35) { d.still = 0; return; } const f = fit(c, b), neat = f.along < .75 && f.across < .42 && f.turn < .12; /* Crooked: there is time to straighten it before it counts. */ if (!neat) M.tip = 'That will do, if you leave it. Pull forward to straighten it.'; if ((d.still += dt) < (neat ? .45 : 2.8)) return; b.car = c; d.still = 0; if (!neat) M.lose('square'); audio.play('lock', c.pos); c.pedals.gas = 0; W.cars.leave(true); c.locked = true; c.engine = false; c.lights = false; (b.m.material as THREE.MeshBasicMaterial).map = lines![1];
    M.data.set = d.bays.map(q => q.car ? [d.cars.indexOf(q.car), q.car.pos.x, q.car.pos.z, q.car.yaw] : null); M.note(neat ? `Perfect. ${count()} on his street.` : `It will do. ${count()} on his street.`); if (count() >= n) return true; next(M);
  };
}
export const dawn: Mission & { peek: () => D } = {
  text: DAWN, peek: () => d,
  setup(M) {
    const W = M.W, R = W.cars.roads; W.traffic.clear = true; W.traffic.orders = () => false; if (!W.lights.get('job.yard')) W.lights.add({ id: 'job.yard', at: V(50, 5.6, 71), color: 0xffd9a0, power: 90, range: 26, on: true }); const T = W.traffic.truck; T.unhook(); T.hide(false); T.locked = true;
    const at = R.spots.filter(s => R.lanes[s.lane].road === R.lanes[37].road && s.z > 24 && s.z < 96), take = (dir: number, k: number) => at.filter(s => R.lanes[s.lane].dir === dir).filter((_, i) => i % 3 === k); const bays = [...take(-1, 0).slice(-3), ...take(1, 1).slice(-3)];
    for (const c of [...W.cars.all]) if (c !== T && !c.spec.gear && (c.pos.x > Y.x[0] && c.pos.x < Y.x[1] && c.pos.z > Y.z[0] && c.pos.z < Y.z[1] || bays.some(b => Math.hypot(b.x - c.pos.x, b.z - c.pos.z) < 8))) c.hide(true);
    lines ??= [outline(false), outline(true)]; d = { bays: bays.map(b => { const m = M.prop(new THREE.Mesh(new THREE.PlaneGeometry(2.15, 5.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: lines![0], transparent: true, opacity: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); m.position.set(b.x, .035, b.z); m.rotation.y = b.yaw; return { x: b.x, z: b.z, yaw: b.yaw, car: null, m }; }), cars: FLEET.map(([k, p, x, z, a], i) => M.car('five' + i, k, p, x, z, a)), truck: null as unknown as Driver, leg: 0, seen: 0, still: 0, street: 0, t: 0, line: 0 };
    ((M.data.set ?? []) as ([number, number, number, number] | null)[]).forEach((s, i) => { if (!s) return; const c = d.cars[s[0]]; c.place(s[1], .01, s[2], s[3]); d.bays[i].car = c; (d.bays[i].m.material as THREE.MeshBasicMaterial).map = lines![1]; });
    // Skipped to a later part: as many as that part starts with are already there.
    const need = [0, 2, 4, 4][M.at] ?? 0; for (let i = 0; count() < need; i++) { const b = d.bays[i], c = d.cars.find(c => !d.bays.some(q => q.car === c))!; if (b.car) continue; c.place(b.x, .01, b.z, b.yaw); b.car = c; (b.m.material as THREE.MeshBasicMaterial).map = lines[1]; }
    for (const g of W.doors.filter(g => g.spec.id.startsWith('yard.'))) { g.locked = false; if (!g.open) g.toggle(); }
    T.place(-49, .01, 60, 0); T.wake(); d.truck = new Driver(T, 'towtruck', W.traffic.street); d.truck.hurry = .8; d.leg = 5; M.data.who ??= 'dez';
  },
  always(M, dt) {
    const W = M.W, D = d.truck, T = D.car, c = W.cars.car, p = c ? c.pos : W.player.pos; if (M.at === 3) return; if (!D.path || D.done || D.stuck > 20) { const [x, z] = BEAT[d.leg]; d.leg = (d.leg + 1) % BEAT.length; D.goTo(x, z); } D.step(dt);
    // Gus: he sees what moves. A parked car is just a parked car, unless it is right in front of him.
    const to = p.clone().sub(T.pos).setY(0), L = to.length(), ahead = (to.x * T.forward.x + to.z * T.forward.z) / (L || 1), clear = L < 46 && W.law.spotClear(T.pos.clone().setY(1.9).addScaledVector(T.forward, 2.6), p.clone().setY(1.2)), moving = c ? Math.abs(c.speed) > .8 : W.player.speed > 1.8, sees = clear && (ahead > .45 || L < 9) && (moving || !!c && L < 7.5 && ahead > .7);
    d.seen = Math.max(0, Math.min(1, d.seen + (sees ? dt * (.22 + .5 * (1 - L / 46)) : -dt * .28))); if (d.seen > .5) M.lose('ghost'); M.heat = Math.max(d.seen, L < 60 ? .35 : .1); M.bar = { label: sees ? 'He is looking. Stop the car' : L < 46 ? clear ? 'He is close. Sit still' : 'He is round the corner' : `${count()} of 6 on his street`, v: sees || d.seen > .02 ? d.seen : count() / 6, hot: sees || d.seen > .4 }; if (L < 55) M.tag('gus', T.pos.clone().setY(3.4), driver(M)?.name.split(' ')[0] ?? 'Tow truck', sees);
  },
  finish(M) { if (d?.truck) d.truck.quit(); const W = M.W; W.traffic.clear = false; W.traffic.orders = null; W.lights.lamps = W.lights.lamps.filter(l => l.id !== 'job.yard'); },
  stages: [
    { id: 'two', begin(M) { M.left = 170; next(M); }, step: until(2) },
    { id: 'four', begin(M) { M.left = 160; next(M); }, step: until(4) },
    { id: 'six', begin(M) { M.left = 150; next(M); }, step(M, dt) { const r = until(6, true)(M, dt); if (r === true && count() < 6) M.lose('six'); return r; } },
    { id: 'five', begin(M) {
      const W = M.W, b = d.bays.filter(b => b.car)[0], T = d.truck.car, s = Math.sin(b.yaw), k = Math.cos(b.yaw), out = -1; if (W.cars.car) W.cars.leave(true); M.swap = false; d.truck.quit(); T.place(b.x + k * 2.9 - s * 1.5, .01, b.z - s * 2.9 - k * 1.5, b.yaw); W.traffic.mercy = true; W.clock.to(5); W.traffic.mercy = false; T.lights = true; d.t = 0; d.line = 0;
      const boss = M.actor('carmody'), bx = b.x + k * 2.4 * out, bz = b.z - s * 2.4 * out; boss.enter([bx + s * 1.2, .2, bz + k * 1.2], Math.atan2(-k * out, s * out)); boss.script = () => {}; driver(M)?.arrive([bx - s * 1.1, bz - k * 1.1]); const far = 6.5; M.place('nell', [bx - s * far, .2, bz - k * far, b.yaw], [bx - s * (far - .3) - k * 1.1, .2, bz - k * (far - .3) + s * 1.1, b.yaw]); M.tune = 'halls'; M.heat = 0; M.goals = []; },
      step(M, dt) { d.t += dt; const boss = M.actor('carmody'), g = driver(M), n = count(), say: [number, () => void][] = [[1, () => boss.speak(`${g ? g.name.split(' ')[0] + '. ' : ''}It is five in the morning. What are these?`)], [4.4, () => g?.speak(`Cars, boss. ${n === 6 ? 'Six' : n === 5 ? 'Five' : 'Four'} of them. On your street. Overnight.`)], [8.2, () => boss.speak('Those are my cars. Those are the ones that do not exist.')], [12, () => g?.speak('Ban is a ban, boss. That is $275 each.')], [15.6, () => boss.speak('I would like to go back inside now.')]]; while (d.line < say.length && d.t > say[d.line][0]) say[d.line++][1](); M.bar = null; return d.t > 19 || undefined; } },
  ],
  reward(M) { M.W.people.facts.add('dawn'); },
};
