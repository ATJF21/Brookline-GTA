import * as THREE from 'three';
import { RAPIER, G, groups } from '../core/physics';
import { audio } from '../core/audio';
import type { Input } from '../core/input';
import type { Player } from '../player/player';
import type { FollowCamera } from '../camera/follow';
import type { Door } from '../world/door';
import type { Things } from './things';
import type { Act, Target } from './types';
/**
 * What the player is looking at, and what they can do to it. Tap E for the main action. Hold E for the rest, choose with the
 * mouse, the wheel or a number, and let go.
 */
const HOLD = .26, SEE = groups(0xffff, G.WORLD | G.DOOR);
class DoorTarget implements Target {
  size = .5; name = 'Door'; at = new THREE.Vector3(); id: string; constructor(private d: Door, private T: Things) { this.id = d.spec.id; } own = (h: number) => h === this.d.collider.handle;
  acts(): Act[] {
    const d = this.d, T = this.T, out = d.outside(T.player.pos), key = T.hands.hasKey(d.spec.id), pry = T.hands.held?.item?.pry, L: Act[] = [], flip = () => { d.locked = !d.locked; audio.play('lock', this.at); T.saveSoon(); }, swing = () => { d.toggle(); audio.play(d.open ? 'latch' : 'door', this.at, .8); T.saveSoon(); };
    if (d.open) { L.push({ label: 'Close door', run: swing }); return L; }
    if (d.barred) return [{ label: 'Try the door', run: () => { audio.play('rattle', this.at); T.note(d.barred); } }];
    if (d.locked) { if (!out) L.push({ label: 'Unlock and open', run: () => { flip(); swing(); } }, { label: 'Unlock', run: flip }); else if (key) L.push({ label: 'Unlock with the key', run: () => { flip(); swing(); } }); else { L.push({ label: 'Try the door', run: () => { audio.play('rattle', this.at); T.note('Locked.'); } }); } if (out && !key) L.unshift({ label: 'Pick the lock', run: () => T.pick(d) }); if (out && d.broken) L.unshift({ label: 'Reach in and unlock', run: flip }); if (out && pry) L.unshift({ label: 'Pry it open', run: () => { d.locked = false; d.forced = true; audio.play('crack', this.at); T.happened('force', this.at); T.act('swing', 0); swing(); } }); }
    else { L.push({ label: 'Open door', run: swing }); if (d.spec.out && !d.forced && (!out || key)) L.push({ label: 'Lock', run: flip }); }
    if (d.spec.panes && !d.broken && T.hands.held && T.hands.held.item!.mass > .3 && T.hands.held.item!.size !== 'big') L.push({ label: 'Break the glass', run: () => T.hands.startSwing() }); return L;
  }
}
export interface View { name: string; main: string; more: boolean; at: THREE.Vector3 | null; list: string[] | null; pick: number; }
export class Interact {
  focus: Target | null = null; acts: Act[] = []; private t = -1; open = false; pick = 0; private drag = 0; private doors: DoorTarget[]; place: THREE.Vector3 | null = null; private wait = 0;
  constructor(private T: Things, private p: Player, private cam: FollowCamera, doors: Door[]) { this.doors = doors.map(d => new DoorTarget(d, T)); }
  get dir() { return this.cam.cam.getWorldDirection(new THREE.Vector3()); }
  private find(): Target | null {
    const p = this.p, eye = this.cam.cam.position, dir = this.dir, head = p.pos.clone().setY(p.pos.y + (p.stance === 'stand' ? 1.35 : p.stance === 'crouch' ? .8 : .4)); let best: Target | null = null, score = .42; if (p.mode !== 'ground') return null;
    const ray = new RAPIER.Ray(eye, dir), direct = this.T.world.castRay(ray, 6, true, undefined, undefined, p.collider)?.collider.handle, near: Target[] = [...this.T.targets(head, 2.05), ...this.more(head)]; for (const t of this.people()) if (t.at.distanceTo(head) < 2.1) near.push(t); for (const d of this.doors) { d.at.copy(d['d'].handleAt()); if (d.at.distanceTo(head) < 1.7) near.push(d); }
    for (const t of near) {
      const to = t.at.clone().sub(eye), L = to.length(), off = Math.acos(THREE.MathUtils.clamp(to.dot(dir) / L, -1, 1)), a = Math.max(0, off - Math.atan(t.size / L) * .8), d = t.at.distanceTo(head), s = a + off * .35 + d * .05 - (direct !== undefined && t.own(direct) ? .08 : 0) - (direct !== undefined && t.exact?.(direct) ? .05 : 0) - (t === this.focus ? .025 : 0) - (/* looking straight at something inside an open drawer means that, and not the door in front of it */ a < .04 && (t as { where?: string }).where === 'in' ? .1 : 0); if (s >= score) continue;
      const line = t.at.clone().sub(head), hit = this.T.world.castRay(new RAPIER.Ray(head, line.clone().normalize()), Math.max(0, line.length() - .12), true, undefined, SEE, p.collider, undefined, c => !t.own(c.handle)); if (hit) continue; if (!t.acts().length) continue; score = s; best = t;
    }
    return best;
  }
  private actions(): Act[] {
    const H = this.T.hands, p = this.p, ride = this.ride(); if (ride) return ride; if (p.mode === 'sit') { const L: Act[] = []; if (p.seat?.lie) L.push({ label: 'Sleep until morning', run: () => this.sleep(7) }, { label: 'Sleep until night', run: () => this.sleep(22) }); return L; }
    const L = this.focus?.acts() ?? []; if (H.held && this.place && !this.focus) L.push({ label: `Put ${H.held.name.toLowerCase()} here`, run: () => H.putDown(this.place) }); else if (H.held && this.place) L.push({ label: `Put ${H.held.name.toLowerCase()} here`, run: () => H.putDown(this.place) }); return L;
  }
  sleep: (hour: number) => void = () => {}; /** What there is to do while in a car or on a trolley, or null. */ ride: () => Act[] | null = () => null; /** Cars and suchlike. */ more: (head: THREE.Vector3) => Iterable<Target> = () => []; /** People can be looked at too. */ people: () => Target[] = () => [];
  /** True while the choice list is open, so the camera holds still. */
  step(dt: number, input: Input) {
    const H = this.T.hands, p = this.p; H.eye.copy(this.cam.cam.position); this.wait = Math.max(0, this.wait - dt); if (!this.open) { this.focus = this.find(); this.place = H.held && p.mode === 'ground' ? H.spot(this.cam.cam.position, this.dir) : null; this.acts = this.actions(); }
    if (input.take('KeyE') && this.acts.length && this.wait === 0) this.t = 0;
    if (this.t >= 0) { const held = input.held('KeyE'); this.t += dt; if (!held) { const a = this.acts[this.open ? this.pick : 0]; this.t = -1; this.open = false; if (a) this.do(a); } else if (!this.open && this.t > HOLD && this.acts.length > 1) { this.open = true; this.pick = 0; this.drag = 0; input.look.x = input.look.y = 0; } }
    if (this.open) { this.drag += input.look.y + input.wheel * 30; input.look.x = input.look.y = 0; input.wheel = 0; while (this.drag > 26) { this.drag -= 26; this.pick = Math.min(this.acts.length - 1, this.pick + 1); } while (this.drag < -26) { this.drag += 26; this.pick = Math.max(0, this.pick - 1); } if (input.take('ArrowDown')) this.pick = Math.min(this.acts.length - 1, this.pick + 1); if (input.take('ArrowUp')) this.pick = Math.max(0, this.pick - 1); for (let i = 0; i < this.acts.length; i++) if (input.take('Digit' + (i + 1))) { this.t = -1; this.open = false; this.do(this.acts[i]); } }
    else { input.wheel = 0; for (let i = 0; i < 8; i++) if (input.take('Digit' + (i + 1))) H.draw(i); }
    if (H.held && !this.open) { if (input.take('KeyF')) this.T.useAct(H.held)?.run(); if (H.held && input.take('KeyQ')) H.putDown(this.place); if (H.held && input.take('KeyX') && H.held.item!.size === 'pocket') H.pocket(H.held); if (H.held?.item!.gun) return; if (H.held && input.take('Mouse2')) H.throw(); if (input.take('Mouse0')) H.startSwing(); }
  }
  private do(a: Act) { this.wait = .12; if (this.focus && this.p.mode === 'ground' && !this.people().includes(this.focus)) this.T.act('use', 0); a.run(); }
  view(): View | null { if (!this.acts.length) return null; const a = this.acts; return { name: this.focus?.name ?? '', main: a[0].label, more: a.length > 1, at: this.focus?.at ?? this.place, list: this.open ? a.map(x => x.label) : null, pick: this.pick }; }
}
