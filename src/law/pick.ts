import { audio } from '../core/audio';
import type { Input } from '../core/input';
import type { Door } from '../world/door';
/**
 * Picking a lock. Every pin sits on a spring. Hold the button and the pin rises; let go while it is in the gap and it stays. Go
 * past, or let go early, and it drops with a click that somebody may hear. Two slips in a row and the pin before it drops too.
 */
export interface Pin { goal: number; speed: number; y: number; set: boolean; }
export const BAND = .085;
export class Pick {
  pins: Pin[]; at = 0; done = false; private slips = 0; shake = 0; private lifting = false; private stuck = 0;
  constructor(public door: Door, rnd: () => number = Math.random) { const n = door.spec.id.endsWith('front') ? 5 : door.spec.id.endsWith('back') ? 4 : 3; this.pins = Array.from({ length: n }, () => ({ goal: .42 + rnd() * .42, speed: .5 + rnd() * .45, y: 0, set: false })); }
  /** True once the lock has turned. */
  step(dt: number, input: Input): boolean {
    const p = this.pins[this.at], where = this.door.handleAt(); this.shake = Math.max(0, this.shake - dt * 4); this.stuck = Math.max(0, this.stuck - dt); if (!p) return true; const press = input.held('Mouse0', 'Space');
    if (press && this.stuck <= 0) { if (!this.lifting) { this.lifting = true; audio.play('pick', where, .5); } p.y = Math.min(1.02, p.y + p.speed * dt); if (p.y > p.goal + BAND + .1) this.slip(p, where); }
    else if (this.lifting) { this.lifting = false; if (Math.abs(p.y - p.goal) <= BAND) { p.y = p.goal; p.set = true; this.at++; this.slips = 0; audio.play('pick', where, 1); if (this.at === this.pins.length) { this.done = true; return true; } } else this.slip(p, where); }
    else p.y = Math.max(0, p.y - dt * 4); return false;
  }
  private slip(p: Pin, where: import('three').Vector3) { this.lifting = false; this.stuck = .35; this.shake = 1; p.y = 0; audio.play('slip', where); if (++this.slips >= 2 && this.at > 0) { this.slips = 0; this.at--; const q = this.pins[this.at]; q.set = false; q.y = 0; } }
}
