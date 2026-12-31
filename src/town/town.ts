import * as THREE from 'three';
import { G, RAPIER, groups } from '../core/physics';
import { audio } from '../core/audio';
import { PATCHES, PLACES, SLIPS } from '../data/side';
import type { Missions } from '../missions/missions';
import type { Act, Target } from '../things/types';
import type { Mark } from '../ui/map';
import type { Car } from '../vehicles/car';

const RAD = Math.PI / 180;
const card = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
/** A post with a board on it. */
function post(t: THREE.Texture, w: number, h: number, y: number) { const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: 0x6d7376, roughness: .5, metalness: .6 }), p = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, y + h / 2, 10), steel); p.position.y = (y + h / 2) / 2; p.castShadow = true; g.add(p); for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .6 })); b.position.set(0, y, s * .034); if (s < 0) b.rotation.y = Math.PI; g.add(b); } return g; }
interface Saved { slips: number[]; signs: string[]; own: Record<string, number> }
/** What is left to do in town between missions: slips to find, signs to take down, and places to buy. */
export class Town {
  slips = new Set<number>(); signs = new Set<string>(); /** What is waiting in each place they own, in dollars. */ own: Record<string, number> = {}; private last = -1; private work: { id: string; t: number; at: THREE.Vector3 } | null = null; private paper: THREE.Group[] = []; private posts = new Map<string, THREE.Group>(); private boards = new Map<string, THREE.Group>(); /** What a shoulder or a bumper meets. */ private hard = new Map<THREE.Group, RAPIER.Collider>(); private spin = 0;
  constructor(private M: Missions) {
    const S = M.W.scene, slip = card(128, 80, g => { g.fillStyle = '#f2a7b8'; g.fillRect(0, 0, 128, 80); g.fillStyle = '#5a1e2c'; g.font = '700 17px Georgia'; g.fillText('CARMODY', 10, 24); g.font = '12px Georgia'; for (const y of [42, 56, 70]) g.fillRect(10, y, y === 70 ? 50 : 104, 2); }), mat = new THREE.MeshStandardMaterial({ map: slip, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: slip, emissiveIntensity: .35, roughness: .9 });
    for (const s of SLIPS) { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(.26, .16), mat); m.rotation.x = -.5; g.add(m); g.position.set(s.at[0], s.at[1] + .3, s.at[2]); S.add(g); this.paper.push(g); }
    const zone = card(256, 320, g => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 256, 320); g.strokeStyle = '#8a1f1f'; g.lineWidth = 12; g.strokeRect(12, 12, 232, 296); g.fillStyle = '#8a1f1f'; g.textAlign = 'center'; g.font = '700 58px Georgia'; g.fillText('TOW', 128, 90); g.fillText('ZONE', 128, 150); g.font = '700 25px Georgia'; g.fillText('Carmody', 128, 210); g.fillText('& Daughters', 128, 240); g.font = 'italic 19px Georgia'; g.fillText('with regret', 128, 280); });
    for (const p of PATCHES) p.signs.forEach(([x, z, turn], i) => { const g = post(zone, .46, .58, 1.95); g.position.set(x, this.ground(x, z), z); g.rotation.y = turn * RAD; S.add(g); this.solid(g); this.posts.set(p.id + i, g); }); this.redraw();
  }
  private ground(x: number, z: number) { const h = this.M.W.player.probe.ray(x, 3, z, { x: 0, y: -1, z: 0 }, 5, 0xffff0001); return h ? 3 - h.timeOfImpact : .15; }
  free(id: string) { return PATCHES.find(p => p.id === id)!.signs.every((_, i) => this.signs.has(id + i)); }
  private solid(g: THREE.Group) { const p = g.position; this.hard.set(g, this.M.W.physics.createCollider(RAPIER.ColliderDesc.cylinder(1.1, .05).setTranslation(p.x, p.y + 1.1, p.z).setCollisionGroups(groups(G.THIN, G.PLAYER | G.CAR)))); }
  /** Is this somewhere his truck no longer goes? */
  spared(c: Car) { return !!c.mine && 'yard' in this.own || PATCHES.some(p => c.pos.x > p.box[0] && c.pos.x < p.box[2] && c.pos.z > p.box[1] && c.pos.z < p.box[3] && this.free(p.id)); }
  private open(p: (typeof PLACES)[number]) { return !p.after || !!this.M.done[p.after]; }
  private redraw() {
    this.paper.forEach((g, i) => g.visible = !this.slips.has(i)); for (const [k, g] of this.posts) g.visible = !this.signs.has(k);
    for (const p of PLACES) { const was = this.boards.get(p.id); if (was) { was.removeFromParent(); this.M.W.physics.removeCollider(this.hard.get(was)!, false); this.hard.delete(was); } this.boards.delete(p.id); if (!this.open(p)) continue; const mine = p.id in this.own, g = post(card(320, 200, g => { g.fillStyle = mine ? '#1f3b31' : '#f4efe0'; g.fillRect(0, 0, 320, 200); g.fillStyle = mine ? '#f4efe0' : '#1f3b31'; g.textAlign = 'center'; g.font = '700 40px Georgia'; g.fillText(mine ? 'SOLD' : 'FOR SALE', 160, 66); g.font = '700 46px Georgia'; g.fillText(mine ? 'N. & D.' : `$${p.price}`, 160, 124); g.font = '20px Georgia'; g.fillText(mine ? 'under new management' : 'ask nobody, just pay', 160, 168); }), .7, .44, 1.25); g.position.set(p.at[0], this.ground(p.at[0], p.at[2]), p.at[2]); g.rotation.y = p.turn * RAD; this.M.W.scene.add(g); this.solid(g); this.boards.set(p.id, g); }
  }
  /** Somebody from the tow company who could see this. */
  private watched() { const W = this.M.W, eye = W.player.pos.clone().setY(W.player.pos.y + 1.4), T = W.traffic.truck; if (T.driver && T.driver !== 'player' && T.pos.distanceTo(eye) < 34 && W.law.spotClear(T.pos.clone().setY(1.9), eye)) return 'the tow truck'; for (const id of ['gus', 'eddie', 'lena']) { const p = W.people.byId(id); if (p && !p.away && !p.f.down && p.body.pos.distanceTo(eye) < 22 && W.law.spotClear(p.body.pos.clone().setY(p.body.pos.y + 1.6), eye)) return p.name.split(' ')[0]; } return ''; }
  private pay(n: number) { this.M.W.things.hands.cash += n; audio.play('keys', this.M.W.player.pos); }
  *near(head: THREE.Vector3): Iterable<Target> {
    const M = this.M, W = M.W; if (M.on) return; const own = () => true, reach = (v: THREE.Vector3, r = 2) => v.distanceTo(head) < r;
    for (const [i, s] of SLIPS.entries()) { if (this.slips.has(i)) continue; const at = this.paper[i].position; if (reach(at)) yield { id: 'slip.' + i, name: 'A pink slip', at, size: .5, own, acts: () => [{ label: 'Take it', run: () => { this.slips.add(i); this.paper[i].visible = false; audio.play('page', at); const n = this.slips.size, extra = n === SLIPS.length ? 400 : n % 5 === 0 ? 60 : 0; this.pay(10 + extra); W.hud.note(`${s.says} ${n} of ${SLIPS.length}.${extra ? ` The newsletter pays $${extra} for the set so far.` : ''}`); W.mark(); } }] }; }
    for (const p of PATCHES) for (const [i, [x, z]] of p.signs.entries()) { const id = p.id + i; if (this.signs.has(id)) continue; const at = this.posts.get(id)!.position.clone(); at.y += 1.35; if (Math.hypot(x - head.x, z - head.z) < 1.8 && Math.abs(at.y - head.y) < 2) yield { id: 'zone.' + id, name: 'A tow zone sign nobody voted for', at, size: .6, own, acts: () => this.work ? [] : [{ label: 'Unscrew it', run: () => { const w = this.watched(); if (w) { W.hud.note(`Not while ${w} is looking.`); return; } this.work = { id, t: 2.6, at: W.player.pos.clone() }; W.player.busy = 2.6; audio.play('scrape', at); W.people.player.av.gesture('put'); } }] }; }
    for (const p of PLACES) { const g = this.boards.get(p.id); if (!g || !this.open(p)) continue; const at = g.position.clone(); at.y += 1.2; if (reach(at, 2.2)) yield { id: 'deed.' + p.id, name: p.name, at, size: .6, own, acts: () => this.deed(p) }; }
  }
  private deed(p: (typeof PLACES)[number]): Act[] {
    const W = this.M.W, H = W.things.hands, L: Act[] = []; if (!(p.id in this.own)) return [{ label: `Buy it for $${p.price}: ${p.perk}`, run: () => { if (H.cash < p.price) { W.hud.note(`${p.about} You are $${Math.ceil(p.price - H.cash)} short.`); return; } H.cash -= p.price; this.own[p.id] = 0; this.last = W.clock.time; audio.play('keys', W.player.pos); W.hud.note(`${p.name}: yours. ${p.about}`); this.redraw(); W.mark(); } }];
    const n = Math.floor(this.own[p.id]); if (p.day) L.push({ label: n ? `Take the takings, $${n}` : 'Look in the cash box', run: () => { if (!n) { W.hud.note('Nothing yet. Come back tomorrow.'); return; } this.own[p.id] -= n; this.pay(n); W.hud.note(`$${n} from ${p.name.replace(/^(The|A|Half) /, m => m.toLowerCase())}.`); W.mark(); } });
    if (p.id === 'bay') L.push({ label: 'Have your car mended', run: () => { const c = W.cars.all.filter(c => c.mine && !c.gone && c.pos.distanceTo(W.player.pos) < 16).sort((a, b) => a.pos.distanceTo(W.player.pos) - b.pos.distanceTo(W.player.pos))[0]; if (!c) { W.hud.note('Bring the car round. It has to be here to be mended.'); return; } if (c.health >= 100 && !c.dents.length && !c.broken.size) { W.hud.note('There is nothing wrong with it. Nothing new, anyway.'); return; } c.mend(); audio.play('metal', c.pos); W.hud.note('Out with the dents. Good as it ever was.'); W.mark(); } });
    return L;
  }
  step(dt: number) {
    const W = this.M.W, now = W.clock.time; if (!this.M.on) { if (this.last >= 0 && now > this.last && now - this.last < 48) for (const p of PLACES) if (p.id in this.own && p.day) this.own[p.id] = Math.min(p.day * 7, this.own[p.id] + p.day * (now - this.last) / 24); this.last = now; }
    const w = this.work; if (!w) return; if (W.player.pos.distanceTo(w.at) > .8 || W.people.player.down) { this.work = null; return; } if ((w.t -= dt) > 0) return; this.work = null; this.signs.add(w.id); this.posts.get(w.id)!.visible = false; audio.play('metal', w.at, .9); const p = PATCHES.find(p => w.id.startsWith(p.id))!, left = p.signs.filter((_, i) => !this.signs.has(p.id + i)).length; this.pay(15);
    if (left) W.hud.note(`$15 for the scrap. ${left === 1 ? 'One more' : 'Two more'} on ${p.name}.`); else { this.pay(75); const all = PATCHES.every(p => this.free(p.id)); if (all) this.pay(300); W.hud.note(all ? 'That was the last one. There is nowhere left on his map, and the town has passed a hat round: $300.' : `${p.name} is off his map. The truck does not stop there any more. The neighbors left $75 in an envelope.`); W.people.facts.add('free.' + p.id); } W.mark();
  }
  draw(dt: number) { this.spin += dt; const p = this.M.W.player.pos; for (const [i, g] of this.paper.entries()) if (!this.slips.has(i) && g.position.distanceToSquared(p) < 1600) { g.rotation.y = this.spin * 1.1 + i; g.position.y = SLIPS[i].at[1] + .32 + Math.sin(this.spin * 2 + i) * .05; } for (const [k, g] of this.posts) g.visible = !this.signs.has(k) && !this.M.on; for (const g of this.boards.values()) g.visible = !this.M.on; for (const [g, c] of this.hard) if (c.isEnabled() !== g.visible) c.setEnabled(g.visible); }
  marks(): Mark[] { if (this.M.on) return []; return [...PLACES.filter(p => this.open(p)).map(p => ({ x: p.at[0], z: p.at[2], kind: 'shop' as const, label: p.id in this.own ? p.name : `For sale, $${p.price}` })), ...PATCHES.flatMap(p => p.signs.flatMap(([x, z], i) => this.signs.has(p.id + i) ? [] : [{ x, z, kind: 'stop' as const, label: 'Tow zone sign' }]))]; }
  /** For the menu: what is done and what is not. */
  report() { return { slips: SLIPS.map((s, i) => [this.slips.has(i), s.hint] as [boolean, string]), patches: PATCHES.map(p => [p.signs.filter((_, i) => this.signs.has(p.id + i)).length, p.name] as [number, string]), places: PLACES.filter(p => this.open(p)).map(p => [p.id in this.own, p.name, p.perk, p.price, [p.at[0], p.at[2]]] as [boolean, string, string, number, [number, number]]) }; }
  /** A mission just finished: something new may be for sale. */ refresh() { this.redraw(); }
  save(): Saved { return { slips: [...this.slips], signs: [...this.signs], own: { ...this.own } }; }
  load(d?: Saved) { this.slips = new Set(d?.slips ?? []); this.signs = new Set(d?.signs ?? []); this.own = { ...(d?.own ?? {}) }; this.last = this.M.W.clock.time; this.work = null; this.redraw(); }
}
