import type { Player } from '../player/player';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export class Hud {
  paused = true; private last = ''; private statsOn = false; private timer = 0; private n = 0;
  loading(what: string, f: number) { $('load').textContent = what; $('bar').style.width = f * 100 + '%'; }
  hide() { $('start').hidden = true; this.paused = false; }
  ready(play: () => void, go: (id: string) => void, places: string[][]) {
    const b = $<HTMLButtonElement>('play'); $('loading').hidden = true; b.hidden = false; b.onclick = () => { this.hide(); play(); }; b.focus();
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && $('debug').hidden && this.locked) { this.pause(); } this.locked = !!document.pointerLockElement; });
    addEventListener('keydown', e => { if (e.code === 'Escape' && !this.paused && !document.pointerLockElement) this.pause(); });
    for (const [id, name] of places) { const x = document.createElement('button'); x.textContent = name; x.onclick = () => { go(id); this.toggleDebug(); play(); }; $('places').append(x); }
  }
  private locked = false;
  private pause() { this.paused = true; $('start').hidden = false; $('play').textContent = 'Resume'; $('play').focus(); }
  toggleDebug() { const d = $('debug'); d.hidden = !d.hidden; if (!d.hidden && document.pointerLockElement) document.exitPointerLock(); }
  toggleStats() { this.statsOn = !this.statsOn; $('stats').hidden = !this.statsOn; }
  prompt(p: string | null) { if (p === this.last) return; this.last = p ?? ''; const e = $('prompt'); e.hidden = !p; if (!p) return; const k = (x: string, t: string) => `<span><kbd>${x}</kbd>${t}</span>`; e.innerHTML = p === 'climb' ? k('W', 'Climb up') + k('A</kbd><kbd>D', 'Move along') + k('S', 'Let go') : p === 'pole' ? k('W', 'Up') + k('S', 'Down') + k('Space', 'Jump off') + k('C', 'Let go') : k('E', p); }
  note(t: string) { const e = $('note'); e.textContent = t; e.hidden = false; clearTimeout(this.timer); this.timer = window.setTimeout(() => { e.hidden = true; }, 3500); }
  stats(f: number[], sim: number, draw: number, calls: number, tris: number, scale: number, p: Player) { if (!this.statsOn || this.n++ % 15) return; const s = [...f].sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length; $('stats').textContent = `${(1000 / avg).toFixed(0)} fps   ${avg.toFixed(1)} ms average   ${s[Math.floor(s.length * .95)].toFixed(1)} ms slowest 5%\nsimulation ${sim.toFixed(1)} ms   drawing ${draw.toFixed(1)} ms   ${calls} draw calls   ${(tris / 1000).toFixed(0)}k triangles   scale ${scale.toFixed(2)}\n${p.mode} ${p.stance}   ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`; }
}
