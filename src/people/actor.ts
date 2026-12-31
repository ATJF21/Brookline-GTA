import type * as THREE from 'three';
import type { RAPIER } from '../core/physics';
import type { PersonSpec } from '../data/people';
import type { Avatar } from '../player/avatar';
import type { Act } from '../things/types';
import type { Hurt, Outcome } from './fighter';
import { Person, type Neighbours } from './person';
/** Somebody who does what a mission tells them. Not in town at all otherwise. */
export class Actor extends Person {
  /** What to do every step. */ script: ((dt: number) => void) | null = null; menu: (() => Act[]) | null = null; /** Somebody laid hands on them. */ touched: () => void = () => {};
  constructor(spec: PersonSpec, av: Avatar, world: RAPIER.World, N: Neighbours) { super(spec, av, world, N); this.duty = true; this.met = true; this.name = spec.name; this.leave(); }
  words(m: string) { return (this.spec.lines as Record<string, string[]>)[m] ?? null; }
  acts(): Act[] { return this.away || this.f.down ? [] : this.menu?.() ?? []; }
  scare() { /* the mission decides */ } provoke() { /* the mission decides */ } gunpoint() { this.touched(); } witness() { /* the mission decides */ }
  protected hurt(h: Hurt, o: Outcome) { void h; if (o !== 'miss') this.touched(); }
  protected mind(dt: number) { this.script?.(dt); return true; }
  get mood() { return this.away ? 'not here' : 'at work'; }
  /** On stage. */
  enter(at: THREE.Vector3 | [number, number, number], yaw = 0) { const p = Array.isArray(at) ? at : [at.x, at.y, at.z]; this.away = false; this.f.place(p[0], p[1], p[2], yaw); this.lost = false; this.body.collider.setEnabled(true); this.av.root.visible = true; }
  exit() { this.script = null; this.menu = null; this.touched = () => {}; if (this.body.mode === 'sit') this.body.stand(); this.leave(); }
}
