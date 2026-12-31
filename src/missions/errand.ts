import * as THREE from 'three';
import { audio } from '../core/audio';
import { FAVOR, SOUP } from '../data/side';
import type { Car } from '../vehicles/car';
import type { Mission } from './missions';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Who is waiting for soup, where, and what comes back through the door. */
const DOORS: [string, number, number, number, string][] = [['The night desk at the clinic', 74.3, 1.2, -13.1, '"On the step is fine. You are an angel. Is that dill?"'], ['Number 14, upstairs', 2.4, 2.1, -11, '"Leave it! I am not dressed! Thank you! Leave it!"'], ['Second Thoughts, the bookshop', -35, .75, 27.1, '"I will pay you in paperbacks. No? Then in gratitude."']];
interface Pot { group: THREE.Group; soup: THREE.Mesh; slosh: number; spilled: number; given: Set<number>; wave: number }
let s: Pot;
export const soup: Mission & { peek: () => Pot } = {
  text: SOUP, side: 'S', peek: () => s,
  setup(M) {
    M.W.traffic.clear = false; const g = M.prop(new THREE.Group()), steel = new THREE.MeshStandardMaterial({ color: 0xaeb4b6, roughness: .32, metalness: .85 }), body = new THREE.Mesh(new THREE.CylinderGeometry(.15, .14, .2, 28, 1, true), steel), foot = new THREE.Mesh(new THREE.CircleGeometry(.14, 28).rotateX(Math.PI / 2), steel), top = new THREE.Mesh(new THREE.CircleGeometry(.146, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: .25 })); steel.side = THREE.DoubleSide; foot.position.y = -.1; top.position.y = .07;
    for (const x of [-.185, .185]) { const h = new THREE.Mesh(new THREE.TorusGeometry(.04, .009, 8, 16), steel); h.rotation.x = Math.PI / 2; h.position.set(x, .05, 0); g.add(h); } g.add(body, foot, top); s = { group: g, soup: top, slosh: 0, spilled: 0, given: new Set(), wave: 0 }; M.place('nell', [41.8, .2, -6, 0], [39.6, .2, -5.4, 0]); M.W.crew.partner.hold = true; M.swap = false;
    if (M.W.things.hands.held) M.W.things.hands.drop();
  },
  draw(M, dt) { const p = M.W.player, a = p.yaw; s.wave += dt * 11; s.group.position.set(p.pos.x + Math.sin(a) * .36, p.pos.y + (p.stance === 'stand' ? 1.08 : .7), p.pos.z + Math.cos(a) * .36); s.group.rotation.set(0, a, 0); s.soup.rotation.set(Math.sin(s.wave) * s.slosh * .32, 0, Math.cos(s.wave * .83) * s.slosh * .32); s.soup.position.y = .07 - s.spilled * .035; s.group.updateMatrixWorld(); const av = M.W.people.player.av; if (p.mode === 'ground') { av.touch('Left', s.group.localToWorld(V(.19, .05, 0)), .2); av.touch('Right', s.group.localToWorld(V(-.19, .05, 0)), .2); } },
  stages: [{ id: 'carry', begin(M) { M.left = 90; DOORS.forEach(([name, x, y, z, thanks], i) => M.target('door' + i, name, V(x, y, z), () => s.given.has(i) ? [] : [{ label: 'Knock, and leave the soup', run: () => { s.given.add(i); audio.play('wood', V(x, y, z), .8); M.note(thanks); } }], .8)); },
    step(M, dt) {
      const p = M.W.player, v = p.mode === 'ground' ? p.speed : 5, was = s.slosh; if (M.W.cars.car || M.W.line.ride) return 'On foot. Mrs. Feldman was very clear about on foot.'; s.slosh = Math.max(0, Math.min(1, s.slosh + (v > 2.2 ? (v - 1.4) * .062 : -.24 - (v < .3 ? .3 : 0)) * dt)); if (was < 1 && s.slosh >= 1) { s.spilled++; s.slosh = .35; M.lose('full'); audio.play('splash', p.pos, .8); M.W.things.fx.steam(p.pos.clone().setY(p.pos.y + .2)); if (s.spilled >= 3) return 'That is an empty pot, and a very good coat, ruined.'; M.note(s.spilled === 1 ? 'Some of it goes down your sleeve.' : 'Half of it is on the sidewalk.'); }
      M.bar = { label: s.slosh > .6 ? 'It is going over the side' : `${3 - s.given.size} to deliver`, v: s.slosh, hot: s.slosh > .6 }; M.goals = DOORS.flatMap(([label, x, y, z], i) => s.given.has(i) ? [] : [{ x, z, y: y + 1.2, kind: 'goal', label, keep: true }]) as unknown as typeof M.goals; if (s.given.size < 3) return; if (M.left < 30) M.lose('quick'); M.last = s.spilled ? 'Delivered, most of it. Nobody has complained in writing.' : 'Three quarts out, three quarts delivered. Mrs. Feldman nods, once.'; return true;
    } }],
};
/** Whose cars, and where they were left. */
const LEFT: [string, string, number, number, number, number][] = [['Priya\'s hatchback', 'hatch', 0x3f6f73, -12.5, -2.95, -Math.PI / 2], ['Hal\'s van', 'van', 0xbfc4c6, -25, -2.95, -Math.PI / 2], ['June\'s wagon', 'suv', 0xe4e2dc, 12.5, -2.95, -Math.PI / 2]];
export const ALLEY = { x: [-37, 8] as [number, number], z: [-41.8, -36.2] as [number, number] };
interface F { cars: Car[]; safe: Set<Car>; health: number[] }
let f: F;
export const favor: Mission & { peek: () => F } = {
  text: FAVOR, side: 'F', peek: () => f,
  setup(M) {
    const W = M.W; W.traffic.clear = true; W.traffic.orders = () => false; for (const c of [...W.cars.all]) if (!c.spec.gear && (LEFT.some(l => Math.hypot(l[3] - c.pos.x, l[4] - c.pos.z) < 7.5) || c.pos.x > ALLEY.x[0] - 4 && c.pos.x < ALLEY.x[1] && Math.abs(c.pos.z + 39) < 4)) c.hide(true);
    const cars = LEFT.map(([, k, paint, x, z, yaw], i) => M.car('left' + i, k, paint, x, z, yaw, { mine: true, locked: false })); f = { cars, safe: new Set(), health: cars.map(c => c.health) }; M.place('nell', [-9, .2, -5.4, Math.PI / 2], [10, .2, -5.4, 0]); W.crew.partner.hold = true;
  },
  finish(M) { M.W.traffic.clear = false; M.W.traffic.orders = null; },
  stages: [{ id: 'move', begin(M) { M.left = 150; M.tip = 'Any space in the alley will do. T changes over to the other one of you.'; }, step(M) {
    const c = M.W.cars.car, inA = (q: Car) => q.pos.x > ALLEY.x[0] && q.pos.x < ALLEY.x[1] && q.pos.z > ALLEY.z[0] && q.pos.z < ALLEY.z[1]; for (const [i, q] of f.cars.entries()) { if (q.dead) return `${LEFT[i][0]} is no longer a car.`; if (q.health < f.health[i] - .02) M.lose('whole'); const ok = inA(q) && Math.abs(q.speed) < .3 && q !== c; if (ok && !f.safe.has(q)) { f.safe.add(q); audio.play('lock', q.pos); M.note(`${LEFT[i][0]} is off the street.`); } else if (!ok && f.safe.has(q)) f.safe.delete(q); }
    const on = c && f.cars.includes(c); M.goals = (on ? [{ x: -22, z: -39, y: 2.4, kind: 'goal', label: 'The alley', keep: true }] : f.cars.flatMap((q, i) => f.safe.has(q) ? [] : [{ x: q.pos.x, z: q.pos.z, y: 2.3, kind: 'goal', label: LEFT[i][0], keep: true }])) as unknown as typeof M.goals; M.bar = { label: on && inA(c) ? 'Far enough. Stop and get out' : `${f.safe.size} of 3 off the street`, v: f.safe.size / 3, hot: M.left < 25 }; if (f.safe.size < 3) return; if (M.left < 30) M.lose('quick'); M.last = 'At two o\'clock the truck comes round, slows down, and finds an empty curb.'; return true;
  } }],
};
