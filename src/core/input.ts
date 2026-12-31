/** What a body listens to: a real keyboard, or somebody's mind. */
export interface Keys { take(code: string): boolean; held(...c: string[]): boolean; }
/** Keyboard and mouse. Tests press keys through the same `press` and `release` calls the browser events use. */
export class Input implements Keys {
  down = new Set<string>(); private hits = new Set<string>(); look = { x: 0, y: 0 }; wheel = 0; locked = false; active = false;
  private last: { x: number; y: number } | null = null; private edge = { x: 0, y: 0 };
  constructor(private el: HTMLElement) {
    addEventListener('keydown', e => { if (!this.active) return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'F3', 'Tab', 'Backquote'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.press(e.code); });
    addEventListener('mousedown', e => { if (this.active && e.target === el) this.press('Mouse' + e.button); }); addEventListener('mouseup', e => this.release('Mouse' + e.button)); addEventListener('contextmenu', e => { if (e.target === el) e.preventDefault(); }); addEventListener('wheel', e => { if (this.active) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('keyup', e => this.release(e.code)); addEventListener('blur', () => this.down.clear());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.last = null; this.edge.x = this.edge.y = 0; });
    addEventListener('mousemove', e => {
      if (!this.active) return;
      if (this.locked) { this.look.x += e.movementX; this.look.y += e.movementY; return; }
      // No capture: follow the pointer itself, and keep turning while it rests near the edge of the window.
      if (this.last) { this.look.x += (e.clientX - this.last.x) * 1.4; this.look.y += (e.clientY - this.last.y) * 1.2; }
      this.last = { x: e.clientX, y: e.clientY };
      const z = (v: number, max: number) => { const m = Math.max(60, max * .14); return v < m ? -(1 - v / m) : v > max - m ? 1 - (max - v) / m : 0; }; this.edge.x = z(e.clientX, innerWidth); this.edge.y = z(e.clientY, innerHeight);
    });
    document.addEventListener('mouseleave', () => { this.last = null; });
  }
  /** Ask for mouse capture. If the browser says no, the pointer-following mode above carries on. */
  capture() { this.active = true; try { const p = this.el.requestPointerLock?.() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* not allowed here */ } }
  press(code: string) { if (!this.down.has(code)) this.hits.add(code); this.down.add(code); }
  release(code: string) { this.down.delete(code); }
  /** True once per key press. */
  take(code: string) { return this.hits.delete(code); }
  flush() { this.hits.clear(); }
  held(...c: string[]) { return c.some(k => this.down.has(k)); }
  takeLook(dt: number) { const l = { x: this.look.x, y: this.look.y }; if (!this.locked && this.active) { l.x += Math.sign(this.edge.x) * this.edge.x ** 2 * 950 * dt; l.y += Math.sign(this.edge.y) * this.edge.y ** 2 * 420 * dt; } this.look.x = this.look.y = 0; return l; }
}
