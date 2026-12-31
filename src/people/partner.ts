import * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import type { Avatar } from '../player/avatar';
import type { Act } from '../things/types';
import type { Car } from '../vehicles/car';
import { LEADS, partnerSpec, type LeadId } from '../data/leads';
import type { Fighter, Hurt, Outcome } from './fighter';
import { Person, type Neighbours } from './person';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/**
 * Whichever of the two leads is not being played. Waits where they were left, or comes along, gets into the passenger seat, and
 * never calls the police on anybody.
 */
export class Partner extends Person {
  who: LeadId = 'dez'; coming = true; /** Kept from doing anything by whatever is being staged. */ hold = false; /** Where a mission wants them, and which way to look. */ post: { at: THREE.Vector3; yaw: number } | null = null; seatIn: Car | null = null; /** Set by the game. */ swap: () => void = () => {}; private far = 0; private nag = 6; private idle = 20; private line = 0; /** Set by the game: what they have in mind for the two of them next. */ tell: () => string | null = () => null; asked = 0;
  constructor(av: Avatar, world: RAPIER.World, N: Neighbours) { super(partnerSpec(LEADS.dez), av, world, N); this.duty = true; this.met = true; this.become('dez'); }
  get lead() { return LEADS[this.who]; }
  get stranger() { return false; }
  become(w: LeadId) { this.who = w; const s = this.spec as { name: string; model: string }; s.name = this.name = this.f.name = LEADS[w].full; s.model = w; }
  chat2(k: keyof (typeof LEADS)['dez']['lines']) { const L = this.lead.lines[k]; this.speak(L[this.line++ % L.length]); }
  words(m: string) { const L = this.lead.lines; return m === 'hurt' || m === 'fight' || m === 'flee' || m === 'shoved' ? L.hurt : m === 'gunpoint' ? ['Point that somewhere else.'] : null; }
  get mood() { return this.away ? 'not here' : this.f.down || this.f.heldBy ? super.mood : this.seatIn ? 'riding with you' : this.coming ? 'coming along' : 'waiting'; }
  acts(): Act[] {
    const f = this.f; if (this.away || this.N.player.holds) return []; if (f.rag) return super.acts(); if (f.down || this.hold) return []; const n = this.lead.name;
    return [{ label: 'Talk', run: () => { const h = this.tell(); if (h && this.asked++ % 3 === 0) this.speak(h); else this.chat2('talk'); this.av.gesture('talk'); f.square(f.bearing(this.N.player), 3); } }, { label: `Be ${n}`, run: () => this.swap() }, this.coming ? { label: 'Wait here', run: () => { this.coming = false; this.chat2('wait'); } } : { label: 'Come along', run: () => { this.coming = true; this.chat2('come'); } }];
  }
  gunpoint(first: boolean) { if (first) this.say('gunpoint', true); }
  scare() { /* not easily */ }
  provoke() { /* not at each other */ }
  witness(who: Fighter, victim: Person) { void victim; if (who === this.N.player || this.f.down || !this.coming) return; }
  protected hurt(h: Hurt, o: Outcome) { this.phone(false); if (o !== 'miss' && this.body.mode === 'sit' && !this.seatIn) this.body.stand(); if (h.hurt && o !== 'miss') this.say('hurt'); const who = h.from; if (who && who !== this.N.player && h.hurt && !this.duel) this.duel = who; }
  protected rose() { /* carries on */ }
  /** Whoever hit them first, until that is settled. */ private duel: Fighter | null = null;
  calmDown() { super.calmDown(); this.duel = null; }
  leave() { this.seatIn = null; super.leave(); }
  arrive(at: [number, number]) { super.arrive(at); this.coming = true; }
  /** Next to the player, out of the way. */
  beside() { const P = this.N.player.body, s = V(-Math.cos(P.yaw) * 1.3 + Math.sin(P.yaw) * .7, 0, Math.sin(P.yaw) * 1.3 + Math.cos(P.yaw) * .7), n = this.N.town.nav.near(P.pos.clone().add(s), .8), a = n >= 0 ? this.N.town.nav.point(n) : this.N.town.nav.around(P.pos, 1.8, this.N.rnd) ?? P.pos.clone().add(V(.9, .05, .4)); this.away = false; this.f.place(a.x, a.y + .03, a.z, Math.atan2(P.pos.x - a.x, P.pos.z - a.z)); }
  ride(c: Car | null) {
    if (c === this.seatIn) return; if (c) { this.seatIn = c; const s = c.spec.seat, at = c.world3(-s.x, s.y, s.z); this.body.sit(at, c.yaw, false); this.body.seat!.ride = true; this.body.collider.setEnabled(false); return; }
    const o = this.seatIn!; this.seatIn = null; const side = o.spec.seat.x > 0 ? -1 : 1, at = o.world3(side * (o.spec.W / 2 + .55), .1, o.spec.seat.z); this.body.collider.setEnabled(true); this.f.place(at.x, Math.max(at.y, .05) + .05, at.z, o.yaw);
  }
  /** Moves with the car, after it has moved. */
  carry() { const c = this.seatIn; if (!c) return; const s = c.spec.seat, at = c.world3(-s.x, s.y, s.z), b = this.body; if (b.mode !== 'sit') { this.seatIn = null; b.collider.setEnabled(true); return; } b.prev.copy(b.pos); b.prevYaw = b.yaw; b.pos.set(at.x, at.y - .45, at.z); b.yaw = c.yaw; if (b.seat) { b.seat.at.copy(at); b.seat.yaw = c.yaw; } b.sync(); }
  protected mind(dt: number) {
    const P = this.N.player, b = this.body, f = this.f; if (this.away || this.hold || this.seatIn) return true; b.stamina = Math.max(b.stamina, .5); this.idle -= dt; this.nag -= dt;
    if (this.duel) { const d = this.duel; if (d.down || d.cold || f.dist(d) > 7) this.duel = null; else { this.foe = d; this.state = 'fighting'; this.fear = 0; return false; } } this.state = 'walking'; this.foe = null;
    if (this.post) { if (this.travel(this.post.at, f.dist(P) > 12 && this.post.at.distanceTo(b.pos) > 5, .35)) f.square(this.post.yaw, .2); return true; }
    if (!this.coming) { if (f.dist(P) < 4 && P.body.speed < .4) f.square(f.bearing(P), .3); return true; }
    const d = f.dist(P), up = Math.abs(P.body.pos.y - b.pos.y); if (P.body.stance !== 'stand' && b.stance === 'stand' && d < 9 && b.mode === 'ground') b.setStance('crouch'); else if (P.body.stance === 'stand' && b.stance === 'crouch') b.setStance('stand');
    if (d > 26 || this.lost && d > 5 || up > 2.2 && d < 8) this.far += dt; else this.far = Math.max(0, this.far - dt * 2); if (this.far > 7 && P.body.mode === 'ground' && up < 60) this.catchUp();
    if (d > 2.6 || up > 1.2) this.travel(P.body.pos, d > 5.5 || P.body.speed > 3, 2.1); else { if (d < .9 && P.body.speed > .3) { this.will.yaw = f.bearing(P) + Math.PI; this.will.down.add('KeyW'); } if (this.idle < 0) { this.idle = 70 + this.N.rnd() * 80; if (!this.N.town.law.level) { this.chat2('talk'); this.av.gesture('talk'); } } if (P.body.speed < .3) f.square(f.bearing(P), .3); }
    if (this.N.town.law.level && this.nag < 0) { this.nag = 45; this.chat2('police'); } return true;
  }
  /** Turns up again, from somewhere nobody was looking. */
  private catchUp() { const P = this.N.player.body, nav = this.N.town.nav; for (let i = 0; i < 14; i++) { const a = nav.around(P.pos, 5 + i * .5, this.N.rnd); if (!a || Math.abs(a.y - P.pos.y) > 1.4 || a.distanceTo(P.pos) < 3 || this.N.watched(a)) continue; this.far = 0; this.f.place(a.x, a.y + .03, a.z, Math.atan2(P.pos.x - a.x, P.pos.z - a.z)); if (this.nag < 30) this.chat2('back'); return; } this.far = 5; }
}
