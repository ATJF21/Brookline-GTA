import * as THREE from 'three';
import type { Player } from '../player/player';
import type { View } from '../things/interact';
import type { Hands } from '../things/things';
import type { People } from '../people/people';
import { TEXTS } from '../data/things';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, key = (x: string, t: string) => `<span><kbd>${x}</kbd>${t}</span>`;
export class Hud {
  paused = true; private cache = new Map<string, string>(); private statsOn = false; private timer = 0; private n = 0; private locked = false; private v = new THREE.Vector3(); reading = false; photoSoon = false; private snap = 0; onPause: () => void = () => {};
  loading(what: string, f: number) { $('load').textContent = what; $('bar').style.width = f * 100 + '%'; }
  hide() { $('start').hidden = true; $('left').hidden = false; this.paused = false; }
  /** Only touches the page when the text changes. */
  private put(id: string, html: string | null) { if (this.cache.get(id) === (html ?? '')) return; this.cache.set(id, html ?? ''); const e = $(id); e.hidden = !html; if (html) e.innerHTML = html; }
  ready(play: () => void, go: (id: string) => void, places: string[][], kinds: string[][], make: (k: string) => void, time: (h: number) => void, saved: boolean, fresh: () => void, crowd: People) {
    for (const p of crowd.people) { const x = document.createElement('option'); x.value = p.id; x.textContent = p.spec.name; $('who').append(x); } const who = () => crowd.people.find(p => p.id === $<HTMLSelectElement>('who').value)!; $('bring').onclick = () => { const b = crowd.player.body, f = b.forward, q = who(); q.f.place(b.pos.x + f.x * 1.6, b.pos.y + .1, b.pos.z + f.z * 1.6, b.yaw + Math.PI); }; $('calm').onclick = () => who().calmDown(); $('anger').onclick = () => who().provoke(crowd.player); this.crowd = crowd;
    const b = $<HTMLButtonElement>('play'); $('loading').hidden = true; b.hidden = false; if (saved) { b.textContent = 'Continue'; $('fresh').hidden = false; } b.onclick = () => { this.hide(); play(); }; b.focus(); $('fresh').onclick = () => { if ($('fresh').dataset.sure) fresh(); else { $('fresh').dataset.sure = '1'; $('fresh').textContent = 'Erase this game and start over?'; } };
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && $('debug').hidden && this.locked) this.pause(); this.locked = !!document.pointerLockElement; });
    addEventListener('keydown', e => { if (e.code === 'Escape' && !this.paused && !document.pointerLockElement) this.pause(); });
    for (const [id, name] of places) { const x = document.createElement('button'); x.textContent = name; x.onclick = () => { go(id); this.toggleDebug(); play(); }; $('places').append(x); }
    for (const [id, name] of kinds) { const x = document.createElement('option'); x.value = id; x.textContent = name; $('kind').append(x); } $('make').onclick = () => make($<HTMLSelectElement>('kind').value); $('time').oninput = () => time(+$<HTMLInputElement>('time').value);
  }
  private pause() { this.paused = true; $('start').hidden = false; $('play').textContent = 'Resume'; $('play').focus(); $('fresh').hidden = false; this.onPause(); }
  toggleDebug() { const d = $('debug'); d.hidden = !d.hidden; if (!d.hidden && document.pointerLockElement) document.exitPointerLock(); }
  get debugOpen() { return !$('debug').hidden; }
  toggleStats() { this.statsOn = !this.statsOn; $('stats').hidden = !this.statsOn; }
  togglePockets() { $('pockets').dataset.open = $('pockets').dataset.open ? '' : '1'; }
  private climb(m: string) { return `<div class="row">${m === 'hang' ? key('W', 'Climb up') + key('A</kbd><kbd>D', 'Move along') + key('S', 'Let go') : key('W', 'Up') + key('S', 'Down') + key('Space', 'Jump off') + key('C', 'Let go')}</div>`; }
  frame(p: Player, v: View | null, H: Hands, use: string | null, cam: THREE.Camera, clock: string, hour: number) {
    let s: string | null = null; if (p.mode === 'hang' || p.mode === 'pole') s = this.climb(p.mode); else if (v?.list) s = `<b>${v.name}</b>` + v.list.map((l, i) => `<div class="pick${i === v.pick ? ' on' : ''}">${i + 1}&ensp;${l}</div>`).join(''); else if (v) s = (v.name ? `<b>${v.name}</b>` : '') + `<div class="row">${key('E', v.main)}${v.more ? '<span style="opacity:.75">hold for more</span>' : ''}${p.mode === 'sit' ? key('W', 'Get up') : ''}</div>`; else if (p.mode === 'sit') s = `<div class="row">${key('W', 'Get up')}</div>`; this.put('prompt', this.reading ? null : s);
    const d = $('dot'); if (v?.at && !v.list && p.mode === 'ground') { this.v.copy(v.at).project(cam); d.hidden = this.v.z > 1; d.style.transform = `translate(${((this.v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - this.v.y) / 2 * innerHeight).toFixed(1)}px)`; } else d.hidden = true;
    const h = H.held, big = h?.item?.size === 'big'; this.put('held', h ? `<b>${h.name}</b>${use ? key('F', use) : ''}${big ? '' : key('Click', 'Swing')}${key('Right click', 'Throw')}${key('Q', 'Put down')}${h.item!.size === 'pocket' ? key('X', 'Pocket') : ''}` : null);
    this.put('pockets', $('pockets').dataset.open ? `<b>Pockets</b> &ensp; $${H.cash}<ol>${H.pockets.map((i, n) => `<li>${key(String(n + 1), i.name)}</li>`).join('') || '<li>Empty</li>'}</ol>` : null); if (this.cache.get('clock') !== clock) { this.cache.set('clock', clock); $('clock').textContent = `${clock}${H.cash ? `   $${H.cash}` : ''}`; } if (this.debugOpen && document.activeElement !== $('time')) { $<HTMLInputElement>('time').value = String(hour); } if (this.debugOpen) $('hour').textContent = clock;
    const st = $('stam'); st.hidden = p.stamina > .995; if (!st.hidden) { (st.firstElementChild as HTMLElement).style.width = p.stamina * 100 + '%'; st.style.opacity = p.tired ? '.5' : '1'; }
  }
  private crowd: People | null = null; private hint = 0;
  /** Health, what people say, and the fighting keys while somebody is close. */
  fight(P: People, yaw: number) {
    const f = P.player, hurt = f.health < 99.5, l = P.line; const h = $('hp'); if (h.hidden === hurt) h.hidden = !hurt; if (hurt) { (h.firstElementChild as HTMLElement).style.width = f.health + '%'; } this.put('say', l ? `${l.who ? `<b></b>` : ''}<span></span>` : null); if (l) { const e = $('say'); if (l.who) e.firstElementChild!.textContent = l.who; const t = e.lastElementChild!; if (t.textContent !== l.text) t.textContent = l.text; }
    const near = P.idle && !f.down && f.body.mode === 'ground' && P.people.some(p => p.f.dist(f) < 3.2 && Math.abs(p.body.pos.y - f.body.pos.y) < 1.2); this.hint = near ? 1.2 : Math.max(0, this.hint - 1 / 60); void yaw;
    this.put('moves', f.heldBy ? key('Space', 'Break free') : f.holds ? (f.drags ? key('W A S D', 'Drag') + key('R', 'Heave') + key('Q', 'Let go') : key('Click', 'Hit') + key('R', 'Throw') + key('F', 'Shove away') + key('Q', 'Let go')) : f.guard ? key('Space', 'Dodge') : this.hint > 0 && P.idle && !f.down ? key('Click', 'Punch. Hold to hit hard') + key('Right click', 'Hold to block') + key('R', 'Grab') + key('F', 'Shove') : null);
    if (this.crowd && this.debugOpen) { const q = this.crowd.people.find(p => p.id === $<HTMLSelectElement>('who').value)!; $('mood').textContent = `${q.mood}, health ${q.f.health.toFixed(0)} of ${q.f.max}, anger ${(q.anger * 100).toFixed(0)}, fear ${(q.fear * 100).toFixed(0)}`; }
  }
  read(id: string) { const t = TEXTS[id]; this.reading = true; const e = $('page'); e.innerHTML = ''; const h = document.createElement('h2'); h.textContent = t.title; const s = document.createElement('small'); s.textContent = 'E to close'; e.append(h, t.body, s); e.hidden = false; }
  shut() { this.reading = false; $('page').hidden = true; }
  photo(url: string) { ($('photo').firstElementChild as HTMLImageElement).src = url; $('photo').hidden = false; const f = $('flash'); f.style.transition = 'none'; f.style.opacity = '.9'; void f.offsetWidth; f.style.transition = ''; f.style.opacity = '0'; clearTimeout(this.snap); this.snap = window.setTimeout(() => { $('photo').hidden = true; }, 4500); }
  /** Fade out, do something, fade back in. */
  black(text: string, then: () => void) { const b = $('black'); b.textContent = text; b.style.opacity = '1'; setTimeout(() => { then(); setTimeout(() => { b.style.opacity = '0'; }, 700); }, 750); }
  note(t: string) { const e = $('note'); e.textContent = t; e.hidden = false; clearTimeout(this.timer); this.timer = window.setTimeout(() => { e.hidden = true; }, 3500); }
  stats(f: number[], sim: number, draw: number, calls: number, tris: number, scale: number, p: Player) { if (!this.statsOn || this.n++ % 15) return; const s = [...f].sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length; $('stats').textContent = `${(1000 / avg).toFixed(0)} fps   ${avg.toFixed(1)} ms average   ${s[Math.floor(s.length * .95)].toFixed(1)} ms slowest 5%\nsimulation ${sim.toFixed(1)} ms   drawing ${draw.toFixed(1)} ms   ${calls} draw calls   ${(tris / 1000).toFixed(0)}k triangles   scale ${scale.toFixed(2)}\n${p.mode} ${p.stance}   ${p.pos.x.toFixed(1)}, ${p.pos.y.toFixed(1)}, ${p.pos.z.toFixed(1)}`; }
}
