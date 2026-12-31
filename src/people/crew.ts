import { audio } from '../core/audio';
import type { FollowCamera } from '../camera/follow';
import type { Outfit } from '../player/wardrobe';
import type { Thing, Things } from '../things/things';
import { LEADS, type LeadId } from '../data/leads';
import type { People } from './people';
import type { Partner } from './partner';

/** The two leads: who is being played, and what the other one has in their pockets. Money, bullets and what they know are shared. */
export class Crew {
  now: LeadId = 'nell'; private bag: { pockets: string[]; worn: string[] } = { pockets: [], worn: ['dezJacket'] }; note: (t: string) => void = () => {}; /** Why the leads cannot be swapped just now. */ busy: () => string = () => ''; changed: (w: LeadId) => void = () => {}; /** For a fade between the two. */ blink: (then: () => void) => void = f => f(); private wait = 0;
  constructor(private people: People, private things: Things, private cam: FollowCamera, private outfit: Outfit, readonly partner: Partner) { partner.swap = () => this.swap(); for (const id of this.bag.worn) this.away(id); }
  get lead() { return LEADS[this.now]; }
  private get other(): LeadId { return this.now === 'nell' ? 'dez' : 'nell'; }
  private away(id: string) { const t = this.things.map.get(id); if (!t) return; t.stow(); t.dirty = true; }
  step(dt: number) { this.wait = Math.max(0, this.wait - dt); }
  /** In a mission, what the other one does instead when asked with the same key. */ nod: (() => void) | null = null;
  /** Be the other one. */
  swap(force = false) {
    if (this.nod && !force) { this.nod(); return false; }
    const why = this.busy(), P = this.people.player, m = this.partner, b = P.body; if (this.wait > 0 && !force) return false; if (!force && (why || m.away || m.f.down || m.f.heldBy || m.seatIn || P.down || P.heldBy || P.holds || b.mode !== 'ground' && b.mode !== 'sit' || b.seat?.ride)) { this.note(why || (m.f.down ? `${m.lead.name} is down.` : m.seatIn || b.seat?.ride ? 'Not while riding.' : 'Not just now.')); return false; }
    this.wait = .7; this.blink(() => this.change()); return true;
  }
  /** At once, whatever they are doing. */ force() { const P = this.people.player; this.partner.ride(null as never); if (P.down || P.body.mode !== 'ground') { P.mendAll(); } this.change(); }
  private change() {
    const P = this.people.player, m = this.partner, b = P.body, q = m.body, here = [b.pos.x, b.pos.y + .02, b.pos.z, b.yaw] as const, there = [q.pos.x, q.pos.y + .02, q.pos.z, q.yaw] as const, low = [b.stance, q.stance]; if (b.mode === 'sit') { b.stand(); here[0]; } this.pack(); const A = P.av as unknown as Record<string, unknown>, B = m.av as unknown as Record<string, unknown>; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) [A[k], B[k]] = [B[k], A[k]];
    const keep = (f: typeof P) => ({ health: f.health / f.max, bleed: f.bleed, bleedFor: f['bleedFor'], hurtLeg: f.hurtLeg, hurtArm: f.hurtArm }), put = (f: typeof P, s: ReturnType<typeof keep>) => { f.health = s.health * f.max; f.bleed = s.bleed; f['bleedFor'] = s.bleedFor; f.hurtLeg = s.hurtLeg; f.hurtArm = s.hurtArm; }, sp = keep(P), sq = keep(m.f);
    P.place(...there); m.f.place(...here); put(P, sq); put(m.f, sp); b.setStance(low[1], true); q.setStance(low[0], true); b.mode = q.mode = 'ground'; b.stamina = Math.max(b.stamina, .6); const old = this.now; this.now = this.other; m.become(old); this.outfit.now = this.now; this.unpack(); this.outfit.refresh(true); for (const x of [P.av, m.av]) { x.reset(); x.root.visible = true; } P.av.detail(true); this.cam.reset(b.yaw); audio.play('cloth', null, .3); this.changed(this.now);
  }
  /** Everything on the one who is leaving goes with them. */
  private pack() {
    const H = this.things.hands, old = this.bag, keep = { pockets: [] as string[], worn: [] as string[] }; if (H.held) { if (H.held.item!.size === 'big' || H.pockets.length >= 8 && H.held.item!.size !== 'hand') H.drop(); else H.pockets.unshift(H.held); H.held = null; H.swing = 0; this.things.player.laden = false; }
    for (const t of H.pockets) { keep.pockets.push(t.id); this.away(t.id); } H.pockets = []; for (const t of this.things.all) if (t.where === 'worn') { keep.worn.push(t.id); this.away(t.id); } this.bag = keep; this.next = old;
  }
  private next = this.bag;
  private unpack() { const H = this.things.hands, get = (id: string, where: 'pocket' | 'worn') => { const t = this.things.map.get(id); if (!t || t.where !== 'stowed') return null; t.leave(); t.where = where; t.dirty = true; return t; }; for (const id of this.next.pockets) { const t = get(id, 'pocket') as Thing | null; if (t) H.pockets.push(t); } for (const id of this.next.worn) get(id, 'worn'); const g = H.pockets.findIndex(t => t.item!.size !== 'pocket'); if (g >= 0) { const [t] = H.pockets.splice(g, 1); t.where = 'held'; H.held = t; H.grab = 1; this.things['scene'].add(t.root); t.root.visible = true; } }
  /** Both of them together again, after time has passed. */
  settle() { const m = this.partner; if (m.away || m.post || m.hold) return; m.f.mendAll(); m.ride(null as never); m.beside(); }
  save() { const p = this.partner, b = p.body; return { n: this.now, b: this.bag, f: +p.coming, h: +p.f.health.toFixed(0), p: [b.pos.x, b.pos.y, b.pos.z, b.yaw].map(v => +v.toFixed(2)) }; }
  /** Called after the player has been put where the save says. An older save has never heard of the second lead. */
  load(d?: ReturnType<Crew['save']>) {
    const m = this.partner; if (d && d.n !== this.now) { const b = this.people.player.body, was = [b.pos.x, b.pos.y, b.pos.z, b.yaw] as const; m.away = false; const A = this.people.player.av as unknown as Record<string, unknown>, B = m.av as unknown as Record<string, unknown>; for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) [A[k], B[k]] = [B[k], A[k]]; m.become(this.now); this.now = d.n; this.outfit.now = d.n; this.people.player.av.reset(); this.people.player.av.detail(true); b.teleport(...was); this.changed(d.n); }
    if (d) { this.bag = { pockets: [...d.b.pockets], worn: [...d.b.worn] }; for (const id of [...this.bag.pockets, ...this.bag.worn]) this.away(id); m.coming = !!d.f; m.away = false; m.f.place(d.p[0], d.p[1] + .02, d.p[2], d.p[3]); m.f.health = Math.max(30, d.h); if (d.p[1] < -5) m.beside(); } else { this.away('dezJacket'); m.beside(); } this.outfit.refresh(true);
  }
}
