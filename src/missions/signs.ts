import * as THREE from 'three';
import { audio } from '../core/audio';
import { SIGNS } from '../data/missions';
import type { Thing } from '../things/things';
import type { Car } from '../vehicles/car';
import type { Missions, Mission } from './missions';
import { Watch } from './watch';

const REACH = 4.3;
/** Who is parked where on Larkin Street tonight: friends of Carmody, and everybody else. */
const PARKED: [string, string, number, number, number, 'friend' | 'neighbor'][] = [
  ['n1', 'hatch', 0x7c8a6a, 35, 1, 'neighbor'], ['f1', 'sedan', 0x1c2027, -13.8, 1, 'friend'], ['n2', 'sedan', 0xa9502f, -1.6, 1, 'neighbor'], ['n3', 'hatch', 0xd0c9b4, 22.8, 1, 'neighbor'],
  ['f2', 'suv', 0x232a35, 30.3, -1, 'friend'], ['n4', 'suv', 0x5a7d92, 18.1, -1, 'neighbor'], ['f3', 'sedan', 0x2c1f2a, -6.3, -1, 'friend'], ['n5', 'sedan', 0xcfd2d0, 42.5, -1, 'neighbor'],
];
const START: [number, number][] = [[-1.6, 5.7], [22.8, 5.7], [18.1, -5.7]];
interface S { signs: { t: Thing; ring: THREE.Mesh; board: THREE.Object3D }[]; cars: { id: string; car: Car; side: 'friend' | 'neighbor'; gone: boolean }[]; boss: Watch; seen: number; held: Thing | null; talk: number; t: number; first: boolean }
let d: S;
const out = (t: Thing) => t.where === 'world';
const marked = (c: Car) => d.signs.some(s => out(s.t) && s.t !== d.held && Math.hypot(s.t.root.position.x - c.pos.x, s.t.root.position.z - c.pos.z) < REACH);
function board(M: Missions) { const c = document.createElement('canvas'); c.width = 256; c.height = 320; const g = c.getContext('2d')!; g.fillStyle = '#e9b93a'; g.fillRect(0, 0, 256, 320); g.fillStyle = '#1c1a16'; g.fillRect(10, 10, 236, 300); g.fillStyle = '#e9b93a'; g.fillRect(16, 16, 224, 288); g.fillStyle = '#1c1a16'; g.textAlign = 'center'; g.font = '800 62px Inter, Arial'; g.fillText('TOW', 128, 92); g.fillText('ZONE', 128, 152); g.font = '700 30px Inter, Arial'; g.fillText('TONIGHT ONLY', 128, 206); g.font = '600 21px Inter, Arial'; g.fillText('Carmody & Daughters', 128, 262); void M; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: .1 }); }
const count = (k: string) => d.cars.filter(c => c.gone && c.side === k).length;
export const signs: Mission & { peek: () => S } = {
  peek: () => d,
  text: SIGNS,
  setup(M) {
    const W = M.W, T = W.traffic; T.clear = true; for (const c of W.cars.all) if (c !== T.truck && !c.spec.gear && c.pos.x > -44 && c.pos.x < 108 && Math.abs(c.pos.z) < 10 && !c.gone) c.hide(true);
    const gone = [...(M.data.gone ?? []) as string[]]; /* A part that was skipped counts as done: one friend is gone for each. */ for (const p of PARKED) if (p[5] === 'friend' && !gone.includes(p[0]) && gone.filter(id => id[0] === 'f').length < M.at) gone.push(p[0]); M.data.gone = gone; const cars: S['cars'] = []; for (const [id, kind, paint, x, s, side] of PARKED) { if (gone.includes(id)) { cars.push({ id, car: null as never, side, gone: true }); continue; } const car = M.car(id, kind, paint, x, s * 3.3, s > 0 ? 1.571 : -1.571); cars.push({ id, car, side, gone: false }); }
    const mat = board(M), at = (M.data.signs ?? START) as [number, number][]; const list = at.map(([x, z], i) => { const t = W.things.spawn({ id: 'extraSign' + i, kind: 'towSign', at: [x, .17, z], turn: z > 0 ? 180 : 0 }); const b = new THREE.Group(); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.52, .66), mat); m.position.set(0, .56, s * .115); m.rotation.set(-s * .17, s > 0 ? 0 : Math.PI, 0, 'YXZ'); if (s < 0) m.rotation.x = -.17; b.add(m); } t.root.add(b); const ring = M.prop(new THREE.Mesh(new THREE.RingGeometry(REACH - .16, REACH, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0b429, transparent: true, opacity: .55, depthWrite: false }))); return { t, ring, board: b }; });
    const boss = new Watch(M, M.actor('carmody'), [[-31, 6.3, 1.5], [-12, 6.3, 1, 180], [8, 6.3], [33, 6.3, 2, 180], [34, -6.3, 1], [12, -6.3, 1.5, 0], [-9, -6.3], [-31, -6.3, 2, 0]], M.at === 0 ? 4 : 0); boss.far = 12; boss.edge = .84;
    d = { signs: list, cars, boss, seen: 0, held: null, talk: 0, t: 0, first: true };
    boss.a.menu = () => d.talk > 0 ? [{ label: 'Good evening again', run: () => boss.a.speak('We have done this one.') }] : [{ label: 'Ask about his daughters', run: () => { d.talk = 38; const f = W.people.player.body.pos.clone(); boss.send({ to: boss.pos.clone(), t: 15, look: f, there: true }); boss.a.speak(['Three. All of them drive tow trucks. I have never been prouder.', 'The eldest repossessed her own prom date. Let me tell you.', 'You are kind to ask. Sit down. No? Well, it starts in a parking lot.'][Math.floor(Math.random() * 3)]); } }];
    T.orders = c => { const k = d.cars.find(k => k.car === c); return !!k && !k.gone && (d.t > 40 || M.at > 0) && marked(c); };
    M.place('nell', [2, .2, -6.4, Math.PI / 2], [5, .2, -6.4, 0]); if (M.at > 0) T.truck.place(100, 0, -3.2, -1.5);
  },
  always(M, dt) {
    const W = M.W, H = W.things.hands.held; d.t += dt; d.talk = Math.max(0, d.talk - dt); d.held = d.signs.find(s => s.t === H)?.t ?? null; const T = W.traffic, J = T.job; if (T.tower) T.tower.hurry = 1.4;
    // A car on the hook is a car gone.
    for (const c of d.cars) if (!c.gone && c.car.towed) { c.gone = true; M.data.gone = d.cars.filter(k => k.gone).map(k => k.id); if (c.side === 'friend') { music(M, 'part'); M.note('That one belongs to a friend of his. Beautiful.'); } else { M.lose('none'); M.note(count('neighbor') > 1 ? 'Another neighbor.' : 'That was a neighbor. One more and it is all of us.'); if (count('neighbor') > 1) return 'Two neighbors towed. Everybody on Larkin Street is awake now.'; } }
    // Seen with a sign in hand.
    let see = 0; if (d.held) { see = d.boss.sees(W.people.player); const t = T.truck, p = W.player.pos, dx = p.x - t.pos.x, dz = p.z - t.pos.z, L = Math.hypot(dx, dz); if (T.tower && L < 13 && (dx * t.forward.x + dz * t.forward.z) / (L || 1) > .82 && W.law.spotClear(t.pos.clone().setY(2), p.clone().setY(p.y + 1.2))) see = Math.max(see, .7); } d.seen = Math.max(0, Math.min(1, d.seen + (see > 0 ? dt * (.45 + see * 1.1) : -dt * .5))); if (d.seen > .5) M.lose('quiet'); M.heat = Math.max(d.seen, J?.stage === 'going' ? .4 : .1); M.bar = { label: d.held ? see > 0 ? 'Somebody sees the sign' : 'Carrying a sign' : M.at === 0 && d.t < 40 ? `The truck starts in ${Math.ceil(40 - d.t)} seconds` : `Friends towed: ${count('friend')} of 3`, v: d.held ? d.seen : count('friend') / 3, hot: see > 0 }; if (d.seen >= 1) { if (d.boss.sees(W.people.player)) d.boss.a.speak('Good evening. I believe that is mine.'); return 'Seen with one of his signs in your hands.'; }
    for (const c of d.cars) { if (c.gone) continue; const on = marked(c.car), next = J?.car === c.car && (J.stage === 'going' || J.stage === 'hooking'); M.tag(c.id, c.car.world3(0, 2, 0), next ? c.side === 'friend' ? 'Truck is coming for this friend' : 'Truck is coming for this neighbor' : c.side === 'friend' ? on ? 'Friend of Carmody, in the zone' : 'Friend of Carmody' : on ? 'Neighbor, in the zone' : 'Neighbor', on && c.side === 'neighbor'); }
    M.goals = d.cars.filter(c => !c.gone && (c.side === 'friend' || marked(c.car))).map(c => ({ x: c.car.pos.x, z: c.car.pos.z, kind: c.side === 'friend' ? 'goal' : 'car', keep: true })) as typeof M.goals; M.goals.push({ x: d.boss.pos.x, z: d.boss.pos.z, kind: 'police', keep: true } as (typeof M.goals)[0]);
  },
  draw(M) { for (const s of d.signs) { const on = out(s.t) && s.t !== d.held; s.ring.visible = on; if (on) s.ring.position.set(s.t.root.position.x, .185, s.t.root.position.z); } d.boss.draw(); void M; },
  finish(M) { M.W.traffic.orders = null; },
  stages: (['one', 'two', 'three'] as const).map((id, i) => ({ id, begin(M: Missions) { M.pinless = true; if (i) M.data.gone = d.cars.filter(k => k.gone).map(k => k.id); }, step(M: Missions) { if (count('friend') > i) { M.data.signs = d.signs.map(s => [+s.t.root.position.x.toFixed(2), +s.t.root.position.z.toFixed(2)]); return true; } } })),
};
function music(M: Missions, k: string) { void M; audio.play(k === 'part' ? 'metal' : 'page', d.boss.pos, .5); }
