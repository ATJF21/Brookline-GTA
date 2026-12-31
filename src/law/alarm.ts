import * as THREE from 'three';
import { audio } from '../core/audio';
import { CODE } from '../data/law';
import type { Act } from '../things/types';
import type { Door } from '../world/door';
import type { Windows } from '../world/window';
import type { Law } from './law';
/**
 * Peg's burglar alarm. It listens to the outside doors downstairs and the windows downstairs, except the one whose contact fell
 * off. A door gives you a little time to reach the keypad. A window does not. Glass can be broken without waking it.
 */
export class Alarm {
  on = false; state: 'quiet' | 'entry' | 'ringing' = 'quiet'; t = 0; private was = new Map<object, boolean>(); private tries = 0; private loop: { stop(): void } | null = null; private told = false; known: () => boolean = () => false; at = new THREE.Vector3(1.41, 2.4, -12.75); changed: () => void = () => {}; private tick = 0;
  constructor(private doors: Door[], private wins: Windows, private law: Law, private note: (t: string) => void) {}
  private get watched() { return [...this.doors.filter(d => d.spec.out && d.spec.id.startsWith('larkin14') && d.spec.y0 < 2), ...this.wins.all.filter(w => w.id.startsWith('larkin14') && w.s.lo < 4 && !w.loose)]; }
  arm(on: boolean) { this.on = on; this.stop(); this.tries = 0; for (const w of this.watched) this.was.set(w, w.open); this.changed(); }
  private stop() { this.state = 'quiet'; this.loop?.stop(); this.loop = null; this.t = 0; }
  acts(): Act[] {
    const type = (ok: boolean) => { audio.play('keys', this.at, .8); if (ok) { const off = this.on; this.arm(!off); this.note(off ? 'The alarm is off.' : 'The alarm is on. Every door and window it can feel is live.'); return; } this.tries++; this.note(this.tries < 3 ? 'Wrong code. The little light blinks at you.' : 'Wrong code, three times.'); if (this.tries >= 3 && this.on) this.ring(); };
    return this.known() ? [{ label: `Type 06-14 to turn it ${this.on ? 'off' : 'on'}`, run: () => type(true) }] : [{ label: 'Guess a code', run: () => type(false) }];
  }
  ring() { if (this.state === 'ringing') return; this.stop(); this.state = 'ringing'; this.told = false; this.loop = audio.loop('siren', this.at, 1.6); this.changed(); }
  /** `friend` is true while somebody who lives here is opening things. */
  step(dt: number, friend: (at: THREE.Vector3) => boolean) {
    for (const w of this.watched) { const before = this.was.get(w) ?? w.open; if (w.open !== before) { this.was.set(w, w.open); if (w.open && this.on && this.state === 'quiet') { const at = 'handleAt' in w ? w.handleAt() : w.at; if (friend(at)) { this.arm(false); continue; } if ('handleAt' in w) { this.state = 'entry'; this.t = 20; this.note('Something in the hall has started to beep.'); } else this.ring(); } } }
    if (this.state === 'entry') { const n = Math.ceil(this.t / (this.t < 7 ? .5 : 1)); this.t -= dt; if (Math.ceil(this.t / (this.t < 7 ? .5 : 1)) !== n) audio.play('beep', this.at, .7); if (this.t <= 0) this.ring(); }
    if (this.state === 'ringing') { this.t += dt; if ((this.tick += dt) > 1) { this.tick = 0; this.law.sound('siren', this.at, 75, 'alarm'); } if (this.t > 11 && !this.told) { this.told = true; this.law.report([this.law.commit('alarm', this.at)], new THREE.Vector3(2.35, 1.05, -13), null); } if (this.t > 75) this.arm(false); }
  }
  wake() { if (this.state === 'ringing') { this.loop?.stop(); this.loop = audio.loop('siren', this.at, 1.6); } }
  save() { return { o: +this.on }; } load(d: { o: number }) { this.arm(!!d.o); }
}
void CODE;
