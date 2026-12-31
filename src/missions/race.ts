import * as THREE from 'three';
import { audio } from '../core/audio';
import type { Course } from '../data/side';
import type { Car } from '../vehicles/car';
import { Driver } from '../vehicles/driver';
import type { Missions, Mission } from './missions';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Rival { name: string; car: Car; d: Driver; s: number; hurry: number; end: number }
interface D { me: Car; pts: [number, number][]; at: number[]; len: number; gates: number[]; next: number; s: number; rivals: Rival[]; count: number; t: number; posts: THREE.Group; health: number; off: number; place: number }
let d: D;
/** How far along the course a place is, near where it was before. */
function along(x: number, z: number, from: number) { let best = 1e9, s = from; for (let i = 0; i + 1 < d.pts.length; i++) { if (d.at[i + 1] < from - 12 || d.at[i] > from + 45) continue; const [a, b] = [d.pts[i], d.pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)), q = Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z); if (q < best) { best = q; s = d.at[i] + Math.sqrt(L) * k; } } return { s, d: best }; }
function point(s: number) { let i = 0; while (i + 2 < d.pts.length && d.at[i + 1] < s) i++; const [a, b] = [d.pts[i], d.pts[i + 1]], k = (s - d.at[i]) / (d.at[i + 1] - d.at[i] || 1); return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; }
/** A race along the streets, in a borrowed car, against people who know the way. */
export function race(c: Course, letter: string): Mission & { peek: () => D } {
  return {
    text: c.text, side: letter, peek: () => d,
    setup(M) {
      const W = M.W, R = W.cars.roads; W.traffic.clear = true; W.traffic.orders = () => false; const ids: number[] = []; const stops = [...Array(c.laps).fill(c.by.slice(0, -1)).flat() as [number, number][], c.by[c.by.length - 1]]; let from = R.locate(stops[0][0], stops[0][1], 0); const first = from; let last = from;
      for (const [x, z] of stops.slice(1)) { const to = R.locate(x, z); const w = R.way(from.lane.id, to.lane.id, from.s, to.s); if (!w) continue; ids.push(...(ids.length ? w.slice(1) : w)); from = last = to; }
      const L = R.line(ids, first.s, last.s); d = { me: null as unknown as Car, pts: L.pts as [number, number][], at: L.at, len: L.len, gates: [], next: 0, s: 0, rivals: [], count: 3.4, t: 0, posts: M.prop(new THREE.Group()), health: 1, off: 0, place: 1 }; const n = Math.round(L.len / 95); for (let i = 1; i <= n; i++) d.gates.push(L.len * i / n - (i === n ? 1 : 0));
      const g = new THREE.CylinderGeometry(.05, .05, 2.4, 10), ball = new THREE.SphereGeometry(.17, 14, 10); for (const [i, s] of d.gates.entries()) { const p = point(s), k = i === n - 1 ? 0xffffff : 0xffc65c, m = new THREE.MeshBasicMaterial({ color: k }); for (const side of [-1, 1]) { const o = V(p.x + Math.cos(p.yaw) * (side * 3.1 + 1.6), 0, p.z - Math.sin(p.yaw) * (side * 3.1 + 1.6)), a = new THREE.Mesh(g, m), b = new THREE.Mesh(ball, m); a.position.copy(o).setY(1.2); b.position.copy(o).setY(2.5); const q = new THREE.Group(); q.add(a, b); q.userData.gate = i; d.posts.add(q); } }
      const mine = point(1), me = M.car('mine', c.car[0], c.car[1], mine.x, mine.z, mine.yaw, { mine: true, locked: false }); d.me = me; me.wake();
      for (const [i, [k, paint, name]] of c.rivals.entries()) { const s = 9 + i * 8, p = point(s), r = M.car('rival' + i, k, paint, p.x, p.z, p.yaw), D = new Driver(r, name, W.traffic.street); r.wake(); D.wild = true; D.hurry = c.hurry[i]; D.trail(d.pts.filter((_, j) => d.at[j] > s - 2)); d.rivals.push({ name: ['Fitz', 'Bernadette'][i], car: r, d: D, s, hurry: c.hurry[i], end: 0 }); }
      for (const o of [...W.cars.all]) if (!o.id.startsWith('job-') && !o.spec.gear && along2(o.pos.x, o.pos.z) < 2.9 + o.spec.W / 2) o.hide(true);
      M.place('nell', [mine.x + 2, .2, mine.z, 0], [mine.x - 4.4, .2, mine.z - 2, mine.yaw]); W.crew.partner.hold = true; M.swap = false; W.cars.enter(me, 0); d.health = me.health;
    },
    draw() { for (const q of d.posts.children) q.visible = q.userData.gate === d.next || q.userData.gate === d.next + 1; },
    finish(M) { for (const r of d?.rivals ?? []) r.d.quit(); M.W.traffic.clear = false; M.W.traffic.orders = null; },
    stages: [{ id: 'race', begin() {}, step(M, dt) {
      const W = M.W, me = d.me, car = W.cars.car; if (d.count > 0) { const was = Math.ceil(d.count); if (car) d.count -= dt; const now = Math.ceil(d.count); if (now !== was || d.count > 3.37) { if (now > 0 && now <= 3) { M.note(String(now)); audio.play('switch', null, 1); } else if (d.count <= 0) { M.note('Go!'); audio.play('horn', me.pos, .7); } } me.pedals.hand = true; if (car && d.count > 0) { me.vel.x *= .8; me.vel.z *= .8; me.body.setLinvel({ x: 0, y: Math.min(0, me.body.linvel().y), z: 0 }, true); } for (const r of d.rivals) { r.car.pedals.gas = 0; r.car.pedals.brake = 1; } M.goals = goals(); return; }
      d.t += dt; if (me.dead) return 'The car has had enough.'; if (me.health < d.health - .02) M.lose('clean'); d.off = car === me ? 0 : d.off + dt; if (d.off > 8) return 'You walked home.'; const p = along(me.pos.x, me.pos.z, d.s); if (p.d < 14) d.s = p.s; if (d.s >= d.gates[d.next] - 1.5 && p.d < 8) { d.next++; audio.play('chime', null, .5); }
      for (const r of d.rivals) { if (r.end) { r.car.pedals.gas = 0; r.car.pedals.brake = 1; continue; } const gap = r.s - d.s; r.d.hurry = r.hurry * (gap > 45 ? .86 : gap < -45 ? 1.1 : 1); r.d.step(dt); /* Wedged against something: back on the line, a little farther along, sooner if she is not there to see it. */ if (r.d.jam > (r.car.pos.distanceTo(me.pos) > 45 ? 3 : 7) || !r.car.upright && r.car.still) { const all = [me, ...d.rivals.filter(o => o !== r).map(o => o.car)], q = [6, 13, 20, 27].map(k => point(Math.min(d.len - 1, r.s + k))).find(q => all.every(o => Math.hypot(q.x - o.pos.x, q.z - o.pos.z) > 6)); if (q) { r.car.place(q.x, 0, q.z, q.yaw); r.car.wake(); r.d.free(); } } r.s = along(r.car.pos.x, r.car.pos.z, r.s).s; if (r.d.done || r.s > d.len - 3) r.end = d.t; }
      d.place = 1 + d.rivals.filter(r => r.end || r.s > d.s).length; if (d.t > c.par) M.lose('par'); M.heat = .6; M.bar = { label: `${['First', 'Second', 'Third'][d.place - 1]} of three, ${Math.floor(d.t / 60)}:${String(Math.floor(d.t % 60)).padStart(2, '0')}`, v: Math.min(1, d.s / d.len), hot: d.place > 1 }; M.goals = goals(); for (const r of d.rivals) if (r.car.pos.distanceTo(me.pos) < 40) M.tag(r.name, r.car.pos.clone().setY(2.2), r.name);
      if (d.next < d.gates.length) return d.rivals.every(r => r.end) ? 'They are both home already.' : undefined; const ahead = d.rivals.filter(r => r.end); if (ahead.length) return `${ahead[0].name} was there first.`; M.last = `First, in ${d.t.toFixed(1)} seconds. A good time is ${c.par}.`; return true;
    } }],
  };
  function goals() { return [d.next, d.next + 1].filter(i => i < d.gates.length).map((i, k) => { const p = point(d.gates[i]); return { x: p.x, z: p.z, y: k ? 40 : 3.2, kind: 'goal', keep: !k }; }) as unknown as Missions['goals']; }
  function along2(x: number, z: number) { let best = 1e9; for (let i = 0; i + 1 < d.pts.length; i++) { const [a, b] = [d.pts[i], d.pts[i + 1]], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(a[0] + dx * k - x, a[1] + dz * k - z)); } return best; }
}
