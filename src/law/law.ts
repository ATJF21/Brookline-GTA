import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { audio } from '../core/audio';
import { CRIMES, HUNT, LEVELS, LOUD, type CrimeKind } from '../data/law';
import { HOUSE } from '../data/house';
import type { Player } from '../player/player';
import type { Lights } from '../world/lights';
import type { Clock } from '../world/clock';
import type { Windows } from '../world/window';
import type { Door } from '../world/door';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), WALLS = groups(0xffff, G.WORLD | G.DOOR);
export interface Noise { what: string; at: THREE.Vector3; by: string; /** 1 is only just loud enough to hear. */ k: number; }
export interface Ear { id: string; ear: () => THREE.Vector3; /** Sharper hearing than most: a dog's is about 1.6. */ keen: number; hear: (n: Noise) => void; }
export interface Crime { kind: CrimeKind; at: THREE.Vector3; t: number; victim: string; reported: boolean; }
/** Something broken or forced that somebody may come across later. */
export interface Trace { at: THREE.Vector3; found: boolean; }
/**
 * What can be heard, what can be seen, what counts as a crime, and who has been told. A crime nobody sees costs nothing. One that
 * is seen costs nothing either until the witness has got through to the police.
 */
export class Law {
  /** The police know there is a gun. */ armed = false; /** Set by the game: is one in her hand? */ gunOut: () => boolean = () => false;
  /** Nobody minds anything. For tests of other things. */ off = false; ears: Ear[] = []; crimes: Crime[] = []; traces: Trace[] = []; time = 0; heat = 0; level = 0; /** What the police think she is wearing. Null if nobody described her. */ look: string | null = null; last: THREE.Vector3 | null = null; /** Seconds since anybody after her last saw her. */ cold = 0; since = 0; /** 0 to 1, for the screen. */ light = 1; noise = 0; seen = 0; onScene = 0;
  /** Set by the game. */ clothes: () => string = () => ''; hidden: () => boolean = () => false; torch: () => boolean = () => false; onReport: (level: number, was: number) => void = () => {}; onClear: () => void = () => {}; onCrime: (c: Crime) => void = () => {};
  constructor(private world: RAPIER.World, private p: Player, private lights: Lights, private clock: Clock, private wins: Windows, private doors: Door[]) { audio.heard = (what, at, v, by) => this.sound(what, at, (LOUD[what] ?? 0) * Math.min(1.3, v), by); }

  // ---- hearing
  sound(what: string, at: THREE.Vector3, r: number, by = '') {
    if (this.off || r <= .3) return; if (!by) this.noise = Math.max(this.noise, Math.min(1, r / 20)); for (const e of this.ears) { if (e.id === by) continue; const p = e.ear(), d = Math.max(.4, p.distanceTo(at)), far = r * e.keen; if (d > far) continue; const to = p.clone().sub(at), L = to.length(); let k = far / d; if (L > .6 && this.world.castRay(new RAPIER.Ray(at, to.divideScalar(L)), L - .2, true, undefined, WALLS)) k *= Math.abs(p.y - at.y) > 2 ? .5 : .62; if (k >= 1) e.hear({ what, at: at.clone(), by, k }); }
  }
  // ---- seeing
  /** Glass does not stop a look. */
  private los(a: THREE.Vector3, b: THREE.Vector3) { const d = b.clone().sub(a), L = d.length(); return L < .3 || !this.world.castRay(new RAPIER.Ray(a, d.divideScalar(L)), L - .15, true, undefined, WALLS, undefined, undefined, c => !this.wins.all.some(w => w.own(c.handle)) && !this.doors.some(o => o.collider === c && o.spec.panes && Math.max(a.y, b.y) > o.spec.y0 + 1.1 && Math.min(a.y, b.y) > o.spec.y0 + .9)); }
  /** How well the player can be made out from here: 0 is not at all, 1 is plainly. `yaw` is which way the eyes point, or null for all round. */
  sight(eye: THREE.Vector3, yaw: number | null, keen = 1) {
    const p = this.p, low = p.stance === 'crawl' ? .35 : p.stance === 'crouch' ? .7 : 1.35, at = V(p.pos.x, p.pos.y + low, p.pos.z), d = eye.distanceTo(at); if (this.hidden()) return 0; const range = (4.5 + 27 * this.light) * keen * (p.stance === 'crawl' ? .5 : p.stance === 'crouch' ? .7 : 1) * (p.speed > 3 ? 1.2 : 1); if (d > range) return 0;
    if (yaw !== null && d > 1.1) { const off = Math.abs(wrap(Math.atan2(at.x - eye.x, at.z - eye.z) - yaw)); if (off > (d < 2.4 && p.stance === 'stand' ? 1.75 : 1.15)) return 0; } if (!this.los(eye, at) && !(p.stance === 'stand' && this.los(eye, at.clone().setY(p.pos.y + .8)))) return 0; return THREE.MathUtils.clamp((1 - d / range) * 1.8 + .12, 0, 1);
  }
  /** Where she is, for anybody looking out. */
  get eyeOn() { return this.p.pos; }
  spotClear(a: THREE.Vector3, b: THREE.Vector3) { return this.los(a, b); }
  private lightAt() { const p = this.p.pos, q = V(p.x, p.y + 1, p.z), roofed = this.indoors(p) || this.roofed(p); let l = (1 - this.clock.dark) * (roofed ? .75 : 1); for (const o of this.lights.lamps) { if (!o.on) continue; const r = o.room; if (r && !(q.x > r[0] && q.y > r[1] && q.z > r[2] && q.x < r[3] && q.y < r[4] && q.z < r[5])) continue; l = Math.max(l, Math.min(1, 1.25 * (1 - o.at.distanceTo(q) / (r ? o.range * 1.3 : o.range * .75)))); } if (this.torch()) l = Math.max(l, .75); return THREE.MathUtils.clamp(l, .04, 1); }

  // ---- where she should not be
  /** The shop she has no business being in just now, if any. */ shop: () => string | null = () => null; roofed: (p: THREE.Vector3) => boolean = () => false;
  indoors(p: THREE.Vector3) { return p.x > HOUSE.x[0] - .1 && p.x < HOUSE.x[1] + .1 && p.z > HOUSE.z[0] - .1 && p.z < HOUSE.z[1] + .1 && p.y > .9 && p.y < HOUSE.eave; }
  get night() { const h = this.clock.hour; return h >= 22 || h < 6.4; }
  /** What she is doing wrong just by standing where she stands. */
  get place(): 'trespass' | 'prowl' | null { if (this.off) return null; const p = this.p.pos; if (this.indoors(p) || this.shop()) return 'trespass'; if (p.x > -9.6 && p.x < 9.6 && p.z < -7.8 && p.z > -36) { if (p.y > 2.4) return 'prowl'; if (this.night && p.z < -9.6) return 'prowl'; } if (p.y > 3 && Math.abs(p.x) < 34 && (p.z > 8 || p.z < -8)) return this.clock.dark > .5 ? 'prowl' : null; return null; }

  // ---- crimes
  /** Something against the law was just done. Whoever can see it will remember it. */
  commit(kind: CrimeKind, at: THREE.Vector3, victim = '') { const old = this.crimes.find(c => c.kind === kind && c.victim === victim && !c.reported && this.time - c.t < 25 && c.at.distanceTo(at) < 12); if (old) { old.t = this.time; this.onCrime(old); return old; } const c: Crime = { kind, at: at.clone(), t: this.time, victim, reported: false }; if (this.off) return c; this.crimes.push(c); if (this.crimes.length > 40) this.crimes.shift(); this.onCrime(c); return c; }
  trace(at: THREE.Vector3) { if (!this.traces.some(t => t.at.distanceTo(at) < 1)) this.traces.push({ at: at.clone(), found: false }); }
  /** Somebody has got through. `look` is what they saw her wearing, if they saw her. */
  report(list: Crime[], at: THREE.Vector3, look: string | null) {
    let more = false; for (const c of list) if (!c.reported) { c.reported = true; this.heat += CRIMES[c.kind].heat; more = true; } if (!more && !this.level) { this.heat = Math.max(this.heat, 5); } if (look) this.look = look; if (list.some(c => c.kind === 'shooting' || c.kind === 'gunman' || c.kind === 'murder')) this.armed = true; const was = this.level; this.level = Math.max(was, 1, LEVELS.filter(h => this.heat >= h).length); this.last = at.clone(); this.cold = Math.min(this.cold, 4); if (!was) this.since = 0; this.onReport(this.level, was);
  }
  /** Does she still look like whoever they are after? */
  get known() { return this.level > 0 && this.look !== null && this.look === this.clothes(); }
  /** Somebody after her has eyes on her now. */
  spot() { this.last = this.p.pos.clone(); this.cold = 0; this.look = this.clothes(); }
  get limit() { return HUNT[this.level].cold; }
  setLevel(n: number) { if (n <= 0) { this.clear(); return; } const was = this.level; this.heat = LEVELS[n - 1]; this.level = n; this.look = this.clothes(); this.last = this.p.pos.clone(); this.cold = 0; if (!was) this.since = 0; this.onReport(n, was); }
  clear() { const was = this.level; this.heat = this.level = this.cold = 0; this.look = null; this.last = null; this.since = 0; this.armed = false; for (const c of this.crimes) c.reported = true; if (was) this.onClear(); }
  step(dt: number) {
    this.time += dt; this.noise = Math.max(0, this.noise - dt * .9); this.seen = Math.max(0, this.seen - dt * 1.6); if (Math.floor(this.time * 10) !== Math.floor((this.time - dt) * 10)) this.light = this.lightAt();
    if (this.level) { this.since += dt; if (this.onScene > 0 || this.since > 40) this.cold += dt * (this.look !== null && this.look !== this.clothes() ? 1.7 : 1) * (this.hidden() ? 1.25 : 1); if (this.cold > this.limit) this.clear(); }
  }
  save() { return { h: this.heat, l: this.level, k: this.look, c: +this.cold.toFixed(1), p: this.last?.toArray().map(v => +v.toFixed(1)) ?? null, g: +this.armed, t: this.traces.map(t => [...t.at.toArray().map(v => +v.toFixed(2)), +t.found]) }; }
  load(d: Omit<ReturnType<Law['save']>, 'g'> & { g?: number }) { this.armed = !!d.g; this.heat = d.h; this.level = d.l; this.look = d.k; this.cold = d.c; this.last = d.p ? V(...d.p as [number, number, number]) : null; this.since = this.level ? 20 : 0; this.traces = d.t.map(t => ({ at: V(t[0], t[1], t[2]), found: !!t[3] })); this.crimes = []; if (this.level) this.onReport(this.level, 0); }
}
