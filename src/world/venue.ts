import * as THREE from 'three';
import { audio } from '../core/audio';
import { FILM_AT, VENUES, boxOf, local, place, type Venue } from '../data/venues';
import { VALUE } from '../data/prices';
import type { WallSpec } from '../data/house';
import { YARD } from '../data/street';
import type { Law } from '../law/law';
import type { People } from '../people/people';
import type { Person } from '../people/person';
import type { Thing, Things } from '../things/things';
import type { Act } from '../things/types';
import type { City } from './city';
import { OPEN } from './city';
import type { Clock } from './clock';
import { Door } from './door';
import { wall } from './house';
import type { Windows } from './window';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), F = .02;
/** A wall from a venue's own space, set down in the world. */
function turned(v: Venue, w: WallSpec): WallSpec {
  const alongX = w.axis === 'x', n = place({ at: [0, 0], turn: v.turn }, alongX ? 0 : 1, alongX ? 1 : 0), u = place({ at: [0, 0], turn: v.turn }, alongX ? 1 : 0, alongX ? 0 : 1), axis = Math.abs(u[0]) > .5 ? 'x' : 'z', along = Math.sign(axis === 'x' ? u[0] : u[1]) as 1 | -1, out = Math.sign(axis === 'x' ? n[1] : n[0]) as 1 | -1;
  const P = (t: number) => { const [X, Z] = alongX ? place(v, t, w.at) : place(v, w.at, t); return axis === 'x' ? X : Z; }, [ax, az] = alongX ? place(v, w.from, w.at) : place(v, w.at, w.from), a = P(w.from), c = P(w.to), p = w.paint ?? [0xffffff, 0xffffff];
  return { ...w, axis, at: axis === 'x' ? az : ax, from: Math.min(a, c), to: Math.max(a, c), outside: w.outside ? (w.outside * out) as 1 | -1 : undefined, paint: out > 0 ? p : [p[1], p[0]], openings: w.openings?.map(o => o.kind === 'door' ? { ...o, at: P(o.at), hinge: (o.hinge * along) as 1 | -1, swing: (o.swing * out) as 1 | -1 } : { ...o, at: P(o.at) }) };
}
for (const v of VENUES) { OPEN.push(boxOf(v, [-Math.max(v.w, 9 * +!!v.within) + .2, -v.d + .2, Math.max(v.w, 9 * +!!v.within) - .2, 2.6])); }
OPEN.push([64.3, -12, 71.8, -9.5], [34.4, -21, 37, -6.5], [61.8, -24, 63.8, -6.5], [115.2, -24, 119, -6.5], [-70, -32.2, -57, -29.4]);

export function buildVenues(city: City, doors: Door[], wins: Windows) {
  for (const v of VENUES) {
    const [cx, cz] = place(v, 0, -v.d / 2), b = city.at(cx, cz), st = { id: v.id, floors: [{ y: F, ceil: v.rooms[0].ceil }, { y: v.eave + .05, ceil: 9 }], eave: v.eave, wall: .2, partition: .12, siding: v.siding, trim: v.trim, skin: v.skin };
    for (const w of v.walls) wall(b, st, turned(v, w), YARD, doors, wins);
    for (const r of v.rooms) { const [x0, z0, x1, z1] = boxOf(v, r.box); b.box(r.floor, x0, YARD - .1, z0, x1, YARD + F, z1, { tint: r.tint }); b.box('plaster', x0, YARD + r.ceil, z0, x1, YARD + r.ceil + .1, z1, { tint: r.ceil > 5 ? 0x2a1c20 : 0xece9e2, faces: { py: null } }); }
    const put = (m: Parameters<typeof b.box>[0], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, tint: number, solid = false) => { const [a, c, d, e] = boxOf(v, [x0, z0, x1, z1]); b.box(m, a, YARD + y0, c, d, YARD + y1, e, { tint, solid }); };
    if (!v.within) {
      const W = v.w, D = v.d, E = v.eave; put('concrete', -W + .1, E - .25, -D + .1, W - .1, E - .08, -.1, 0x8a8783, true); // the roof, with the walls standing up round it
      for (const [x0, z0, x1, z1] of [[-W, -.2, W, 0], [-W, -D, W, -D + .2], [-W, -D + .2, -W + .2, -.2], [W - .2, -D + .2, W, -.2]] as const) { put(v.skin, x0, E - .02, z0, x1, E + .42, z1, v.siding, true); put('granite', x0 - .03, E + .42, z0 - .03, x1 + .03, E + .5, z1 + .03, 0xd8d2c4); }
      put('paint', -W + .05, 3.12, 0, W - .05, 3.95, .09, v.trim); put('granite', -W, 3.95, 0, W, 4.08, .16, 0xd8d2c4); put('granite', -W, 0, 0, W, .3, .05, 0xa8a49a);
      if (v.look >= 0) { const l = Math.min(W - .3, 2.5), a = place(v, -l, .1), c = place(v, l, .1), n = place({ at: [0, 0], turn: v.turn }, 0, 1); city.signs.hang(v.sign, v.look, [a[0], YARD + 3.2, a[1]], [c[0], YARD + 3.2, c[1]], Math.min(.66, l / 4), [n[0], 0, n[1]]); }
      put('iron', W - .9, E - .1, -D + .5, W - .5, E + .75, -D + 1.1, 0x8a8d90, true); // a vent
    }
    if (v.id === 'police') { // two cells, with bars to the ceiling
      for (const [a, c, gate] of [[-6.7, -3.35, -5.0], [-3.35, .8, -1.2]] as const) { for (let x = a + .1; x < c; x += .13) if (Math.abs(x - gate) > .5) put('iron', x - .013, 0, -9.62, x + .013, 3.4, -9.594, 0x33373a); for (const [p, q] of [[a, gate - .47], [gate + .47, c]]) { put('iron', p, 1.1, -9.63, q, 1.14, -9.585, 0x33373a); put('iron', p, 2.2, -9.63, q, 2.24, -9.585, 0x33373a); const [A, C, D, E] = boxOf(v, [p, -9.63, q, -9.585]); b.solidBox(A, YARD, C, D, YARD + 3.4, E, true); }
        for (let x = gate - .45; x < gate + .5; x += .13) put('iron', x - .013, 2.16, -9.62, x + .013, 3.4, -9.594, 0x33373a); const [gx, gz] = place(v, gate, -9.607); doors.push(new Door(b, { id: `police.cell${a < -5 ? 1 : 2}`, axis: 'x', wall: gz, at: gx, w: .92, y0: YARD + F, y1: YARD + 2.16, hinge: -1, swing: 1, color: 0x33373a, panes: false, bars: true })); }
      for (let z = -13.75; z < -9.7; z += .13) put('iron', -3.363, 0, z - .013, -3.337, 3.4, z + .013, 0x33373a); const [A, C, D, E] = boxOf(v, [-3.38, -13.8, -3.32, -9.63]); b.solidBox(A, YARD, C, D, YARD + 3.4, E, true);
    }
    if (v.id === 'pawn') for (let x = -2.35; x < .72; x += .16) { put('iron', x - .008, .57, -.27, x + .008, 2.77, -.254, 0x33373a); }
    if (v.id === 'cinema') { put('planks', -6.6, 0, -33.3, 6.6, .55, -31.2, 0x2a1a16, true); for (const s of [-1, 1]) put('curtain', s < 0 ? -7.2 : 5.75, .55, -33, s < 0 ? -5.75 : 7.2, 7.4, -32.8, 0x7a1a22); put('curtain', -7.2, 6.95, -32.95, 7.2, 7.7, -32.7, 0x7a1a22); for (const s of [-1, 1]) for (const z of [-15, -20, -25, -30]) { put('plaster', s < 0 ? -8.94 : 8.7, 0, z - .3, s < 0 ? -8.7 : 8.94, 8, z + .3, 0x4a2226, true); } }
  }
}
const says = (v: Venue) => `${v.name.split(',')[0]}`, clockText = (h: number) => { h %= 24; return `${Math.floor(h + 11) % 12 + 1}${h % 1 ? ':30' : ''} ${h < 12 ? 'AM' : 'PM'}`; };
interface State { v: Venue; open: boolean; shut: number; card: THREE.Mesh | null; box: number[]; alarm: number; loop: { stop(): void } | null; told: boolean; asked: number; }
/** Runs the shops: hours, keepers, prices, alarms, and who owns what. */
export class Venues {
  list: State[] = []; here: State | null = null; /** Paid for. */ paid = new Set<string>(); savings = 0; seat = -1; /** Until when the ticket is good. */ ticket = 0; note: (t: string) => void = () => {}; mark: () => void = () => {}; busted: () => void = () => {}; wanted: () => boolean = () => false; towed: () => string | null = () => null; patch: (done: () => void) => void = () => {}; seen: (p: THREE.Vector3) => boolean = () => false;
  private t = 0; private glow!: { power: number }; private film: { c: CanvasRenderingContext2D; t: THREE.CanvasTexture; mesh: THREE.Mesh; glow: THREE.PointLight | null; n: number; on: boolean };
  constructor(scene: THREE.Scene, private clock: Clock, private things: Things, private people: People, private law: Law, private doors: Door[]) {
    for (const v of VENUES) { const b = boxOf(v, [-Math.max(...v.rooms.map(r => r.box[2])), -v.d, Math.max(...v.rooms.map(r => r.box[2])), -.08]); this.list.push({ v, open: true, shut: 0, card: v.hours[1] - v.hours[0] >= 24 ? null : this.card(v), box: b, alarm: 0, loop: null, told: false, asked: 0 }); }
    const c = document.createElement('canvas'); c.width = 512; c.height = 288; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const cv = VENUES.find(v => v.id === 'cinema')!, [x, z] = place(cv, FILM_AT.x, FILM_AT.z + .06), m = new THREE.Mesh(new THREE.PlaneGeometry(FILM_AT.w, FILM_AT.h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); m.position.set(x, YARD + FILM_AT.y, z); m.rotation.y = cv.turn * Math.PI / 180; scene.add(m); this.film = { c: c.getContext('2d')!, t, mesh: m, glow: null, n: 0, on: false }; this.paint();
    const [lx, lz] = place(cv, FILM_AT.x, FILM_AT.z + 3.2), glow = things.lights.add({ id: 'filmGlow', at: V(lx, YARD + FILM_AT.y, lz), color: 0xc9d6ea, power: 95, range: 30, on: false, room: ((b: number[]) => [b[0], 0, b[1], b[2], 9, b[3]])(boxOf(cv, [-9, -33.4, 9, -11.5])) }); this.glow = glow; things.film = on => { this.film.on = on; glow.on = on; this.paint(); }; things.priced = t => this.priced(t);
    this.settle();
  }
  private card(v: Venue) { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const d = this.doors.find(d => d.spec.id.startsWith(`${v.id}.front`))!, m = new THREE.Mesh(new THREE.PlaneGeometry(.32, .2), new THREE.MeshStandardMaterial({ map: t, roughness: .8 })); const L = d.spec.w / 2, side = d.spec.out! * (d.spec.axis === 'x' ? Math.cos(this.base(d)) : Math.sin(this.base(d))); m.position.set(L, 1.62, side > 0 ? .012 : -.012); if (side < 0) m.rotation.y = Math.PI; d.group.add(m); return m; }
  private base(d: Door) { return d.spec.axis === 'x' ? (d.spec.hinge > 0 ? Math.PI : 0) : (d.spec.hinge > 0 ? Math.PI / 2 : -Math.PI / 2); }
  private write(s: State) { if (!s.card) return; const t = (s.card.material as THREE.MeshStandardMaterial).map as THREE.CanvasTexture, c = (t.image as HTMLCanvasElement).getContext('2d')!; c.fillStyle = '#f4efe0'; c.fillRect(0, 0, 256, 160); c.strokeStyle = s.open ? '#2f5a45' : '#8a2a24'; c.lineWidth = 10; c.strokeRect(8, 8, 240, 144); c.fillStyle = c.strokeStyle; c.textAlign = 'center'; c.font = 'bold 54px Georgia, serif'; c.fillText(s.open ? 'OPEN' : 'CLOSED', 128, 78); c.font = '25px Georgia, serif'; c.fillText(`${clockText(s.v.hours[0])} to ${clockText(s.v.hours[1])}`, 128, 124); t.needsUpdate = true; }
  get(id: string) { return this.list.find(s => s.v.id === id)!; }
  hours(v: Venue) { const h = this.clock.hour, [a, c] = v.hours; return h >= a && h < c || h + 24 < c; }
  private within(s: State, p: THREE.Vector3) { const b = s.box; return p.x > b[0] && p.x < b[2] && p.z > b[1] && p.z < b[3] && p.y < YARD + (s.v.within ? 7.9 : 3.4) && p.y > -.5; }
  at(p: THREE.Vector3) { return this.list.find(s => this.within(s, p)) ?? null; }
  /** Who is minding the place, if anybody is. */
  keeper(s: State): Person | null { for (const id of s.v.keepers) { const p = this.people.byId(id); if (p && !p.away && !p.f.down && p.watch.stage?.do === 'be' && this.within(s, p.body.pos)) return p; } return null; }
  private inBack(s: State, p: THREE.Vector3) { const [x, z] = local(s.v, p.x, p.z); return s.v.back.some(b => x > b[0] && z > b[1] && x < b[2] && z < b[3]); }
  /** Is this somewhere the player should not be? */
  get trespass(): State | null { const s = this.here, p = this.things.player.pos; if (!s) return null; if (!s.open && s.shut <= 0) return s; if (this.inBack(s, p)) return s; if (s.v.id === 'cinema' && this.ticket < this.clock.time && s.asked > 14) { const [, z] = local(s.v, p.x, p.z); if (z < -11.7) return s; } return null; }

  // ---- opening and closing
  private lamps(s: State, on: boolean) { for (const l of s.v.lamps) if (!l.night || on) for (const k of this.things.knobs) if (k.def.kind === 'light' && k.host.placed.lights === l.id && k.on !== on && !(on && l.id === 'cinemaC')) k.set(on); }
  private set(s: State, open: boolean, quiet = false) {
    s.open = open; s.shut = open ? 0 : 60; this.write(s); for (const d of this.doors) if (d.spec.id.startsWith(`${s.v.id}.front`)) { if (open) d.locked = false; else if (!d.forced) { if (d.open) d.toggle(); d.locked = true; } if (!quiet) audio.play('lock', d.handleAt(), .6); } this.lamps(s, open); for (const k of this.things.knobs) if ((k.def.kind === 'film' || k.def.kind === 'juke') && k.host.placed.of === s.v.id && k.on !== open) k.set(open); this.mark();
  }
  /** After time has passed without anybody watching. */
  settle() { for (const s of this.list) { this.hush(s); s.asked = 0; const now = this.hours(s.v); this.set(s, now, true); if (this.here !== s) s.shut = 0; if (now && s.v.hours[1] - s.v.hours[0] >= 24) this.lamps(s, true); } }
  private hush(s: State) { s.loop?.stop(); s.loop = null; s.alarm = 0; s.told = false; }
  step(dt: number) {
    const p = this.things.player.pos, was = this.here; this.here = this.at(p); if (was && this.here !== was) this.left(was);
    if (this.film.on && this.here?.v.id === 'cinema' && (this.film.n += dt) % .1 < dt) { this.paint(); this.glow.power = 95 + Math.sin(this.film.n * 5) * 9 + Math.sin(this.film.n * 13.7) * 9 - (this.film.n % 9 < .3 ? 40 : 0); }
    for (const s of this.list) if (s.alarm > 0) { const v = V(...((x, z): [number, number, number] => [x, 2.6, z])(...place(s.v, 0, -1))); const n = s.alarm; s.alarm += dt; if (Math.floor(n) !== Math.floor(s.alarm)) this.law.sound('siren', v, 75, 'alarm'); if (s.alarm > 9 && !s.told) { s.told = true; this.law.report([this.law.commit('alarm', v)], v.clone(), null); } if (s.alarm > 60) this.hush(s); }
    const s = this.here; if (s) { if (s.shut > 0) { s.shut -= dt; } if (s.v.id === 'cinema' && this.ticket < this.clock.time) { const [, z] = local(s.v, p.x, p.z); if (z < -11.7) { const k = this.keeper(s); if (s.asked === 0 && k) k.say('ticket', true); s.asked += dt; } } if (!s.open && s.shut <= 0 && s.v.alarm && !s.alarm && !s.told) this.ring(s); }
    if ((this.t += dt) < .5) return; this.t = 0; for (const s of this.list) { const now = this.hours(s.v); if (now !== s.open) { const near = this.keeper(s); this.set(s, now, !(near || this.here === s)); if (!now && this.here === s) { near?.say('closing', true); this.note(`${says(s.v)} is closing. Time to go.`); } } }
  }
  private ring(s: State) { s.alarm = .01; s.told = false; s.loop = audio.loop('siren', V(...((x, z): [number, number, number] => [x, 2.6, z])(...place(s.v, 0, -1))), 1.4); this.note('An alarm goes off.'); }
  /** Glass went, or a door was forced. */
  broken(p: THREE.Vector3) { for (const s of this.list) if (s.v.alarm && !s.alarm && (!s.open || s.v.id === 'bank') && this.within({ ...s, box: [s.box[0] - .4, s.box[1] - .4, s.box[2] + .4, s.box[3] + .4] }, p)) this.ring(s); }
  /** Walked out. Anything not paid for goes with a shout. */
  private left(s: State) { const H = this.things.hands, L = [H.held, ...H.pockets].filter(i => i && this.unpaid(i) && i.placed.of === s.v.id) as Thing[], k = this.keeper(s); if (!L.length || !s.open) return; for (const i of L) this.people.stolen.add(i.id); if (k && this.law.sight(k.watch.eye, k.body.yaw) > 0) { k.say('unpaid', true); } this.law.commit('theft', this.things.player.pos, k?.id ?? s.v.keepers[0]); }

  // ---- buying and selling
  unpaid(t: Thing) { return !!t.item && !!t.placed.of && !this.paid.has(t.id); }
  owner(t: Thing) { return this.unpaid(t) ? this.get(t.placed.of!).v.keepers[0] : ''; }
  price(kind: string) { return VALUE[kind] ?? (kind.startsWith('book') ? 8 : 6); }
  private pay(n: number, what = '') { const H = this.things.hands; if (H.cash < n) { this.note(`You do not have $${n}${what}.`); return false; } H.cash -= n; if (n) audio.play('coin', null, .5); this.mark(); return true; }
  private priced(t: Thing): Act[] { if (!this.unpaid(t) || t.item!.money || t.item!.size === 'pocket' && t.where === 'in') return []; const s = this.get(t.placed.of!), forSale = ['books', 'pawn'].includes(s.v.id) && !this.inBack(s, t.at), k = this.keeper(s); if (!s.open || !k || !forSale) return []; const n = this.price(t.placed.kind); return [{ label: `Buy the ${t.name.toLowerCase()} ($${n})`, run: () => { if (!this.pay(n)) return; this.paid.add(t.id); k.say('sold', true); if (t.item!.size === 'pocket') this.things.hands.pocket(t); else this.things.hands.take(t); } }]; }
  private give(kind: string, at: THREE.Vector3) { const T = this.things; T.give(kind === 'book' ? 'book' + (1 + Math.floor(this.people.rnd() * 20)) : kind); audio.play(kind === 'beer' || kind === 'soda' || kind === 'coffeeCup' ? 'drink' : 'cloth', at, .5); T.act('use', 0); this.mark(); }
  /** What a counter, a case or a shelf offers just now. */
  acts(t: Thing): Act[] {
    const s = this.get(t.placed.of!), k = this.keeper(s), S = t.kind.sells!, L: Act[] = [], H = this.things.hands; if (k && k.heart.like < -30) return [{ label: `Ask for ${says(s.v)}'s help`, run: () => k.say('hiHate', true) }];
    if (S.serves === 'books') { L.push({ label: 'Take one down and read a page', run: () => { audio.play('page', t.at); this.things.read('book' + (1 + Math.floor(this.people.rnd() * 6))); } }); }
    if (S.serves && S.serves !== 'books') return this.serve(S.serves, s, k, t);
    for (const l of S.list) { if (k) L.push({ label: `Buy ${l.label} ($${l.price})`, run: () => { if (!this.pay(l.price)) return; if (l.kind === 'ticket') this.ticket = Math.max(this.clock.time, Math.floor(this.clock.time)) + 11; this.give(l.kind, t.at); k.av.touch('Right', t.at); k.say('sold', true); if (k.heart.again('sale') < 4) k.heart.warm(1.5); } }, ); else if (s.open) L.push({ label: `Leave $${l.price} and take ${l.label}`, run: () => { if (this.pay(l.price)) { if (l.kind === 'ticket') this.ticket = this.clock.time + 11; this.give(l.kind, t.at); } } }); L.push({ label: `Take ${l.label} without paying`, run: () => { this.give(l.kind, t.at); if (l.kind === 'ticket') this.ticket = this.clock.time + 11; this.law.commit('theft', this.things.player.pos, s.v.keepers[0]); if (k && this.law.sight(k.watch.eye, k.body.yaw) > 0) k.say('unpaid', true); this.people.stolen.add(H.held!.id); } }); }
    return L.sort((a, b) => +a.label.startsWith('Take') * +!a.label.startsWith('Take one') - +b.label.startsWith('Take') * +!b.label.startsWith('Take one')).slice(0, 7);
  }
  private serve(what: string, s: State, k: Person | null, t: Thing): Act[] {
    if (what === 'notices') return [{ label: 'Read the notices', run: () => { audio.play('page', t.at); this.things.read(`board${s.v.id}`); } }]; const H = this.things.hands, me = this.people.player, L: Act[] = []; if (!k) return []; const reply = (m: string) => { k.say(m, true); k.av.touch('Right', t.at); };
    if (what === 'till') { const h = H.held; if (h && this.unpaid(h) && h.placed.of === s.v.id) { const n = this.price(h.placed.kind); L.push({ label: `Pay for the ${h.name.toLowerCase()} ($${n})`, run: () => { if (this.pay(n)) { this.paid.add(h.id); reply('sold'); } } }); } for (const p of H.pockets) if (this.unpaid(p) && p.placed.of === s.v.id) { const n = this.price(p.placed.kind); L.push({ label: `Pay for the ${p.name.toLowerCase()} ($${n})`, run: () => { if (this.pay(n)) { this.paid.add(p.id); reply('sold'); } } }); } return L.length ? L : [{ label: 'Ask for something good', run: () => reply('advice') }]; }
    if (what === 'pawn') { const offer = (i: Thing) => { const hot = this.people.stolen.has(i.id), n = Math.max(1, Math.round(this.price(i.placed.kind) * (hot ? .25 : .5))); return { label: `Sell the ${i.name.toLowerCase()} ($${n})`, run: () => { H.release(i); H.pockets = H.pockets.filter(q => q !== i); i.gone(); H.cash += n; audio.play('coin', null, .6); reply(hot ? 'hot' : 'bought'); this.mark(); } }; }; for (const i of [H.held, ...H.pockets]) if (i && !i.item!.money && !(this.unpaid(i) && i.placed.of === 'pawn')) L.push(offer(i)); L.push(...(H.held && this.unpaid(H.held) && H.held.placed.of === 'pawn' ? this.serve('till', s, k, t) : [])); return L.length ? L.slice(0, 8) : [{ label: 'Ask what sells', run: () => reply('advice') }]; }
    if (what === 'clinic') return me.health >= me.max ? [{ label: 'Ask about your knee', run: () => reply('advice') }] : [{ label: H.cash >= 20 ? 'Get patched up ($20)' : 'Get patched up (pay what you have)', run: () => { this.pay(Math.min(20, H.cash)); reply('patch'); this.patch(() => { me.health = me.max; this.mark(); }); } }];
    if (what === 'police') { if (this.wanted()) L.push({ label: 'Turn yourself in', run: () => { reply('confess'); this.busted(); } }); const car = this.towed(); L.push({ label: car ? 'Ask where your car went' : 'Ask about the parking ban', run: () => { reply(car ? 'towed' : 'ban'); if (car) this.note(car); } }); return L; }
    if (what === 'bank') { const inn = (n: number) => ({ label: `Put in $${n}`, run: () => { if (this.pay(n)) { this.savings += n; reply('deposit'); this.note(`You have $${this.savings} in the bank.`); } } }), out = (n: number) => ({ label: `Take out $${n}`, run: () => { this.savings -= n; H.cash += n; audio.play('coin', null, .5); reply('withdraw'); this.note(`You have $${this.savings} left in the bank.`); this.mark(); } }); if (H.cash >= 20) L.push(inn(20)); if (H.cash > 0 && H.cash !== 20) L.push(inn(H.cash)); if (this.savings >= 20) L.push(out(20)); if (this.savings > 0 && this.savings !== 20) L.push(out(this.savings)); L.push({ label: 'Ask for your balance', run: () => { reply('balance'); this.note(`You have $${this.savings} in the bank.`); } }); return L; }
    return L;
  }

  // ---- the film
  /** The feature: a silent picture about a woman, a car, and the snow. It is drawn as it plays. */
  private paint() {
    const f = this.film, c = f.c, t = f.n, W = 512, H = 288; if (!f.on) { c.fillStyle = '#5a5654'; c.fillRect(0, 0, W, H); f.t.needsUpdate = true; return; } const scene = Math.floor(t / 9) % 6, u = t % 9; const g = (n: number) => `rgb(${n},${n},${Math.round(n * .94)})`; const hill = (y: number, a: number, s: number, tone: number, off: number) => { c.fillStyle = g(tone); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 8) c.lineTo(x, y + Math.sin((x + off) * s) * a + Math.sin((x + off) * s * 2.3) * a * .4); c.lineTo(W, H); c.fill(); };
    const card = (a: string, b = '') => { c.fillStyle = g(18); c.fillRect(0, 0, W, H); c.strokeStyle = g(180); c.lineWidth = 2; c.strokeRect(26, 22, W - 52, H - 44); c.strokeRect(32, 28, W - 64, H - 56); c.fillStyle = g(225); c.textAlign = 'center'; c.font = 'italic 27px Georgia, serif'; c.fillText(a, W / 2, b ? 134 : 152); if (b) c.fillText(b, W / 2, 174); };
    const car = (x: number, y: number, k: number) => { c.fillStyle = g(38); c.beginPath(); c.roundRect(x, y - 24 * k, 96 * k, 22 * k, 5 * k); c.roundRect(x + 20 * k, y - 44 * k, 50 * k, 24 * k, 8 * k); c.fill(); c.fillStyle = g(165); c.fillRect(x + 27 * k, y - 38 * k, 16 * k, 13 * k); c.fillRect(x + 48 * k, y - 38 * k, 16 * k, 13 * k); for (const o of [20, 76]) { c.fillStyle = g(15); c.beginPath(); c.arc(x + o * k, y, 10 * k, 0, 7); c.fill(); c.fillStyle = g(130); c.beginPath(); c.arc(x + o * k, y, 4 * k, 0, 7); c.fill(); } };
    const lady = (x: number, y: number, k: number, step: number) => { c.fillStyle = g(30); c.beginPath(); c.moveTo(x - 9 * k, y); c.lineTo(x - 6 * k, y - 40 * k); c.lineTo(x + 6 * k, y - 40 * k); c.lineTo(x + 11 * k, y); c.fill(); c.fillStyle = g(205); c.beginPath(); c.arc(x + 1, y - 48 * k, 6.5 * k, 0, 7); c.fill(); c.fillStyle = g(26); c.fillRect(x - 9 * k, y - 55 * k, 20 * k, 3 * k); c.fillRect(x - 5 * k, y - 62 * k, 12 * k, 8 * k); c.lineWidth = 3 * k; c.strokeStyle = g(30); c.beginPath(); c.moveTo(x, y - 34 * k); c.lineTo(x + (10 + Math.sin(step) * 5) * k, y - 20 * k); c.stroke(); };
    if (scene === 0) card('The Long Winter', 'of Mrs. Pell'); else if (scene === 1) { c.fillStyle = g(188); c.fillRect(0, 0, W, H); hill(160, 26, .012, 150, t * 5); hill(200, 14, .02, 205, t * 16); car(80 + u * 34, 222 + Math.sin(t * 9) * 1.5, 1.25); hill(240, 5, .03, 235, t * 40); } else if (scene === 2) card('\u201cIt was only parked', 'for the evening.\u201d'); else if (scene === 3) { c.fillStyle = g(58); c.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { c.fillStyle = g(36 + i % 2 * 12); c.fillRect(i * 90 - 10, 60 + i % 3 * 22, 84, 200); c.fillStyle = g(i * 7 % 3 ? 90 : 215); c.fillRect(i * 90 + 14, 96 + i % 3 * 22, 16, 22); } c.fillStyle = g(225); c.fillRect(0, 238, W, 50); lady(120 + u * 26, 246, 1.6, t * 7); } else if (scene === 4) { c.fillStyle = g(120); c.fillRect(0, 0, W, H); const k = 1 + u * .12; c.fillStyle = g(208); c.beginPath(); c.ellipse(W / 2, 170, 78 * k, 96 * k, 0, 0, 7); c.fill(); c.fillStyle = g(28); c.fillRect(W / 2 - 104 * k, 74, 208 * k, 14 * k); c.fillRect(W / 2 - 64 * k, 28, 128 * k, 52 * k); for (const s of [-1, 1]) { c.beginPath(); c.ellipse(W / 2 + s * 30 * k, 158, 9 * k, Math.sin(t * 1.3) > .96 ? 1 : 6 * k, 0, 0, 7); c.fill(); } c.lineWidth = 4; c.strokeStyle = g(60); c.beginPath(); c.arc(W / 2, 252, 26 * k, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); } else card('She would find it.', 'She would find them all.');
    if (scene % 2) for (let i = 0; i < 70; i++) { const x = (i * 71 + t * (20 + i % 5 * 9)) % W, y = (i * 47 + t * (50 + i % 7 * 12)) % H; c.fillStyle = 'rgba(245,245,240,.85)'; c.fillRect(x, y, 2 + i % 3, 2 + i % 3); }
    c.fillStyle = `rgba(0,0,0,${.06 + this.people.rnd() * .07})`; c.fillRect(0, 0, W, H); if (this.people.rnd() < .5) { c.fillStyle = 'rgba(230,230,225,.35)'; c.fillRect(this.people.rnd() * W, 0, 1, H); } f.t.needsUpdate = true;
  }
  save() { return { paid: [...this.paid], bank: this.savings, ticket: this.ticket }; }
  load(d?: { paid: string[]; bank: number; ticket: number }) { this.paid = new Set(d?.paid); this.savings = d?.bank ?? 0; this.ticket = d?.ticket ?? 0; this.here = null; this.settle(); }
}
